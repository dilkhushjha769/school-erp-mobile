@echo off
cd /d "%~dp0"
python -m pip install -q -r requirements.txt || goto end
if not exist config.json python setup_camera.py
python camera_bridge.py
:end
pause
