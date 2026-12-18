from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..camera_manager import camera_manager
from ..database import get_db
from ..models import Booking, Camera, OccupancyAlert, OccupancyRecord, Space, User
from ..routers.availability import compute_space_availability

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard & Analytics"])


def _parse_date_range(
    range_type: str,
    start_date: Optional[str],
    end_date: Optional[str],
) -> tuple[datetime, datetime]:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    if range_type == "today":
        return today_start, now
    if range_type == "7d":
        return today_start - timedelta(days=7), now
    if range_type == "30d":
        return today_start - timedelta(days=30), now
    if range_type == "custom" and start_date and end_date:
        try:
            s = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            e = datetime.strptime(end_date, "%Y-%m-%d").replace(
                hour=23, minute=59, second=59, tzinfo=timezone.utc
            )
            return s, e
        except ValueError:
            pass
    return today_start - timedelta(days=7), now


def _get_permitted_spaces(db: Session, current_user: User) -> list[Space]:
    spaces = db.query(Space).filter(Space.is_active == True).all()
    if current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        return [s for s in spaces if (s.department or "").strip().lower() == dept]
    return spaces


def _get_permitted_bookings(db: Session, current_user: User) -> list[Booking]:
    bookings = db.query(Booking).order_by(Booking.created_at.desc()).all()
    if current_user.role == "Staff":
        return [b for b in bookings if b.booked_by == current_user.id]
    if current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        return [b for b in bookings if (b.department or "").strip().lower() == dept]
    return bookings


@router.get("/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _get_permitted_spaces(db, current_user)
    space_ids = [s.id for s in spaces]
    avail_list = [
        compute_space_availability(db, s, generate_alerts=False) for s in spaces
    ]

    classrooms = sum(1 for s in spaces if s.space_type == "Classroom")
    labs = sum(1 for s in spaces if s.space_type == "Laboratory")
    halls = sum(1 for s in spaces if s.space_type == "Seminar Hall")

    occupied_rooms = sum(
        1 for a in avail_list if a.current_occupancy is not None and a.current_occupancy > 0
    )
    available_rooms = sum(
        1 for a in avail_list if a.room_status in ("Empty", "Available")
    )
    full_rooms = sum(1 for a in avail_list if a.room_status == "Full")
    detected_people = sum(a.current_occupancy or 0 for a in avail_list)
    available_seats = sum(a.available_seats or 0 for a in avail_list)

    cameras = (
        db.query(Camera).filter(Camera.assigned_space_id.in_(space_ids)).all()
        if space_ids
        else []
    )
    active_cameras = sum(1 for c in cameras if camera_manager.is_running(c.id))

    active_alerts = (
        db.query(OccupancyAlert)
        .filter(OccupancyAlert.space_id.in_(space_ids), OccupancyAlert.is_read == False)
        .count()
        if space_ids
        else 0
    )

    bookings = _get_permitted_bookings(db, current_user)
    pending_bookings = sum(1 for b in bookings if b.status == "Pending")
    approved_bookings = sum(1 for b in bookings if b.status == "Approved")
    rejected_bookings = sum(1 for b in bookings if b.status == "Rejected")

    total_users = db.query(User).count() if current_user.role == "Admin" else None

    return {
        "role": current_user.role,
        "total_users": total_users,
        "total_spaces": len(spaces),
        "classrooms": classrooms,
        "laboratories": labs,
        "seminar_halls": halls,
        "active_cameras": active_cameras,
        "total_cameras": len(cameras),
        "occupied_rooms": occupied_rooms,
        "available_rooms": available_rooms,
        "full_rooms": full_rooms,
        "detected_people": detected_people,
        "available_seats": available_seats,
        "active_alerts": active_alerts,
        "total_bookings": len(bookings),
        "pending_bookings": pending_bookings,
        "approved_bookings": approved_bookings,
        "rejected_bookings": rejected_bookings,
    }


@router.get("/spaces")
def get_spaces_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _get_permitted_spaces(db, current_user)
    type_counts = {"Classroom": 0, "Laboratory": 0, "Seminar Hall": 0}
    dept_counts: dict[str, int] = {}

    for s in spaces:
        type_counts[s.space_type] = type_counts.get(s.space_type, 0) + 1
        dept = s.department or "Unassigned"
        dept_counts[dept] = dept_counts.get(dept, 0) + 1

    return {
        "room_type_distribution": [
            {"name": k, "value": v} for k, v in type_counts.items() if v > 0
        ],
        "department_usage": [
            {"department": k, "spaces": v} for k, v in dept_counts.items()
        ],
    }


@router.get("/occupancy")
def get_occupancy_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _get_permitted_spaces(db, current_user)
    data = []
    for s in spaces:
        avail = compute_space_availability(db, s, generate_alerts=False)
        data.append(
            {
                "space_name": s.space_name,
                "occupancy": avail.current_occupancy or 0,
                "capacity": s.capacity,
                "status": avail.room_status,
            }
        )
    return data


@router.get("/bookings")
def get_booking_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bookings = _get_permitted_bookings(db, current_user)
    counts = {"Pending": 0, "Approved": 0, "Rejected": 0, "Cancelled": 0}
    for b in bookings:
        counts[b.status] = counts.get(b.status, 0) + 1
    return [{"name": k, "value": v} for k, v in counts.items() if v > 0]


@router.get("/cameras")
def get_camera_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    spaces = _get_permitted_spaces(db, current_user)
    space_ids = [s.id for s in spaces]
    cameras = (
        db.query(Camera).filter(Camera.assigned_space_id.in_(space_ids)).all()
        if space_ids
        else []
    )
    online = sum(1 for c in cameras if camera_manager.is_running(c.id))
    offline = len(cameras) - online
    return [
        {"name": "Online", "value": online},
        {"name": "Offline", "value": offline},
    ]


@router.get("/trends")
def get_occupancy_trends(
    range_type: str = Query(default="7d"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    start_dt, end_dt = _parse_date_range(range_type, start_date, end_date)
    spaces = _get_permitted_spaces(db, current_user)
    space_ids = [s.id for s in spaces]
    if not space_ids:
        return []

    records = (
        db.query(OccupancyRecord)
        .filter(
            OccupancyRecord.space_id.in_(space_ids),
            OccupancyRecord.detected_at >= start_dt,
            OccupancyRecord.detected_at <= end_dt,
        )
        .order_by(OccupancyRecord.detected_at.asc())
        .all()
    )

    daily: dict[str, list[int]] = {}
    for r in records:
        day_str = r.detected_at.strftime("%Y-%m-%d")
        daily.setdefault(day_str, []).append(r.person_count)

    return [
        {
            "date": day,
            "avg_occupancy": round(sum(vals) / len(vals), 1),
            "peak_occupancy": max(vals),
        }
        for day, vals in sorted(daily.items())
    ]
