from typing import List, Optional
from sqlalchemy.orm import Session

from ..models import Space, User
from ..routers.availability import compute_space_availability
from ..schemas import RecommendationRequest, RecommendationResponse, RecommendedSpaceOut


def _has_approved_booking_conflict(
    db: Session,
    space_id: int,
    booking_date: Optional[str],
    start_time: Optional[str],
    end_time: Optional[str],
) -> bool:
    if not (booking_date and start_time and end_time):
        return False
    try:
        from ..models import Booking
    except ImportError:
        return False

    conflict = (
        db.query(Booking)
        .filter(
            Booking.space_id == space_id,
            Booking.booking_date == booking_date,
            Booking.status == "Approved",
            Booking.start_time < end_time,
            Booking.end_time > start_time,
        )
        .first()
    )
    return conflict is not None


def _evaluate_space(
    db: Session,
    space: Space,
    req: RecommendationRequest,
    current_user: User,
    req_facilities: List[str],
    target_dept: str,
) -> tuple[RecommendedSpaceOut, bool]:
    space_dept = (space.department or "").strip().lower()
    space_fac_text = (space.facilities or "").lower()

    available_facs = [f for f in req_facilities if f.lower() in space_fac_text]
    missing_facs = [f for f in req_facilities if f.lower() not in space_fac_text]

    has_conflict = _has_approved_booking_conflict(
        db, space.id, req.booking_date, req.start_time, req.end_time
    )

    avail = compute_space_availability(db, space, generate_alerts=False)
    cap_ok = space.capacity >= req.required_capacity
    not_full = avail.room_status != "FULL"
    seats_ok = avail.available_seats is None or avail.available_seats >= req.required_capacity

    is_exact = (
        cap_ok
        and not_full
        and seats_ok
        and not has_conflict
        and len(missing_facs) == 0
        and (not target_dept or space_dept == target_dept)
    )

    # Weighted Scoring (100 points max)
    cap_score = (
        round(35.0 * (req.required_capacity / space.capacity), 1)
        if cap_ok and space.capacity > 0
        else round(10.0 * (space.capacity / max(1, req.required_capacity)), 1)
    )
    fac_score = (
        round(25.0 * (len(available_facs) / len(req_facilities)), 1)
        if req_facilities
        else 25.0
    )
    user_dept = (current_user.department or "").strip().lower()
    dept_score = (
        15.0
        if (target_dept and space_dept == target_dept)
        or (user_dept and space_dept == user_dept)
        else 5.0
    )
    occ_score = 15.0 if avail.room_status in ("AVAILABLE", "PARTIALLY OCCUPIED") else 5.0
    booking_score = 0.0 if has_conflict else 10.0

    total_score = round(cap_score + fac_score + dept_score + occ_score + booking_score, 1)

    if is_exact:
        reason = f"Exact match: Fits {req.required_capacity}/{space.capacity} capacity, Status: {avail.room_status}"
        if req_facilities:
            reason += ", all requested facilities available"
    else:
        parts = []
        if not cap_ok:
            parts.append(f"Insufficient capacity ({space.capacity} < {req.required_capacity})")
        else:
            parts.append(f"Capacity {space.capacity} sufficient")
        if req_facilities:
            parts.append(
                f"{len(available_facs)} out of {len(req_facilities)} facilities available"
            )
            if missing_facs:
                parts.append(f"Missing: {', '.join(missing_facs)}")
        if has_conflict:
            parts.append("Has approved booking conflict at requested time")
        if avail.room_status == "FULL":
            parts.append("Currently FULL")
        reason = "Recommended Alternative – " + "; ".join(parts)

    item = RecommendedSpaceOut(
        space_id=space.id,
        space_name=space.space_name,
        space_type=space.space_type,
        building_name=space.building_name,
        floor_number=space.floor_number,
        room_number=space.room_number,
        capacity=space.capacity,
        department=space.department,
        facilities=space.facilities,
        panorama_url=space.panorama_url,
        recommendation_score=total_score,
        reason=reason,
        is_exact_match=is_exact,
        available_facilities=available_facs,
        missing_facilities=missing_facs,
        current_occupancy=avail.current_occupancy,
        available_seats=avail.available_seats,
        availability_status=avail.room_status,
    )
    return item, is_exact


def recommend_spaces(
    db: Session,
    req: RecommendationRequest,
    current_user: User,
) -> RecommendationResponse:
    all_active = db.query(Space).filter(Space.is_active == True).all()
    if not all_active:
        return RecommendationResponse(
            recommendations=[],
            is_exact_match=False,
            message="No active spaces exist in the database. Please add spaces first.",
        )

    target_dept = (req.department or "").strip().lower()
    if current_user.role == "HOD":
        hod_dept = (current_user.department or "").strip().lower()
        if target_dept and target_dept != hod_dept:
            return RecommendationResponse(
                recommendations=[],
                is_exact_match=False,
                message="HOD can only request recommendations for their own department.",
            )
        target_dept = hod_dept

    req_facilities = [f.strip() for f in (req.required_facilities or []) if f.strip()]

    # Filter by space_type first; if none, fall back to all active spaces for alternatives
    candidates = [s for s in all_active if s.space_type == req.space_type]
    if not candidates:
        candidates = all_active

    if current_user.role == "HOD":
        candidates = [
            s for s in candidates if (s.department or "").strip().lower() == target_dept
        ]

    exact_matches: List[RecommendedSpaceOut] = []
    alternatives: List[RecommendedSpaceOut] = []

    for space in candidates:
        item, is_exact = _evaluate_space(
            db, space, req, current_user, req_facilities, target_dept
        )
        if is_exact:
            exact_matches.append(item)
        else:
            alternatives.append(item)

    if exact_matches:
        exact_matches.sort(key=lambda x: x.recommendation_score, reverse=True)
        return RecommendationResponse(
            recommendations=exact_matches,
            is_exact_match=True,
            message=f"Found {len(exact_matches)} exact matching {req.space_type}(s).",
        )

    # Sort alternatives by: sufficient capacity first, then score
    alternatives.sort(
        key=lambda x: (x.capacity >= req.required_capacity, x.recommendation_score),
        reverse=True,
    )

    if alternatives:
        return RecommendationResponse(
            recommendations=alternatives[:5],
            is_exact_match=False,
            message="No Exact Match Found – Here Are Alternative Rooms",
        )

    return RecommendationResponse(
        recommendations=[],
        is_exact_match=False,
        message="No suitable rooms or alternatives found. Try changing the date, time, building, or facility requirements.",
    )
