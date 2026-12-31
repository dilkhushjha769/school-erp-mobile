# Camera attendance setup (Wi-Fi)

Think of this computer as a **peon who sits inside the school**: when asked, he looks at the class camera,
notes the roll numbers present, and tells the app. The camera itself is never opened to the internet.

    Class camera ──┐
                   ├── School Wi-Fi router ── internet ── school server
    This computer ─┤
    Teacher phone ─┘   (live view works only on this Wi-Fi)

## 1. Connect (all on the SAME router)
- Camera: by LAN cable to the router/switch, or join it to the school Wi-Fi from its settings.
- Computer: school Wi-Fi or cable. Keep it on, with sleep turned off.
- Teacher phone: school Wi-Fi (needed only for live view). A "guest" Wi-Fi will not work.

## 2. Turn on RTSP in the camera (CP Plus)
Open the camera's IP address in a browser, sign in, and check that RTSP is enabled (port 554).

## 3. Start
Install Python from python.org (tick **Add to PATH**), then:
- Windows: double-click **start.bat**
- Linux / Mac: `./start.sh`

It asks for the server address, camera key, camera password and class name, finds the cameras itself and tests one.
If Windows asks about the firewall, press **Allow** (on private networks).
Run `python setup_camera.py` again to add another class.

## 4. Student photos

**With `GEMINI_API_KEY` on the school server (recommended):** nothing to do on this computer. The server matches
each class picture with the students' profile photos. A student without one is listed in the app, and the
teacher can add it there. The class picture and the profile photos are sent to Google, so use a paid Gemini
key (free-tier data may be used by Google) and get parents' written permission first.

**Without it**, faces are matched on this computer:

One clear photo per student, named by roll number, in `faces/Class 8 B/` (`14.jpg`).
Several photos: make a folder `faces/Class 8 B/14/`.

## 5. Check
`python camera_bridge.py --test "Class 8 B"` and open `test.jpg`: green box = recognised, red = not.
In the app: class → Camera → **See live camera**.

## Problems
| What happens | Try |
|---|---|
| No camera found | Same router? Camera powered? RTSP on? |
| "No picture" | Wrong password or channel |
| Video keeps stopping or reconnecting | Stop the bridge, run `python check_stream.py`; camera or computer by cable instead of Wi-Fi |
| Live view blank on phone | Phone on school Wi-Fi, firewall allowed, router "AP/client isolation" off |
| Many students "Not seen" | Camera in front, facing faces; use more light or a second camera |

## Faster live view, better detection
In the camera's settings page:
- **Sub stream**: H.264 (not H.265), about 704x576, 15 frames a second.
- **I-frame interval**: the same number as the frame rate. A long interval delays the first picture.

Optional lines in `config.json`:

| Setting | Default | Meaning |
|---|---|---|
| `detect_model` | `yolov8m` | `yolov8s` if the computer is slow, `yolov8l` if it is strong |
| `detect_tiles` | `false` | `true` also looks at quarters of the picture to find far away people, but is about 5 times slower |
| `detect_conf` | `0.35` | Higher gives fewer wrong boxes, lower misses fewer |

For attendance, two or three photos per student taken by the class camera itself help most.
Restart the bridge after updating it.

## Good to know
- Get parents' written permission before using children's faces. Photos stay in `faces/` on this computer.
- The live view uses plain `http` inside the school, so keep the school Wi-Fi password private.
- Two cameras in one room: in `config.json`, give that class a list of two addresses.
- Other brands: put the camera's RTSP or snapshot address in `config.json` yourself.
