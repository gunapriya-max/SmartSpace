from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..database import get_db
from ..detection_manager import detection_manager
from ..models import Camera, OccupancyRecord, Space, User
from ..schemas import DetectionCurrentOut, OccupancyRecordOut

router = APIRouter(prefix="/api/detection", tags=["AI Detection"])


@router.get("/status", response_model=List[DetectionCurrentOut])
def get_all_detection_status(
    _current_user: User = Depends(get_current_user),
):
    return detection_manager.get_all_statuses()


@router.post("/{camera_id}/start", response_model=DetectionCurrentOut)
def start_detection(
    camera_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    if not camera.assigned_space_id:
        raise HTTPException(
            status_code=400,
            detail="Camera must be assigned to a Space before starting AI detection",
        )

    space = db.query(Space).filter(Space.id == camera.assigned_space_id).first()
    if not space:
        raise HTTPException(status_code=404, detail="Assigned space not found")

    if current_user.role == "HOD":
        user_dept = (current_user.department or "").strip().lower()
        space_dept = (space.department or "").strip().lower()
        if not user_dept or user_dept != space_dept:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="HOD can only run detection on cameras in their department",
            )

    try:
        detection_manager.start_detection(
            camera_id=camera.id,
            space_id=space.id,
            room_capacity=space.capacity,
            camera_name=camera.camera_name,
            space_name=space.space_name,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return detection_manager.get_current(camera.id)


@router.post("/{camera_id}/stop")
def stop_detection(
    camera_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    detection_manager.stop_detection(camera_id)
    return {"camera_id": camera_id, "is_running": False, "message": "Detection stopped"}


@router.get("/{camera_id}/current", response_model=DetectionCurrentOut)
def get_camera_current(
    camera_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    current = detection_manager.get_current(camera_id)
    if current:
        return current

    camera = db.query(Camera).filter(Camera.id == camera_id).first()
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    space = (
        db.query(Space).filter(Space.id == camera.assigned_space_id).first()
        if camera.assigned_space_id
        else None
    )
    cap = space.capacity if space else 0
    return DetectionCurrentOut(
        camera_id=camera.id,
        space_id=space.id if space else None,
        space_name=space.space_name if space else None,
        camera_name=camera.camera_name,
        is_running=False,
        person_count=0,
        room_capacity=cap,
        available_seats=cap,
        occupancy_percentage=0.0,
        last_updated=None,
    )


@router.get("/space/{space_id}/current", response_model=DetectionCurrentOut)
def get_space_current(
    space_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")

    camera = db.query(Camera).filter(Camera.assigned_space_id == space_id).first()
    if camera:
        current = detection_manager.get_current(camera.id)
        if current:
            return current

    return DetectionCurrentOut(
        camera_id=camera.id if camera else 0,
        space_id=space.id,
        space_name=space.space_name,
        camera_name=camera.camera_name if camera else None,
        is_running=False,
        person_count=0,
        room_capacity=space.capacity,
        available_seats=space.capacity,
        occupancy_percentage=0.0,
        last_updated=None,
    )


@router.get("/history", response_model=List[OccupancyRecordOut])
def get_detection_history(
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return (
        db.query(OccupancyRecord)
        .order_by(OccupancyRecord.detected_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/space/{space_id}/history", response_model=List[OccupancyRecordOut])
def get_space_history(
    space_id: int,
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return (
        db.query(OccupancyRecord)
        .filter(OccupancyRecord.space_id == space_id)
        .order_by(OccupancyRecord.detected_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/{camera_id}/stream")
def stream_detection(camera_id: int):
    if not detection_manager.is_running(camera_id):
        raise HTTPException(
            status_code=400,
            detail="AI detection is not running for this camera",
        )
    return StreamingResponse(
        detection_manager.generate_mjpeg(camera_id),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )
