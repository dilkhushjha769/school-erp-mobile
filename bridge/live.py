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
import requests

viewers = threading.Semaphore(4)  # each one costs CPU that attendance also needs
_yolo_lock = threading.Lock()
_yolo_net = None


def _get_yolo():
    global _yolo_net
    if _yolo_net is None:
        with _yolo_lock:
            if _yolo_net is None:
                from detect_objects import ensure_model
                _yolo_net = cv2.dnn.readNetFromONNX(ensure_model())
    return _yolo_net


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


def pictures(source, until, snapshot):
    """About 10 pictures a second, always the newest, with auto-reconnect."""
    if isinstance(source, str) and source.startswith(("http://", "https://")) and snapshot(source) is not None:
        while time.time() < until:
            yield snapshot(source)
            time.sleep(0.3)
        return
    # The camera's small stream is plenty for watching and much lighter.
    small = source.replace("subtype=0", "subtype=1").replace("/live/channel0", "/live/channel1") if isinstance(source, str) else source
    while time.time() < until:
        video = _open_capture(small)
        try:
            if not video.isOpened() and small != source:
                video.release()
                video = _open_capture(source)
            if not video.isOpened():
                time.sleep(1.0)
                continue
            video.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            shown = 0
            while time.time() < until and video.grab():
                if time.time() - shown >= 0.10:
                    ok, image = video.retrieve()
                    if ok:
                        shown = time.time()
                        yield image
        finally:
            video.release()
        if time.time() < until:
            time.sleep(0.5)


def start(cfg, snapshot):
    port = cfg.get("live_port", 8090)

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
                cached_boxes = []
                frame_idx = 0
                for image in pictures(source, int(expires), snapshot):
                    if image is None:
                        break
                    if image.shape[1] > 960:
                        image = cv2.resize(image, (960, image.shape[0] * 960 // image.shape[1]))
                    if detect_on:
                        if frame_idx % 3 == 0:
                            from detect_objects import detect as run_detect
                            cached_boxes = run_detect(image, _get_yolo(), conf_thresh=0.22)
                        frame_idx += 1
                        chairs = sum(1 for lbl, _, _ in cached_boxes if lbl == "chair")
                        for lbl, conf, (x, y, w, h) in cached_boxes:
                            color = (0, 200, 0) if lbl == "chair" else (255, 140, 0)
                            cv2.rectangle(image, (x, y), (x + w, y + h), color, 2)
                            cv2.putText(image, f"{lbl} {conf:.2f}", (x, max(18, y - 6)),
                                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, color, 2)
                        cv2.rectangle(image, (8, 8), (270, 38), (0, 0, 0), -1)
                        cv2.putText(image, f"Objects: {len(cached_boxes)}  Chairs: {chairs}", (14, 29),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)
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
