from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

RoleType = Literal["Admin", "HOD", "Staff"]


def _validate_email(value: str) -> str:
    cleaned = value.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise ValueError("Invalid email address")
    return cleaned


class LoginRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=1)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)


class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str
    password: str = Field(..., min_length=6, max_length=100)
    role: RoleType
    department: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[str] = None
    role: Optional[RoleType] = None
    department: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=100)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return _validate_email(v)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    department: Optional[str] = None
    phone: Optional[str] = None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


CameraType = Literal["Laptop Webcam", "USB Camera"]


class CameraCreate(BaseModel):
    camera_name: str = Field(..., min_length=2, max_length=120)
    camera_type: CameraType
    device_index: int = Field(..., ge=0, le=20)
    assigned_space_id: Optional[int] = None
    location: Optional[str] = Field(default=None, max_length=150)
    is_active: bool = True


class CameraUpdate(BaseModel):
    camera_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    camera_type: Optional[CameraType] = None
    device_index: Optional[int] = Field(default=None, ge=0, le=20)
    assigned_space_id: Optional[int] = None
    location: Optional[str] = Field(default=None, max_length=150)
    is_active: Optional[bool] = None


class CameraOut(BaseModel):
    id: int
    camera_name: str
    camera_type: str
    device_index: int
    assigned_space_id: Optional[int] = None
    location: Optional[str] = None
    is_active: bool
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class OccupancyRecordOut(BaseModel):
    id: int
    camera_id: int
    space_id: int
    person_count: int
    room_capacity: int
    available_seats: int
    occupancy_percentage: float
    detected_at: datetime

    model_config = {"from_attributes": True}


class DetectionCurrentOut(BaseModel):
    camera_id: int
    space_id: Optional[int] = None
    space_name: Optional[str] = None
    camera_name: Optional[str] = None
    is_running: bool
    person_count: int
    room_capacity: int
    available_seats: int
    occupancy_percentage: float
    last_updated: Optional[datetime] = None


class OccupancyAlertOut(BaseModel):
    id: int
    space_id: int
    camera_id: Optional[int] = None
    space_name: Optional[str] = None
    alert_type: str
    alert_message: str
    severity: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SpaceAvailabilityOut(BaseModel):
    space_id: int
    space_name: str
    space_type: str
    building_name: str
    floor_number: str
    room_number: str
    department: str
    room_capacity: int
    current_occupancy: Optional[int] = None
    available_seats: Optional[int] = None
    occupancy_percentage: Optional[float] = None
    room_status: str  # Empty, Available, Almost Full, Full, Occupancy Unknown
    camera_id: Optional[int] = None
    camera_name: Optional[str] = None
    camera_status: str  # Online, Offline, Unassigned
    last_updated: Optional[datetime] = None


class AvailabilitySummaryOut(BaseModel):
    total_spaces: int
    occupied_spaces: int
    available_spaces: int
    full_rooms: int
    active_alerts: int


class RecommendationRequest(BaseModel):
    space_type: SpaceType
    required_capacity: int = Field(..., ge=1, le=5000)
    department: Optional[str] = Field(default=None, max_length=100)
    booking_date: Optional[str] = Field(default=None, max_length=20)
    start_time: Optional[str] = Field(default=None, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    required_facilities: Optional[List[str]] = Field(default=None)


class RecommendedSpaceOut(BaseModel):
    space_id: int
    space_name: str
    space_type: str
    building_name: str
    floor_number: str
    room_number: str
    capacity: int
    department: str
    facilities: Optional[str] = None
    panorama_url: Optional[str] = None
    recommendation_score: float
    reason: str
    is_exact_match: bool = True
    available_facilities: List[str] = []
    missing_facilities: List[str] = []
    current_occupancy: Optional[int] = None
    available_seats: Optional[int] = None
    availability_status: str


class RecommendationResponse(BaseModel):
    recommendations: List[RecommendedSpaceOut]
    is_exact_match: bool = True
    message: str


class BookingCreate(BaseModel):
    space_id: int
    department: str = Field(..., min_length=1, max_length=100)
    purpose: str = Field(..., min_length=3, max_length=255)
    expected_attendees: int = Field(..., ge=1, le=5000)
    booking_date: str = Field(..., min_length=8, max_length=20)
    start_time: str = Field(..., min_length=4, max_length=10)
    end_time: str = Field(..., min_length=4, max_length=10)


class BookingActionRequest(BaseModel):
    remarks: Optional[str] = Field(default=None, max_length=255)


class BookingOut(BaseModel):
    id: int
    booking_reference: str
    space_id: int
    space_name: Optional[str] = None
    booked_by: int
    booked_by_name: Optional[str] = None
    department: str
    purpose: str
    expected_attendees: int
    booking_date: str
    start_time: str
    end_time: str
    status: str
    remarks: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ForgotPasswordRequest(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=6, max_length=100)


SpaceType = Literal[
    "Classroom",
    "Computer Lab",
    "Science Lab",
    "Electronics Lab",
    "Laboratory",
    "Seminar Hall",
    "Auditorium",
    "Conference Room",
    "Meeting Room",
    "Library",
    "Digital Library",
    "Research Lab",
    "Faculty Room",
    "Discussion Room",
    "Innovation Centre",
]


class SpaceCreate(BaseModel):
    space_name: str = Field(..., min_length=2, max_length=120)
    space_type: SpaceType
    building_name: str = Field(..., min_length=1, max_length=100)
    floor_number: str = Field(..., min_length=1, max_length=20)
    room_number: str = Field(..., min_length=1, max_length=30)
    capacity: int = Field(..., ge=1, le=5000)
    department: str = Field(..., min_length=1, max_length=100)
    facilities: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=500)
    panorama_url: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True


class SpaceUpdate(BaseModel):
    space_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    space_type: Optional[SpaceType] = None
    building_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    floor_number: Optional[str] = Field(default=None, min_length=1, max_length=20)
    room_number: Optional[str] = Field(default=None, min_length=1, max_length=30)
    capacity: Optional[int] = Field(default=None, ge=1, le=5000)
    department: Optional[str] = Field(default=None, min_length=1, max_length=100)
    facilities: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=500)
    panorama_url: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None


class SpaceOut(BaseModel):
    id: int
    space_name: str
    space_type: str
    building_name: str
    floor_number: str
    room_number: str
    capacity: int
    department: str
    facilities: Optional[str] = None
    description: Optional[str] = None
    panorama_url: Optional[str] = None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


CameraType = Literal["Laptop Webcam", "USB Camera"]


class CameraCreate(BaseModel):
    camera_name: str = Field(..., min_length=2, max_length=120)
    camera_type: CameraType
    device_index: int = Field(..., ge=0, le=20)
    assigned_space_id: Optional[int] = None
    location: Optional[str] = Field(default=None, max_length=150)
    is_active: bool = True


class CameraUpdate(BaseModel):
    camera_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    camera_type: Optional[CameraType] = None
    device_index: Optional[int] = Field(default=None, ge=0, le=20)
    assigned_space_id: Optional[int] = None
    location: Optional[str] = Field(default=None, max_length=150)
    is_active: Optional[bool] = None


class CameraOut(BaseModel):
    id: int
    camera_name: str
    camera_type: str
    device_index: int
    assigned_space_id: Optional[int] = None
    location: Optional[str] = None
    is_active: bool
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class OccupancyRecordOut(BaseModel):
    id: int
    camera_id: int
    space_id: int
    person_count: int
    room_capacity: int
    available_seats: int
    occupancy_percentage: float
    detected_at: datetime

    model_config = {"from_attributes": True}


class DetectionCurrentOut(BaseModel):
    camera_id: int
    space_id: Optional[int] = None
    space_name: Optional[str] = None
    camera_name: Optional[str] = None
    is_running: bool
    person_count: int
    room_capacity: int
    available_seats: int
    occupancy_percentage: float
    last_updated: Optional[datetime] = None


class OccupancyAlertOut(BaseModel):
    id: int
    space_id: int
    camera_id: Optional[int] = None
    space_name: Optional[str] = None
    alert_type: str
    alert_message: str
    severity: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SpaceAvailabilityOut(BaseModel):
    space_id: int
    space_name: str
    space_type: str
    building_name: str
    floor_number: str
    room_number: str
    department: str
    room_capacity: int
    current_occupancy: Optional[int] = None
    available_seats: Optional[int] = None
    occupancy_percentage: Optional[float] = None
    room_status: str  # Empty, Available, Almost Full, Full, Occupancy Unknown
    camera_id: Optional[int] = None
    camera_name: Optional[str] = None
    camera_status: str  # Online, Offline, Unassigned
    last_updated: Optional[datetime] = None


class AvailabilitySummaryOut(BaseModel):
    total_spaces: int
    occupied_spaces: int
    available_spaces: int
    full_rooms: int
    active_alerts: int


class RecommendationRequest(BaseModel):
    space_type: SpaceType
    required_capacity: int = Field(..., ge=1, le=5000)
    department: Optional[str] = Field(default=None, max_length=100)
    booking_date: Optional[str] = Field(default=None, max_length=20)
    start_time: Optional[str] = Field(default=None, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    required_facilities: Optional[List[str]] = Field(default=None)


class RecommendedSpaceOut(BaseModel):
    space_id: int
    space_name: str
    space_type: str
    building_name: str
    floor_number: str
    room_number: str
    capacity: int
    department: str
    facilities: Optional[str] = None
    panorama_url: Optional[str] = None
    recommendation_score: float
    reason: str
    is_exact_match: bool = True
    available_facilities: List[str] = []
    missing_facilities: List[str] = []
    current_occupancy: Optional[int] = None
    available_seats: Optional[int] = None
    availability_status: str


class RecommendationResponse(BaseModel):
    recommendations: List[RecommendedSpaceOut]
    is_exact_match: bool = True
    message: str


class BookingCreate(BaseModel):
    space_id: int
    department: str = Field(..., min_length=1, max_length=100)
    purpose: str = Field(..., min_length=3, max_length=255)
    expected_attendees: int = Field(..., ge=1, le=5000)
    booking_date: str = Field(..., min_length=8, max_length=20)
    start_time: str = Field(..., min_length=4, max_length=10)
    end_time: str = Field(..., min_length=4, max_length=10)


class BookingActionRequest(BaseModel):
    remarks: Optional[str] = Field(default=None, max_length=255)


class BookingOut(BaseModel):
    id: int
    booking_reference: str
    space_id: int
    space_name: Optional[str] = None
    booked_by: int
    booked_by_name: Optional[str] = None
    department: str
    purpose: str
    expected_attendees: int
    booking_date: str
    start_time: str
    end_time: str
    status: str
    remarks: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
