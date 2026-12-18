import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# On Vercel Serverless Functions, only /tmp is writable
if os.getenv("VERCEL"):
    DATABASE_PATH = "/tmp/smartspace.db"
else:
    os.makedirs(os.path.join(BASE_DIR, "database"), exist_ok=True)
    DATABASE_PATH = os.path.join(BASE_DIR, "database", "smartspace.db")

SQLALCHEMY_DATABASE_URL = f"sqlite:///{DATABASE_PATH}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
