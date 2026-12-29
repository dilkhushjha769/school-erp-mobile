"""Live view over the school Wi-Fi. Video goes straight from this computer to the teacher's phone, never to the internet.

A phone can watch only with a ticket the school server signs for the teacher in charge of that class.
"""
import base64
import hashlib
import hmac
import os
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

import cv2
import numpy as np
import requests

viewers = threading.Semaphore(4)  # each one costs CPU that attendance also needs


def my_address(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # sends nothing; only picks the network card
        return f"http://{s.getsockname()[0]}:{port}"
    except OSError:
        return ""
    finally:
        s.close()


def allowed(key, cls, expires, ticket):
    if not expires.isascii() or not expires.isdigit() or int(expires) < time.time():
        return False
    good = hmac.new(key.encode(), f"{cls}\n{expires}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(good.encode(), ticket.encode())


def _open_capture(source):
    return cv2.VideoCapture(
        source,
        cv2.CAP_FFMPEG,
        [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 10000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 10000],
    )


def _wsse_header(user, pwd):
    nonce = os.urandom(16)
    created = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    digest = base64.b64encode(hashlib.sha1(nonce + created.encode() + pwd.encode()).digest()).decode()
    nonce_b64 = base64.b64encode(nonce).decode()
    return (
        '<s:Header><Security s:mustUnderstand="1" '
        'xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">'
        f'<UsernameToken><Username>{user}</Username>'
        '<Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">'
        f'{digest}</Password>'
        '<Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">'
        f'{nonce_b64}</Nonce>'
        '<Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">'
        f'{created}</Created></UsernameToken></Security></s:Header>'
    )


def _ptz_move(source, direction):
    parts = urlsplit(source)
    host = parts.hostname
    if not host:
        return False
    user = unquote(parts.username or "admin")
    pwd = unquote(parts.password or "")
    ptz_url = f"http://{host}:8000/onvif/ptz_service"
    media_url = f"http://{host}:8000/onvif/media_service"

    # Get first profile token
    prof_req = (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">'
        f'{_wsse_header(user, pwd)}'
        '<s:Body><GetProfiles xmlns="http://www.onvif.org/ver10/media/wsdl"/></s:Body></s:Envelope>'
    )
    r = requests.post(media_url, data=prof_req, headers={"Content-Type": "application/soap+xml; charset=utf-8"}, timeout=4)
    if not r.ok or 'token="' not in r.text:
        return False
    token = r.text.split('token="', 1)[1].split('"', 1)[0]

    vectors = {
        "left": (-0.5, 0.0, 0.0),
        "right": (0.5, 0.0, 0.0),
        "up": (0.0, 0.5, 0.0),
        "down": (0.0, -0.5, 0.0),
        "zoom_in": (0.0, 0.0, 0.5),
        "zoom_out": (0.0, 0.0, -0.5),
    }
    if direction not in vectors:
        return False
    px, py, pz = vectors[direction]
    pan_tilt = f'<PanTilt x="{px}" y="{py}" xmlns="http://www.onvif.org/ver10/schema"/>' if (px or py) else ""
    zoom = f'<Zoom x="{pz}" xmlns="http://www.onvif.org/ver10/schema"/>' if pz else ""

    move_req = (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">'
        f'{_wsse_header(user, pwd)}'
        '<s:Body><ContinuousMove xmlns="http://www.onvif.org/ver20/ptz/wsdl">'
        f'<ProfileToken>{token}</ProfileToken>'
        f'<Velocity>{pan_tilt}{zoom}</Velocity>'
        '</ContinuousMove></s:Body></s:Envelope>'
    )
    requests.post(ptz_url, data=move_req, headers={"Content-Type": "application/soap+xml; charset=utf-8"}, timeout=4)
    time.sleep(0.35)
    stop_req = (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">'
        f'{_wsse_header(user, pwd)}'
        '<s:Body><Stop xmlns="http://www.onvif.org/ver20/ptz/wsdl">'
        f'<ProfileToken>{token}</ProfileToken><PanTilt>true</PanTilt><Zoom>true</Zoom>'
        '</Stop></s:Body></s:Envelope>'
    )
    requests.post(ptz_url, data=stop_req, headers={"Content-Type": "application/soap+xml; charset=utf-8"}, timeout=4)
    return True


class Camera:
    """The one connection to a camera, shared by everyone watching it. Many cameras refuse a second one.

    A thread of its own keeps reading, so only the newest picture is ever kept and delay cannot
    build up. Object detection runs on another thread, so it never holds the video back.
    It reads the small, light stream, and changes to the sharp main one while objects are being detected.
    """
    IDLE = 30  # stays connected this long after the last viewer, so opening again is instant

    def __init__(self, source, snapshot, registry, key):
        self.source, self.snapshot = source, snapshot
        self.registry, self.key = registry, key
        self.new = threading.Condition()
        self.image, self.number, self.at = None, 0, 0.0
        self.used = time.time()
        self.boxes, self.detect_until, self.detecting = [], 0.0, False
        threading.Thread(target=self._read, daemon=True).start()

    def _publish(self, image):
        with self.new:
            self.image, self.number, self.at = image, self.number + 1, time.time()
            self.new.notify_all()

    def _finished(self, idle):
        with _cameras_lock:
            if time.time() - self.used < idle:
                return False
            self.registry.pop(self.key, None)
            return True

    def _read(self):
        source = self.source
        still = isinstance(source, str) and source.startswith(("http://", "https://"))
        small = source
        if isinstance(source, str):
            small = source.replace("subtype=0", "subtype=1").replace("/live/channel0", "/live/channel1")
        no_small, failures = small == source, 0
        # A camera that is not answering is left alone as soon as nobody is waiting for it.
        while not self._finished(5 if failures else self.IDLE):
            video, got = None, False
            try:
                if still:
                    image = self.snapshot(source)
                    if image is not None:
                        self._publish(image)
                        time.sleep(0.2)
                        continue
                    still = False  # it is a video stream after all
                sharp = no_small or time.time() < self.detect_until
                video = _open_capture(source if sharp else small)
                if not video.isOpened() and not sharp:
                    video.release()
                    video = _open_capture(source)
                    no_small = video.isOpened()  # true only if the main stream works and the small one does not
                shown = 0.0
                while video.isOpened() and time.time() - self.used < self.IDLE and video.grab():
                    got = True
                    if not no_small and sharp != (time.time() < self.detect_until):
                        break  # change stream: the old connection is closed first
                    # Read every picture to stay current, but decode only about 12 a second.
                    if time.time() - shown >= 0.08:
                        ok, image = video.retrieve()
                        if ok:
                            shown = time.time()
                            self._publish(image)
            except Exception as e:  # the message can carry the camera password
                print(f"  live view camera: {type(e).__name__}")
            finally:
                if video is not None:
                    video.release()
            failures = 0 if got else failures + 1
            if failures:
                print("  live view: cannot open the camera, trying again")
            time.sleep(min(2 * failures, 10) if failures else 0.5)

    def next(self, after, wait):
        """(number, picture) newer than `after`, or (after, None) if none arrives in time."""
        self.used = time.time()
        with self.new:
            if not self.new.wait_for(lambda: self.number > after, wait):
                return after, None
            return self.number, self.image

    def objects(self):
        """The latest detected objects. Asking keeps the detector running."""
        with _cameras_lock:
            self.detect_until = time.time() + 5
            if not self.detecting:
                self.detecting = True
                threading.Thread(target=self._detect, daemon=True).start()
        return self.boxes

    def _detect(self):
        done = 0
        try:
            while time.time() < self.detect_until:
                done, image = self.next_for_detector(done)
                if image is not None:
                    started = time.time()
                    self.boxes = self.detect(image)
                    # Rest as long as the work took (at most 2 seconds), so the video keeps the processor.
                    time.sleep(min(time.time() - started, 2.0))
        except Exception as e:
            print(f"  object detection: {type(e).__name__}: {e}")
            time.sleep(5)
        finally:
            with _cameras_lock:
                self.detecting, self.boxes = False, []

    def next_for_detector(self, after):
        with self.new:  # does not count as someone watching
            if not self.new.wait_for(lambda: self.number > after, 1.0):
                return after, None
            return self.number, self.image


_cameras = {}
_cameras_lock = threading.Lock()


def camera(source, snapshot):
    key = str(source)
    with _cameras_lock:
        found = _cameras.get(key)
        if found is None:
            found = _cameras[key] = Camera(source, snapshot, _cameras, key)
        found.used = time.time()
        return found


def _notice(text):
    image = np.zeros((360, 640, 3), np.uint8)
    cv2.putText(image, text, (40, 188), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    return image


def draw(image, boxes, scale):
    for label, conf, box in boxes:
        x, y, w, h = (int(v * scale) for v in box)
        color = (0, 200, 0) if label == "person" else (255, 140, 0)
        cv2.rectangle(image, (x, y), (x + w, y + h), color, 2)
        cv2.putText(image, f"{label} {conf:.0%}", (x, max(18, y - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
    people = sum(label == "person" for label, _, _ in boxes)
    chairs = sum(label == "chair" for label, _, _ in boxes)
    cv2.rectangle(image, (8, 8), (270, 38), (0, 0, 0), -1)
    cv2.putText(image, f"People: {people}  Chairs: {chairs}", (14, 29), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)


def pictures(cam, until, detect_on):
    """The newest picture each time, ready to send. Says so on screen when the camera goes quiet."""
    number, started = 0, time.time()
    while time.time() < until:
        number, image = cam.next(number, 3.0)
        if image is None:
            yield _notice("Reconnecting to camera..." if number else "Connecting to camera...")
            continue
        scale = min(1.0, 960 / image.shape[1])
        image = cv2.resize(image, None, fx=scale, fy=scale) if scale < 1 else image.copy()
        if detect_on:
            cam.objects()  # asked first, so the camera changes to its sharp stream
            boxes = cam.objects()
            draw(image, boxes, scale)
        yield image


def start(cfg, snapshot):
    port = cfg.get("live_port", 8090)
    cv2.setNumThreads(max(1, (os.cpu_count() or 2) // 2))  # detection must not take every core from the video
    loaded = {}
    model_lock = threading.Lock()  # one model, used by one camera at a time

    def find_objects(image):
        from detect_objects import detect, load
        with model_lock:
            if "net" not in loaded:
                loaded["net"] = load(cfg.get("detect_model", "yolov8m"))
            return detect(image, loaded["net"], cfg.get("detect_conf", 0.35), tiles=cfg.get("detect_tiles", False),
                          keep=cfg.get("detect_objects"))

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):  # the address holds the ticket, so it is not logged
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            cls, expires = q.get("cls", ""), q.get("exp", "")
            if url.path not in ("/live", "/ptz") or cls not in cfg["cameras"] or not allowed(cfg["key"], cls, expires, q.get("t", "")):
                return self.send_error(403)
            sources = cfg["cameras"][cls]
            sources = sources if isinstance(sources, list) else [sources]
            n = q.get("cam", "0")
            source = sources[int(n)] if n.isascii() and n.isdigit() and int(n) < len(sources) else sources[0]

            if url.path == "/ptz":
                direction = q.get("dir", "")
                ok = False
                try:
                    ok = _ptz_move(source, direction)
                except Exception as e:
                    print(f"  ptz: {type(e).__name__}")
                self.send_response(200 if ok else 400)
                self.send_header("content-type", "application/json")
                self.send_header("access-control-allow-origin", "*")
                self.end_headers()
                self.wfile.write(b'{"ok":true}' if ok else b'{"ok":false}')
                return

            detect_on = q.get("detect") == "1"
            if not viewers.acquire(blocking=False):
                return self.send_error(503)
            try:
                self.send_response(200)
                self.send_header("content-type", "multipart/x-mixed-replace; boundary=f")
                self.send_header("cache-control", "no-store")
                self.send_header("access-control-allow-origin", "*")
                self.end_headers()
                cam = camera(source, snapshot)
                cam.detect = find_objects
                for image in pictures(cam, int(expires), detect_on):
                    jpg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 70])[1].tobytes()
                    self.wfile.write(b"--f\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n%s\r\n" % (len(jpg), jpg))
            except (ConnectionError, TimeoutError):
                pass  # the teacher closed the screen
            except Exception as e:  # the message can carry the camera password
                print(f"  live view: {type(e).__name__}")
            finally:
                viewers.release()

        timeout = 20

    try:
        server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    except OSError:
        print(f"Live view is off: port {port} is already used.")
        return ""
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return cfg.get("live_address") or my_address(port)
