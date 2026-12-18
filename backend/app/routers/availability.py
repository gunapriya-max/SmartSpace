import os
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..camera_manager import camera_manager
from ..database import get_db
from ..detection_manager import detection_manager
from ..models import Camera, OccupancyAlert, OccupancyRecord, Space, User
from ..schemas import AvailabilitySummaryOut, SpaceAvailabilityOut

router = APIRouter(prefix="/api/availability", tags=["Space Availability"])

HIGH_OCCUPANCY_THRESHOLD = float(os.getenv("HIGH_OCCUPANCY_THRESHOLD", "70.0"))
FULL_OCCUPANCY_THRESHOLD = float(os.getenv("FULL_OCCUPANCY_THRESHOLD", "100.0"))
STALE_DATA_SECONDS = int(os.getenv("STALE_DATA_SECONDS", "300"))

# Tracks active alert conditions per (space_id, alert_type) to prevent duplicate alerts
_active_alert_conditions: Dict[Tuple[int, str], bool] = {}


def determine_room_status(
    person_count: Optional[int],
    room_capacity: int,
    camera_status: str = "Online",
    is_stale: bool = False,
) -> str:
    if camera_status == "Offline":
        return "CAMERA OFFLINE"
    if person_count is None or room_capacity <= 0 or is_stale:
        return "UNKNOWN"
    if person_count >= room_capacity:
        return "FULL"
    if person_count > 0:
        return "PARTIALLY OCCUPIED"
    return "AVAILABLE"


def _sync_alert_condition(
    db: Session,
    space_id: int,
    camera_id: Optional[int],
    alert_type: str,
    is_triggered: bool,
    message: str,
    severity: str,
):
    key = (space_id, alert_type)
    was_triggered = _active_alert_conditions.get(key, False)
    if is_triggered and not was_triggered:
        alert = OccupancyAlert(
            space_id=space_id,
            camera_id=camera_id,
            alert_type=alert_type,
            alert_message=message,
            severity=severity,
            is_read=False,
        )
        db.add(alert)
        db.commit()
        _active_alert_conditions[key] = True
    elif not is_triggered and was_triggered:
        _active_alert_conditions[key] = False


def compute_space_availability(
    db: Session, space: Space, generate_alerts: bool = True
) -> SpaceAvailabilityOut:
    camera = (
        db.query(Camera)
        .filter(Camera.assigned_space_id == space.id)
        .order_by(Camera.id.asc())
        .first()
    )

    camera_id = camera.id if camera else None
    camera_name = camera.camera_name if camera else None
    if camera is None:
        camera_status = "Unassigned"
    else:
        camera_status = "Online" if camera_manager.is_running(camera.id) else "Offline"

    current_occupancy: Optional[int] = None
    last_updated: Optional[datetime] = None

    if camera is not None:
        live = detection_manager.get_current(camera.id)
        if live and live.get("is_running"):
            current_occupancy = live["person_count"]
            last_updated = live.get("last_updated")
        else:
            latest_rec = (
                db.query(OccupancyRecord)
                .filter(OccupancyRecord.space_id == space.id)
                .order_by(OccupancyRecord.detected_at.desc())
                .first()
            )
            if latest_rec:
                current_occupancy = latest_rec.person_count
                last_updated = latest_rec.detected_at

    if current_occupancy is not None and space.capacity > 0:
        available_seats = max(0, space.capacity - current_occupancy)
        occupancy_percentage = round((current_occupancy / space.capacity) * 100.0, 1)
    else:
        available_seats = None
        occupancy_percentage = None

    is_stale = False
    if camera is not None and last_updated is not None:
        lu = (
            last_updated
            if last_updated.tzinfo is not None
            else last_updated.replace(tzinfo=timezone.utc)
        )
        age = (datetime.now(timezone.utc) - lu).total_seconds()
        is_stale = age > STALE_DATA_SECONDS

    room_status = determine_room_status(
        current_occupancy,
        space.capacity,
        camera_status=camera_status,
        is_stale=is_stale,
    )

    if generate_alerts:
        _sync_alert_condition(
            db,
            space.id,
            camera_id,
            "Room Full",
            room_status == "FULL",
            f"{space.space_name} ({space.room_number}) is FULL ({current_occupancy}/{space.capacity}).",
            "Critical",
        )
        _sync_alert_condition(
            db,
            space.id,
            camera_id,
            "High Occupancy",
            occupancy_percentage is not None and occupancy_percentage >= HIGH_OCCUPANCY_THRESHOLD and room_status != "FULL",
            f"{space.space_name} ({space.room_number}) is almost full ({occupancy_percentage}%).",
            "Warning",
        )
        _sync_alert_condition(
            db,
            space.id,
            camera_id,
            "Camera Offline",
            camera is not None and camera_status == "Offline",
            f"Camera '{camera_name}' assigned to {space.space_name} is offline.",
            "Warning",
        )
        _sync_alert_condition(
            db,
            space.id,
            camera_id,
            "Stale Occupancy Data",
            is_stale,
            f"Occupancy data for {space.space_name} has not been updated recently.",
            "Info",
        )

    return SpaceAvailabilityOut(
        space_id=space.id,
        space_name=space.space_name,
        space_type=space.space_type,
        building_name=space.building_name,
        floor_number=space.floor_number,
        room_number=space.room_number,
        department=space.department,
        room_capacity=space.capacity,
        current_occupancy=current_occupancy,
        available_seats=available_seats,
        occupancy_percentage=occupancy_percentage,
        room_status=room_status,
        camera_id=camera_id,
        camera_name=camera_name,
        camera_status=camera_status,
        last_updated=last_updated,
    )


