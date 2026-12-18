from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..camera_manager import camera_manager
from ..database import get_db
from ..models import Camera, Space, User
from ..schemas import CameraCreate, CameraOut, CameraUpdate

router = APIRouter(prefix="/api/cameras", tags=["Cameras"])


def _validate_space_and_permissions(
    db: Session, current_user: User, space_id: int | None
) -> Space | None:
    if space_id is None:
        if current_user.role == "HOD":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="HOD must assign the camera to a space in their department",
            )
        return None

    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned space not found",
        )

    if current_user.role == "HOD":
        user_dept = (current_user.department or "").strip().lower()
        space_dept = (space.department or "").strip().lower()
        if not user_dept or user_dept != space_dept:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="HOD can only manage cameras belonging to their own department",
            )
    return space


def _sync_camera_status(camera: Camera) -> Camera:
    camera.status = "Online" if camera_manager.is_running(camera.id) else "Offline"
    return camera


@router.get("/", response_model=List[CameraOut])
def list_cameras(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    cameras = db.query(Camera).order_by(Camera.id.desc()).all()
    return [_sync_camera_status(cam) for cam in cameras]


@router.get("/devices/available")
def get_available_devices(
    _current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    devices = camera_manager.detect_available_devices(max_index=5)
    return {"devices": devices}


@router.get("/{camera_id}", response_model=CameraOut)
def get_camera(
    camera_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )
    return _sync_camera_status(camera)


@router.post("/", response_model=CameraOut, status_code=status.HTTP_201_CREATED)
def create_camera(
    payload: CameraCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    _validate_space_and_permissions(db, current_user, payload.assigned_space_id)

    new_camera = Camera(
        camera_name=payload.camera_name.strip(),
        camera_type=payload.camera_type,
        device_index=payload.device_index,
        assigned_space_id=payload.assigned_space_id,
        location=payload.location.strip() if payload.location else None,
        is_active=payload.is_active,
        status="Offline",
    )
    db.add(new_camera)
    db.commit()
    db.refresh(new_camera)
    return new_camera


@router.put("/{camera_id}", response_model=CameraOut)
def update_camera(
    camera_id: int,
    payload: CameraUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )

    _validate_space_and_permissions(db, current_user, camera.assigned_space_id)
    if payload.assigned_space_id is not None:
        _validate_space_and_permissions(db, current_user, payload.assigned_space_id)

    if payload.camera_name is not None:
        camera.camera_name = payload.camera_name.strip()
    if payload.camera_type is not None:
        camera.camera_type = payload.camera_type
    if payload.device_index is not None:
        camera.device_index = payload.device_index
    if payload.assigned_space_id is not None:
        camera.assigned_space_id = payload.assigned_space_id
    if payload.location is not None:
        camera.location = payload.location.strip() if payload.location else None
    if payload.is_active is not None:
        camera.is_active = payload.is_active

    db.commit()
    db.refresh(camera)
    return _sync_camera_status(camera)


@router.delete("/{camera_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_camera(
    camera_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )

    _validate_space_and_permissions(db, current_user, camera.assigned_space_id)

    camera_manager.stop_camera(camera_id)
    db.delete(camera)
    db.commit()
    return None


@router.post("/{camera_id}/start", response_model=CameraOut)
def start_camera(
    camera_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )

    _validate_space_and_permissions(db, current_user, camera.assigned_space_id)

    if not camera.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot start an inactive camera. Please activate it first.",
        )

    try:
        camera_manager.start_camera(camera.id, camera.device_index)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    camera.status = "Online"
    db.commit()
    db.refresh(camera)
    return camera


@router.post("/{camera_id}/stop", response_model=CameraOut)
def stop_camera(
    camera_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )

    _validate_space_and_permissions(db, current_user, camera.assigned_space_id)

    camera_manager.stop_camera(camera.id)
    camera.status = "Offline"
    db.commit()
    db.refresh(camera)
    return camera


@router.get("/{camera_id}/status")
def get_camera_status(
    camera_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )
    running = camera_manager.is_running(camera_id)
    return {
        "camera_id": camera_id,
        "status": "Online" if running else "Offline",
        "is_running": running,
    }


@router.get("/{camera_id}/stream")
def stream_camera(
    camera_id: int,
    db: Session = Depends(get_db),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Camera not found",
        )

    if not camera_manager.is_running(camera_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Camera is offline. Start the camera before viewing the stream.",
        )

    return StreamingResponse(
        camera_manager.generate_mjpeg(camera_id),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


class ConnectionTestRequest(BaseModel):
    device_index: int


@router.post("/test-connection")
def test_camera_connection(
    payload: ConnectionTestRequest,
    _current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    try:
        import cv2
    except ImportError:
        return {
            "connected": False,
            "message": "OpenCV (cv2) is not available in this serverless environment.",
        }

    cap = cv2.VideoCapture(payload.device_index)
    try:
        if not cap or not cap.isOpened():
            return {
                "connected": False,
                "message": f"Camera at device index {payload.device_index} could not be opened.",
            }
        ret, _ = cap.read()
        if not ret:
            return {
                "connected": False,
                "message": f"Camera at device index {payload.device_index} opened but failed to capture a frame.",
            }
        return {
            "connected": True,
            "message": f"Camera at device index {payload.device_index} is connected and ready.",
        }
    finally:
        if cap:
            cap.release()


@router.get("/{camera_id}/snapshot")
def capture_snapshot(
    camera_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    if not camera_manager.is_running(camera_id):
        raise HTTPException(
            status_code=400,
            detail="Camera is offline. Start the camera before taking a screenshot.",
        )

    frame_bytes = camera_manager.read_jpeg_frame(camera_id)
    if frame_bytes is None:
        raise HTTPException(status_code=500, detail="Failed to capture frame.")

    return Response(
        content=frame_bytes,
        media_type="image/jpeg",
        headers={
            "Content-Disposition": f'attachment; filename="smartspace_cam_{camera_id}_snapshot.jpg"'
        },
    )
