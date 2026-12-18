import uuid
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..database import get_db
from ..models import Booking, Space, User
from ..schemas import BookingActionRequest, BookingCreate, BookingOut

router = APIRouter(prefix="/api/bookings", tags=["Room Bookings"])


def _enrich_bookings(db: Session, bookings: List[Booking]) -> List[BookingOut]:
    space_map = {s.id: s.space_name for s in db.query(Space).all()}
    user_map = {u.id: u.full_name for u in db.query(User).all()}
    result = []
    for b in bookings:
        out = BookingOut.model_validate(b)
        out.space_name = space_map.get(b.space_id, f"Space #{b.space_id}")
        out.booked_by_name = user_map.get(b.booked_by, f"User #{b.booked_by}")
        result.append(out)
    return result


def _validate_date_and_times(booking_date: str, start_time: str, end_time: str):
    try:
        datetime.strptime(booking_date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(
            status_code=400, detail="Invalid booking_date format. Use YYYY-MM-DD."
        )
    if start_time >= end_time:
        raise HTTPException(
            status_code=400, detail="start_time must be earlier than end_time."
        )


@router.get("/", response_model=List[BookingOut])
def list_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Booking)
    if current_user.role == "Staff":
        query = query.filter(Booking.booked_by == current_user.id)
    elif current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        all_bookings = query.order_by(Booking.created_at.desc()).all()
        filtered = [
            b for b in all_bookings if (b.department or "").strip().lower() == dept
        ]
        return _enrich_bookings(db, filtered)

    bookings = query.order_by(Booking.created_at.desc()).all()
    return _enrich_bookings(db, bookings)


@router.get("/my", response_model=List[BookingOut])
def get_my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bookings = (
        db.query(Booking)
        .filter(Booking.booked_by == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    return _enrich_bookings(db, bookings)


@router.get("/{booking_id}", response_model=BookingOut)
def get_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if current_user.role == "Staff" and booking.booked_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this booking")
    if current_user.role == "HOD" and current_user.department:
        if booking.department.strip().lower() != current_user.department.strip().lower():
            raise HTTPException(
                status_code=403, detail="Not authorized to view this department booking"
            )

    return _enrich_bookings(db, [booking])[0]


@router.post("/", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _validate_date_and_times(payload.booking_date, payload.start_time, payload.end_time)

    space = db.query(Space).filter(Space.id == payload.space_id).first()
    if not space:
        raise HTTPException(status_code=404, detail="Selected space not found")
    if not space.is_active:
        raise HTTPException(status_code=400, detail="Selected space is inactive")
    if payload.expected_attendees > space.capacity:
        raise HTTPException(
            status_code=400,
            detail=f"Expected attendees ({payload.expected_attendees}) exceed room capacity ({space.capacity}).",
        )

    # Conflict prevention for Pending & Approved bookings
    conflict = (
        db.query(Booking)
        .filter(
            Booking.space_id == payload.space_id,
            Booking.booking_date == payload.booking_date,
            Booking.status.in_(["Pending", "Approved"]),
            Booking.start_time < payload.end_time,
            Booking.end_time > payload.start_time,
        )
        .first()
    )
    if conflict:
        raise HTTPException(
            status_code=409,
            detail=f"Room is already booked ({conflict.start_time} - {conflict.end_time}) on {payload.booking_date}.",
        )

    ref = f"BK-{uuid.uuid4().hex[:8].upper()}"
    new_booking = Booking(
        booking_reference=ref,
        space_id=payload.space_id,
        booked_by=current_user.id,
        department=payload.department.strip(),
        purpose=payload.purpose.strip(),
        expected_attendees=payload.expected_attendees,
        booking_date=payload.booking_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        status="Pending",
    )
    db.add(new_booking)
    db.commit()
    db.refresh(new_booking)
    return _enrich_bookings(db, [new_booking])[0]


def _check_hod_booking_permission(current_user: User, booking: Booking):
    if current_user.role == "HOD":
        user_dept = (current_user.department or "").strip().lower()
        b_dept = (booking.department or "").strip().lower()
        if not user_dept or user_dept != b_dept:
            raise HTTPException(
                status_code=403,
                detail="HOD can only manage bookings within their own department",
            )


@router.put("/{booking_id}/approve", response_model=BookingOut)
def approve_booking(
    booking_id: int,
    payload: BookingActionRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    _check_hod_booking_permission(current_user, booking)

    if booking.status != "Pending":
        raise HTTPException(
            status_code=400, detail=f"Cannot approve a {booking.status} booking"
        )

    booking.status = "Approved"
    if payload and payload.remarks:
        booking.remarks = payload.remarks.strip()
    db.commit()
    db.refresh(booking)
    return _enrich_bookings(db, [booking])[0]


@router.put("/{booking_id}/reject", response_model=BookingOut)
def reject_booking(
    booking_id: int,
    payload: BookingActionRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    _check_hod_booking_permission(current_user, booking)

    if booking.status != "Pending":
        raise HTTPException(
            status_code=400, detail=f"Cannot reject a {booking.status} booking"
        )

    booking.status = "Rejected"
    if payload and payload.remarks:
        booking.remarks = payload.remarks.strip()
    db.commit()
    db.refresh(booking)
    return _enrich_bookings(db, [booking])[0]


@router.put("/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    payload: BookingActionRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if current_user.role == "Staff":
        if booking.booked_by != current_user.id:
            raise HTTPException(
                status_code=403, detail="Staff can only cancel their own bookings"
            )
        if booking.status != "Pending":
            raise HTTPException(
                status_code=403,
                detail="Staff can only cancel Pending bookings",
            )
    elif current_user.role == "HOD":
        _check_hod_booking_permission(current_user, booking)

    if booking.status in ("Cancelled", "Rejected"):
        raise HTTPException(
            status_code=400, detail=f"Booking is already {booking.status}"
        )

    booking.status = "Cancelled"
    if payload and payload.remarks:
        booking.remarks = payload.remarks.strip()
    db.commit()
    db.refresh(booking)
    return _enrich_bookings(db, [booking])[0]
