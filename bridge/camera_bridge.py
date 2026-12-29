#!/usr/bin/env python3
"""Camera attendance. Runs on a computer inside the school, on the same network as the cameras.

The cameras are never opened to the internet, and face photos never leave this computer:
only the roll numbers it recognised are sent to the school server.

    python camera_bridge.py                      wait for teachers to ask
    python camera_bridge.py --test "Class 8 B"   check a camera now; saves test.jpg with the names drawn
"""
import argparse
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote, urlsplit, urlunsplit

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|fflags;nobuffer|flags;low_delay")

import cv2
import numpy as np
import requests
from requests.auth import HTTPBasicAuth, HTTPDigestAuth

import live

HERE = Path(__file__).resolve().parent
ZOO = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models"
MODELS = {
    "detect": "face_detection_yunet/face_detection_yunet_2023mar.onnx",
    "recognise": "face_recognition_sface/face_recognition_sface_2021dec.onnx",
}


def model(kind):
    path = HERE / "models" / Path(MODELS[kind]).name
    if not path.exists():
        print(f"Downloading {path.name} (first run only)...")
        path.parent.mkdir(exist_ok=True)
        with requests.get(f"{ZOO}/{MODELS[kind]}", stream=True, timeout=120) as r:
            r.raise_for_status()
            part = path.with_suffix(".part")
            with part.open("wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            part.replace(path)
    return str(path)


class Faces:
    def __init__(self, threshold=0.36, margin=0.04, min_face=32, detect_score=0.65):
        self.detector = cv2.FaceDetectorYN.create(model("detect"), "", (320, 320), detect_score, 0.3, 5000)
        self.recogniser = cv2.FaceRecognizerSF.create(model("recognise"), "")
        self.threshold, self.margin, self.min_face = threshold, margin, min_face

    def find(self, image):
        self.detector.setInputSize((image.shape[1], image.shape[0]))
        _, faces = self.detector.detect(image)
        return [] if faces is None else list(faces)

    def features(self, image, face):
        f = self.recogniser.feature(self.recogniser.alignCrop(image, face)).flatten()
        return f / np.linalg.norm(f)

    def enrol(self, folder):
        """folder/<roll>.jpg or folder/<roll>/*.jpg -> {roll: [features]}"""
        known = {}
        for path in sorted(folder.rglob("*")):
            if path.suffix.lower() not in (".jpg", ".jpeg", ".png"):
                continue
            roll = path.parent.name if path.parent != folder else path.stem
            # imdecode reads paths with any characters, also on Windows.
            image = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                print(f"  skipped {path.name}: not a picture")
                continue
            scale = 1000 / max(image.shape[:2])
            if scale < 1:
                image = cv2.resize(image, None, fx=scale, fy=scale)
            faces = self.find(image)
            if len(faces) != 1:
                print(f"  skipped {path.name}: needs exactly one face, found {len(faces)}")
                continue
            known.setdefault(roll, []).append(self.features(image, faces[0]))
            # The mirror image is a second sample: it helps when a student sits turned the other way.
            flipped = cv2.flip(image, 1)
            mirrored = self.find(flipped)
            if len(mirrored) == 1:
                known[roll].append(self.features(flipped, mirrored[0]))
        return known

    def recognise(self, image, known):
        """Returns ([(face, roll or None)], number of faces too small to read)."""
        faces = self.find(image)
        usable = [f for f in faces if min(f[2], f[3]) >= self.min_face]
        candidates = []
        for i, face in enumerate(usable):
            feature = self.features(image, face)
            scores = sorted(((max(float(feature @ k) for k in ks), roll) for roll, ks in known.items()), reverse=True)
            # Unsure between two students counts as not recognised.
            if scores and scores[0][0] >= self.threshold and (len(scores) == 1 or scores[0][0] - scores[1][0] >= self.margin):
                candidates.append((scores[0][0], i, scores[0][1]))
        names, taken = {}, set()
        for _, i, roll in sorted(candidates, reverse=True):  # one face per student
            if roll not in taken:
                names[i] = roll
                taken.add(roll)
        return [(f, names.get(i)) for i, f in enumerate(usable)], len(faces) - len(usable)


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


def frames(source, count, seconds):
    """Yields up to `count` pictures spread over `seconds`, from a snapshot URL, RTSP stream, video, picture or webcam."""
    gap = seconds / count
    if isinstance(source, str) and source.startswith(("http://", "https://")):
        first = snapshot(source)
        if first is not None:
            yield first
            for _ in range(count - 1):
                time.sleep(gap)
                yield snapshot(source)
            return
    video = cv2.VideoCapture(
        source,
        cv2.CAP_FFMPEG,
        [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 10000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 10000],
    )
    try:
        if not video.isOpened():
            raise RuntimeError("cannot open the camera")
        start, taken = time.time(), 0
        total = video.get(cv2.CAP_PROP_FRAME_COUNT)  # above 0 only for files
        step = max(1, int(total // count)) if total > 0 else 0
        index = 0
        while taken < count and time.time() - start < seconds + 20:
            # Keep reading a live stream so the picture we take is current, not buffered.
            if not video.grab():
                break
            due = index % step == 0 if step else time.time() - start >= taken * gap
            index += 1
            if due:
                ok, image = video.retrieve()
                if ok:
                    taken += 1
                    yield image
    finally:
        video.release()


enrolled = {}  # folder -> (what was in it, features), so unchanged photos are read once


def students(faces, folder):
    if not folder.is_dir():
        return {}
    stamp = sorted((str(p), p.stat().st_mtime_ns) for p in folder.rglob("*") if p.is_file())
    if enrolled.get(folder, (None,))[0] != stamp:
        enrolled[folder] = (stamp, faces.enrol(folder))
    return enrolled[folder][1]


def scan(faces, cfg, cls, draw=False):
    folder = HERE / cfg.get("faces", "faces") / cls
    known = students(faces, folder)
    if not known:
        raise RuntimeError(f"no student photos in {folder.name}")
    sources = cfg["cameras"][cls]
    sources = sources if isinstance(sources, list) else [sources]
    count, need = cfg.get("frames", 10), cfg.get("seen_in", 2)
    hits, most, small, broken = {}, 0, 0, []
    for n, source in enumerate(sources, 1):
        try:
            read = 0
            for image in frames(source, count, cfg.get("seconds", 6)):
                if image is None:
                    continue
                read += 1
                found, tiny = faces.recognise(image, known)
                most, small = max(most, len(found) + tiny), max(small, tiny)
                for face, roll in found:
                    if roll:
                        hits[roll] = hits.get(roll, 0) + 1
                if draw:
                    for face, roll in found:
                        x, y, w, h = (int(v) for v in face[:4])
                        cv2.rectangle(image, (x, y), (x + w, y + h), (0, 160, 0) if roll else (0, 0, 220), 2)
                        cv2.putText(image, roll or "?", (x, max(15, y - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 160, 0), 2)
                    cv2.imwrite(str(HERE / (f"test-{n}.jpg" if len(sources) > 1 else "test.jpg")), image)
            if not read:
                raise RuntimeError("no picture from the camera")
        except Exception as e:  # one dead camera must not hide the others
            # The message can carry the camera password, so only its type is printed for unknown errors.
            print(f"  camera {n}: {e if isinstance(e, RuntimeError) else type(e).__name__}")
            broken.append(n)
    if len(broken) == len(sources):
        raise RuntimeError("Camera not reachable. Check its power and address.")
    # A single glimpse can be a mistake, so a student must be seen in several pictures.
    rolls = sorted(r for r, n in hits.items() if n >= need)
    if small:
        print(f"  {small} faces too small to read: move the camera closer or use its higher resolution stream")
    return {"rolls": rolls, "faces": most}


def sync_cameras(api, headers, cfg, fallback):
    try:
        r = requests.get(f"{api}/camera/config", headers=headers, timeout=10)
        if r.status_code == 401:
            sys.exit('Wrong "key". It must match CAMERA_KEY on the server.')
        if r.ok:
            remote = r.json().get("cameras") or {}
            next_cams = remote if remote else fallback
            if next_cams != cfg["cameras"]:
                cfg["cameras"] = next_cams
                print(f"Synced cameras: {', '.join(next_cams) if next_cams else 'none yet'}")
    except requests.RequestException:
        pass


def serve(make_faces, cfg):
    api = cfg["api"].rstrip("/")
    headers = {"x-camera-key": cfg["key"]}
    fallback = dict(cfg.get("cameras", {}))
    cfg["cameras"] = dict(fallback)
    local = threading.local()  # the face models cannot be shared between threads
    running = {}
    last_sync = 0.0

    def read(cls, job):
        print(f"{time.strftime('%H:%M:%S')} reading {cls}")
        try:
            if not hasattr(local, "faces"):
                local.faces = make_faces()
            result = scan(local.faces, cfg, cls)
            print(f"  {cls}: recognised {len(result['rolls'])} of {result['faces']} faces")
        except Exception as e:
            result = {"error": str(e) if isinstance(e, RuntimeError) else "The camera program had a problem."}
            print(f"  {cls} failed: {result['error']}")
        try:
            requests.post(f"{api}/camera/jobs/{job}", json=result, headers=headers, timeout=15).raise_for_status()
        except requests.RequestException as e:
            print(f"  {cls}: could not send the result ({type(e).__name__})")

    address = live.start(cfg, snapshot)
    if address:
        print(f"Live view for phones on this Wi-Fi: {address}")
    sync_cameras(api, headers, cfg, fallback)
    last_sync = time.time()
    print(f"Watching for: {', '.join(cfg['cameras']) or 'no cameras yet (waiting for admin)'}")
    # Several teachers can ask at the same moment, so a few classes are read side by side.
    with ThreadPoolExecutor(max_workers=cfg.get("at_once", 4)) as pool:
        while True:
            if time.time() - last_sync >= 15:
                sync_cameras(api, headers, cfg, fallback)
                last_sync = time.time()
            for cls in list(cfg["cameras"]):
                busy = sum(not f.done() for f in running.values())
                if busy >= cfg.get("at_once", 4) or (cls in running and not running[cls].done()):
                    continue
                try:
                    sources = cfg["cameras"][cls]
                    r = requests.get(f"{api}/camera/jobs", params={"cls": cls, "live": address,
                                     "cameras": len(sources) if isinstance(sources, list) else 1},
                                     headers=headers, timeout=15)
                    if r.status_code == 401:
                        sys.exit('Wrong "key". It must match CAMERA_KEY on the server.')
                    r.raise_for_status()
                    job = r.json().get("id")
                    if job:
                        running[cls] = pool.submit(read, cls, job)
                except requests.RequestException as e:
                    print(f"Cannot reach the school server ({type(e).__name__}). Trying again.")
                    time.sleep(5)
            time.sleep(2)


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--config", default=HERE / "config.json", type=Path)
    args.add_argument("--test", metavar="CLASS")
    a = args.parse_args()
    cfg = json.loads(a.config.read_text(encoding="utf-8"))
    def make_faces():
        return Faces(cfg.get("threshold", 0.36), min_face=cfg.get("min_face", 32), detect_score=cfg.get("detect_score", 0.65))

    faces = make_faces()  # downloads the models before the first request
    if a.test:
        print(scan(faces, cfg, a.test, draw=True))
    else:
        serve(make_faces, cfg)


if __name__ == "__main__":
    main()
