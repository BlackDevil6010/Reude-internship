#!/usr/bin/env bash
# Render build script for REUDE TECHNOLOGIES Django backend
set -o errexit
set -o nounset
set -o pipefail

pip install --upgrade pip
pip install -r requirements.txt

python manage.py collectstatic --noinput
python manage.py migrate --noinput
python manage.py seed_departments
python manage.py init_sales_user

if [ -n "${SUPER_ADMIN_EMAIL:-}" ] && [ -n "${SUPER_ADMIN_PASSWORD:-}" ]; then
  python manage.py init_super_admin || echo "Super Admin already initialized; skipping."
fi
