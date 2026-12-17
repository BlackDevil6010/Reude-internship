# REUDE TECHNOLOGIES — Unified Company Operating System

A unified, role-gated enterprise operating system for **REUDE TECHNOLOGIES**, consolidating **Super Admin Governance**, **Sales & Marketing**, **Finance**, **Project Management**, and **Inventory & Procurement** into a single React SPA backed by a modular Django REST Framework API and PostgreSQL 16.

---

## Architecture & Documentation

- **System Architecture, ER Diagram, RBAC Matrix, Workflows & API Plan:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Company Logo:** [`docs/logo.png`](docs/logo.png) (also served at `frontend/public/logo.png`)

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React (JavaScript), Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide React, Context API |
| **Backend** | Python 3.11, Django, Django REST Framework, SimpleJWT, django-cors-headers, drf-spectacular |
| **Database** | PostgreSQL 16 (with SQLite fallback for local dev/testing when `DB_ENGINE=sqlite`) |
| **Infrastructure** | Docker & Docker Compose (`postgres:16`, `backend`, `frontend`) |

---

## Quick Start (Docker Compose)

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   Update `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, and `SUPER_ADMIN_PASSWORD` in `.env`.

2. **Start services:**
   ```bash
   docker compose up --build
   ```

3. **Initialize departments & Super Admin (in a new terminal):**
   ```bash
   docker compose exec backend python manage.py seed_departments
   docker compose exec backend python manage.py init_super_admin
   ```

4. **Access the platform:**
   - **Frontend SPA:** http://localhost:5173
   - **Backend API:** http://localhost:8000/api/
   - **Swagger / OpenAPI Docs:** http://localhost:8000/api/docs/

---

## Local Development (Without Docker)

### Backend (`backend/`)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_departments
python manage.py init_super_admin
python manage.py runserver
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```

---

## Security & Role-Gated Portals

- **Super Admin / Owner (`/admin`):** Exclusively provisioned via `python manage.py init_super_admin`. Public registration cannot create Super Admin accounts. All `/api/admin/*` endpoints enforce `IsSuperAdmin`.
- **Department Portals:** `/sales`, `/finance`, `/projects`, and `/inventory` enforce strict department-level RBAC and data isolation.
