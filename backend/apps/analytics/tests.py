from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.approvals.models import ApprovalRequest
from apps.departments.models import Department
from apps.notifications.models import Notification
from apps.notifications.services import create_notification


class Phase3And4Tests(TestCase):
    """Tests for Notifications, Approvals Engine, BI Recommendations, Reports, and Admin Monitoring."""

    def setUp(self):
        call_command("seed_departments", stdout=StringIO())
        call_command(
            "init_super_admin",
            email="owner@reudetech.com",
            password="OwnerPassword123!",
            stdout=StringIO(),
        )
        self.owner_client = APIClient()
        res = self.owner_client.post(
            "/api/auth/login/",
            {"email": "owner@reudetech.com", "password": "OwnerPassword123!"},
            format="json",
        )
        self.owner_client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")

        # Provision a Finance user and a Projects user
        self.owner_client.post(
            "/api/admin/employees/",
            {
                "email": "fin@reudetech.com",
                "password": "FinPassword123!",
                "first_name": "Fin",
                "last_name": "Manager",
                "employee_code": "EMP-FIN-10",
                "department_code": Department.Code.FINANCE,
                "role_code": Role.DEPT_MANAGER_CODE,
            },
            format="json",
        )
        self.owner_client.post(
            "/api/admin/employees/",
            {
                "email": "proj@reudetech.com",
                "password": "ProjPassword123!",
                "first_name": "Proj",
                "last_name": "Lead",
                "employee_code": "EMP-PRJ-10",
                "department_code": Department.Code.PROJECTS,
                "role_code": Role.DEPT_EMPLOYEE_CODE,
            },
            format="json",
        )

        self.fin_client = APIClient()
        fin_res = self.fin_client.post(
            "/api/auth/login/",
            {"email": "fin@reudetech.com", "password": "FinPassword123!"},
            format="json",
        )
        self.fin_client.credentials(HTTP_AUTHORIZATION=f"Bearer {fin_res.data['access']}")

        self.proj_client = APIClient()
        proj_res = self.proj_client.post(
            "/api/auth/login/",
            {"email": "proj@reudetech.com", "password": "ProjPassword123!"},
            format="json",
        )
        self.proj_client.credentials(HTTP_AUTHORIZATION=f"Bearer {proj_res.data['access']}")

    def test_notifications_lifecycle(self):
        proj_user = User.objects.get(email="proj@reudetech.com")
        n1 = create_notification(
            recipient=proj_user,
            title="Task Assigned",
            message="Please review Q1 milestone.",
            category=Notification.Category.INFO,
        )
        create_notification(
            recipient=proj_user,
            title="Budget Alert",
            message="Project budget at 80%.",
            category=Notification.Category.WARNING,
        )

        unread = self.proj_client.get("/api/notifications/unread-count/")
        self.assertEqual(unread.status_code, status.HTTP_200_OK)
        self.assertEqual(unread.data["unread_count"], 2)

        mark_one = self.proj_client.post(f"/api/notifications/{n1.id}/read/")
        self.assertEqual(mark_one.status_code, status.HTTP_200_OK)
        self.assertTrue(mark_one.data["is_read"])

        self.assertEqual(
            self.proj_client.get("/api/notifications/unread-count/").data["unread_count"],
            1,
        )

        mark_all = self.proj_client.post("/api/notifications/mark-all-read/")
        self.assertEqual(mark_all.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_all.data["marked_read"], 1)
        self.assertEqual(
            self.proj_client.get("/api/notifications/unread-count/").data["unread_count"],
            0,
        )

    def test_approvals_workflow_and_permissions(self):
        proj_dept = Department.objects.get(code=Department.Code.PROJECTS)
        fin_dept = Department.objects.get(code=Department.Code.FINANCE)

        create_res = self.proj_client.post(
            "/api/approvals/",
            {
                "request_type": ApprovalRequest.RequestType.PROJECT_BUDGET,
                "title": "Cloud Infra Expansion",
                "description": "Additional compute nodes",
                "amount": "2500.00",
                "source_department": str(proj_dept.id),
                "target_department": str(fin_dept.id),
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        approval_id = create_res.data["id"]

        # Projects employee cannot approve their own request
        forbidden = self.proj_client.post(
            f"/api/approvals/{approval_id}/approve/",
            {"comment": "Self approve"},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Finance manager approves
        approve_res = self.fin_client.post(
            f"/api/approvals/{approval_id}/approve/",
            {"comment": "Approved within Q1 cap"},
            format="json",
        )
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_res.data["status"], ApprovalRequest.Status.APPROVED)

        # Process
        proc_res = self.fin_client.post(
            f"/api/approvals/{approval_id}/process/",
            {"comment": "Disbursed"},
            format="json",
        )
        self.assertEqual(proc_res.status_code, status.HTTP_200_OK)
        self.assertEqual(proc_res.data["status"], ApprovalRequest.Status.PROCESSED)

    def test_admin_monitoring_and_bi_recommendations(self):
        # Non-admin blocked from BI & monitoring
        self.assertEqual(
            self.fin_client.get("/api/admin/monitoring/finance/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.fin_client.post("/api/analytics/recommendations/generate/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Super Admin monitoring endpoints
        for slug in ("sales", "finance", "projects", "inventory"):
            res = self.owner_client.get(f"/api/admin/monitoring/{slug}/")
            self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Generate BI recommendations
        gen = self.owner_client.post("/api/analytics/recommendations/generate/")
        self.assertEqual(gen.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(gen.data), 1)
        rec_id = gen.data[0]["id"]

        # Update recommendation status
        upd = self.owner_client.patch(
            f"/api/analytics/recommendations/{rec_id}/",
            {"status": "REVIEWED"},
            format="json",
        )
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(upd.data["status"], "REVIEWED")

        # Super Admin permissions endpoint & Control Center compatibility
        perm_res = self.owner_client.get("/api/admin/permissions/")
        self.assertEqual(perm_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.fin_client.get("/api/admin/permissions/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Provision employee using role_id without employee_code
        emp_role = Role.objects.get(code=Role.DEPT_EMPLOYEE_CODE)
        prov_res = self.owner_client.post(
            "/api/admin/employees/",
            {
                "email": "cc.user@reudetech.com",
                "password": "StrongPassword123!",
                "first_name": "Control",
                "last_name": "User",
                "department_code": Department.Code.SALES_MARKETING,
                "role_id": str(emp_role.id),
                "job_title": "Sales Rep",
            },
            format="json",
        )
        self.assertEqual(prov_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(prov_res.data["is_active"])
        self.assertTrue(prov_res.data["employee_code"].startswith("EMP-"))

        # PATCH /api/admin/settings/ with secret masking
        patch_set = self.owner_client.patch(
            "/api/admin/settings/",
            {
                "automated_alerts_enabled": False,
                "backup_retention_days": 45,
                "integrations": {
                    "smtp_host": "smtp.reudetech.com",
                    "stripe_api_key_masked": "sk_live_secret1234",
                },
            },
            format="json",
        )
        self.assertEqual(patch_set.status_code, status.HTTP_200_OK)
        self.assertFalse(patch_set.data["automated_alerts_enabled"])
        self.assertEqual(patch_set.data["integrations"]["stripe_api_key_masked"], "••••1234")

        # Master Data & Baseline
        md_res = self.owner_client.patch(
            "/api/admin/master-data/",
            {"company_name": "REUDE TECHNOLOGIES INC", "currency": "EUR", "default_tax_rate": "7.50"},
            format="json",
        )
        self.assertEqual(md_res.status_code, status.HTTP_200_OK)
        self.assertEqual(md_res.data["currency"], "EUR")
        self.assertIn("summary", md_res.data)
        self.assertEqual(
            self.fin_client.get("/api/admin/master-data/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        baseline = self.fin_client.get("/api/admin/master-data/baseline/")
        self.assertEqual(baseline.status_code, status.HTTP_200_OK)
        self.assertEqual(baseline.data["currency"], "EUR")

        # Approval Policies + SALES_DISCOUNT
        pol = self.owner_client.get("/api/admin/approval-policies/")
        self.assertEqual(pol.status_code, status.HTTP_200_OK)
        self.assertIn("discount_threshold_pct", pol.data)

        # Audit Logs filtering
        al_res = self.owner_client.get("/api/audit-logs/?action=ADMIN_MASTER_DATA_UPDATED")
        self.assertEqual(al_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(al_res.data["results"]), 1)

        # Executive & Department reports
        self.assertEqual(
            self.owner_client.get("/api/reports/executive/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.fin_client.get("/api/reports/department/FINANCE/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.fin_client.get("/api/reports/department/PROJECTS/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
