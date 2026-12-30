"""High-accuracy classroom CCTV face recognition and Gemini AI verification engine.

Supports two backends automatically:
  1. InsightFace (`buffalo_l`: SCRFD + ArcFace R50) when `insightface` + `onnxruntime` are installed.
  2. Enhanced OpenCV DNN (Tiled YuNet + SFace with CLAHE lighting normalization, multi-sample
     prototype enrollment, sharpness filtering, and strict top-1/top-2 margin matching), which runs
     out of the box with zero extra compilation on any Python version.

Optionally verifies captured classroom snapshots with Google Gemini Vision API to estimate total
headcount, spot obscured/back-row students, and flag potential photo-spoofing attempts.
"""
import base64
import json
import logging
import os
import threading
import time
from pathlib import Path

import cv2
import numpy as np
import requests

log = logging.getLogger("bridge.ai")

HERE = Path(__file__).resolve().parent
ZOO = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models"
OPENCV_MODELS = {
    "detect": "face_detection_yunet/face_detection_yunet_2023mar.onnx",
    "recognise": "face_recognition_sface/face_recognition_sface_2021dec.onnx",
}


def ensure_opencv_model(kind):
    path = HERE / "models" / Path(OPENCV_MODELS[kind]).name
    if not path.exists():
        log.info("Downloading %s (first run only)...", path.name)
        path.parent.mkdir(parents=True, exist_ok=True)
        with requests.get(f"{ZOO}/{OPENCV_MODELS[kind]}", stream=True, timeout=120) as r:
            r.raise_for_status()
            part = path.with_suffix(".part")
            with part.open("wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            part.replace(path)
    return str(path)


def enhance_lighting(image):
    """Apply gentle CLAHE on the luminance channel to recover faces in backlit or dim classrooms."""
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_eq = clahe.apply(l_ch)
    return cv2.cvtColor(cv2.merge((l_eq, a_ch, b_ch)), cv2.COLOR_LAB2BGR)


def adjust_gamma(image, gamma=1.0):
    if abs(gamma - 1.0) < 1e-3:
        return image
    inv = 1.0 / gamma
    table = np.array([((i / 255.0) ** inv) * 255 for i in range(256)], dtype=np.uint8)
    return cv2.LUT(image, table)


def face_sharpness(image, box):
    """Return Laplacian variance inside a face bounding box (higher = sharper)."""
    h, w = image.shape[:2]
    x, y, bw, bh = (int(v) for v in box[:4])
    x1, y1 = max(0, x), max(0, y)
    x2, y2 = min(w, x + max(1, bw)), min(h, y + max(1, bh))
    if x2 - x1 < 10 or y2 - y1 < 10:
        return 0.0
    crop = image[y1:y2, x1:x2]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def frame_sharpness(image):
    """Fast global sharpness score computed on a downscaled grayscale copy."""
    h, w = image.shape[:2]
    scale = min(1.0, 640.0 / max(1, w))
    small = cv2.resize(image, (max(1, int(w * scale)), max(1, int(h * scale)))) if scale < 1 else image
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def _iou(a, b):
    ax1, ay1, aw, ah = a[:4]
    bx1, by1, bw, bh = b[:4]
    ax2, ay2 = ax1 + aw, ay1 + ah
    bx2, by2 = bx1 + bw, by1 + bh
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


def _nms_faces(faces, iou_thresh=0.42):
    """Merge duplicate face detections from overlapping tiles, keeping the highest score."""
    if len(faces) <= 1:
        return faces
    order = sorted(range(len(faces)), key=lambda i: float(faces[i][14]), reverse=True)
    keep = []
    for idx in order:
        cand = faces[idx]
        if all(_iou(cand, faces[k]) < iou_thresh for k in keep):
            keep.append(idx)
    return [faces[k] for k in keep]


def _normalize(vec):
    v = np.asarray(vec, dtype=np.float32).flatten()
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-8 else v


def _cosine_similarity_with_margin(feature, known, threshold, margin):
    """Return (best_roll, best_score, second_score) if it passes threshold & margin, else (None, best_score, second_score)."""
    best_roll, best_score, second_score = None, -1.0, -1.0
    for roll, entry in known.items():
        # Entry may be a dict {"samples": [...], "centroid": vec} or a plain list of vectors.
        if isinstance(entry, dict):
            samples = entry["samples"]
            centroid = entry.get("centroid")
            max_sim = max(float(feature @ s) for s in samples)
            score = 0.65 * max_sim + 0.35 * float(feature @ centroid) if centroid is not None else max_sim
        else:
            score = max(float(feature @ s) for s in entry)
        if score > best_score:
            second_score = best_score
            best_score = score
            best_roll = roll
        elif score > second_score:
            second_score = score

    if best_roll is None:
        return None, 0.0, 0.0
    passes = best_score >= threshold and (second_score < 0 or (best_score - second_score) >= margin)
    return (best_roll if passes else None), best_score, max(0.0, second_score)


class OpenCVFaceEngine:
    """Enhanced YuNet + SFace engine with optional tiled detection and CLAHE normalization."""

    name = "opencv_sface_tiled"

    def __init__(self, threshold=0.38, margin=0.05, min_face=28, detect_score=0.60, tiles=True, enhance=True):
        self.detector = cv2.FaceDetectorYN.create(ensure_opencv_model("detect"), "", (320, 320), detect_score, 0.3, 5000)
        self.recogniser = cv2.FaceRecognizerSF.create(ensure_opencv_model("recognise"), "")
        self.threshold = float(threshold)
        self.margin = float(margin)
        self.min_face = int(min_face)
        self.detect_score = float(detect_score)
        self.tiles = bool(tiles)
        self.enhance = bool(enhance)

    def _detect_single(self, image):
        h, w = image.shape[:2]
        self.detector.setInputSize((w, h))
        _, faces = self.detector.detect(image)
        return [] if faces is None else [f.astype(np.float32) for f in faces]

    def find(self, image, use_tiles=None):
        """Find faces across the full frame plus optional 2x2 overlapping tiles for back-row CCTV students."""
        h, w = image.shape[:2]
        tiles = self.tiles if use_tiles is None else bool(use_tiles)
        work = enhance_lighting(image) if self.enhance else image

        all_faces = self._detect_single(work)
        # Only run tiles when the frame is large enough to benefit (e.g. 720p/1080p main stream).
        if tiles and w >= 1000 and h >= 600:
            tw, th = int(w * 0.6), int(h * 0.6)
            offsets = [(0, 0), (w - tw, 0), (0, h - th), (w - tw, h - th)]
            for ox, oy in offsets:
                crop = work[oy:oy + th, ox:ox + tw]
                for face in self._detect_single(crop):
                    x, y, bw, bh = face[:4]
                    # Discard boxes cut off at an inner tile edge; another tile or full frame captures them cleanly.
                    if (
                        (ox > 0 and x < 6)
                        or (oy > 0 and y < 6)
                        or (ox + tw < w and x + bw > tw - 6)
                        or (oy + th < h and y + bh > th - 6)
                    ):
                        continue
                    shifted = face.copy()
                    shifted[0] += ox
                    shifted[1] += oy
                    # Landmarks: indices 4..13 are (lx, ly) pairs.
                    for lm in range(4, 14, 2):
                        shifted[lm] += ox
                        shifted[lm + 1] += oy
                    all_faces.append(shifted)

        return _nms_faces(all_faces)

    def features(self, image, face):
        aligned = self.recogniser.alignCrop(image, face)
        feat = self.recogniser.feature(aligned)
        return _normalize(feat)

    def enrol(self, folder):
        """Enroll faces from folder/<roll>.jpg or folder/<roll>/*.jpg with flip & lighting augmentation."""
        known_samples = {}
        for path in sorted(folder.rglob("*")):
            if path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
                continue
            roll = path.parent.name if path.parent != folder else path.stem
            image = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                log.warning("skipped %s: not a valid image", path.name)
                continue
            scale = 1024.0 / max(image.shape[:2])
            if scale < 1.0:
                image = cv2.resize(image, None, fx=scale, fy=scale)

            faces = self.find(image, use_tiles=False)
            if len(faces) != 1:
                log.warning("skipped %s: needs exactly 1 face, found %d", path.name, len(faces))
                continue

            base_face = faces[0]
            samples = [self.features(image, base_face)]

            # Horizontal mirror helps when a student turns the opposite way in class.
            flipped = cv2.flip(image, 1)
            mirrored = self.find(flipped, use_tiles=False)
            if len(mirrored) == 1:
                samples.append(self.features(flipped, mirrored[0]))

            # Subtle lighting variants improve robustness against harsh classroom windows/shadows.
            for gamma in (0.78, 1.25):
                g_img = adjust_gamma(image, gamma)
                samples.append(self.features(g_img, base_face))

            known_samples.setdefault(roll, []).extend(samples)

        known = {}
        for roll, vecs in known_samples.items():
            centroid = _normalize(np.mean(np.stack(vecs, axis=0), axis=0))
            known[roll] = {"samples": vecs, "centroid": centroid}
        log.info("Enrolled %d student(s) using %s", len(known), self.name)
        return known

    def recognise(self, image, known, *, min_sharpness=18.0, use_tiles=None):
        """Return (results, too_small_count, blurry_count).

        Each item in results is a dict:
          {"box": [x, y, w, h], "roll": str|None, "score": float, "sharpness": float, "det_score": float}
        """
        faces = self.find(image, use_tiles=use_tiles)
        usable, too_small, blurry = [], 0, 0
        for f in faces:
            if min(f[2], f[3]) < self.min_face:
                too_small += 1
                continue
            sharp = face_sharpness(image, f[:4])
            if sharp < min_sharpness:
                blurry += 1
                continue
            usable.append((f, sharp))

        work = enhance_lighting(image) if self.enhance else image
        candidates = []
        raw_matches = []
        for i, (face, sharp) in enumerate(usable):
            feat = self.features(work, face)
            roll, score, second = _cosine_similarity_with_margin(feat, known, self.threshold, self.margin)
            raw_matches.append((face, sharp, score))
            if roll is not None:
                candidates.append((score, i, roll))

        # One-to-one greedy matching: highest confidence claims each roll number first.
        assigned, taken = {}, set()
        for score, i, roll in sorted(candidates, reverse=True):
            if roll not in taken:
                assigned[i] = roll
                taken.add(roll)

        results = []
        for i, (face, sharp, score) in enumerate(raw_matches):
            x, y, w, h = (int(v) for v in face[:4])
            results.append({
                "box": [x, y, w, h],
                "roll": assigned.get(i),
                "score": round(float(score), 4),
                "sharpness": round(float(sharp), 1),
                "det_score": round(float(face[14]), 3),
            })
        return results, too_small, blurry


class InsightFaceEngine:
    """Optional InsightFace (`buffalo_l`: SCRFD + ArcFace R50) engine when installed."""

    name = "insightface_buffalo_l"

    def __init__(self, threshold=0.42, margin=0.05, min_face=28, det_size=(960, 960), model_name="buffalo_l"):
        from insightface.app import FaceAnalysis  # type: ignore

        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
        self.app = FaceAnalysis(name=model_name, providers=providers)
        self.app.prepare(ctx_id=0, det_size=det_size)
        self.threshold = float(threshold)
        self.margin = float(margin)
        self.min_face = int(min_face)

    def enrol(self, folder):
        known_samples = {}
        for path in sorted(folder.rglob("*")):
            if path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
                continue
            roll = path.parent.name if path.parent != folder else path.stem
            image = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                continue
            faces = self.app.get(image)
            if len(faces) != 1:
                log.warning("skipped %s: needs exactly 1 face, found %d", path.name, len(faces))
                continue
            samples = [_normalize(faces[0].normed_embedding)]
            flipped = cv2.flip(image, 1)
            mirrored = self.app.get(flipped)
            if len(mirrored) == 1:
                samples.append(_normalize(mirrored[0].normed_embedding))
            known_samples.setdefault(roll, []).extend(samples)

        known = {}
        for roll, vecs in known_samples.items():
            centroid = _normalize(np.mean(np.stack(vecs, axis=0), axis=0))
            known[roll] = {"samples": vecs, "centroid": centroid}
        log.info("Enrolled %d student(s) using %s", len(known), self.name)
        return known

    def recognise(self, image, known, *, min_sharpness=18.0, use_tiles=None):
        work = enhance_lighting(image)
        faces = self.app.get(work)
        usable, too_small, blurry = [], 0, 0
        for f in faces:
            x1, y1, x2, y2 = f.bbox.astype(int)
            bw, bh = max(0, x2 - x1), max(0, y2 - y1)
            if min(bw, bh) < self.min_face:
                too_small += 1
                continue
            sharp = face_sharpness(image, [x1, y1, bw, bh])
            if sharp < min_sharpness:
                blurry += 1
                continue
            usable.append((f, [x1, y1, bw, bh], sharp))

        candidates, raw = [], []
        for i, (f, box, sharp) in enumerate(usable):
            feat = _normalize(f.normed_embedding)
            roll, score, _ = _cosine_similarity_with_margin(feat, known, self.threshold, self.margin)
            raw.append((f, box, sharp, score))
            if roll is not None:
                candidates.append((score, i, roll))

        assigned, taken = {}, set()
        for score, i, roll in sorted(candidates, reverse=True):
            if roll not in taken:
                assigned[i] = roll
                taken.add(roll)

        results = []
        for i, (f, box, sharp, score) in enumerate(raw):
            results.append({
                "box": box,
                "roll": assigned.get(i),
                "score": round(float(score), 4),
                "sharpness": round(float(sharp), 1),
                "det_score": round(float(getattr(f, "det_score", 0.0)), 3),
            })
        return results, too_small, blurry


def create_engine(cfg=None):
    """Build the highest-accuracy available face recognition engine for this machine."""
    cfg = cfg or {}
    backend = str(cfg.get("face_backend", "auto")).lower()
    min_face = int(cfg.get("min_face", 28))
    margin = float(cfg.get("margin", 0.05))

    if backend in ("auto", "insightface"):
        try:
            import insightface  # noqa: F401
            import onnxruntime  # noqa: F401

            return InsightFaceEngine(
                threshold=cfg.get("arcface_threshold", 0.42),
                margin=margin,
                min_face=min_face,
                model_name=cfg.get("insightface_model", "buffalo_l"),
            )
        except Exception as e:
            if backend == "insightface":
                raise RuntimeError(f"InsightFace backend requested but unavailable: {type(e).__name__}")
            log.info("InsightFace not installed; using enhanced Tiled YuNet + SFace engine.")

    return OpenCVFaceEngine(
        threshold=cfg.get("threshold", 0.38),
        margin=margin,
        min_face=min_face,
        detect_score=cfg.get("detect_score", 0.60),
        tiles=cfg.get("face_tiles", True),
        enhance=cfg.get("enhance_lighting", True),
    )


class GeminiVerifier:
    """Optional Gemini Vision AI verifier for classroom attendance snapshots."""

    def __init__(self, api_key=None, model="gemini-2.5-flash", enabled=None, timeout=25):
        self.api_key = (api_key or os.environ.get("GEMINI_API_KEY") or "").strip()
        self.model = (model or os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash").strip()
        self.timeout = int(timeout)
        self.enabled = bool(self.api_key) if enabled is None else (bool(enabled) and bool(self.api_key))
        self.endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"

    def verify_classroom(self, image, recognised_count=0, total_enrolled=0, faces_detected=0):
        """Analyze a classroom photo with Gemini and return structured QA metadata, or None if unavailable."""
        if not self.enabled or image is None:
            return None

        # Resize for fast upload & lower latency while keeping faces countable.
        h, w = image.shape[:2]
        scale = min(1.0, 1280.0 / max(1, w))
        send_img = cv2.resize(image, (int(w * scale), int(h * scale))) if scale < 1.0 else image
        ok, buf = cv2.imencode(".jpg", send_img, [cv2.IMWRITE_JPEG_QUALITY, 82])
        if not ok:
            return None
        b64 = base64.b64encode(buf.tobytes()).decode("ascii")

        prompt = (
            "You are inspecting a classroom CCTV snapshot for automated attendance verification.\n"
            f"Local face recognition found {faces_detected} usable faces and matched {recognised_count} "
            f"of {total_enrolled} enrolled students.\n"
            "Analyze the image carefully and report:\n"
            "- total_people: approximate total number of people visible in the classroom (including back row)\n"
            "- clear_faces: number of faces clearly visible enough for recognition\n"
            "- obscured_or_far: people facing away, looking down, occluded, or too far away\n"
            "- lighting: one of 'good', 'dim', 'backlit', or 'harsh'\n"
            "- spoof_suspected: true ONLY if someone clearly appears to be holding up a phone screen or printed photo of a face to trick the camera\n"
            "- spoof_reason: short reason if spoof_suspected is true, else empty string\n"
            "- summary: concise one-sentence summary for the teacher (no personal identification guesses)."
        )

        payload = {
            "contents": [
                {
                    "parts": [
                        {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                        {"text": prompt},
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
                "responseSchema": {
                    "type": "OBJECT",
                    "required": [
                        "total_people",
                        "clear_faces",
                        "obscured_or_far",
                        "lighting",
                        "spoof_suspected",
                        "spoof_reason",
                        "summary",
                    ],
                    "properties": {
                        "total_people": {"type": "INTEGER"},
                        "clear_faces": {"type": "INTEGER"},
                        "obscured_or_far": {"type": "INTEGER"},
                        "lighting": {"type": "STRING", "enum": ["good", "dim", "backlit", "harsh"]},
                        "spoof_suspected": {"type": "BOOLEAN"},
                        "spoof_reason": {"type": "STRING"},
                        "summary": {"type": "STRING"},
                    },
                },
            },
        }

        try:
            started = time.monotonic()
            r = requests.post(
                self.endpoint,
                headers={"x-goog-api-key": self.api_key, "Content-Type": "application/json"},
                json=payload,
                timeout=self.timeout,
            )
            if not r.ok:
                log.warning("Gemini verification HTTP %d (model=%s)", r.status_code, self.model)
                return None
            data = r.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            if not text:
                return None
            parsed = json.loads(text)
            parsed["model"] = self.model
            parsed["latency_ms"] = int((time.monotonic() - started) * 1000)
            return parsed
        except Exception as e:
            log.warning("Gemini verification skipped (%s)", type(e).__name__)
            return None


def annotate_frame(image, results, scale=1.0, header_text=None, gemini_info=None):
    """Draw clean attendance boxes and a compact HUD banner onto `image` (in place)."""
    for item in results:
        x, y, w, h = (int(v * scale) for v in item["box"])
        roll = item.get("roll")
        score = float(item.get("score", 0.0))
        if roll:
            color = (40, 200, 90)  # green = recognised
            label = f"{roll} ({int(score * 100)}%)"
        elif score >= 0.28:
            color = (0, 175, 255)  # amber = borderline
            label = f"? ({int(score * 100)}%)"
        else:
            color = (60, 60, 235)  # red = unknown
            label = "?"
        cv2.rectangle(image, (x, y), (x + w, y + h), color, 2)
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.52, 1)
        ty = max(th + 6, y - 4)
        cv2.rectangle(image, (x, ty - th - 6), (x + tw + 8, ty + 2), color, -1)
        cv2.putText(image, label, (x + 4, ty - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 1, cv2.LINE_AA)

    recognised = sum(1 for r in results if r.get("roll"))
    line = header_text or f"Recognised: {recognised}  |  Faces: {len(results)}"
    if gemini_info and "total_people" in gemini_info:
        line += f"  |  AI people: {gemini_info['total_people']}"
        if gemini_info.get("spoof_suspected"):
            line += "  [SPOOF ALERT]"

    # Translucent dark HUD pill at top-left
    overlay = image.copy()
    (lw, lh), _ = cv2.getTextSize(line, cv2.FONT_HERSHEY_SIMPLEX, 0.58, 2)
    cv2.rectangle(overlay, (10, 10), (min(image.shape[1] - 10, lw + 28), lh + 26), (15, 20, 30), -1)
    cv2.addWeighted(overlay, 0.72, image, 0.28, 0, image)
    text_color = (80, 120, 255) if (gemini_info and gemini_info.get("spoof_suspected")) else (110, 255, 160)
    cv2.putText(image, line, (19, lh + 18), cv2.FONT_HERSHEY_SIMPLEX, 0.58, text_color, 2, cv2.LINE_AA)
    return image


class EnrollmentCache:
    """Thread-safe cache that re-enrolls a class folder only when student photos change."""

    def __init__(self):
        self._lock = threading.Lock()
        self._cache = {}

    def get(self, engine, folder):
        folder = Path(folder)
        if not folder.is_dir():
            return {}
        stamp = sorted((str(p), p.stat().st_mtime_ns) for p in folder.rglob("*") if p.is_file())
        with self._lock:
            entry = self._cache.get(folder)
            if entry is None or entry[0] != stamp:
                known = engine.enrol(folder)
                self._cache[folder] = (stamp, known)
                return known
            return entry[1]
