import csv
import io
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..camera_manager import camera_manager
from ..database import DATABASE_PATH
from ..models import (
    Booking,
    Camera,
    OccupancyAlert,
    OccupancyRecord,
    Space,
    User,
)

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: Any) -> str:
    if value is None:
        return ""
    text = str(value)
    if text.startswith(FORMULA_PREFIXES):
        return f"'{text}"
    return text


def generate_csv_bytes(rows: List[Dict[str, Any]]) -> bytes:
    output = io.StringIO()
    if rows:
        fieldnames = list(rows[0].keys())
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            safe_row = {k: sanitize_csv_cell(v) for k, v in row.items()}
            writer.writerow(safe_row)
    else:
        output.write("No records found\n")
    # UTF-8 with BOM for Excel compatibility
    return ("\ufeff" + output.getvalue()).encode("utf-8")


def _parse_dates(
    start_date: Optional[str], end_date: Optional[str]
) -> tuple[Optional[datetime], Optional[datetime]]:
    start_dt = None
    end_dt = None
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d").replace(
                tzinfo=timezone.utc
            )
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Invalid start_date. Use YYYY-MM-DD."
            )
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d").replace(
                hour=23, minute=59, second=59, tzinfo=timezone.utc
            )
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Invalid end_date. Use YYYY-MM-DD."
            )
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(
            status_code=400, detail="start_date cannot be after end_date."
        )
    return start_dt, end_dt


def _permitted_spaces(db: Session, current_user: User) -> List[Space]:
    spaces = db.query(Space).order_by(Space.id.asc()).all()
    if current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        return [s for s in spaces if (s.department or "").strip().lower() == dept]
    return spaces


def get_spaces_report(
    db: Session,
    current_user: User,
    department: Optional[str] = None,
    space_type: Optional[str] = None,
) -> List[Dict[str, Any]]:
    spaces = _permitted_spaces(db, current_user)
    rows = []
    for s in spaces:
        if department and s.department.strip().lower() != department.strip().lower():
            continue
        if space_type and s.space_type != space_type:
            continue
        rows.append(
            {
                "ID": s.id,
                "Space Name": s.space_name,
                "Type": s.space_type,
                "Building": s.building_name,
                "Floor": s.floor_number,
                "Room Number": s.room_number,
                "Capacity": s.capacity,
                "Department": s.department,
                "Facilities": s.facilities or "",
                "Status": "Active" if s.is_active else "Inactive",
            }
        )
    return rows


def get_users_report(
    db: Session,
    current_user: User,
    department: Optional[str] = None,
) -> List[Dict[str, Any]]:
    if current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Only Admin can access the User / Staff Report.",
        )
    users = db.query(User).order_by(User.id.asc()).all()
    rows = []
    for u in users:
        if department and (u.department or "").strip().lower() != department.strip().lower():
            continue
        rows.append(
            {
                "ID": u.id,
                "Full Name": u.full_name,
                "Email": u.email,
                "Role": u.role,
                "Department": u.department or "",
                "Status": "Active" if u.is_active else "Inactive",
                "Created At": u.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            }
        )
    return rows


def get_cameras_report(
    db: Session,
    current_user: User,
    camera_status: Optional[str] = None,
) -> List[Dict[str, Any]]:
    spaces = _permitted_spaces(db, current_user)
    space_map = {s.id: s for s in spaces}
    cameras = db.query(Camera).order_by(Camera.id.asc()).all()

    rows = []
    for c in cameras:
        if current_user.role == "HOD" and c.assigned_space_id not in space_map:
            continue
        live_status = "Online" if camera_manager.is_running(c.id) else "Offline"
        if camera_status and live_status.lower() != camera_status.strip().lower():
            continue
        sp = space_map.get(c.assigned_space_id)
        rows.append(
            {
                "ID": c.id,
                "Camera Name": c.camera_name,
                "Type": c.camera_type,
                "Device Index": c.device_index,
                "Assigned Space": sp.space_name if sp else "Unassigned",
                "Location": c.location or "",
                "Status": live_status,
            }
        )
    return rows


