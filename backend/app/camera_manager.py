import threading
import time
from typing import Dict, List

try:
    import cv2
except ImportError:
    cv2 = None


class CameraManager:
    def __init__(self):
        self._lock = threading.Lock()
        self._active_cameras: Dict[int, dict] = {}

    def detect_available_devices(self, max_index: int = 5) -> List[dict]:
        if cv2 is None:
            return []
        devices = []
        with self._lock:
            in_use_indexes = {
                info["device_index"] for info in self._active_cameras.values()
            }

        for idx in range(max_index):
            if idx in in_use_indexes:
                devices.append(
                    {"device_index": idx, "available": True, "in_use": True}
                )
                continue

            cap = cv2.VideoCapture(idx)
            try:
                if cap is not None and cap.isOpened():
                    devices.append(
                        {"device_index": idx, "available": True, "in_use": False}
                    )
            finally:
                if cap is not None:
                    cap.release()
        return devices

    def start_camera(self, camera_id: int, device_index: int) -> None:
        if cv2 is None:
            raise RuntimeError(
                "OpenCV (cv2) is not available in this environment. Local webcam processing requires running the backend locally."
            )
        with self._lock:
            if camera_id in self._active_cameras:
                return

            for cid, info in self._active_cameras.items():
                if info["device_index"] == device_index:
                    raise RuntimeError(
                        f"Device index {device_index} is already in use by camera ID {cid}"
                    )

            cap = cv2.VideoCapture(device_index)
            if not cap or not cap.isOpened():
                if cap:
                    cap.release()
                raise RuntimeError(
                    f"Unable to open camera at device index {device_index}. Make sure it is connected and not used by another app."
                )

            ret, _ = cap.read()
            if not ret:
                cap.release()
                raise RuntimeError(
                    f"Camera at device index {device_index} opened but failed to capture a frame."
                )

            self._active_cameras[camera_id] = {
                "cap": cap,
                "device_index": device_index,
            }

    def stop_camera(self, camera_id: int) -> None:
        with self._lock:
            info = self._active_cameras.pop(camera_id, None)
            if info and info["cap"]:
                info["cap"].release()

    def is_running(self, camera_id: int) -> bool:
        with self._lock:
            return camera_id in self._active_cameras

    def read_jpeg_frame(self, camera_id: int):
        if cv2 is None:
            return None
        with self._lock:
            info = self._active_cameras.get(camera_id)
            if not info:
                return None
            ret, frame = info["cap"].read()

        if not ret or frame is None:
            return None

        success, buffer = cv2.imencode(".jpg", frame)
        if not success:
            return None
        return buffer.tobytes()

    def generate_mjpeg(self, camera_id: int):
        while self.is_running(camera_id):
            frame_bytes = self.read_jpeg_frame(camera_id)
            if frame_bytes is None:
                time.sleep(0.1)
                continue
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
            )
            time.sleep(0.05)

    def stop_all(self) -> None:
        with self._lock:
            for info in self._active_cameras.values():
                if info["cap"]:
                    info["cap"].release()
            self._active_cameras.clear()


camera_manager = CameraManager()
