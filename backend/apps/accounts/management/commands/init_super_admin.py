import os

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import Role, User
from apps.audit_logs.utils import log_audit_event


class Command(BaseCommand):
    help = "Initialize or update the single designated Super Admin (Owner) account."

    def add_arguments(self, parser):
        parser.add_argument("--email", type=str, help="Super Admin email address")
        parser.add_argument("--password", type=str, help="Super Admin password")
        parser.add_argument("--first-name", type=str, default=None, help="First name")
        parser.add_argument("--last-name", type=str, default=None, help="Last name")
        parser.add_argument(
            "--update",
            action="store_true",
            help="Update the existing Super Admin account if one already exists.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        existing = User.objects.filter(is_super_admin=True).first()
        update_mode = options["update"]

        if existing and not update_mode:
            raise CommandError(
                f"A Super Admin account already exists ({existing.email}). "
                "Pass --update to modify the existing Super Admin."
            )

        email = (
            options["email"]
            or os.environ.get("SUPER_ADMIN_EMAIL")
            or (existing.email if existing else None)
        )
        password = options["password"] or os.environ.get("SUPER_ADMIN_PASSWORD")
        first_name = (
            options["first_name"]
            if options["first_name"] is not None
            else os.environ.get("SUPER_ADMIN_FIRST_NAME", "System")
        )
        last_name = (
            options["last_name"]
            if options["last_name"] is not None
            else os.environ.get("SUPER_ADMIN_LAST_NAME", "Owner")
        )

        if not email:
            raise CommandError(
                "Super Admin email is required via --email or SUPER_ADMIN_EMAIL."
            )
        if not password and not existing:
            raise CommandError(
                "Super Admin password is required via --password or SUPER_ADMIN_PASSWORD."
            )

        # Ensure SUPER_ADMIN role exists
        Role.objects.get_or_create(
            code=Role.SUPER_ADMIN_CODE,
            defaults={
                "name": "Super Admin",
                "description": "Single designated company owner with full system access.",
                "is_system_role": True,
            },
        )

        if existing:
            existing.email = User.objects.normalize_email(email)
            existing.first_name = first_name
            existing.last_name = last_name
            existing.is_active = True
            existing.is_staff = True
            existing.is_superuser = True
            if password:
                existing.set_password(password)
            existing.save()
            log_audit_event(
                "ADMIN_SUPER_ADMIN_UPDATED",
                actor=existing,
                resource_type="User",
                resource_id=str(existing.id),
                metadata={"email": existing.email},
            )
            self.stdout.write(self.style.SUCCESS(f"Updated Super Admin: {existing.email}"))
            return

        user = User.objects.create_superuser(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
        )
        log_audit_event(
            "ADMIN_SUPER_ADMIN_INITIALIZED",
            actor=user,
            resource_type="User",
            resource_id=str(user.id),
            metadata={"email": user.email},
        )
        self.stdout.write(self.style.SUCCESS(f"Created Super Admin: {user.email}"))
