from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Permission, Role
from apps.departments.models import Department


DEPARTMENTS = [
    {
        "code": Department.Code.SALES_MARKETING,
        "name": "Sales & Marketing",
        "description": "CRM, leads, opportunities, sales orders, and marketing campaigns.",
        "settings": {"portal_path": "/sales", "default_currency": "USD"},
    },
    {
        "code": Department.Code.FINANCE,
        "name": "Finance",
        "description": "Invoicing, expenses, budgets, financial ledger, and approvals.",
        "settings": {"portal_path": "/finance", "fiscal_year_start": "01-01"},
    },
    {
        "code": Department.Code.PROJECTS,
        "name": "Project Management",
        "description": "Projects, milestones, tasks, and resource allocation.",
        "settings": {"portal_path": "/projects", "default_methodology": "agile"},
    },
    {
        "code": Department.Code.INVENTORY,
        "name": "Inventory Management",
        "description": "Products, stock levels, suppliers, purchase requests, and receipts.",
        "settings": {"portal_path": "/inventory", "low_stock_threshold": 10},
    },
]

PERMISSIONS = [
    ("admin.manage", "Manage System Administration", "admin"),
    ("sales.view", "View Sales Data", "sales"),
    ("sales.manage", "Manage Sales Data", "sales"),
    ("marketing.view", "View Marketing Campaigns", "marketing"),
    ("marketing.manage", "Manage Marketing Campaigns", "marketing"),
    ("finance.view", "View Finance Data", "finance"),
    ("finance.manage", "Manage Finance Data", "finance"),
    ("finance.approve", "Approve Financial Transactions", "finance"),
    ("projects.view", "View Projects", "projects"),
    ("projects.manage", "Manage Projects", "projects"),
    ("inventory.view", "View Inventory", "inventory"),
    ("inventory.manage", "Manage Inventory", "inventory"),
    ("procurement.view", "View Procurement", "procurement"),
    ("procurement.manage", "Manage Procurement", "procurement"),
    ("approvals.manage", "Manage Approvals", "approvals"),
    ("analytics.view", "View Analytics", "analytics"),
    ("reports.view", "View Reports", "reports"),
]


class Command(BaseCommand):
    help = "Seed the 4 core departments and default RBAC roles and permissions."

    @transaction.atomic
    def handle(self, *args, **options):
        for dept_data in DEPARTMENTS:
            Department.objects.update_or_create(
                code=dept_data["code"],
                defaults={
                    "name": dept_data["name"],
                    "description": dept_data["description"],
                    "settings": dept_data["settings"],
                    "is_active": True,
                },
            )

        perm_objs = {}
        for code, name, module in PERMISSIONS:
            perm, _ = Permission.objects.update_or_create(
                code=code,
                defaults={"name": name, "module": module},
            )
            perm_objs[code] = perm

        super_admin_role, _ = Role.objects.get_or_create(
            code=Role.SUPER_ADMIN_CODE,
            defaults={
                "name": "Super Admin",
                "description": "Single designated company owner with full system access.",
                "is_system_role": True,
            },
        )
        super_admin_role.permissions.set(perm_objs.values())

        manager_role, _ = Role.objects.get_or_create(
            code=Role.DEPT_MANAGER_CODE,
            defaults={
                "name": "Department Manager",
                "description": "Manages operations, staff, and approvals within assigned department.",
                "is_system_role": True,
            },
        )
        manager_perms = [p for c, p in perm_objs.items() if c != "admin.manage"]
        manager_role.permissions.set(manager_perms)

        employee_role, _ = Role.objects.get_or_create(
            code=Role.DEPT_EMPLOYEE_CODE,
            defaults={
                "name": "Department Employee",
                "description": "Standard operational access within assigned department.",
                "is_system_role": True,
            },
        )
        employee_perms = [p for c, p in perm_objs.items() if c.endswith(".view")]
        employee_role.permissions.set(employee_perms)

        intern_role, _ = Role.objects.get_or_create(
            code=Role.INTERN_CODE,
            defaults={
                "name": "Intern",
                "description": "Department intern with guided operational view access.",
                "is_system_role": True,
            },
        )
        intern_role.permissions.set(employee_perms)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Department.objects.count()} departments, "
                f"{Permission.objects.count()} permissions, and {Role.objects.count()} roles."
            )
        )
