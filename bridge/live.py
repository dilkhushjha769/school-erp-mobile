"""Live view over the school Wi-Fi. Video goes straight from this computer to the teacher's phone, never to the internet.

A phone can watch only with a ticket the school server signs for the teacher in charge of that class.
"""
import hashlib
import hmac
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import cv2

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


def pictures(source, until, snapshot):
    """About 6 pictures a second, always the newest."""
    if isinstance(source, str) and source.startswith(("http://", "https://")) and snapshot(source) is not None:
        while time.time() < until:
            yield snapshot(source)
            time.sleep(0.3)
        return
    # The camera's small stream is plenty for watching and much lighter.
    small = source.replace("subtype=0", "subtype=1") if isinstance(source, str) else source
    video = cv2.VideoCapture(small)
    try:
        if not video.isOpened() and small != source:
            video = cv2.VideoCapture(source)
        shown = 0
        while time.time() < until and video.grab():
            if time.time() - shown >= 0.16:
                ok, image = video.retrieve()
                if ok:
                    shown = time.time()
                    yield image
    finally:
        video.release()


def start(cfg, snapshot):
    port = cfg.get("live_port", 8090)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):  # the address holds the ticket, so it is not logged
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            cls, expires = q.get("cls", ""), q.get("exp", "")
            if url.path != "/live" or cls not in cfg["cameras"] or not allowed(cfg["key"], cls, expires, q.get("t", "")):
                return self.send_error(403)
            sources = cfg["cameras"][cls]
            sources = sources if isinstance(sources, list) else [sources]
            n = q.get("cam", "0")
            source = sources[int(n)] if n.isascii() and n.isdigit() and int(n) < len(sources) else sources[0]
            if not viewers.acquire(blocking=False):
                return self.send_error(503)
            try:
                self.send_response(200)
                self.send_header("content-type", "multipart/x-mixed-replace; boundary=f")
                self.send_header("cache-control", "no-store")
                self.end_headers()
                for image in pictures(source, int(expires), snapshot):
                    if image is None:
                        break
                    if image.shape[1] > 960:
                        image = cv2.resize(image, (960, image.shape[0] * 960 // image.shape[1]))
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
