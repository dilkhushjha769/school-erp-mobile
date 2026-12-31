#!/usr/bin/env python3
"""Camera attendance bridge. Runs on a computer inside the school, on the same network as the cameras.

The cameras are never opened to the internet. If the school server has a GEMINI_API_KEY, the class
picture is sent to it and matched with the students' profile photos by Google Gemini. Otherwise faces
are matched on this computer, from the photos in faces/.

    python camera_bridge.py                      wait for teachers & serve live view
    python camera_bridge.py --test "Class 8 B"   test accuracy now; saves test.jpg with boxes & scores
"""
import argparse
import base64
import json
import logging
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote, urlsplit, urlunsplit

import cv2
import numpy as np
import requests
from requests.auth import HTTPBasicAuth, HTTPDigestAuth

import live
from attendance_engine import (
    EnrollmentCache,
    GeminiVerifier,
    annotate_frame,
    create_engine,
    frame_sharpness,
)

log = logging.getLogger("bridge.camera")

HERE = Path(__file__).resolve().parent
CAPTURES_DIR = HERE / "captures"
_enroll_cache = EnrollmentCache()
_last_captures = {}
_last_captures_lock = threading.Lock()


def _safe_name(cls):
    return re.sub(r"[^A-Za-z0-9_-]+", "_", cls).strip("_") or "class"


def snapshot(url):
    """A still picture over HTTP, or None if this address is a video stream."""
    parts = urlsplit(url)
    user, password = unquote(parts.username or ""), unquote(parts.password or "")
    clean = urlunsplit(parts._replace(netloc=parts.netloc.rsplit("@", 1)[-1]))
    for auth in ([HTTPDigestAuth(user, password), HTTPBasicAuth(user, password)] if user else [None]):
        with requests.get(clean, auth=auth, timeout=10, stream=True) as r:
            if r.status_code == 401:
                continue
            r.raise_for_status()
            if not r.headers.get("content-type", "").startswith("image/"):
                return None
            return cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
    raise RuntimeError("wrong camera user name or password")


def _is_local_file(source):
    return (
        isinstance(source, str)
        and not source.lower().startswith(("rtsp://", "rtsps://", "http://", "https://"))
        and os.path.exists(source)
    )


