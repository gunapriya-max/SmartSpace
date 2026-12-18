import os
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..database import get_db
from ..models import Space, User
from ..schemas import SpaceCreate, SpaceOut, SpaceUpdate

router = APIRouter(prefix="/api/spaces", tags=["Spaces"])


def _check_hod_department(user: User, department: str):
    if user.role == "HOD":
        user_dept = (user.department or "").strip().lower()
        target_dept = department.strip().lower()
        if not user_dept or user_dept != target_dept:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="HOD can only manage spaces belonging to their own department",
            )


@router.get("/", response_model=List[SpaceOut])
def list_spaces(
    search: Optional[str] = Query(default=None),
    space_type: Optional[str] = Query(default=None),
    department: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    query = db.query(Space)

    if search:
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(Space.space_name).like(term)
            | func.lower(Space.room_number).like(term)
        )

    if space_type:
        query = query.filter(Space.space_type == space_type)

    if department:
        query = query.filter(func.lower(Space.department) == department.strip().lower())

    return query.order_by(Space.id.desc()).all()


@router.get("/{space_id}", response_model=SpaceOut)
def get_space(
    space_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Space not found",
        )
    return space


@router.post("/", response_model=SpaceOut, status_code=status.HTTP_201_CREATED)
def create_space(
    payload: SpaceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    _check_hod_department(current_user, payload.department)

    duplicate = (
        db.query(Space)
        .filter(
            func.lower(Space.building_name) == payload.building_name.strip().lower(),
            func.lower(Space.room_number) == payload.room_number.strip().lower(),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A space with this building name and room number already exists",
        )

    new_space = Space(
        space_name=payload.space_name.strip(),
        space_type=payload.space_type,
        building_name=payload.building_name.strip(),
        floor_number=payload.floor_number.strip(),
        room_number=payload.room_number.strip(),
        capacity=payload.capacity,
        department=payload.department.strip(),
        facilities=payload.facilities.strip() if payload.facilities else None,
        description=payload.description.strip() if payload.description else None,
        panorama_url=payload.panorama_url.strip() if payload.panorama_url else None,
        is_active=payload.is_active,
    )
    db.add(new_space)
    db.commit()
    db.refresh(new_space)
    return new_space


@router.put("/{space_id}", response_model=SpaceOut)
def update_space(
    space_id: int,
    payload: SpaceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Space not found",
        )

    _check_hod_department(current_user, space.department)
    if payload.department is not None:
        _check_hod_department(current_user, payload.department)

    new_building = (
        payload.building_name.strip()
        if payload.building_name is not None
        else space.building_name
    )
    new_room = (
        payload.room_number.strip()
        if payload.room_number is not None
        else space.room_number
    )

    duplicate = (
        db.query(Space)
        .filter(
            func.lower(Space.building_name) == new_building.lower(),
            func.lower(Space.room_number) == new_room.lower(),
            Space.id != space_id,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Another space with this building name and room number already exists",
        )

    if payload.space_name is not None:
        space.space_name = payload.space_name.strip()
    if payload.space_type is not None:
        space.space_type = payload.space_type
    if payload.building_name is not None:
        space.building_name = new_building
    if payload.floor_number is not None:
        space.floor_number = payload.floor_number.strip()
    if payload.room_number is not None:
        space.room_number = new_room
    if payload.capacity is not None:
        space.capacity = payload.capacity
    if payload.department is not None:
        space.department = payload.department.strip()
    if payload.facilities is not None:
        space.facilities = payload.facilities.strip() if payload.facilities else None
    if payload.description is not None:
        space.description = payload.description.strip() if payload.description else None
    if payload.panorama_url is not None:
        space.panorama_url = payload.panorama_url.strip() if payload.panorama_url else None
    if payload.is_active is not None:
        space.is_active = payload.is_active

    db.commit()
    db.refresh(space)
    return space


@router.delete("/{space_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_space(
    space_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Space not found",
        )

    _check_hod_department(current_user, space.department)

    db.delete(space)
    db.commit()
    return None


@router.post("/{space_id}/panorama", response_model=SpaceOut)
async def upload_space_panorama(
    space_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["Admin", "HOD"])),
):
    space = db.query(Space).filter(Space.id == space_id).first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Space not found",
        )

    _check_hod_department(current_user, space.department)

    if file.content_type not in ("image/jpeg", "image/png", "image/jpg"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG and PNG panorama images are supported.",
        )

    ext = "png" if file.content_type == "image/png" else "jpg"
    upload_dir = (
        "/tmp/uploads"
        if os.getenv("VERCEL")
        else os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
            "uploads",
        )
    )
    os.makedirs(upload_dir, exist_ok=True)

    filename = f"panorama_space_{space_id}.{ext}"
    file_path = os.path.join(upload_dir, filename)
    content = await file.read()
    with open(file_path, "wb") as f:
        f.write(content)

    space.panorama_url = f"/uploads/{filename}"
    db.commit()
    db.refresh(space)
    return space
