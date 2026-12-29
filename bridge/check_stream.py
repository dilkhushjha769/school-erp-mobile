#!/usr/bin/env python3
"""Finds out why the video stalls. Stop the bridge first, then run:  python check_stream.py

Reads each camera for 20 seconds in each way and prints how smooth it was. Passwords are not printed.
"""
import json
import os
import time

import cv2

from camera_bridge import HERE

SECONDS = 20


def measure(url, transport):
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = f"rtsp_transport;{transport}"  # read at each open
    started = time.time()
    video = cv2.VideoCapture(url, cv2.CAP_FFMPEG,
                             [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 10000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 10000])
    try:
        if not video.isOpened():
            return "cannot open"
        opened = last = time.time()
        count, longest = 0, 0.0
        while time.time() - opened < SECONDS and video.grab():
            longest = max(longest, time.time() - last)
            last = time.time()
            count += 1
        longest = max(longest, time.time() - last)
        ran = time.time() - opened
        ended = "" if ran >= SECONDS else f", STOPPED after {ran:.0f}s"
        size = f"{int(video.get(cv2.CAP_PROP_FRAME_WIDTH))}x{int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))}"
        return (f"{size}, opened in {opened - started:.1f}s, {count / ran:.0f} pictures a second, "
                f"longest gap {longest:.1f}s{ended}")
    finally:
        video.release()


def main():
    cameras = json.loads((HERE / "config.json").read_text(encoding="utf-8"))["cameras"]
    for cls, sources in cameras.items():
        for n, source in enumerate(sources if isinstance(sources, list) else [sources], 1):
            small = source.replace("subtype=0", "subtype=1").replace("/live/channel0", "/live/channel1")
            for name, url in (("main", source), ("small", small)):
                for transport in ("tcp", "udp"):
                    print(f"{cls} camera {n}, {name} stream, {transport}: {measure(url, transport)}", flush=True)
                    time.sleep(3)  # let the camera close the last connection


if __name__ == "__main__":
    main()