def _frames_from_file(source, count, seconds):
    gap = seconds / max(1, count)
    video = cv2.VideoCapture(source)
    try:
        if not video.isOpened():
            raise RuntimeError("cannot open the video file")
        start, taken = time.monotonic(), 0
        total = video.get(cv2.CAP_PROP_FRAME_COUNT)
        step = max(1, int(total // count)) if total > 0 else 0
        index = 0
        while taken < count and time.monotonic() - start < seconds + 20:
            if not video.grab():
                break
            due = index % step == 0 if step else time.monotonic() - start >= taken * gap
            index += 1
            if due:
                ok, image = video.retrieve()
                if ok and live._is_valid_frame(image):
                    taken += 1
                    yield image
    finally:
        video.release()


def frames(source, count, seconds, *, release_when_done=False, settings=None):
    """Yields up to `count` pictures spread over `seconds`, reusing live.py's shared Camera."""
    gap = seconds / max(1, count)
    if isinstance(source, str) and source.startswith(("http://", "https://")):
        first = snapshot(source)
        if first is not None:
            yield first
            for _ in range(count - 1):
                time.sleep(gap)
                yield snapshot(source)
            return

    if _is_local_file(source):
        yield from _frames_from_file(source, count, seconds)
        return

    cam_id = live.sanitize_source(source)
    cam = live.camera(source, snapshot, settings=settings)
    start = time.monotonic()
    deadline = start + max(float(seconds), 1.0) + 20.0
    taken = 0
    seen_number = 0
    try:
        with cam.sharp_mode():
            while taken < count and time.monotonic() < deadline:
                wait = min(3.0, max(0.2, deadline - time.monotonic()))
                prefer_sharp = (time.monotonic() - start) < 4.0
                next_num, image = cam.next_for_scan(seen_number, wait, require_sharp=prefer_sharp)
                if image is None:
                    if prefer_sharp:
                        continue
                    st = cam.status()
                    log.debug(
                        "cam=%s event=scan_wait health=%s last_frame_age=%s taken=%d/%d",
                        cam_id, st["health"], st["last_frame_age_s"], taken, count,
                    )
                    continue
                seen_number = next_num
                if not live._is_valid_frame(image):
                    continue
                if taken == 0 or (time.monotonic() - start) >= taken * gap:
                    taken += 1
                    yield image
    finally:
        if release_when_done:
            live.release_camera(source)


def students(engine, folder):
    return _enroll_cache.get(engine, folder)


def _save_capture(cls, image, results, gemini_info, camera_index=None):
    CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
    annotated = image.copy()
    annotate_frame(annotated, results, scale=1.0, gemini_info=gemini_info)
    suffix = f"_{camera_index}" if camera_index is not None else ""
    out_path = CAPTURES_DIR / f"{_safe_name(cls)}{suffix}_latest.jpg"
    cv2.imwrite(str(out_path), annotated, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return out_path


def get_last_capture_path(cls):
    with _last_captures_lock:
        info = _last_captures.get(cls)
        return info.get("path") if info else None


def get_last_capture_meta(cls):
    with _last_captures_lock:
        info = _last_captures.get(cls)
        return dict(info["meta"]) if info else None


def scan(engine, cfg, cls, draw=False, *, release_when_done=False, gemini=None, quick=False):
    """Capture multiple high-res frames, pick the sharpest, run accurate voting recognition + optional Gemini QA."""
    folder = HERE / cfg.get("faces", "faces") / cls
    known = students(engine, folder)
    if not known:
        raise RuntimeError(f"no student photos in {folder.name}")

    cams = cfg.get("cameras", {})
    sources = cams[cls]
    sources = sources if isinstance(sources, list) else [sources]
    count = int(cfg.get("quick_frames", 4)) if quick else int(cfg.get("frames", 12))
    need = 1 if quick else int(cfg.get("seen_in", 2))
    duration = float(cfg.get("quick_seconds", 2.5)) if quick else float(cfg.get("seconds", 7))
    min_sharpness = float(cfg.get("min_face_sharpness", 18.0))
    scan_settings = live._extract_settings(cfg)

    hits = {}          # roll -> count of frames matched
    score_sums = {}    # roll -> cumulative cosine score
    score_max = {}     # roll -> peak cosine score
    most_faces = 0
    small_total = 0
    blurry_total = 0
    broken = []
    best_frame = None
    best_results = []
    best_quality = -1.0
    best_cam_idx = None

    started = time.monotonic()
    for n, source in enumerate(sources, 1):
        cam_id = live.sanitize_source(source)
        try:
            read = 0
            for image in frames(
                source,
                count,
                duration,
                release_when_done=release_when_done,
                settings=scan_settings,
            ):
                if image is None:
                    continue
                read += 1
                results, tiny, blurry = engine.recognise(image, known, min_sharpness=min_sharpness)
                most_faces = max(most_faces, len(results) + tiny)
                small_total = max(small_total, tiny)
                blurry_total = max(blurry_total, blurry)

                recognised_here = 0
                for item in results:
                    roll = item["roll"]
                    if roll:
                        recognised_here += 1
                        hits[roll] = hits.get(roll, 0) + 1
                        score_sums[roll] = score_sums.get(roll, 0.0) + item["score"]
                        score_max[roll] = max(score_max.get(roll, 0.0), item["score"])

                sharp = min(frame_sharpness(image), 600.0) / 600.0
                quality = recognised_here * 2.5 + len(results) * 0.6 + sharp
                if quality > best_quality:
                    best_quality = quality
                    best_frame = image.copy()
                    best_results = results
                    best_cam_idx = n if len(sources) > 1 else None

                if draw:
                    annotated = image.copy()
                    annotate_frame(annotated, results)
                    out = HERE / (f"test-{n}.jpg" if len(sources) > 1 else "test.jpg")
                    cv2.imwrite(str(out), annotated)
            if not read:
                raise RuntimeError("no picture from the camera")
        except Exception as e:
            log.warning(
                "cam=%s camera_index=%d event=scan_error error=%s",
                cam_id, n, e if isinstance(e, RuntimeError) else type(e).__name__,
            )
            broken.append(n)

    if len(broken) == len(sources):
        raise RuntimeError("Camera not reachable. Check its power and address.")

    # Temporal consensus: accept if seen in `need` frames OR seen once with very high confidence.
    high_conf_bypass = float(cfg.get("single_frame_high_conf", 0.56))
    rolls = sorted(
        r for r, cnt in hits.items()
        if cnt >= need or (cnt == 1 and score_max.get(r, 0.0) >= high_conf_bypass)
    )

    gemini_info = None
    if gemini is not None and gemini.enabled and best_frame is not None:
        gemini_info = gemini.verify_classroom(
            best_frame,
            recognised_count=len(rolls),
            total_enrolled=len(known),
            faces_detected=most_faces,
        )

    capture_path = None
    if best_frame is not None:
        capture_path = _save_capture(cls, best_frame, best_results, gemini_info, best_cam_idx)

    elapsed_ms = int((time.monotonic() - started) * 1000)
    confidence = {
        r: round(score_sums[r] / max(1, hits[r]), 3)
        for r in rolls
    }

    if small_total:
        log.info("  %d faces too small to read: move camera closer or use main high-res stream", small_total)
    if blurry_total:
        log.info("  %d blurry faces skipped (low sharpness)", blurry_total)

    meta = {
        "cls": cls,
        "engine": getattr(engine, "name", "unknown"),
        "rolls": rolls,
        "confidence": confidence,
        "faces": most_faces,
        "enrolled": len(known),
        "too_small": small_total,
        "blurry": blurry_total,
        "elapsed_ms": elapsed_ms,
        "captured_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "ai": gemini_info,
    }
    if capture_path is not None:
        with _last_captures_lock:
            _last_captures[cls] = {"path": str(capture_path), "meta": meta}

    return meta


def class_pictures(cfg, cls):
    """The sharpest picture from each camera (two at most), for the school server to match faces."""
    sources = cfg["cameras"][cls]
    sources = sources if isinstance(sources, list) else [sources]
    settings = live._extract_settings(cfg)
    pictures = []
    for n, source in enumerate(sources[:2], 1):
        try:
            best = max(
                (i for i in frames(source, 6, 2.5, settings=settings) if i is not None),
                key=frame_sharpness, default=None,
            )
        except Exception as e:
            log.warning("camera_index=%d event=picture_error error=%s", n, type(e).__name__)
            continue
        if best is None:
            continue
        scale = 2560 / max(best.shape[:2])
        if scale < 1:
            best = cv2.resize(best, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        ok, jpeg = cv2.imencode(".jpg", best, [cv2.IMWRITE_JPEG_QUALITY, 85])
        if ok:
            pictures.append(base64.b64encode(jpeg.tobytes()).decode())
    if not pictures:
        raise RuntimeError("Camera not reachable. Check its power and address.")
    return pictures


def sync_cameras(api, headers, cfg, fallback):
    try:
        r = requests.get(f"{api}/camera/config", headers=headers, timeout=10)
        if r.status_code == 401:
            sys.exit('Wrong "key". It must match CAMERA_KEY on the server.')
        if r.ok:
            remote = r.json().get("cameras") or {}
            next_cams = dict(remote if remote else fallback)
            if next_cams != cfg["cameras"]:
                cfg["cameras"] = next_cams
                log.info("Synced cameras: %s", ", ".join(next_cams) if next_cams else "none yet")
    except requests.RequestException:
        pass


def _make_gemini(cfg):
    return GeminiVerifier(
        api_key=cfg.get("gemini_api_key"),
        model=cfg.get("gemini_model", "gemini-2.5-flash"),
        enabled=cfg.get("gemini_enabled"),
        timeout=cfg.get("gemini_timeout_s", 25),
    )


def serve(make_engine, cfg):
    live.configure_logging()
    api = cfg["api"].rstrip("/")
    headers = {"x-camera-key": cfg["key"]}
    fallback = dict(cfg.get("cameras", {}))
    cfg["cameras"] = dict(fallback)
    local = threading.local()  # face models are kept thread-local for safety
    gemini = _make_gemini(cfg)
    if gemini.enabled:
        log.info("Gemini AI verification ENABLED (model=%s)", gemini.model)
    else:
        log.info("Gemini AI verification disabled (set GEMINI_API_KEY or gemini_api_key to enable)")

    running = {}
    last_sync = 0.0

    def get_local_engine():
        if not hasattr(local, "engine"):
            local.engine = make_engine()
        return local.engine

    def read(cls, job, send_picture):
        log.info("reading %s", cls)
        try:
            if send_picture:
                payload = {"images": class_pictures(cfg, cls)}
                post(cls, job, payload)
                return
            result = scan(get_local_engine(), cfg, cls, gemini=gemini)
            log.info(
                "%s: recognised %d/%d enrolled (%d faces, %dms, engine=%s)",
                cls, len(result["rolls"]), result["enrolled"], result["faces"],
                result["elapsed_ms"], result["engine"],
            )
            payload = {"rolls": result["rolls"], "faces": result["faces"]}
        except Exception as e:
            payload = {"error": str(e) if isinstance(e, RuntimeError) else "The camera program had a problem."}
            log.warning("%s failed: %s", cls, payload["error"])
        post(cls, job, payload)

    def post(cls, job, payload):
        for attempt in range(1, 4):
            try:
                # Matching faces on the server can take up to a minute.
                r = requests.post(f"{api}/camera/jobs/{job}", json=payload, headers=headers, timeout=70)
                if r.status_code < 500:  # 404 means the server already has this one, or gave up on it
                    return
            except requests.RequestException as e:
                log.warning("%s: could not send the result, try %d (%s)", cls, attempt, type(e).__name__)
            time.sleep(10 * attempt)

    def live_face_overlay(cls, image):
        """Lightweight face recognition hook for Live View 'Attendance AI' mode."""
        folder = HERE / cfg.get("faces", "faces") / cls
        engine = get_local_engine()
        known = students(engine, folder)
        if not known:
            # Still detect faces even if student photos aren't enrolled yet.
            faces = engine.find(image, use_tiles=False) if hasattr(engine, "find") else []
            return [
                {"box": [int(f[0]), int(f[1]), int(f[2]), int(f[3])], "roll": None, "score": 0.0}
                for f in faces
            ]
        # Skip heavy tiling in live overlay for smooth real-time speed.
        results, _, _ = engine.recognise(image, known, min_sharpness=12.0, use_tiles=False)
        return results

    def live_capture(cls):
        """Instant photo-capture attendance triggered directly from the Live View."""
        return scan(get_local_engine(), cfg, cls, gemini=gemini, quick=True)

    address = live.start(
        cfg,
        snapshot,
        face_detect=live_face_overlay,
        capture_fn=live_capture,
        snapshot_path_fn=get_last_capture_path,
        gemini_enabled=gemini.enabled,
        engine_name=cfg.get("face_backend", "auto"),
    )
    if address:
        log.info("Live view for phones on this Wi-Fi: %s", address)

    sync_cameras(api, headers, cfg, fallback)
    last_sync = time.monotonic()
    log.info("Watching for: %s", ", ".join(cfg["cameras"]) or "no cameras yet (waiting for admin)")

    with ThreadPoolExecutor(max_workers=cfg.get("at_once", 4)) as pool:
        while True:
            if time.monotonic() - last_sync >= 15:
                sync_cameras(api, headers, cfg, fallback)
                last_sync = time.monotonic()
            cams = cfg["cameras"]
            for cls in list(cams):
                busy = sum(not f.done() for f in running.values())
                if busy >= cfg.get("at_once", 4) or (cls in running and not running[cls].done()):
                    continue
                try:
                    sources = cams[cls]
                    r = requests.get(
                        f"{api}/camera/jobs",
                        params={
                            "cls": cls,
                            "live": address,
                            "cameras": len(sources) if isinstance(sources, list) else 1,
                        },
                        headers=headers,
                        timeout=15,
                    )
                    if r.status_code == 401:
                        sys.exit('Wrong "key". It must match CAMERA_KEY on the server.')
                    r.raise_for_status()
                    answer = r.json()
                    job = answer.get("id")
                    if job:
                        running[cls] = pool.submit(read, cls, job, bool(answer.get("picture")))
                except requests.RequestException as e:
                    log.warning("Cannot reach the school server (%s). Trying again.", type(e).__name__)
                    time.sleep(5)
            time.sleep(2)


def main():
    live.configure_logging()
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--config", default=HERE / "config.json", type=Path)
    args.add_argument("--test", metavar="CLASS")
    args.add_argument("--gemini", action="store_true", help="Force Gemini verification during --test")
    a = args.parse_args()
    cfg = json.loads(a.config.read_text(encoding="utf-8"))

    def make_engine():
        return create_engine(cfg)

    engine = make_engine()
    log.info("Face engine ready: %s", getattr(engine, "name", "unknown"))
    if a.test:
        gemini = _make_gemini(cfg)
        if a.gemini and not gemini.enabled:
            log.warning("--gemini requested, but no GEMINI_API_KEY / gemini_api_key configured.")
        result = scan(engine, cfg, a.test, draw=True, release_when_done=True, gemini=gemini)
        print(json.dumps(result, indent=2))
    else:
        serve(make_engine, cfg)


if __name__ == "__main__":
    main()
