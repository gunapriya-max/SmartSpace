import os
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import hash_password, require_roles
from ..database import SessionLocal, get_db
from ..models import Booking, Space, User

router = APIRouter(prefix="/api/demo", tags=["Demo Data"])


def seed_demo_data(force_reset: bool = False):
    db = SessionLocal()
    try:
        if force_reset:
            db.query(Booking).delete()
            db.query(Space).delete()
            db.commit()

        # 1. Seed Demo Users (Admin, HOD, Staff) idempotently
        demo_users = [
            {
                "full_name": os.getenv("INITIAL_ADMIN_NAME", "System Admin"),
                "email": os.getenv("INITIAL_ADMIN_EMAIL", "admin@smartspace.edu"),
                "password": os.getenv("INITIAL_ADMIN_PASSWORD", "Admin@123"),
                "role": "Admin",
                "department": "Administration",
            },
            {
                "full_name": "Dr. Priya Sharma (HOD)",
                "email": "hod@smartspace.edu",
                "password": "Hod@123",
                "role": "HOD",
                "department": "Computer Science",
            },
            {
                "full_name": "Prof. Rahul Verma (Staff)",
                "email": "staff@smartspace.edu",
                "password": "Staff@123",
                "role": "Staff",
                "department": "Computer Science",
            },
        ]

        for u in demo_users:
            existing = db.query(User).filter(User.email == u["email"]).first()
            if not existing:
                db.add(
                    User(
                        full_name=u["full_name"],
                        email=u["email"],
                        hashed_password=hash_password(u["password"]),
                        role=u["role"],
                        department=u["department"],
                        is_active=True,
                    )
                )
        db.commit()

        # 2. Seed Demo Spaces if empty
        if db.query(Space).count() == 0:
            demo_spaces = [
                Space(
                    space_name="AI & Robotics Lab",
                    space_type="Computer Lab",
                    building_name="Tech Block",
                    floor_number="2nd Floor",
                    room_number="204",
                    capacity=40,
                    department="Computer Science",
                    facilities="Projector, AC, 40 PCs, Smart Board",
                    description="Primary AI & Machine Learning laboratory",
                    is_active=True,
                ),
                Space(
                    space_name="Lecture Hall 101",
                    space_type="Classroom",
                    building_name="Main Block",
                    floor_number="1st Floor",
                    room_number="101",
                    capacity=60,
                    department="Computer Science",
                    facilities="Projector, Whiteboard, Mic",
                    description="Standard undergraduate classroom",
                    is_active=True,
                ),
                Space(
                    space_name="Central Seminar Hall",
                    space_type="Seminar Hall",
                    building_name="Admin Block",
                    floor_number="Ground Floor",
                    room_number="SH-01",
                    capacity=150,
                    department="Administration",
                    facilities="Projector, AC, Audio System, Stage",
                    description="Main seminar and guest lecture hall",
                    is_active=True,
                ),
                Space(
                    space_name="Electronics & IoT Lab",
                    space_type="Electronics Lab",
                    building_name="Engineering Block",
                    floor_number="3rd Floor",
                    room_number="305",
                    capacity=35,
                    department="Electronics",
                    facilities="Oscilloscopes, Soldering Stations, AC",
                    description="Embedded systems and IoT lab",
                    is_active=True,
                ),
            ]
            db.add_all(demo_spaces)
            db.commit()

        # 3. Seed a sample booking if empty
        if db.query(Booking).count() == 0:
            first_space = db.query(Space).first()
            staff_user = db.query(User).filter(User.email == "staff@smartspace.edu").first()
            if first_space and staff_user:
                db.add(
                    Booking(
                        booking_reference="BK-DEMO001",
                        space_id=first_space.id,
                        booked_by=staff_user.id,
                        department=first_space.department,
                        purpose="Final Year Project Demo",
                        expected_attendees=25,
                        booking_date="2026-12-20",
                        start_time="10:00",
                        end_time="12:00",
                        status="Approved",
                    )
                )
                db.commit()
    finally:
        db.close()


@router.post("/reset")
def reset_demo_data(
    _admin: User = Depends(require_roles(["Admin"])),
):
    seed_demo_data(force_reset=True)
    return {"message": "Demo data has been reset and reseeded successfully."}