def get_occupancy_report(
    db: Session,
    current_user: User,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    space_id: Optional[int] = None,
    camera_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    start_dt, end_dt = _parse_dates(start_date, end_date)
    spaces = _permitted_spaces(db, current_user)
    space_map = {s.id: s.space_name for s in spaces}
    allowed_ids = list(space_map.keys())
    if not allowed_ids:
        return []

    query = db.query(OccupancyRecord).filter(OccupancyRecord.space_id.in_(allowed_ids))
    if start_dt:
        query = query.filter(OccupancyRecord.detected_at >= start_dt)
    if end_dt:
        query = query.filter(OccupancyRecord.detected_at <= end_dt)
    if space_id:
        query = query.filter(OccupancyRecord.space_id == space_id)
    if camera_id:
        query = query.filter(OccupancyRecord.camera_id == camera_id)

    records = query.order_by(OccupancyRecord.detected_at.desc()).limit(1000).all()
    return [
        {
            "ID": r.id,
            "Space": space_map.get(r.space_id, f"Space #{r.space_id}"),
            "Camera ID": r.camera_id,
            "Detected People": r.person_count,
            "Capacity": r.room_capacity,
            "Available Seats": r.available_seats,
            "Occupancy %": r.occupancy_percentage,
            "Detected At": r.detected_at.strftime("%Y-%m-%d %H:%M:%S"),
        }
        for r in records
    ]


def get_bookings_report(
    db: Session,
    current_user: User,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    department: Optional[str] = None,
    booking_status: Optional[str] = None,
    space_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    _parse_dates(start_date, end_date)
    spaces = {s.id: s.space_name for s in db.query(Space).all()}
    users = {u.id: u.full_name for u in db.query(User).all()}

    query = db.query(Booking)
    if current_user.role == "Staff":
        query = query.filter(Booking.booked_by == current_user.id)
    elif current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        all_b = query.order_by(Booking.created_at.desc()).all()
        bookings = [b for b in all_b if (b.department or "").strip().lower() == dept]
    else:
        bookings = query.order_by(Booking.created_at.desc()).all()

    if current_user.role == "Staff":
        bookings = query.order_by(Booking.created_at.desc()).all()

    rows = []
    for b in bookings:
        if start_date and b.booking_date < start_date:
            continue
        if end_date and b.booking_date > end_date:
            continue
        if department and b.department.strip().lower() != department.strip().lower():
            continue
        if booking_status and b.status.lower() != booking_status.strip().lower():
            continue
        if space_id and b.space_id != space_id:
            continue
        rows.append(
            {
                "Reference": b.booking_reference,
                "Space": spaces.get(b.space_id, f"Space #{b.space_id}"),
                "Booked By": users.get(b.booked_by, f"User #{b.booked_by}"),
                "Department": b.department,
                "Date": b.booking_date,
                "Start": b.start_time,
                "End": b.end_time,
                "Attendees": b.expected_attendees,
                "Purpose": b.purpose,
                "Status": b.status,
            }
        )
    return rows


def get_alerts_report(
    db: Session,
    current_user: User,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    space_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    start_dt, end_dt = _parse_dates(start_date, end_date)
    spaces = _permitted_spaces(db, current_user)
    space_map = {s.id: s.space_name for s in spaces}
    allowed_ids = list(space_map.keys())
    if not allowed_ids:
        return []

    query = db.query(OccupancyAlert).filter(OccupancyAlert.space_id.in_(allowed_ids))
    if start_dt:
        query = query.filter(OccupancyAlert.created_at >= start_dt)
    if end_dt:
        query = query.filter(OccupancyAlert.created_at <= end_dt)
    if space_id:
        query = query.filter(OccupancyAlert.space_id == space_id)

    alerts = query.order_by(OccupancyAlert.created_at.desc()).limit(1000).all()
    return [
        {
            "ID": a.id,
            "Space": space_map.get(a.space_id, f"Space #{a.space_id}"),
            "Type": a.alert_type,
            "Severity": a.severity,
            "Message": a.alert_message,
            "Read": "Yes" if a.is_read else "No",
            "Created At": a.created_at.strftime("%Y-%m-%d %H:%M:%S"),
        }
        for a in alerts
    ]


def get_period_summary_report(
    db: Session,
    current_user: User,
    period: str,
) -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    if period == "daily":
        start_dt = now.replace(hour=0, minute=0, second=0, microsecond=0)
        label = "Daily Summary (Today)"
    elif period == "weekly":
        start_dt = now - timedelta(days=7)
        label = "Weekly Summary (Last 7 Days)"
    else:
        start_dt = now - timedelta(days=30)
        label = "Monthly Summary (Last 30 Days)"

    spaces = _permitted_spaces(db, current_user)
    space_ids = [s.id for s in spaces]

    occ_count = (
        db.query(OccupancyRecord)
        .filter(
            OccupancyRecord.space_id.in_(space_ids),
            OccupancyRecord.detected_at >= start_dt,
        )
        .count()
        if space_ids
        else 0
    )
    alert_count = (
        db.query(OccupancyAlert)
        .filter(
            OccupancyAlert.space_id.in_(space_ids),
            OccupancyAlert.created_at >= start_dt,
        )
        .count()
        if space_ids
        else 0
    )
    bookings = get_bookings_report(
        db,
        current_user,
        start_date=start_dt.strftime("%Y-%m-%d"),
        end_date=now.strftime("%Y-%m-%d"),
    )

    return [
        {
            "Report Period": label,
            "Accessible Spaces": len(spaces),
            "Occupancy Snapshots": occ_count,
            "Bookings": len(bookings),
            "Alerts Generated": alert_count,
            "Generated At": now.strftime("%Y-%m-%d %H:%M:%S"),
        }
    ]


def create_sqlite_backup() -> str:
    backup_dir = os.path.join(os.path.dirname(DATABASE_PATH), "backups")
    os.makedirs(backup_dir, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_filename = f"smartspace_backup_{timestamp}.db"
    backup_path = os.path.join(backup_dir, backup_filename)

    src_conn = sqlite3.connect(DATABASE_PATH)
    dst_conn = sqlite3.connect(backup_path)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    return backup_filename
