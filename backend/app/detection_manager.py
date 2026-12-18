import os
import threading
import time
from datetime import datetime, timezone
from typing import Dict, Optional

try:
    import cv2
except ImportError:
    cv2 = None

from .camera_manager import camera_manager
from .database import SessionLocal
from .models import OccupancyRecord


def calculate_occupancy(person_count: int, room_capacity: int) -> tuple[int, float]:
    if room_capacity <= 0:
        return 0, 0.0
    available = max(0, room_capacity - person_count)
    percentage = round((person_count / room_capacity) * 100.0, 1)
    return available, percentage


class DetectionManager:
    def __init__(self):
        self._lock = threading.Lock()
        self._model = None
        self._workers: Dict[int, dict] = {}
        self._latest_stats: Dict[int, dict] = {}
        self._latest_frames: Dict[int, bytes] = {}
        self.detection_interval = float(os.getenv("DETECTION_INTERVAL", "0.5"))
        self.snapshot_interval = float(os.getenv("OCCUPANCY_SNAPSHOT_INTERVAL", "10.0"))

    def get_model(self):
        if self._model is None:
            from ultralytics import YOLO

            self._model = YOLO("yolov8n.pt")
        return self._model

    def process_frame(self, frame, room_capacity: int = 0):
        model = self.get_model()
        results = model.track(
            frame,
            classes=[0],
            persist=True,
            tracker="bytetrack.yaml",
            verbose=False,
        )

        annotated = frame.copy()
        person_count = 0

        if results and len(results) > 0:
            boxes = results[0].boxes
            if boxes is not None:
                person_count = len(boxes)
                for box in boxes:
                    x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                    conf = float(box.conf[0]) if box.conf is not None else 0.0
                    track_id = int(box.id[0]) if box.id is not None else None
                    label = (
                        f"ID {track_id} ({conf:.2f})"
                        if track_id is not None
                        else f"Person ({conf:.2f})"
                    )
                    cv2.rectangle(annotated, (x1, y1), (x2, y2), (37, 99, 235), 2)
                    cv2.putText(
                        annotated,
                        label,
                        (x1, max(20, y1 - 8)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.55,
                        (37, 99, 235),
                        2,
                    )

        available_seats, occupancy_pct = calculate_occupancy(
            person_count, room_capacity
        )
        return annotated, person_count, available_seats, occupancy_pct

    def start_detection(
        self,
        camera_id: int,
        space_id: int,
        room_capacity: int,
        camera_name: str,
        space_name: str,
    ) -> None:
        if cv2 is None:
            raise RuntimeError(
                "OpenCV (cv2) is not available in this environment. AI detection requires running the backend locally."
            )
        with self._lock:
            if camera_id in self._workers and self._workers[camera_id]["running"]:
                return

        if not camera_manager.is_running(camera_id):
            raise RuntimeError(
                "Camera is offline. Please start the camera in Camera Management first."
            )

        # Ensure model loads cleanly before starting background thread
        self.get_model()

        stop_event = threading.Event()
        worker_info = {
            "running": True,
            "stop_event": stop_event,
            "space_id": space_id,
            "room_capacity": room_capacity,
            "camera_name": camera_name,
            "space_name": space_name,
        }

        thread = threading.Thread(
            target=self._run_loop,
            args=(camera_id, space_id, room_capacity, camera_name, space_name, stop_event),
            daemon=True,
        )
        worker_info["thread"] = thread

        with self._lock:
            self._workers[camera_id] = worker_info
            self._latest_stats[camera_id] = {
                "camera_id": camera_id,
                "space_id": space_id,
                "space_name": space_name,
                "camera_name": camera_name,
                "is_running": True,
                "person_count": 0,
                "room_capacity": room_capacity,
                "available_seats": room_capacity,
                "occupancy_percentage": 0.0,
                "last_updated": datetime.now(timezone.utc),
            }

        thread.start()

    def _run_loop(
        self,
        camera_id: int,
        space_id: int,
        room_capacity: int,
        camera_name: str,
        space_name: str,
        stop_event: threading.Event,
    ):
        last_snapshot_time = 0.0
        while not stop_event.is_set() and camera_manager.is_running(camera_id):
            try:
                with camera_manager._lock:
                    info = camera_manager._active_cameras.get(camera_id)
                    if not info:
                        break
                    ret, frame = info["cap"].read()

                if not ret or frame is None:
                    time.sleep(0.2)
                    continue

                annotated, count, available, pct = self.process_frame(
                    frame, room_capacity
                )
                ok, buffer = cv2.imencode(".jpg", annotated)
                now = datetime.now(timezone.utc)

                with self._lock:
                    if ok:
                        self._latest_frames[camera_id] = buffer.tobytes()
                    self._latest_stats[camera_id] = {
                        "camera_id": camera_id,
                        "space_id": space_id,
                        "space_name": space_name,
                        "camera_name": camera_name,
                        "is_running": True,
                        "person_count": count,
                        "room_capacity": room_capacity,
                        "available_seats": available,
                        "occupancy_percentage": pct,
                        "last_updated": now,
                    }

                now_ts = time.time()
                if now_ts - last_snapshot_time >= self.snapshot_interval:
                    self._save_snapshot(
                        camera_id, space_id, count, room_capacity, available, pct, now
                    )
                    last_snapshot_time = now_ts

            except Exception:
                time.sleep(0.5)

            time.sleep(self.detection_interval)

        with self._lock:
            if camera_id in self._workers:
                self._workers[camera_id]["running"] = False
            if camera_id in self._latest_stats:
                self._latest_stats[camera_id]["is_running"] = False

    def _save_snapshot(
        self,
        camera_id: int,
        space_id: int,
        person_count: int,
        room_capacity: int,
        available_seats: int,
        occupancy_percentage: float,
        detected_at: datetime,
    ):
        db = SessionLocal()
        try:
            record = OccupancyRecord(
                camera_id=camera_id,
                space_id=space_id,
                person_count=person_count,
                room_capacity=room_capacity,
                available_seats=available_seats,
                occupancy_percentage=occupancy_percentage,
                detected_at=detected_at,
            )
            db.add(record)
            db.commit()
        finally:
            db.close()

    def stop_detection(self, camera_id: int) -> None:
        with self._lock:
            worker = self._workers.get(camera_id)
            if worker:
                worker["running"] = False
                worker["stop_event"].set()
            if camera_id in self._latest_stats:
                self._latest_stats[camera_id]["is_running"] = False

    def is_running(self, camera_id: int) -> bool:
        with self._lock:
            worker = self._workers.get(camera_id)
            return bool(worker and worker["running"])

    def get_current(self, camera_id: int) -> Optional[dict]:
        with self._lock:
            return self._latest_stats.get(camera_id)

    def get_all_statuses(self) -> list[dict]:
        with self._lock:
            return list(self._latest_stats.values())

    def generate_mjpeg(self, camera_id: int):
        while self.is_running(camera_id):
            with self._lock:
                frame_bytes = self._latest_frames.get(camera_id)
            if frame_bytes:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
                )
            time.sleep(0.1)

    def stop_all(self) -> None:
        with self._lock:
            for cid, worker in self._workers.items():
                worker["running"] = False
                worker["stop_event"].set()


detection_manager = DetectionManager()
