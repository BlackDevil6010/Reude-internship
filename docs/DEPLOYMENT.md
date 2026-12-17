# REUDE TECHNOLOGIES — Production Deployment Guide (Phase 6)

This guide covers deploying the **REUDE TECHNOLOGIES Unified Company Operating System** to production with PostgreSQL 16, Django + Gunicorn + WhiteNoise, and React + Nginx over HTTPS.

---

## 1. Prerequisites

- Docker Engine 24+ and Docker Compose v2+
- A domain name (e.g., `os.reudetech.com`) pointed to your server
- TLS/SSL certificates (Let's Encrypt / Certbot or managed load balancer)

---

## 2. Environment & Secrets Management

Never commit `.env` files or production secrets to version control. Create a `.env` file on the host (based on `.env.example`) with strong, randomly generated values:

```bash
# Django
DJANGO_SECRET_KEY=<64-char-cryptographically-random-string>
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=os.reudetech.com,api.reudetech.com
DJANGO_LOG_LEVEL=INFO

# PostgreSQL (Primary Production Database)
DB_ENGINE=postgres
POSTGRES_DB=reude_os
POSTGRES_USER=reude_user
POSTGRES_PASSWORD=<strong-unique-db-password>
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

# JWT
JWT_ACCESS_MINUTES=30
JWT_REFRESH_DAYS=7

# CORS & Frontend
CORS_ALLOWED_ORIGINS=https://os.reudetech.com
VITE_API_URL=https://os.reudetech.com/api

# Initial Super Admin Bootstrap (CLI-only)
SUPER_ADMIN_EMAIL=owner@reudetech.com
SUPER_ADMIN_PASSWORD=<strong-owner-password>
SUPER_ADMIN_FIRST_NAME=System
SUPER_ADMIN_LAST_NAME=Owner
```

> **Security Note:** Rotate `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` via a secrets manager (AWS Secrets Manager, HashiCorp Vault, or Docker Secrets) in multi-node deployments.

---

## 3. PostgreSQL & Containerized Deployment

1. **Build and start services:**
   ```bash
   docker compose up -d --build
   ```
2. **Run database migrations:**
   ```bash
   docker compose exec backend python manage.py migrate --noinput
   ```
3. **Seed core departments, roles, and permissions:**
   ```bash
   docker compose exec backend python manage.py seed_departments
   ```
4. **Initialize the single designated Super Admin (Owner):**
   ```bash
   docker compose exec backend python manage.py init_super_admin
   ```
   - `init_super_admin` refuses to run if a Super Admin already exists unless `--update` is explicitly passed.
   - Public registration (`/api/auth/register/`) strictly forbids creating Super Admin accounts.

---

## 4. HTTPS & Reverse Proxy

Terminate TLS at your edge load balancer or host Nginx reverse proxy in front of the `frontend` (port 80) and `backend` (port 8000) containers:

- Enforce HTTP -> HTTPS 301 redirects.
- Enable HSTS (`Strict-Transport-Security: max-age=31536000; includeSubDomains`).
- Set `X-Forwarded-Proto https` so Django recognizes HTTPS requests.
- Route `/api/*` to `backend:8000` and all other paths to `frontend:80` (SPA fallback).

---

## 5. Static Files & Gunicorn

- `backend/Dockerfile` runs `gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 120`.
- `WhiteNoiseMiddleware` serves collected Django static assets (Swagger UI / Django Admin) directly from Gunicorn without requiring an external S3 bucket for static assets.

---

## 6. Backup & Recovery Strategy

### Automated Daily PostgreSQL Backups

Schedule a daily `pg_dump` cron job on the host or backup sidecar:

```bash
# Daily compressed backup with 30-day retention
0 2 * * * docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > /var/backups/reude/reude_os_$(date +\%F).sql.gz
0 3 * * * find /var/backups/reude -type f -name "*.sql.gz" -mtime +30 -delete
```

### Point-in-Time / Restore Procedure

```bash
gunzip -c /var/backups/reude/reude_os_2026-12-18.sql.gz | docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

### Audit & Monitoring

- All sensitive authentication and Super Admin actions are persisted in `audit_logs_auditlog`.
- Monitor `/api/health/` (returns `200 OK` with `{"status": "ok", "service": "reude-os-backend"}`) for uptime and container health checks.
