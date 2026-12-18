from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import OccupancyAlert, Space, User
from ..schemas import OccupancyAlertOut

router = APIRouter(prefix="/api/alerts", tags=["Occupancy Alerts"])


def _allowed_space_ids(db: Session, current_user: User) -> List[int]:
    spaces = db.query(Space).all()
    if current_user.role == "HOD" and current_user.department:
        dept = current_user.department.strip().lower()
        return [s.id for s in spaces if (s.department or "").strip().lower() == dept]
    return [s.id for s in spaces]


def _attach_space_names(db: Session, alerts: List[OccupancyAlert]) -> List[OccupancyAlertOut]:
    space_map = {s.id: s.space_name for s in db.query(Space).all()}
    result = []
    for a in alerts:
        out = OccupancyAlertOut.model_validate(a)
        out.space_name = space_map.get(a.space_id, "Unknown Space")
        result.append(out)
    return result


@router.get("/", response_model=List[OccupancyAlertOut])
def list_alerts(
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    space_ids = _allowed_space_ids(db, current_user)
    if not space_ids:
        return []
    query = db.query(OccupancyAlert).filter(OccupancyAlert.space_id.in_(space_ids))
    if unread_only:
        query = query.filter(OccupancyAlert.is_read == False)
    alerts = query.order_by(OccupancyAlert.created_at.desc()).limit(100).all()
    return _attach_space_names(db, alerts)


@router.get("/history", response_model=List[OccupancyAlertOut])
def get_alert_history(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    space_ids = _allowed_space_ids(db, current_user)
    if not space_ids:
        return []
    alerts = (
        db.query(OccupancyAlert)
        .filter(OccupancyAlert.space_id.in_(space_ids))
        .order_by(OccupancyAlert.created_at.desc())
        .limit(limit)
        .all()
    )
    return _attach_space_names(db, alerts)


@router.put("/read-all")
def mark_all_alerts_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    space_ids = _allowed_space_ids(db, current_user)
    if space_ids:
        db.query(OccupancyAlert).filter(
            OccupancyAlert.space_id.in_(space_ids), OccupancyAlert.is_read == False
        ).update({"is_read": True}, synchronize_session=False)
        db.commit()
    return {"message": "All alerts marked as read"}


@router.get("/{alert_id}", response_model=OccupancyAlertOut)
def get_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alert = db.query(OccupancyAlert).filter(OccupancyAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    space_ids = _allowed_space_ids(db, current_user)
    if alert.space_id not in space_ids:
        raise HTTPException(status_code=403, detail="Not authorized to view this alert")
    return _attach_space_names(db, [alert])[0]


@router.put("/{alert_id}/read", response_model=OccupancyAlertOut)
def mark_alert_read(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alert = db.query(OccupancyAlert).filter(OccupancyAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    space_ids = _allowed_space_ids(db, current_user)
    if alert.space_id not in space_ids:
        raise HTTPException(status_code=403, detail="Not authorized to update this alert")
    alert.is_read = True
    db.commit()
    db.refresh(alert)
    return _attach_space_names(db, [alert])[0]
