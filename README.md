# SmartSpace – AI-Based Smart Campus Space Management System

SmartSpace is a Final Year College Project Demo that monitors campus spaces, demonstrates AI person/face detection, tracks room availability, recommends suitable rooms, and manages room bookings.

## Technology Stack
- **Frontend:** React, Vite, CSS, Axios, Recharts
- **Backend:** Python, FastAPI, SQLAlchemy, JWT (`python-jose`), `bcrypt`
- **Database:** SQLite only
- **AI (Local Demo):** OpenCV, YOLOv8, YuNet, SFace
- **Hosting:** GitHub + Vercel (Frontend + Python Serverless Functions)

## Project Structure
- `api/index.py` – Vercel Serverless Function entrypoint for FastAPI
- `vercel.json` – Vercel build and routing configuration
- `frontend/` – React + Vite web application
- `backend/` – FastAPI backend, SQLAlchemy models, routers, and AI services
- `database/` – Local SQLite database (`smartspace.db`) and backups (`database/backups/`)
- `exports/` – CSV export directory

## Demo Login Credentials
- **Admin:** `admin@smartspace.edu` / `Admin@123`
- **HOD:** `hod@smartspace.edu` / `Hod@123`
- **Staff:** `staff@smartspace.edu` / `Staff@123`

## Running Locally
**Backend:**
```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

**Build Frontend:**
```powershell
cd frontend
npm.cmd run build
```

## Demo Data Initialization & Reset
- On startup, the backend automatically creates SQLite tables and seeds demo users, sample rooms, and a sample booking if empty.
- Admins can reset and reseed demo data anytime from **Administration → Settings → Reset & Reseed Demo Data**.

## Deploying to GitHub & Vercel
1. Push this repository to GitHub.
2. Go to [Vercel](https://vercel.com) → **Add New Project** → Import your GitHub repository.
3. Keep the root directory as `.` (`vercel.json` handles both frontend build and `/api/*` routing).
4. Add Environment Variables in Vercel Project Settings:
   - `SECRET_KEY` = any random secret string
   - `VERCEL` = `1` (automatically set by Vercel)
5. Click **Deploy**.

## Known Vercel & Demo Limitations
- **Temporary SQLite Storage:** On Vercel Serverless Functions, SQLite runs in `/tmp/smartspace.db`. Data may reset across cold starts or deployments. Use **Settings → Reset & Reseed Demo Data** if needed.
- **Camera & AI Processing:** Vercel Serverless Functions cannot run continuous OpenCV/YOLOv8/YuNet/SFace camera loops. Live camera preview and Face Detection use browser-side camera access and Demo Mode on Vercel; full local YOLOv8 inference runs when hosted locally on your laptop.
- **360° Room View:** Uses hosted/external equirectangular panorama URLs rather than permanent server filesystem uploads.
