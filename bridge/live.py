"""Live view over the school Wi-Fi. Video goes straight from this computer to the teacher's phone, never to the internet.

A phone can watch only with a ticket the school server signs for the teacher in charge of that class.
"""
import base64
import hashlib
import hmac
import logging
import os
import random
import socket
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

import cv2
import numpy as np
import requests

log = logging.getLogger("bridge.live")

DEFAULT_SETTINGS = {
    "rtsp_transport": "tcp",          # "tcp", "udp", or "auto" (fallback between tcp and udp)
    "rtsp_open_timeout_ms": 8000,     # FFmpeg open timeout
    "rtsp_read_timeout_ms": 6000,     # FFmpeg read timeout
    "stale_frame_timeout_s": 6.0,     # max seconds without a valid decoded frame while open
    "max_grab_failures": 5,           # consecutive grab() failures before reconnect
    "max_decode_failures": 8,         # consecutive retrieve()/corrupt-frame failures before reconnect
    "reconnect_base_s": 1.5,          # initial backoff after a failed connection
    "reconnect_max_s": 60.0,          # maximum backoff interval
    "stream_switch_delay_s": 0.35,    # settle time between closing one stream and opening another
    "idle_timeout_s": 30.0,           # stay connected after last viewer/scan for instant reopen
    "idle_offline_timeout_s": 5.0,    # stop retrying faster when nobody is waiting on a dead camera
    "target_fps": 15.0,               # max decoded frames/sec published by the reader
    "live_max_width": 960,            # max width for live MJPEG stream
    "live_jpeg_quality": 72,          # JPEG quality for smooth live stream
    "ffmpeg_max_delay_us": 500000,
    "ffmpeg_probesize": 1000000,
    "ffmpeg_analyzeduration_us": 1000000,
}

# Initial default before any camera opens; per-open options are applied under _ffmpeg_open_lock.
os.environ.setdefault(
    "OPENCV_FFMPEG_CAPTURE_OPTIONS",
    "rtsp_transport;tcp|fflags;nobuffer|flags;low_delay|max_delay;500000|analyzeduration;1000000|probesize;1000000",
)

viewers = threading.Semaphore(4)  # each one costs CPU that attendance also needs
_ffmpeg_open_lock = threading.Lock()
_cameras = {}
_closing = {}  # key -> threading.Event cleared until previous reader finishes video.release()
_cameras_lock = threading.Lock()
_runtime_settings = dict(DEFAULT_SETTINGS)


def configure_logging(level=logging.INFO):
    root = logging.getLogger("bridge")
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s", "%H:%M:%S"))
        root.addHandler(handler)
    root.setLevel(level)


def sanitize_source(source):
    """Return a credential-free identifier safe for logs."""
    if not isinstance(source, str):
        return f"device:{source}"
    lower = source.lower()
    if lower.startswith(("rtsp://", "rtsps://", "http://", "https://")):
        try:
            parts = urlsplit(source)
            host = parts.hostname or "unknown"
            port = f":{parts.port}" if parts.port else ""
            return f"{parts.scheme}://{host}{port}"
        except Exception:
            return f"{lower.split(':', 1)[0]}://<invalid>"
    return f"file:{os.path.basename(source)}"


def _extract_settings(cfg=None):
    merged = dict(DEFAULT_SETTINGS)
    if cfg:
        for k in DEFAULT_SETTINGS:
            if k in cfg and cfg[k] is not None:
                merged[k] = cfg[k]
    return merged


def _build_ffmpeg_options(transport, settings):
    parts = [
        f"rtsp_transport;{transport}",
        "fflags;nobuffer",
        "flags;low_delay",
        f"max_delay;{int(settings['ffmpeg_max_delay_us'])}",
        f"analyzeduration;{int(settings['ffmpeg_analyzeduration_us'])}",
        f"probesize;{int(settings['ffmpeg_probesize'])}",
    ]
    return "|".join(parts)


def _is_valid_frame(image):
    return (
        image is not None
        and isinstance(image, np.ndarray)
        and image.ndim == 3
        and image.shape[0] > 0
        and image.shape[1] > 0
        and image.shape[2] == 3
        and image.size > 0
    )


