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
from collections import Counter
from pathlib import Path

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")

import cv2
import numpy as np
import requests

HERE = Path(__file__).resolve().parent
MODEL_URL = "https://huggingface.co/Kalray/yolov8/resolve/main/yolov8s.onnx"
MODEL_PATH = HERE / "models" / "yolov8s.onnx"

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


def ensure_model():
    if not MODEL_PATH.exists():
        print(f"Downloading {MODEL_PATH.name} (first run only)...")
        MODEL_PATH.parent.mkdir(exist_ok=True)
        with requests.get(MODEL_URL, stream=True, timeout=120) as r:
            r.raise_for_status()
            part = MODEL_PATH.with_suffix(".part")
            with part.open("wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
            part.replace(MODEL_PATH)
    return str(MODEL_PATH)


def detect(image, net, conf_thresh=0.22, iou_thresh=0.45):
    h, w = image.shape[:2]
    # Mildly sharpen low-resolution frames so object edges are clearer
    if w < 900:
        blur = cv2.GaussianBlur(image, (0, 0), 1.2)
        image = cv2.addWeighted(image, 1.35, blur, -0.35, 0)
    size = 640
    scale = min(size / w, size / h)
    nw, nh = int(w * scale), int(h * scale)
    resized = cv2.resize(image, (nw, nh))
    canvas = np.full((size, size, 3), 114, dtype=np.uint8)
    canvas[:nh, :nw] = resized

    blob = cv2.dnn.blobFromImage(canvas, 1 / 255.0, (size, size), swapRB=True, crop=False)
    net.setInput(blob)
    preds = net.forward()[0]  # shape: (84, 8400)
    preds = preds.T  # shape: (8400, 84)

    boxes, scores, class_ids = [], [], []
    for row in preds:
        cls_scores = row[4:]
        cid = int(np.argmax(cls_scores))
        conf = float(cls_scores[cid])
        if conf >= conf_thresh:
            cx, cy, bw, bh = row[:4]
            x = int((cx - bw / 2) / scale)
            y = int((cy - bh / 2) / scale)
            boxes.append([x, y, int(bw / scale), int(bh / scale)])
            scores.append(conf)
            class_ids.append(cid)

    indices = cv2.dnn.NMSBoxes(boxes, scores, conf_thresh, iou_thresh)
    results = []
    if len(indices) > 0:
        for i in indices.flatten():
            results.append((COCO_CLASSES[class_ids[i]], scores[i], boxes[i]))
    return results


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
    p.add_argument("--conf", type=float, default=0.22, help="Confidence threshold (default 0.22)")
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

    net = cv2.dnn.readNetFromONNX(ensure_model())
    detections = detect(img, net, conf_thresh=args.conf)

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
