#!/usr/bin/env python3
"""Test object detection on a camera stream or image.

Draws bounding boxes around all detected objects (including chairs) and prints
the per-object counts and total count. Saves `objects_test.jpg` in `bridge/`.

Usage:
    python detect_objects.py                  # uses first camera in config.json
    python detect_objects.py --image test.jpg # test on a local image
    python detect_objects.py --class "Class 8 B"
"""
import argparse
import json
import os
import time
from collections import Counter
from pathlib import Path

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|fflags;nobuffer|flags;low_delay")

import cv2
import numpy as np
import requests

HERE = Path(__file__).resolve().parent
MODEL_URL = "https://huggingface.co/Kalray/yolov8/resolve/main/{}.onnx"
MODELS = ("yolov8n", "yolov8s", "yolov8m", "yolov8l")  # faster ... more accurate
# Things found in a school. Without this limit the model also reports giraffes and pizzas.
CLASSROOM = ("person", "chair", "bench", "dining table", "backpack", "handbag", "bottle", "book", "laptop",
             "cell phone", "tv", "clock", "potted plant")

COCO_CLASSES = [
    "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat",
    "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat",
    "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack",
    "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball",
    "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket",
    "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
    "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake",
    "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop",
    "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink",
    "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush",
]


def ensure_model(name="yolov8m"):
    if name not in MODELS:
        raise RuntimeError(f"detect_model must be one of: {', '.join(MODELS)}")
    path = HERE / "models" / f"{name}.onnx"
    if not path.exists():
        print(f"Downloading {path.name} (first run only)...")
        path.parent.mkdir(exist_ok=True)
        with requests.get(MODEL_URL.format(name), stream=True, timeout=120) as r:
            r.raise_for_status()
            part = path.with_suffix(".part")
            with part.open("wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            part.replace(path)
    return str(path)


def load(name="yolov8m"):
    return cv2.dnn.readNetFromONNX(ensure_model(name))


def regions(w, h, tiles):
    """The whole picture, plus four overlapping quarters so that far away people are seen larger."""
    whole = [(0, 0, w, h)]
    if not tiles or w < 960:
        return whole
    tw, th = int(w * 0.6), int(h * 0.6)
    return whole + [(x, y, tw, th) for x in (0, w - tw) for y in (0, h - th)]


def detect(image, net, conf_thresh=0.35, iou_thresh=0.5, tiles=True, keep=None):
    """[(name, confidence, [x, y, width, height])]"""
    keep = set(keep or CLASSROOM)
    full_h, full_w = image.shape[:2]
    size = 640
    boxes, scores, class_ids = [], [], []
    for left, top, w, h in regions(full_w, full_h, tiles):
        scale = min(size / w, size / h)
        resized = cv2.resize(image[top:top + h, left:left + w], (int(w * scale), int(h * scale)))
        canvas = np.full((size, size, 3), 114, dtype=np.uint8)
        canvas[:resized.shape[0], :resized.shape[1]] = resized
        net.setInput(cv2.dnn.blobFromImage(canvas, 1 / 255.0, (size, size), swapRB=True, crop=False))
        preds = net.forward()[0].T  # (8400, 84)
        ids = preds[:, 4:].argmax(axis=1)
        confs = preds[np.arange(len(preds)), 4 + ids]
        for row, cid, conf in zip(preds[confs >= conf_thresh], ids[confs >= conf_thresh], confs[confs >= conf_thresh]):
            if COCO_CLASSES[cid] not in keep:
                continue
            cx, cy, bw, bh = row[:4] / scale
            x1, y1, x2, y2 = cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2
            # A box cut off by the edge of a quarter is half an object; another view has all of it.
            if ((left and x1 < 4) or (top and y1 < 4)
                    or (left + w < full_w and x2 > w - 4) or (top + h < full_h and y2 > h - 4)):
                continue
            boxes.append([int(x1 + left), int(y1 + top), int(x2 - x1), int(y2 - y1)])
            scores.append(float(conf))
            class_ids.append(int(cid))

    if not boxes:
        return []
    # Duplicates are removed per kind, so a person does not hide the chair behind them.
    indices = cv2.dnn.NMSBoxesBatched(boxes, scores, class_ids, conf_thresh, iou_thresh)
    return [(COCO_CLASSES[class_ids[i]], scores[i], boxes[i]) for i in np.array(indices).flatten()]


def grab_frame(rtsp_url):
    cap = cv2.VideoCapture(
        rtsp_url,
        cv2.CAP_FFMPEG,
        [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 10000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 10000],
    )
    try:
        if not cap.isOpened():
            raise RuntimeError("Cannot open camera stream")
        for _ in range(5):
            cap.grab()
        ok, frame = cap.retrieve()
        if not ok:
            raise RuntimeError("No frame received from camera")
        return frame
    finally:
        cap.release()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--image", help="Path to a local image instead of live camera")
    p.add_argument("--class", dest="cls", help="Class name in config.json")
    p.add_argument("--conf", type=float, default=0.35, help="Confidence threshold (default 0.35)")
    p.add_argument("--model", default="yolov8m", choices=MODELS)
    args = p.parse_args()

    if args.image:
        img = cv2.imread(args.image)
        if img is None:
            raise SystemExit(f"Could not read image: {args.image}")
    else:
        cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
        cams = cfg.get("cameras", {})
        if not cams:
            raise SystemExit("No cameras in config.json")
        cls = args.cls or next(iter(cams))
        src = cams[cls][0] if isinstance(cams[cls], list) else cams[cls]
        print(f"Capturing frame from {cls}...")
        img = grab_frame(src)

    net = load(args.model)
    started = time.time()
    detections = detect(img, net, conf_thresh=args.conf)
    print(f"Detection took {time.time() - started:.1f} seconds")

    counts = Counter(label for label, _, _ in detections)
    for label, conf, (x, y, w, h) in detections:
        color = (0, 200, 0) if label == "chair" else (255, 140, 0)
        cv2.rectangle(img, (x, y), (x + w, y + h), color, 2)
        cv2.putText(img, f"{label} {conf:.2f}", (x, max(20, y - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.65, color, 2)

    out = HERE / "objects_test.jpg"
    cv2.imwrite(str(out), img)

    print(f"\nTotal objects detected: {len(detections)}")
    print(f"Total chairs detected:  {counts['chair']}")
    if counts:
        print("Breakdown:")
        for label, n in counts.most_common():
            print(f"  {label}: {n}")
    print(f"\nSaved annotated image to: {out}")


if __name__ == "__main__":
    main()
