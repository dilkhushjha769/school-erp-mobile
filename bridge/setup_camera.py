#!/usr/bin/env python3
"""Answers a few questions, finds the cameras, tests one and writes config.json. Run again to add a class."""
import json
import socket
from concurrent.futures import ThreadPoolExecutor
from getpass import getpass
from pathlib import Path
from urllib.parse import quote

import cv2

from camera_bridge import HERE, frames  # also sets the camera connection options
from live import my_address


def find_cameras():
    """Devices on this network that answer on the camera video port (554)."""
    address = my_address(0)
    if not address:
        return []
    base = address.split("//")[1].split(":")[0].rsplit(".", 1)[0]

    def answers(n):
        with socket.socket() as s:
            s.settimeout(0.5)
            return f"{base}.{n}" if s.connect_ex((f"{base}.{n}", 554)) == 0 else None

    with ThreadPoolExecutor(64) as pool:
        return [ip for ip in pool.map(answers, range(1, 255)) if ip]


def ask(question, default=""):
    answer = input(f"{question}{f' [{default}]' if default else ''}: ").strip()
    return answer or default


def main():
    path = HERE / "config.json"
    cfg = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"cameras": {}}
    cfg["api"] = ask("School server address (https://...)", cfg.get("api", ""))
    cfg["key"] = ask("Camera key (same as CAMERA_KEY on the server)", cfg.get("key", ""))

    print("\nLooking for cameras on this Wi-Fi / network...")
    found = find_cameras()
    for i, ip in enumerate(found, 1):
        print(f"  {i}. {ip}")
    if not found:
        print("  None found. Is the camera on, and on the same router as this computer?")
    pick = ask("Camera number from the list, or type its IP address")
    ip = found[int(pick) - 1] if pick.isdigit() and 0 < int(pick) <= len(found) else pick
    user = ask("Camera user name", "admin")
    password = getpass("Camera password (stays hidden while you type): ")
    channel = ask("Channel (1 for a camera; on a recorder, the camera's number)", "1")
    url = f"rtsp://{quote(user, safe='')}:{quote(password, safe='')}@{ip}:554/cam/realmonitor?channel={channel}&subtype=0"

    print("Testing the camera...")
    try:
        picture = next(frames(url, 1, 1))
        cv2.imwrite(str(HERE / "test.jpg"), picture)
        print(f"  Works ({picture.shape[1]} x {picture.shape[0]}). Open test.jpg to check it is the right room.")
    except (StopIteration, RuntimeError):
        print("  No picture. Check the IP, password and that RTSP is on in the camera settings.")
        if ask("Save anyway? (y/n)", "n") != "y":
            return

    cls = ask("\nWhich class is this camera in? Type it exactly as in the app, like Class 8 B")
    if not cls or any(c in cls for c in '/\\:*?"<>|'):
        print("That class name cannot be used. Nothing saved.")
        return
    cfg["cameras"][cls] = url
    path.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    photos = HERE / cfg.get("faces", "faces") / cls
    photos.mkdir(parents=True, exist_ok=True)
    print(f"\nSaved. Now put student photos named by roll number (14.jpg) in:\n  {photos}")


if __name__ == "__main__":
    main()
