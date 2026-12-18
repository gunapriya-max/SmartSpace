from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)  # Admin, HOD, Staff
    department = Column(String(100), nullable=True)
    phone = Column(String(30), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class Space(Base):
    __tablename__ = "spaces"

    id = Column(Integer, primary_key=True, index=True)
    space_name = Column(String(120), nullable=False)
    space_type = Column(String(50), nullable=False)  # Classroom, Laboratory, Seminar Hall
    building_name = Column(String(100), nullable=False)
    floor_number = Column(String(20), nullable=False)
    room_number = Column(String(30), nullable=False)
    capacity = Column(Integer, nullable=False)
    department = Column(String(100), nullable=False)
    facilities = Column(String(255), nullable=True)
    description = Column(String(500), nullable=True)
    panorama_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class Camera(Base):
    __tablename__ = "cameras"

    id = Column(Integer, primary_key=True, index=True)
    camera_name = Column(String(120), nullable=False)
    camera_type = Column(String(50), nullable=False)  # Laptop Webcam / USB Camera
    device_index = Column(Integer, nullable=False)
    assigned_space_id = Column(
        Integer, ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True
    )
    location = Column(String(150), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    status = Column(String(20), default="Offline", nullable=False)  # Online / Offline
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    assigned_space = relationship("Space")


class OccupancyRecord(Base):
    __tablename__ = "occupancy_records"

    id = Column(Integer, primary_key=True, index=True)
    camera_id = Column(
        Integer, ForeignKey("cameras.id", ondelete="CASCADE"), nullable=False
    )
    space_id = Column(
        Integer, ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False
    )
    person_count = Column(Integer, nullable=False, default=0)
    room_capacity = Column(Integer, nullable=False, default=0)
    available_seats = Column(Integer, nullable=False, default=0)
    occupancy_percentage = Column(Float, nullable=False, default=0.0)
    detected_at = Column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )


class OccupancyAlert(Base):
    __tablename__ = "occupancy_alerts"

    id = Column(Integer, primary_key=True, index=True)
    space_id = Column(
        Integer, ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False
    )
    camera_id = Column(
        Integer, ForeignKey("cameras.id", ondelete="SET NULL"), nullable=True
    )
    alert_type = Column(String(60), nullable=False)
    alert_message = Column(String(255), nullable=False)
    severity = Column(String(20), nullable=False, default="Info")  # Info, Warning, Critical
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    booking_reference = Column(String(40), unique=True, index=True, nullable=False)
    space_id = Column(
        Integer, ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False
    )
    booked_by = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    department = Column(String(100), nullable=False)
    purpose = Column(String(255), nullable=False)
    expected_attendees = Column(Integer, nullable=False)
    booking_date = Column(String(20), nullable=False)
    start_time = Column(String(10), nullable=False)
    end_time = Column(String(10), nullable=False)
    status = Column(
        String(20), default="Pending", nullable=False
    )  # Pending, Approved, Rejected, Cancelled
    remarks = Column(String(255), nullable=True)
    created_at = Column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    space = relationship("Space")
    user = relationship("User")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token_hash = Column(String(64), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )
