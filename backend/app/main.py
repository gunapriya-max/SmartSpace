import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .auth import hash_password
from .camera_manager import camera_manager
from .database import Base, SessionLocal, engine
from .detection_manager import detection_manager
from .models import Booking, Camera, OccupancyAlert, OccupancyRecord, Space, User
from .routers import alerts, auth, availability, bookings, cameras, dashboard, demo, detection, recommendations, reports, spaces, users
from .routers.demo import seed_demo_data


def seed_initial_admin():
    db = SessionLocal()
    try:
        existing_admin = db.query(User).filter(User.role == "Admin").first()
        if existing_admin:
            return

        admin_name = os.getenv("INITIAL_ADMIN_NAME", "System Admin")
        admin_email = os.getenv("INITIAL_ADMIN_EMAIL", "admin@smartspace.edu").lower().strip()
        admin_password = os.getenv("INITIAL_ADMIN_PASSWORD", "Admin@123")
        admin_department = os.getenv("INITIAL_ADMIN_DEPARTMENT", "Administration")

        admin_user = User(
            full_name=admin_name,
            email=admin_email,
            hashed_password=hash_password(admin_password),
            role="Admin",
            department=admin_department,
            is_active=True,
        )
        db.add(admin_user)
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        cols = [row[1] for row in conn.execute(text("PRAGMA table_info(spaces)")).fetchall()]
        if "panorama_url" not in cols:
            conn.execute(text("ALTER TABLE spaces ADD COLUMN panorama_url VARCHAR(500)"))
            conn.commit()
        u_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
        if "phone" not in u_cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(30)"))
            conn.commit()
    seed_initial_admin()
    seed_demo_data()
    yield
    detection_manager.stop_all()
    camera_manager.stop_all()


app = FastAPI(title="SmartSpace API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(spaces.router)
app.include_router(cameras.router)
app.include_router(detection.router)
app.include_router(availability.router)
app.include_router(alerts.router)
app.include_router(recommendations.router)
app.include_router(bookings.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(demo.router)

UPLOAD_DIR = "/tmp/uploads" if os.getenv("VERCEL") else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/")
def read_root():
    return {"message": "SmartSpace Backend is running"}