def _filter_spaces_for_user(db: Session, current_user: User) -> List[Space]:
    query = db.query(Space).filter(Space.is_active == True)
    if current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        return [
            s for s in query.all() if (s.department or "").strip().lower() == dept
        ]
    return query.order_by(Space.id.asc()).all()


@router.get("/", response_model=List[SpaceAvailabilityOut])
def get_all_availability(
    department: Optional[str] = Query(default=None),
    space_type: Optional[str] = Query(default=None),
    room_status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _filter_spaces_for_user(db, current_user)
    results = []
    for sp in spaces:
        if department and sp.department.strip().lower() != department.strip().lower():
            continue
        if space_type and sp.space_type != space_type:
            continue
        item = compute_space_availability(db, sp, generate_alerts=True)
        if room_status and item.room_status != room_status:
            continue
        results.append(item)
    return results


@router.get("/summary", response_model=AvailabilitySummaryOut)
def get_availability_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _filter_spaces_for_user(db, current_user)
    items = [compute_space_availability(db, sp, generate_alerts=False) for sp in spaces]

    occupied_spaces = sum(
        1 for i in items if i.current_occupancy is not None and i.current_occupancy > 0
    )
    available_spaces = sum(
        1 for i in items if i.room_status in ("AVAILABLE", "PARTIALLY OCCUPIED")
    )
    full_rooms = sum(1 for i in items if i.room_status == "FULL")

    space_ids = [sp.id for sp in spaces]
    active_alerts = (
        db.query(OccupancyAlert)
        .filter(OccupancyAlert.space_id.in_(space_ids), OccupancyAlert.is_read == False)
        .count()
        if space_ids
        else 0
    )

    return AvailabilitySummaryOut(
        total_spaces=len(spaces),
        occupied_spaces=occupied_spaces,
        available_spaces=available_spaces,
        full_rooms=full_rooms,
        active_alerts=active_alerts,
    )


@router.get("/space/{space_id}", response_model=SpaceAvailabilityOut)
def get_space_availability(
    space_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")

    if current_user.role == "HOD" and current_user.department:
        if space.department.strip().lower() != current_user.department.strip().lower():
            raise HTTPException(
                status_code=403,
                detail="HOD can only view spaces in their own department",
            )

    return compute_space_availability(db, space, generate_alerts=True)
