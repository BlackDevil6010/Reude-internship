import os

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Role, User
from apps.departments.models import Department
from apps.employees.models import DepartmentMembership, EmployeeProfile


class Command(BaseCommand):
    help = "Create or update the default Sales & Marketing user idempotently."

    def add_arguments(self, parser):
        parser.add_argument(
            "--email",
            type=str,
            default=None,
            help="Sales user email (defaults to SALES_USER_EMAIL or sales@reudetechnologies.com)",
        )
        parser.add_argument(
            "--password",
            type=str,
            default=None,
            help="Sales user password (defaults to SALES_USER_PASSWORD or SalesPass123!)",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        email = (
            options["email"]
            or os.environ.get("SALES_USER_EMAIL")
            or "sales@reudetechnologies.com"
        )
        password = (
            options["password"]
            or os.environ.get("SALES_USER_PASSWORD")
            or "SalesPass123!"
        )
        normalized_email = User.objects.normalize_email(email)

        user = User.objects.filter(email__iexact=normalized_email).first()
        if user:
            user.email = normalized_email
            user.first_name = "Sales"
            user.last_name = "Team"
            user.is_active = True
            user.must_change_password = False
            user.set_password(password)
            user.save()
            action = "Updated"
        else:
            user = User.objects.create_user(
                email=normalized_email,
                password=password,
                first_name="Sales",
                last_name="Team",
                is_active=True,
                must_change_password=False,
            )
            action = "Created"

        profile, _ = EmployeeProfile.objects.update_or_create(
            user=user,
            defaults={
                "employee_code": "EMP-SALES-001",
                "job_title": "Sales & Marketing Lead",
                "employment_status": EmployeeProfile.Status.ACTIVE,
            },
        )

        department, _ = Department.objects.get_or_create(
            code=Department.Code.SALES_MARKETING,
            defaults={
                "name": "Sales & Marketing",
                "is_active": True,
            },
        )

        role = (
            Role.objects.filter(code=Role.DEPT_MANAGER_CODE).first()
            or Role.objects.filter(code=Role.DEPT_EMPLOYEE_CODE).first()
        )
        if not role:
            role, _ = Role.objects.get_or_create(
                code=Role.DEPT_MANAGER_CODE,
                defaults={
                    "name": "Department Manager",
                    "description": "Manages operations, staff, and approvals within assigned department.",
                    "is_system_role": True,
                },
            )

        DepartmentMembership.objects.update_or_create(
            employee=profile,
            department=department,
            defaults={
                "role": role,
                "is_primary": True,
                "is_active": True,
            },
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"{action} Sales & Marketing user: {user.email} "
                f"({profile.employee_code}, {department.code} / {role.code})"
            )
        )
