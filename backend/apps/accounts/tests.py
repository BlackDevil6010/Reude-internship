from io import StringIO

from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.audit_logs.models import AuditLog
from apps.departments.models import Department


class Phase1FoundationTests(TestCase):
    """Comprehensive Phase 1 tests for Super Admin security, JWT auth, RBAC, isolation, and audit logs."""

    def setUp(self):
        self.client = APIClient()
        call_command("seed_departments", stdout=StringIO())

    def _create_super_admin(self, email="owner@reudetech.com", password="OwnerPassword123!"):
        call_command(
            "init_super_admin",
            email=email,
            password=password,
            first_name="Reude",
            last_name="Owner",
            stdout=StringIO(),
        )
        return User.objects.get(email=email)

    def _auth_client(self, email, password):
        client = APIClient()
        res = client.post("/api/auth/login/", {"email": email, "password": password}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return client, res.data

    def test_super_admin_creation_and_uniqueness(self):
        owner = self._create_super_admin()
        self.assertTrue(owner.is_super_admin)
        self.assertTrue(owner.is_superuser)
        self.assertEqual(User.objects.filter(is_super_admin=True).count(), 1)

        # Running init_super_admin again without --update must fail
        with self.assertRaises(CommandError):
            call_command(
                "init_super_admin",
                email="other@reudetech.com",
                password="OtherPassword123!",
                stdout=StringIO(),
            )

        # Running with --update succeeds and keeps count at 1
        call_command(
            "init_super_admin",
            email="owner@reudetech.com",
            password="NewOwnerPassword123!",
            update=True,
            stdout=StringIO(),
        )
        self.assertEqual(User.objects.filter(is_super_admin=True).count(), 1)
        owner.refresh_from_db()
        self.assertTrue(owner.check_password("NewOwnerPassword123!"))

        # Model-level create_superuser with another email must fail
        with self.assertRaises(ValidationError):
            User.objects.create_superuser(
                email="rogue@reudetech.com",
                password="RoguePassword123!",
            )

    def test_public_registration_cannot_create_super_admin(self):
        res = self.client.post(
            "/api/auth/register/",
            {
                "email": "attacker@reudetech.com",
                "first_name": "Bad",
                "last_name": "Actor",
                "password": "StrongPassword123!",
                "is_super_admin": True,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(email="attacker@reudetech.com").exists())

        res_role = self.client.post(
            "/api/auth/register/",
            {
                "email": "attacker2@reudetech.com",
                "first_name": "Bad",
                "last_name": "Actor",
                "password": "StrongPassword123!",
                "role": "SUPER_ADMIN",
            },
            format="json",
        )
        self.assertEqual(res_role.status_code, status.HTTP_400_BAD_REQUEST)

        # Normal registration succeeds with is_super_admin=False
        res_ok = self.client.post(
            "/api/auth/register/",
            {
                "email": "normal@reudetech.com",
                "first_name": "Normal",
                "last_name": "User",
                "password": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res_ok.data["is_super_admin"])

    def test_jwt_authentication_refresh_and_logout(self):
        self._create_super_admin()

        # Invalid login
        bad = self.client.post(
            "/api/auth/login/",
            {"email": "owner@reudetech.com", "password": "WrongPassword"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_401_UNAUTHORIZED)

        # Valid login
        owner_client, tokens = self._auth_client("owner@reudetech.com", "OwnerPassword123!")
        me_res = owner_client.get("/api/auth/me/")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["email"], "owner@reudetech.com")
        self.assertTrue(me_res.data["is_super_admin"])

        # Refresh
        refresh_res = self.client.post(
            "/api/auth/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_res.data)
        new_refresh = refresh_res.data["refresh"]

        # Logout (blacklist new refresh token)
        logout_res = owner_client.post(
            "/api/auth/logout/",
            {"refresh": new_refresh},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Reusing blacklisted token fails
        reuse_res = self.client.post(
            "/api/auth/refresh/",
            {"refresh": new_refresh},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_rbac_and_department_data_isolation(self):
        self._create_super_admin()
        owner_client, _ = self._auth_client("owner@reudetech.com", "OwnerPassword123!")

        # Provision a Finance employee and a Sales employee
        fin_res = owner_client.post(
            "/api/admin/employees/",
            {
                "email": "finance.user@reudetech.com",
                "password": "FinancePassword123!",
                "first_name": "Fiona",
                "last_name": "Finance",
                "employee_code": "EMP-FIN-001",
                "job_title": "Accountant",
                "department_code": Department.Code.FINANCE,
                "role_code": Role.DEPT_EMPLOYEE_CODE,
            },
            format="json",
        )
        self.assertEqual(fin_res.status_code, status.HTTP_201_CREATED)

        sales_res = owner_client.post(
            "/api/admin/employees/",
            {
                "email": "sales.user@reudetech.com",
                "password": "SalesPassword123!",
                "first_name": "Sam",
                "last_name": "Sales",
                "employee_code": "EMP-SLS-001",
                "job_title": "Account Executive",
                "department_code": Department.Code.SALES_MARKETING,
                "role_code": Role.DEPT_EMPLOYEE_CODE,
            },
            format="json",
        )
        self.assertEqual(sales_res.status_code, status.HTTP_201_CREATED)

        fin_client, _ = self._auth_client("finance.user@reudetech.com", "FinancePassword123!")

        # Non-owner cannot access /api/admin/* or /api/audit-logs/
        for admin_path in [
            "/api/admin/overview/",
            "/api/admin/employees/",
            "/api/admin/roles/",
            "/api/admin/settings/",
            "/api/audit-logs/",
        ]:
            resp = fin_client.get(admin_path)
            self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN, msg=f"Expected 403 for {admin_path}")

        # Finance employee can access FINANCE portal, but NOT other departments
        self.assertEqual(
            fin_client.get("/api/departments/FINANCE/dashboard/").status_code,
            status.HTTP_200_OK,
        )
        for other_dept in ["SALES_MARKETING", "PROJECTS", "INVENTORY"]:
            resp = fin_client.get(f"/api/departments/{other_dept}/dashboard/")
            self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        # /api/employees/ isolates list to Finance department only
        emp_list = fin_client.get("/api/employees/")
        self.assertEqual(emp_list.status_code, status.HTTP_200_OK)
        emails = [item["email"] for item in emp_list.data["results"]]
        self.assertIn("finance.user@reudetech.com", emails)
        self.assertNotIn("sales.user@reudetech.com", emails)

    def test_audit_logs_created_for_sensitive_actions(self):
        self._create_super_admin()
        self.assertTrue(
            AuditLog.objects.filter(action="ADMIN_SUPER_ADMIN_INITIALIZED").exists()
        )

        # Failed login creates audit log
        self.client.post(
            "/api/auth/login/",
            {"email": "owner@reudetech.com", "password": "wrong"},
            format="json",
        )
        self.assertTrue(AuditLog.objects.filter(action="AUTH_LOGIN_FAILED").exists())

        owner_client, _ = self._auth_client("owner@reudetech.com", "OwnerPassword123!")
        self.assertTrue(AuditLog.objects.filter(action="AUTH_LOGIN_SUCCESS").exists())

        # Update settings creates audit log
        set_res = owner_client.put(
            "/api/admin/settings/",
            {"key": "company_name", "value": {"name": "REUDE TECHNOLOGIES"}},
            format="json",
        )
        self.assertEqual(set_res.status_code, status.HTTP_200_OK)
        self.assertTrue(AuditLog.objects.filter(action="ADMIN_SETTINGS_UPDATED").exists())

        # Provision employee & test denied access creates audit logs
        owner_client.post(
            "/api/admin/employees/",
            {
                "email": "emp@reudetech.com",
                "password": "EmpPassword123!",
                "first_name": "Test",
                "last_name": "Emp",
                "employee_code": "EMP-TST-001",
                "department_code": Department.Code.PROJECTS,
                "role_code": Role.DEPT_EMPLOYEE_CODE,
            },
            format="json",
        )
        self.assertTrue(AuditLog.objects.filter(action="ADMIN_EMPLOYEE_PROVISIONED").exists())

        emp_client, _ = self._auth_client("emp@reudetech.com", "EmpPassword123!")
        denied = emp_client.get("/api/admin/overview/")
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(AuditLog.objects.filter(action="ADMIN_ACCESS_DENIED").exists())

    def test_health_and_openapi_docs(self):
        self.assertEqual(self.client.get("/api/health/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/docs/").status_code, status.HTTP_200_OK)

    def test_super_admin_read_only_department_oversight(self):
        self._create_super_admin()
        owner_client, _ = self._auth_client("owner@reudetech.com", "OwnerPassword123!")

        # Super Admin can read department operational endpoints (200)
        get_res = owner_client.get("/api/sales/customers/")
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)

        # Super Admin CANNOT modify department operational records without explicit membership (403)
        post_res = owner_client.post(
            "/api/sales/customers/",
            {
                "company_name": "Acme Corp",
                "contact_name": "Jane Doe",
                "email": "jane@acme.com",
            },
            format="json",
        )
        self.assertEqual(post_res.status_code, status.HTTP_403_FORBIDDEN)
