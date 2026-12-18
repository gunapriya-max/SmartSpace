from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..database import get_db
from ..models import (
    Booking,
    Camera,
    OccupancyAlert,
    OccupancyRecord,
    Space,
    User,
)
from ..services.report_service import (
    create_sqlite_backup,
    generate_csv_bytes,
    get_alerts_report,
    get_bookings_report,
    get_cameras_report,
    get_occupancy_report,
    get_period_summary_report,
    get_spaces_report,
    get_users_report,
)

router = APIRouter(prefix="/api/reports", tags=["Reports & Data Management"])

REPORT_FILENAMES = {
    "spaces": "smartspace_spaces_report.csv",
    "users": "smartspace_users_report.csv",
    "cameras": "smartspace_camera_report.csv",
    "occupancy": "smartspace_occupancy_report.csv",
    "bookings": "smartspace_bookings_report.csv",
    "alerts": "smartspace_alerts_report.csv",
    "daily": "smartspace_daily_summary.csv",
    "weekly": "smartspace_weekly_summary.csv",
    "monthly": "smartspace_monthly_summary.csv",
}


@router.get("/summary")
def get_data_management_summary(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return {
        "database_status": "Connected (SQLite)",
        "total_users": db.query(User).count(),
        "total_spaces": db.query(Space).count(),
        "total_cameras": db.query(Camera).count(),
        "total_bookings": db.query(Booking).count(),
        "total_occupancy_records": db.query(OccupancyRecord).count(),
        "total_alerts": db.query(OccupancyAlert).count(),
    }


@router.get("/spaces")
def report_spaces(
    department: Optional[str] = Query(default=None),
    space_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_spaces_report(db, current_user, department, space_type)


@router.get("/users")
def report_users(
    department: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_users_report(db, current_user, department)


@router.get("/cameras")
def report_cameras(
    camera_status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_cameras_report(db, current_user, camera_status)


@router.get("/occupancy")
def report_occupancy(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    space_id: Optional[int] = Query(default=None),
    camera_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_occupancy_report(
        db, current_user, start_date, end_date, space_id, camera_id
    )


@router.get("/bookings")
def report_bookings(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    booking_status: Optional[str] = Query(default=None),
    space_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_bookings_report(
        db, current_user, start_date, end_date, department, booking_status, space_id
    )


@router.get("/alerts")
def report_alerts(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    space_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_alerts_report(db, current_user, start_date, end_date, space_id)


@router.get("/period/{period}")
def report_period_summary(
    period: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if period not in ("daily", "weekly", "monthly"):
        raise HTTPException(status_code=400, detail="Invalid period. Use daily, weekly, or monthly.")
    return get_period_summary_report(db, current_user, period)


@router.get("/export/{report_type}")
def export_report_csv(
    report_type: str,
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    space_type: Optional[str] = Query(default=None),
    space_id: Optional[int] = Query(default=None),
    camera_id: Optional[int] = Query(default=None),
    booking_status: Optional[str] = Query(default=None),
    camera_status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if report_type not in REPORT_FILENAMES:
        raise HTTPException(status_code=400, detail="Invalid report type")

    if report_type == "spaces":
        rows = get_spaces_report(db, current_user, department, space_type)
    elif report_type == "users":
        rows = get_users_report(db, current_user, department)
    elif report_type == "cameras":
        rows = get_cameras_report(db, current_user, camera_status)
    elif report_type == "occupancy":
        rows = get_occupancy_report(
            db, current_user, start_date, end_date, space_id, camera_id
        )
    elif report_type == "bookings":
        rows = get_bookings_report(
            db, current_user, start_date, end_date, department, booking_status, space_id
        )
    elif report_type == "alerts":
        rows = get_alerts_report(db, current_user, start_date, end_date, space_id)
    else:
        rows = get_period_summary_report(db, current_user, report_type)

    csv_bytes = generate_csv_bytes(rows)
    filename = REPORT_FILENAMES[report_type]
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/backup")
def backup_database(
    _admin: User = Depends(require_roles(["Admin"])),
):
    try:
        filename = create_sqlite_backup()
        return {
            "message": "SQLite database backup created successfully.",
            "backup_file": filename,
        }
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Database backup failed: {str(exc)}"
        )
