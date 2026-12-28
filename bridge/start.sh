#!/bin/sh
cd "$(dirname "$0")" || exit 1
python3 -m pip install -q -r requirements.txt || exit 1
[ -f config.json ] || python3 setup_camera.py
exec python3 camera_bridge.py
