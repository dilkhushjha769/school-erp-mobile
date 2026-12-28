# Camera attendance

At the time set for a class (Monday to Saturday), or when the teacher presses **Camera**, this program takes
pictures from that class's camera for a few seconds, recognises faces, and the app shows who was seen. **At a fixed time, students seen are saved as
present; the others wait until the teacher checks them.**

    camera  --(school network)-->  this computer  --(internet)-->  school server  -->  teacher's phone

## Set up (once)
1. Any always-on computer on the same network as the cameras, with Python 3.10+.
2. `pip install -r requirements.txt`
3. Copy `config.example.json` to `config.json`. Fill in the server address, the key and one line per class.
4. Student photos, one folder per class, named by roll number:

       faces/Class 8 B/14.jpg
       faces/Class 8 B/8/front.jpg      (several photos per student work better)
       faces/Class 8 B/8/side.jpg

   Clear face, good light, one person per photo. Update them each year.
5. `python camera_bridge.py --test "Class 8 B"`, then open `test.jpg`: green box = recognised, red = not.
6. `python camera_bridge.py` and leave it running (add it to the computer's startup).

## Fixed time
In the app: class → **Camera** → pick a time. This program must be running then. If nobody is recognised it
tries again every 3 minutes for 30 minutes.

## CP Plus 4 MP and 6 MP
Use the **main stream** (`subtype=0`); the sub stream is too small to recognise faces:

    rtsp://USER:PASS@CAMERA-IP:554/cam/realmonitor?channel=1&subtype=0

On a recorder (NVR/DVR), use the recorder's address and change `channel`. Turn RTSP on in its settings.
These pictures are large, so use a recent computer (4+ cores, 8 GB). Set `"at_once"` in `config.json`
to how many classes it reads side by side (default 4).

## Camera addresses
The camera must give an **RTSP stream** or an **HTTP snapshot picture**. Check the camera or recorder manual.

| Make | Typical address |
|---|---|
| Hikvision | `rtsp://USER:PASS@IP:554/Streaming/Channels/101` |
| Dahua, CP Plus | `rtsp://USER:PASS@IP:554/cam/realmonitor?channel=1&subtype=0` |
| Analog cameras | use the recorder (DVR) address and change the channel number |

A password with `@ : / # ?` must be percent-encoded (`@` is `%40`).
Cameras that only work inside the maker's own phone app cannot be used.

## For good results
- Camera at the front of the room, facing the students, just above head height.
- Use the main (high resolution) stream. A face should be at least 60 pixels wide for reliable reading.
- A large room may need two cameras: give a list of addresses.
- No system sees a face that is turned away or hidden. Those students show as **Not seen**.

## Privacy
Get written permission from parents before using children's faces, and keep this computer locked.
Photos stay in `faces/`. Only roll numbers are sent to the server.