def _sub_stream_url(source):
    if not isinstance(source, str):
        return source
    return source.replace("subtype=0", "subtype=1").replace("/live/channel0", "/live/channel1")


def _compute_backoff(failures, base_s, max_s):
    if failures <= 0:
        return 0.0
    delay = min(float(max_s), float(base_s) * (2 ** min(failures - 1, 10)))
    return round(delay * random.uniform(0.85, 1.15), 2)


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


def _open_capture(source, transport="tcp", settings=None):
    cfg = settings or _runtime_settings
    open_ms = int(cfg["rtsp_open_timeout_ms"])
    read_ms = int(cfg["rtsp_read_timeout_ms"])
    opts = _build_ffmpeg_options(transport, cfg)
    # OPENCV_FFMPEG_CAPTURE_OPTIONS is process-global, so serialize reads/writes around open().
    with _ffmpeg_open_lock:
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = opts
        cap = cv2.VideoCapture(
            source,
            cv2.CAP_FFMPEG,
            [
                cv2.CAP_PROP_OPEN_TIMEOUT_MSEC,
                open_ms,
                cv2.CAP_PROP_READ_TIMEOUT_MSEC,
                read_ms,
            ],
        )
    if cap is not None:
        try:
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        except Exception:
            pass
    return cap


def _release_capture(video):
    if video is not None:
        try:
            video.release()
        except Exception:
            pass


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
    """The one connection to a physical camera, shared by live viewers, attendance, and object detection.

    A single reader thread owns the VideoCapture lifecycle so multiple threads never open or
    reconnect to the same camera simultaneously. Only the newest validated frame is kept.
    """
    IDLE = 30.0

    def __init__(self, source, snapshot, registry, key, detect=None, settings=None):
        self.source = source
        self.snapshot = snapshot
        self.registry = registry
        self.key = key
        self.cam_id = sanitize_source(source)
        self.settings = dict(settings or _runtime_settings)
        self.IDLE = float(self.settings["idle_timeout_s"])
        self.detect = detect

        self.new = threading.Condition()
        self.image = None
        self.number = 0
        self.at = 0.0            # wall-clock time of last valid frame
        self._last_valid_mono = 0.0
        self._frame_is_sharp = False

        self._state_lock = threading.Lock()
        self.used = time.monotonic()
        self.boxes = []
        self.detect_until = 0.0
        self.detecting = False
        self.face_results = []
        self.face_detect_until = 0.0
        self.face_detecting = False
        self._face_detect_cls = None
        self._face_detect_fn = None
        self._cached_jpg = None
        self._cached_jpg_num = -1
        self._sharp_leases = 0
        self._stop_event = threading.Event()
        self._wake_event = threading.Event()

        # Diagnostics
        self._health = "initializing"
        self._connected = False
        self._active_stream = "sub"
        self._active_transport = self._initial_transport()
        self._resolution = None
        self._fps = 0.0
        self._consecutive_failures = 0
        self._consecutive_grab_failures = 0
        self._consecutive_decode_failures = 0
        self._reconnect_attempts = 0
        self._total_frames = 0
        self._fps_window_start = 0.0
        self._fps_window_frames = 0

        self._reader_thread = threading.Thread(target=self._read, name=f"cam-{self.cam_id}", daemon=True)
        self._reader_thread.start()

    def _initial_transport(self):
        pref = str(self.settings.get("rtsp_transport", "tcp")).lower()
        return "udp" if pref == "udp" else "tcp"

    def _next_transport(self, current, failures):
        pref = str(self.settings.get("rtsp_transport", "tcp")).lower()
        if pref == "auto" and failures >= 2:
            return "udp" if current == "tcp" else "tcp"
        return "udp" if pref == "udp" else "tcp"

    def _set_health(self, status, reason=""):
        with self._state_lock:
            prev = self._health
            self._health = status
        if prev != status:
            extra = f" reason={reason}" if reason else ""
            log.info("cam=%s event=health_change from=%s to=%s%s", self.cam_id, prev, status, extra)

    def _touch(self):
        with self._state_lock:
            self.used = time.monotonic()

    def _wants_sharp(self, no_small):
        if no_small:
            return True
        now = time.monotonic()
        with self._state_lock:
            return self._sharp_leases > 0 or now < self.detect_until or now < self.face_detect_until

    def _publish(self, image, is_sharp):
        now_mono = time.monotonic()
        now_wall = time.time()
        with self._state_lock:
            self._last_valid_mono = now_mono
            self._total_frames += 1
            self._fps_window_frames += 1
            elapsed = now_mono - self._fps_window_start
            if self._fps_window_start == 0.0:
                self._fps_window_start = now_mono
                self._fps_window_frames = 1
            elif elapsed >= 2.0:
                self._fps = round(self._fps_window_frames / elapsed, 1)
                self._fps_window_start = now_mono
                self._fps_window_frames = 0
            h, w = image.shape[:2]
            self._resolution = f"{w}x{h}"
            self._consecutive_grab_failures = 0
            self._consecutive_decode_failures = 0

        with self.new:
            self.image = image
            self.number += 1
            self.at = now_wall
            self._frame_is_sharp = is_sharp
            self.new.notify_all()

    def _finished(self, idle):
        with _cameras_lock:
            if self._stop_event.is_set():
                self.registry.pop(self.key, None)
                return True
            with self._state_lock:
                age = time.monotonic() - self.used
                has_leases = self._sharp_leases > 0
            if has_leases or age < idle:
                return False
            self.registry.pop(self.key, None)
            return True

    def stop(self):
        """Request this camera reader to shut down cleanly and release its socket."""
        self._stop_event.set()
        self._wake_event.set()

    @contextmanager
    def sharp_mode(self):
        """Lease the high-resolution main stream (e.g. for attendance scanning) without opening a second connection."""
        with self._state_lock:
            self._sharp_leases += 1
            self.used = time.monotonic()
        self._wake_event.set()
        try:
            yield self
        finally:
            with self._state_lock:
                self._sharp_leases = max(0, self._sharp_leases - 1)
                self.used = time.monotonic()
            self._wake_event.set()

    def status(self):
        now_mono = time.monotonic()
        with self._state_lock:
            last_age = round(now_mono - self._last_valid_mono, 2) if self._last_valid_mono else None
            return {
                "id": self.cam_id,
                "health": self._health,
                "connected": self._connected,
                "stream": self._active_stream,
                "transport": self._active_transport,
                "resolution": self._resolution,
                "fps": self._fps,
                "last_frame_age_s": last_age,
                "consecutive_failures": self._consecutive_failures,
                "consecutive_grab_failures": self._consecutive_grab_failures,
                "consecutive_decode_failures": self._consecutive_decode_failures,
                "reconnect_attempts": self._reconnect_attempts,
                "total_frames": self._total_frames,
                "active_sharp_leases": self._sharp_leases,
            }

    def _read(self):
        source = self.source
        still = isinstance(source, str) and source.startswith(("http://", "https://"))
        small = _sub_stream_url(source)
        no_small = small == source
        transport = self._initial_transport()
        failures = 0
        min_frame_interval = 1.0 / max(1.0, float(self.settings["target_fps"]))
        stale_timeout = float(self.settings["stale_frame_timeout_s"])
        max_grab_failures = int(self.settings["max_grab_failures"])
        max_decode_failures = int(self.settings["max_decode_failures"])
        base_backoff = float(self.settings["reconnect_base_s"])
        max_backoff = float(self.settings["reconnect_max_s"])
        switch_delay = float(self.settings["stream_switch_delay_s"])
        idle_offline = float(self.settings["idle_offline_timeout_s"])

        try:
            while not self._finished(idle_offline if failures else self.IDLE):
                self._wake_event.clear()
                video = None
                got_valid_frame = False
                switching_stream = False
                disconnect_reason = ""
                sharp = False

                try:
                    # 1. HTTP snapshot source
                    if still:
                        image = self.snapshot(source)
                        if _is_valid_frame(image):
                            with self._state_lock:
                                self._connected = True
                                self._active_stream = "snapshot"
                                self._consecutive_failures = 0
                            failures = 0
                            self._set_health("healthy")
                            self._publish(image, True)
                            self._wake_event.wait(0.2)
                            continue
                        still = False  # not an image endpoint; treat as video stream

                    # 2. RTSP / video / device source
                    sharp = self._wants_sharp(no_small)
                    target_url = source if sharp else small
                    stream_label = "main" if sharp else "sub"

                    if failures > 0:
                        with self._state_lock:
                            self._reconnect_attempts += 1
                        self._set_health("reconnecting", f"attempt={failures + 1}")
                    else:
                        self._set_health("connecting", f"stream={stream_label}")

                    log.info(
                        "cam=%s event=connect_attempt stream=%s transport=%s attempt=%d",
                        self.cam_id, stream_label, transport, failures + 1,
                    )
                    open_started = time.monotonic()
                    video = _open_capture(target_url, transport=transport, settings=self.settings)

                    # Only fall back from sub->main on first attempt or when sub-stream hasn't been disproven.
                    if not video.isOpened() and not sharp and failures == 0:
                        _release_capture(video)
                        video = None
                        self._wake_event.wait(switch_delay)
                        if self._stop_event.is_set():
                            break
                        log.info(
                            "cam=%s event=stream_fallback from=sub to=main transport=%s",
                            self.cam_id, transport,
                        )
                        video = _open_capture(source, transport=transport, settings=self.settings)
                        if video.isOpened():
                            no_small = True
                            sharp = True
                            stream_label = "main"

                    if video is None or not video.isOpened():
                        disconnect_reason = "open_failed"
                    else:
                        open_ms = int((time.monotonic() - open_started) * 1000)
                        w = int(video.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
                        h = int(video.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
                        reported_fps = round(float(video.get(cv2.CAP_PROP_FPS) or 0.0), 1)
                        with self._state_lock:
                            self._connected = True
                            self._active_stream = stream_label
                            self._active_transport = transport
                            self._resolution = f"{w}x{h}" if (w and h) else None
                            self._fps_window_start = 0.0
                            self._fps_window_frames = 0
                            self._consecutive_grab_failures = 0
                            self._consecutive_decode_failures = 0

                        log.info(
                            "cam=%s event=connected stream=%s transport=%s resolution=%dx%d reported_fps=%.1f open_ms=%d",
                            self.cam_id, stream_label, transport, w, h, reported_fps, open_ms,
                        )

                        last_decoded_mono = 0.0
                        session_valid_mono = time.monotonic()
                        grab_failures = 0
                        decode_failures = 0

                        while not self._stop_event.is_set() and video.isOpened():
                            if self._finished(self.IDLE):
                                disconnect_reason = "idle"
                                break

                            # Check if stream mode (sub <-> main) needs to change.
                            if not no_small and sharp != self._wants_sharp(no_small):
                                switching_stream = True
                                disconnect_reason = "stream_switch"
                                log.info(
                                    "cam=%s event=stream_switch from=%s to=%s",
                                    self.cam_id, stream_label, "main" if not sharp else "sub",
                                )
                                break

                            if not video.grab():
                                grab_failures += 1
                                with self._state_lock:
                                    self._consecutive_grab_failures = grab_failures
                                last_age = time.monotonic() - session_valid_mono
                                log.warning(
                                    "cam=%s event=read_failure kind=grab consecutive=%d max=%d last_valid_age=%.2fs",
                                    self.cam_id, grab_failures, max_grab_failures, last_age,
                                )
                                self._set_health("degraded", "grab_failure")
                                if grab_failures >= max_grab_failures:
                                    disconnect_reason = "grab_failures"
                                    break
                                if last_age >= stale_timeout:
                                    disconnect_reason = "stale_stream"
                                    break
                                self._wake_event.wait(0.1)
                                continue

                            grab_failures = 0
                            now_mono = time.monotonic()

                            # Decode only at target_fps to keep CPU low while draining the socket.
                            if now_mono - last_decoded_mono >= min_frame_interval:
                                ok, image = video.retrieve()
                                if ok and _is_valid_frame(image):
                                    decode_failures = 0
                                    last_decoded_mono = now_mono
                                    session_valid_mono = now_mono
                                    got_valid_frame = True
                                    with self._state_lock:
                                        self._consecutive_failures = 0
                                    self._publish(image, sharp)
                                    self._set_health("healthy")
                                else:
                                    decode_failures += 1
                                    with self._state_lock:
                                        self._consecutive_decode_failures = decode_failures
                                    last_age = now_mono - session_valid_mono
                                    log.warning(
                                        "cam=%s event=corrupted_frame consecutive=%d max=%d last_valid_age=%.2fs",
                                        self.cam_id, decode_failures, max_decode_failures, last_age,
                                    )
                                    self._set_health("degraded", "decode_failure")
                                    if decode_failures >= max_decode_failures:
                                        disconnect_reason = "decode_failures"
                                        break

                            # Catch cameras that keep grabbing empty/corrupt packets without delivering valid frames.
                            last_age = time.monotonic() - session_valid_mono
                            if last_age >= stale_timeout:
                                log.warning(
                                    "cam=%s event=stale_frame last_valid_age=%.2fs timeout=%.2fs",
                                    self.cam_id, last_age, stale_timeout,
                                )
                                self._set_health("stale", f"no_valid_frame_{last_age:.1f}s")
                                disconnect_reason = "stale_stream"
                                break

                except Exception as e:
                    # Never log raw exception message because FFmpeg/requests errors can embed credentials.
                    disconnect_reason = type(e).__name__
                    log.error("cam=%s event=reader_error error_type=%s", self.cam_id, type(e).__name__)
                finally:
                    _release_capture(video)
                    with self._state_lock:
                        self._connected = False

                if self._stop_event.is_set() or disconnect_reason == "idle":
                    self._set_health("idle", disconnect_reason or "stopped")
                    log.info("cam=%s event=idle_close reason=%s", self.cam_id, disconnect_reason or "stopped")
                    break

                if switching_stream:
                    failures = 0
                    self._wake_event.wait(switch_delay)
                    continue

                if got_valid_frame and disconnect_reason in ("", "stream_switch"):
                    failures = 0
                else:
                    failures += 1

                with self._state_lock:
                    self._consecutive_failures = failures
                    last_age = round(time.monotonic() - self._last_valid_mono, 2) if self._last_valid_mono else None

                next_transport = self._next_transport(transport, failures)
                wait_s = _compute_backoff(failures, base_backoff, max_backoff) if failures else 0.5
                log.warning(
                    "cam=%s event=disconnected reason=%s consecutive_failures=%d last_valid_age=%s next_transport=%s retry_in=%.2fs",
                    self.cam_id,
                    disconnect_reason or "eof",
                    failures,
                    f"{last_age:.2f}s" if last_age is not None else "never",
                    next_transport,
                    wait_s,
                )
                transport = next_transport
                self._set_health("offline" if failures >= 3 else "reconnecting", disconnect_reason or "eof")

                if not self._finished(idle_offline if failures else self.IDLE):
                    self._wake_event.wait(wait_s)
        finally:
            with _cameras_lock:
                self.registry.pop(self.key, None)
                ev = _closing.get(self.key)
                if ev is not None:
                    ev.set()
                    _closing.pop(self.key, None)

    def next(self, after, wait):
        """(number, picture) newer than `after`, or (after, None) if none arrives in time."""
        self._touch()
        with self.new:
            if not self.new.wait_for(lambda: self.number > after or self._stop_event.is_set(), wait):
                return after, None
            if self.number <= after:
                return after, None
            return self.number, self.image

    def next_for_scan(self, after, wait, require_sharp=False):
        """(number, picture) for attendance scanning. Avoids blocking forever if camera is switching/reconnecting."""
        self._touch()
        deadline = time.monotonic() + wait
        with self.new:
            while True:
                remaining = deadline - time.monotonic()
                if self._stop_event.is_set() or remaining <= 0:
                    return after, None
                if self.number > after and (not require_sharp or self._frame_is_sharp):
                    return self.number, self.image
                self.new.wait(remaining)

    def objects(self):
        """The latest detected objects. Asking keeps the detector running."""
        with self._state_lock:
            self.detect_until = time.monotonic() + 5.0
            self._wake_event.set()
            if not self.detecting and self.detect is not None:
                self.detecting = True
                threading.Thread(target=self._detect, name=f"detect-{self.cam_id}", daemon=True).start()
            return self.boxes

    def _detect(self):
        done = 0
        try:
            while not self._stop_event.is_set():
                with self._state_lock:
                    if time.monotonic() >= self.detect_until:
                        break
                    detect_fn = self.detect
                if detect_fn is None:
                    break
                done, image = self.next_for_detector(done)
                if image is not None:
                    started = time.monotonic()
                    boxes = detect_fn(image)
                    with self._state_lock:
                        self.boxes = boxes
                    # Rest as long as the work took (at most 2 seconds), so the video keeps the processor.
                    rest = min(time.monotonic() - started, 2.0)
                    if rest > 0:
                        time.sleep(rest)
        except Exception as e:
            log.error("cam=%s event=detection_error error_type=%s", self.cam_id, type(e).__name__)
            time.sleep(5)
        finally:
            with self._state_lock:
                self.detecting = False
                self.boxes = []
            self._wake_event.set()

    def get_cached_jpeg(self, frame_num, image, max_width=960, quality=72):
        """Encode a raw frame once per frame number so multiple viewers share the JPEG bytes."""
        with self._state_lock:
            if self._cached_jpg_num == frame_num and self._cached_jpg is not None:
                return self._cached_jpg
        scale = min(1.0, float(max_width) / max(1, image.shape[1]))
        resized = cv2.resize(image, None, fx=scale, fy=scale) if scale < 1.0 else image
        ok, buf = cv2.imencode(".jpg", resized, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
        if not ok:
            return None
        jpg = buf.tobytes()
        with self._state_lock:
            self._cached_jpg = jpg
            self._cached_jpg_num = frame_num
        return jpg

    def faces(self, cls, face_detect_fn):
        """Latest live face recognition results for `cls`. Asking keeps the background detector running."""
        with self._state_lock:
            self.face_detect_until = time.monotonic() + 5.0
            self._face_detect_cls = cls
            self._face_detect_fn = face_detect_fn
            self._wake_event.set()
            if not self.face_detecting and face_detect_fn is not None:
                self.face_detecting = True
                threading.Thread(target=self._detect_faces, name=f"face-{self.cam_id}", daemon=True).start()
            return list(self.face_results)

    def _detect_faces(self):
        done = 0
        try:
            while not self._stop_event.is_set():
                with self._state_lock:
                    if time.monotonic() >= self.face_detect_until:
                        break
                    cls = self._face_detect_cls
                    fn = self._face_detect_fn
                if fn is None or not cls:
                    break
                done, image = self.next_for_detector(done)
                if image is not None:
                    started = time.monotonic()
                    res = fn(cls, image)
                    with self._state_lock:
                        self.face_results = res
                    # Yield CPU briefly so the live video stream stays buttery smooth.
                    rest = min(max(0.08, (time.monotonic() - started) * 0.6), 1.5)
                    time.sleep(rest)
        except Exception as e:
            log.error("cam=%s event=face_detection_error error_type=%s", self.cam_id, type(e).__name__)
            time.sleep(3)
        finally:
            with self._state_lock:
                self.face_detecting = False
                self.face_results = []
            self._wake_event.set()

    def next_for_detector(self, after):
        with self.new:  # does not count as someone watching
            if not self.new.wait_for(lambda: self.number > after or self._stop_event.is_set(), 1.0):
                return after, None
            if self.number <= after:
                return after, None
            return self.number, self.image


def camera(source, snapshot, detect=None, settings=None):
    """Return the single shared Camera instance for `source`, creating one if needed.

    Waits briefly if a previous instance for the same camera is still releasing its RTSP socket,
    ensuring two VideoCapture sessions never overlap on the same camera.
    """
    key = str(source)
    while True:
        with _cameras_lock:
            found = _cameras.get(key)
            if found is not None and not found._stop_event.is_set():
                found._touch()
                if detect is not None:
                    with found._state_lock:
                        if found.detect is None:
                            found.detect = detect
                return found
            closing_ev = _closing.get(key)
            if closing_ev is None:
                _closing[key] = threading.Event()
                found = Camera(
                    source,
                    snapshot,
                    _cameras,
                    key,
                    detect=detect,
                    settings=settings or _runtime_settings,
                )
                _cameras[key] = found
                return found
        # Wait for the previous VideoCapture.release() to complete before opening a new socket.
        closing_ev.wait(timeout=3.0)


def release_camera(source):
    """Cleanly stop and release a shared camera (used by one-shot CLI tools like --test)."""
    key = str(source)
    with _cameras_lock:
        cam = _cameras.get(key)
        ev = _closing.get(key)
    if cam is not None:
        cam.stop()
        if ev is not None:
            ev.wait(timeout=5.0)


def get_camera_statuses():
    """Return safe health diagnostics for all active shared cameras."""
    with _cameras_lock:
        cams = list(_cameras.values())
    return [cam.status() for cam in cams]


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


def pictures(cam, until, detect_mode, *, cls=None, face_detect_fn=None, max_width=960, quality=72):
    """Yield pre-encoded JPEG bytes for the newest frame so viewers stay smooth and low-latency.

    detect_mode:
      0 = raw live stream (shared JPEG cache)
      1 = classroom object detection (YOLO)
      2 = live face recognition / Attendance AI overlay
    """
    number = 0
    while time.time() < until:
        number, image = cam.next(number, 3.0)
        if image is None:
            st = cam.status()
            text = "Reconnecting to camera..." if (st["health"] in ("offline", "stale", "reconnecting") or number) else "Connecting to camera..."
            notice = _notice(text)
            ok, buf = cv2.imencode(".jpg", notice, [cv2.IMWRITE_JPEG_QUALITY, 70])
            if ok:
                yield buf.tobytes()
            continue
        if detect_mode == 0:
            jpg = cam.get_cached_jpeg(number, image, max_width=max_width, quality=quality)
            if jpg is not None:
                yield jpg
            continue
        scale = min(1.0, float(max_width) / max(1, image.shape[1]))
        frame = cv2.resize(image, None, fx=scale, fy=scale) if scale < 1 else image.copy()
        if detect_mode == 1:
            boxes = cam.objects()
            draw(frame, boxes, scale)
        elif detect_mode == 2 and face_detect_fn is not None:
            from attendance_engine import annotate_frame
            results = cam.faces(cls, face_detect_fn)
            annotate_frame(frame, results, scale=scale)
        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
        if ok:
            yield buf.tobytes()


def start(cfg, snapshot, *, face_detect=None, capture_fn=None, snapshot_path_fn=None, gemini_enabled=False, engine_name="auto"):
    global _runtime_settings
    import json as _json
    configure_logging()
    _runtime_settings = _extract_settings(cfg)
    port = cfg.get("live_port", 8090)
    max_width = int(_runtime_settings["live_max_width"])
    jpeg_quality = int(_runtime_settings["live_jpeg_quality"])
    cv2.setNumThreads(max(1, (os.cpu_count() or 2) // 2))  # detection must not take every core from the video
    loaded = {}
    model_lock = threading.Lock()  # one model, used by one camera at a time

    def find_objects(image):
        from detect_objects import detect, load
        with model_lock:
            if "net" not in loaded:
                loaded["net"] = load(cfg.get("detect_model", "yolov8m"))
            return detect(
                image,
                loaded["net"],
                cfg.get("detect_conf", 0.35),
                tiles=cfg.get("detect_tiles", False),
                keep=cfg.get("detect_objects"),
            )

    def send_json(handler, status, payload):
        body = _json.dumps(payload).encode("utf-8")
        handler.send_response(status)
        handler.send_header("content-type", "application/json")
        handler.send_header("cache-control", "no-store")
        handler.send_header("access-control-allow-origin", "*")
        handler.send_header("content-length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):  # the address holds the ticket, so it is not logged
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            cls, expires = q.get("cls", ""), q.get("exp", "")
            # Take an atomic reference to the cameras dict so concurrent sync_cameras() cannot race.
            cams = cfg.get("cameras", {})
            allowed_paths = ("/live", "/ptz", "/status", "/capture", "/snapshot")
            if url.path not in allowed_paths or cls not in cams or not allowed(cfg["key"], cls, expires, q.get("t", "")):
                return self.send_error(403)
            sources = cams[cls]
            sources = sources if isinstance(sources, list) else [sources]
            n = q.get("cam", "0")
            source = sources[int(n)] if n.isascii() and n.isdigit() and int(n) < len(sources) else sources[0]

            if url.path == "/status":
                key = str(source)
                with _cameras_lock:
                    cam_obj = _cameras.get(key)
                cam_status = cam_obj.status() if cam_obj is not None else {"health": "idle", "connected": False, "fps": 0.0, "resolution": None}
                return send_json(self, 200, {
                    "ok": True,
                    "cls": cls,
                    "camera": cam_status,
                    "gemini_enabled": bool(gemini_enabled),
                    "engine": engine_name,
                })

            if url.path == "/capture":
                if capture_fn is None:
                    return send_json(self, 501, {"ok": False, "error": "Capture not enabled"})
                try:
                    meta = capture_fn(cls)
                    return send_json(self, 200, {"ok": True, **meta})
                except Exception as e:
                    msg = str(e) if isinstance(e, RuntimeError) else "Capture failed"
                    log.warning("cam=%s event=capture_error error_type=%s", sanitize_source(source), type(e).__name__)
                    return send_json(self, 500, {"ok": False, "error": msg})

            if url.path == "/snapshot":
                path = snapshot_path_fn(cls) if snapshot_path_fn is not None else None
                if not path or not os.path.exists(path):
                    return self.send_error(404)
                try:
                    data = open(path, "rb").read()
                    self.send_response(200)
                    self.send_header("content-type", "image/jpeg")
                    self.send_header("cache-control", "no-store")
                    self.send_header("access-control-allow-origin", "*")
                    self.send_header("content-length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                except OSError:
                    self.send_error(500)
                return

            if url.path == "/ptz":
                direction = q.get("dir", "")
                ok = False
                try:
                    ok = _ptz_move(source, direction)
                except Exception as e:
                    log.warning("cam=%s event=ptz_error error_type=%s", sanitize_source(source), type(e).__name__)
                return send_json(self, 200 if ok else 400, {"ok": bool(ok)})

            raw_detect = q.get("detect", "0")
            detect_mode = int(raw_detect) if raw_detect in ("0", "1", "2") else 0
            if not viewers.acquire(blocking=False):
                return self.send_error(503)
            try:
                self.send_response(200)
                self.send_header("content-type", "multipart/x-mixed-replace; boundary=f")
                self.send_header("cache-control", "no-store, no-cache, must-revalidate")
                self.send_header("pragma", "no-cache")
                self.send_header("x-accel-buffering", "no")
                self.send_header("access-control-allow-origin", "*")
                self.end_headers()
                cam = camera(source, snapshot, detect=find_objects, settings=_runtime_settings)
                for jpg in pictures(
                    cam,
                    int(expires),
                    detect_mode,
                    cls=cls,
                    face_detect_fn=face_detect,
                    max_width=max_width,
                    quality=jpeg_quality,
                ):
                    self.wfile.write(b"--f\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n%s\r\n" % (len(jpg), jpg))
                    self.wfile.flush()
            except (ConnectionError, TimeoutError):
                pass  # the teacher closed the screen
            except Exception as e:  # the message can carry the camera password
                log.warning("cam=%s event=viewer_error error_type=%s", sanitize_source(source), type(e).__name__)
            finally:
                viewers.release()

        timeout = 20

    try:
        server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    except OSError:
        log.warning("Live view is off: port %d is already used.", port)
        return ""
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, name="live-http", daemon=True).start()
    return cfg.get("live_address") or my_address(port)
