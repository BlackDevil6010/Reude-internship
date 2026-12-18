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

- **Super Admin / Owner (`/admin/overview`):** Exclusively provisioned via `python manage.py init_super_admin`. Only one Super Admin account is permitted. All `/api/admin/*`, `/api/analytics/*`, `/api/audit-logs/`, and `/api/reports/executive/` endpoints enforce `IsSuperAdmin`.
- **Department Portals:** `/sales`, `/finance`, `/projects`, and `/inventory` enforce strict department-level RBAC and data isolation via `ActiveUserJWTAuthentication`, `IsDepartmentMember`, and queryset filtering.
- **First-Login Password Change:** Provisioned employees and password-reset accounts are flagged with `must_change_password=True` and redirected to `/change-password` (`/api/auth/change-password/`).
- **Session Revocation:** Deactivating an employee, suspending/terminating their profile, resetting their password, or revoking their department membership immediately blacklists their outstanding refresh tokens and blocks active JWT access tokens.

### Department Permission Matrix

| User Category | Default Portal | Allowed APIs | Denied APIs |
| :--- | :--- | :--- | :--- |
| **Super Admin (Owner)** | `/admin/overview` | `/api/admin/*`, `/api/analytics/*`, `/api/audit-logs/`, `/api/reports/executive/`, read-only oversight of all 4 departments | — |
| **Sales & Marketing** (`SALES_MARKETING`) | `/sales` | `/api/sales/*`, `/api/marketing/*`, `/api/inventory/catalog-options/` (minimal SKU/price) | `/api/finance/*`, `/api/projects/*`, `/api/inventory/products/*`, `/api/procurement/*`, `/api/admin/*` |
| **Finance** (`FINANCE`) | `/finance` | `/api/finance/*`, `/api/approvals/*` (approve/reject) | `/api/sales/*`, `/api/marketing/*`, `/api/projects/*`, `/api/inventory/products/*`, `/api/procurement/purchase-orders/*`, `/api/admin/*` |
| **Project Management** (`PROJECTS`) | `/projects` | `/api/projects/*` | `/api/sales/*`, `/api/finance/*`, `/api/inventory/products/*`, `/api/admin/*` |
| **Inventory** (`INVENTORY`) | `/inventory` | `/api/inventory/*`, `/api/procurement/*`, `/api/sales/fulfillment-queue/*` (minimal SKU/qty) | `/api/sales/customers/*`, `/api/sales/orders/*`, `/api/finance/*`, `/api/projects/*`, `/api/admin/*` |

### CSV Import (Preview, Validation & Transactional Commit)

- `POST /api/sales/leads/import-csv/?preview=true|false`
- `POST /api/finance/transactions/import-csv/?preview=true|false`
- `POST /api/inventory/products/import-csv/?preview=true|false`

### Development Testing & Sample Credentials

Run the full backend security & integration test suite:
```bash
python backend/manage.py test apps
```

For local development only (replace all credentials before production deployment):
1. Initialize Super Admin via `.env` (`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`) and `python manage.py init_super_admin`.
2. Log in as Super Admin at `/login` -> automatically redirects to `/admin/overview`.
3. Provision individual department employee accounts under `/admin/team` (e.g., `sales.emp@reudetech.com`, `finance.emp@reudetech.com`, `projects.emp@reudetech.com`, `inventory.emp@reudetech.com`). Do **not** share passwords across employees.
