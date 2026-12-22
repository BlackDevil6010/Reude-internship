from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import include, path
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.departments.models import Department
from apps.employees.models import DepartmentMembership, EmployeeProfile
from apps.finance.models import Expense
from apps.projects.models import (
    Milestone,
    Project,
    ProjectClientRequest,
    ProjectComment,
    ProjectMaterialRequest,
    ProjectMember,
    ProjectRequirement,
    ProjectTimeline,
    Task,
    TaskComment,
)

urlpatterns = [
    path("api/auth/", include("apps.authentication.urls")),
    path("api/projects/", include("apps.projects.urls")),
    path("api/sales/", include("apps.sales.urls")),
]


@override_settings(ROOT_URLCONF=__name__)
class ProjectsAppTests(TestCase):
    def setUp(self):
        call_command("seed_departments", stdout=StringIO())
        self.projects_dept = Department.objects.get(code=Department.Code.PROJECTS)
        self.finance_dept = Department.objects.get(code=Department.Code.FINANCE)
        self.mgr_role = Role.objects.get(code=Role.DEPT_MANAGER_CODE)
        self.emp_role = Role.objects.get(code=Role.DEPT_EMPLOYEE_CODE)

        self.proj_mgr = self._make_user(
            "pm@reudetech.com", self.projects_dept, self.mgr_role, "EMP-PM1"
        )
        self.proj_emp = self._make_user(
            "dev@reudetech.com", self.projects_dept, self.emp_role, "EMP-PE1"
        )
        self.fin_user = self._make_user(
            "fin@reudetech.com", self.finance_dept, self.mgr_role, "EMP-FM1"
        )

    def _make_user(self, email, dept, role, emp_code):
        user = User.objects.create_user(email=email, password="Password123!")
        profile = EmployeeProfile.objects.create(user=user, employee_code=emp_code)
        DepartmentMembership.objects.create(
            employee=profile, department=dept, role=role, is_primary=True
        )
        return user

    def _client_for(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def test_projects_department_isolation(self):
        fin_client = self._client_for(self.fin_user)
        self.assertEqual(
            fin_client.get("/api/projects/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            fin_client.get("/api/projects/dashboard/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_project_lifecycle_tasks_comments_and_expense_request(self):
        pm_client = self._client_for(self.proj_mgr)
        dev_client = self._client_for(self.proj_emp)

        proj_res = pm_client.post(
            "/api/projects/",
            {
                "name": "ERP Rollout",
                "description": "Phase 2 rollout",
                "objectives": "Deploy modules",
                "manager": str(self.proj_mgr.id),
                "status": "ACTIVE",
                "priority": "HIGH",
                "budget_allocated": "25000.00",
                "deadline": str(timezone.localdate() + timedelta(days=30)),
            },
            format="json",
        )
        self.assertEqual(proj_res.status_code, status.HTTP_201_CREATED)
        project_id = proj_res.data["id"]

        # Add member
        mem_res = pm_client.post(
            f"/api/projects/{project_id}/members/",
            {"user": str(self.proj_emp.id), "role_in_project": "DEVELOPER"},
            format="json",
        )
        self.assertEqual(mem_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ProjectMember.objects.filter(project_id=project_id).count(), 1)

        # Add milestone
        ms_res = pm_client.post(
            f"/api/projects/{project_id}/milestones/",
            {"title": "Alpha Release", "due_date": str(timezone.localdate() + timedelta(days=10))},
            format="json",
        )
        self.assertEqual(ms_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Milestone.objects.filter(project_id=project_id).count(), 1)

        # Add task & comment
        task_res = pm_client.post(
            f"/api/projects/{project_id}/tasks/",
            {
                "title": "Build API",
                "assigned_to": str(self.proj_emp.id),
                "priority": "HIGH",
                "status": "DONE",
            },
            format="json",
        )
        self.assertEqual(task_res.status_code, status.HTTP_201_CREATED)
        task_id = task_res.data["id"]

        comment_res = dev_client.post(
            f"/api/projects/tasks/{task_id}/comments/",
            {"content": "Completed and tested."},
            format="json",
        )
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(TaskComment.objects.filter(task_id=task_id).count(), 1)

        # Request project expense -> creates Finance Expense
        exp_res = pm_client.post(
            f"/api/projects/{project_id}/request-expense/",
            {
                "title": "Load Testing Cluster",
                "category": "INFRASTRUCTURE",
                "amount": "750.00",
                "description": "Temporary cloud cluster",
            },
            format="json",
        )
        self.assertEqual(exp_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Expense.objects.filter(project_id=project_id).count(), 1)

        # Dashboard & Reports
        dash_res = pm_client.get("/api/projects/dashboard/")
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dash_res.data["total"], 1)
        self.assertEqual(dash_res.data["active"], 1)
        self.assertEqual(dash_res.data["completed_tasks"], 1)
        self.assertEqual(dash_res.data["completion_pct"], 100.0)
        self.assertEqual(len(dash_res.data["employee_workload"]), 1)

        rep_res = pm_client.get("/api/projects/reports/")
        self.assertEqual(rep_res.status_code, status.HTTP_200_OK)
        self.assertIn("budget_summary", rep_res.data)

    def test_super_admin_read_only_oversight(self):
        admin = User.objects.create_superuser(
            email="owner@reudetech.com", password="OwnerPassword123!"
        )
        admin_client = self._client_for(admin)

        self.assertEqual(
            admin_client.get("/api/projects/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            admin_client.get("/api/projects/dashboard/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            admin_client.post(
                "/api/projects/",
                {"name": "Admin Created Project"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_projectflow_endpoints_and_permissions(self):
        pm_client = self._client_for(self.proj_mgr)
        dev_client = self._client_for(self.proj_emp)
        fin_client = self._client_for(self.fin_user)

        today = timezone.localdate()
        project = Project.objects.create(
            name="ProjectFlow Portal",
            department=self.projects_dept,
            manager=self.proj_mgr,
            start_date=today,
            deadline=today + timedelta(days=30),
            status=Project.Status.ACTIVE,
            created_by=self.proj_mgr,
        )
        ProjectMember.objects.create(
            project=project, user=self.proj_emp, role_in_project="ENGINEER"
        )
        Milestone.objects.create(
            project=project, title="Beta", due_date=today + timedelta(days=15)
        )
        Task.objects.create(
            project=project,
            title="Implement Gantt",
            assigned_to=self.proj_emp,
            status=Task.Status.IN_PROGRESS,
            created_by=self.proj_mgr,
        )

        # 1) Requirements + toggle
        req_res = pm_client.post(
            "/api/projects/requirements/",
            {
                "project": str(project.id),
                "title": "SSO Integration",
                "description": "Support SAML",
                "order": 1,
            },
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_201_CREATED)
        req_id = req_res.data["id"]
        self.assertFalse(req_res.data["is_completed"])

        toggle_res = dev_client.post(f"/api/projects/requirements/{req_id}/toggle/")
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)
        self.assertTrue(toggle_res.data["is_completed"])
        self.assertEqual(
            pm_client.get(f"/api/projects/requirements/?project={project.id}").status_code,
            status.HTTP_200_OK,
        )

        # 2) Project comments
        comment_res = dev_client.post(
            "/api/projects/comments/",
            {"project": str(project.id), "content": "Kickoff complete."},
            format="json",
        )
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ProjectComment.objects.filter(project=project).count(), 1)
        self.assertEqual(
            pm_client.get(f"/api/projects/comments/?project={project.id}").status_code,
            status.HTTP_200_OK,
        )

        # 3) Timeline
        tl_res = pm_client.post(
            "/api/projects/timeline/",
            {
                "project": str(project.id),
                "phase_name": "Development",
                "start_date": str(today),
                "end_date": str(today + timedelta(days=14)),
                "status": "IN_PROGRESS",
                "progress": 40,
            },
            format="json",
        )
        self.assertEqual(tl_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ProjectTimeline.objects.filter(project=project).count(), 1)
        self.assertEqual(
            pm_client.get(f"/api/projects/timeline/?project={project.id}").status_code,
            status.HTTP_200_OK,
        )

        # 4) Client requests
        cr_res = pm_client.post(
            "/api/projects/client-requests/",
            {
                "title": "Mobile Companion App",
                "client_name": "Acme Corp",
                "description": "iOS and Android client",
                "priority": "HIGH",
                "status": "APPROVED",
                "project": str(project.id),
            },
            format="json",
        )
        self.assertEqual(cr_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ProjectClientRequest.objects.filter(project=project).count(), 1)
        self.assertEqual(
            pm_client.get("/api/projects/client-requests/").status_code,
            status.HTTP_200_OK,
        )

        # 5) Workload (strictly scoped to PROJECTS department members)
        wl_res = pm_client.get("/api/projects/workload/")
        self.assertEqual(wl_res.status_code, status.HTTP_200_OK)
        member_emails = {m["email"] for m in wl_res.data["members"]}
        self.assertEqual(member_emails, {self.proj_mgr.email, self.proj_emp.email})
        self.assertNotIn(self.fin_user.email, member_emails)

        # 6) Gantt
        gantt_res = pm_client.get("/api/projects/gantt/")
        self.assertEqual(gantt_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(gantt_res.data["projects"]), 1)
        self.assertEqual(len(gantt_res.data["projects"][0]["timeline"]), 1)
        self.assertEqual(len(gantt_res.data["projects"][0]["milestones"]), 1)

        # 7) Full project detail action
        full_res = pm_client.get(f"/api/projects/{project.id}/full/")
        self.assertEqual(full_res.status_code, status.HTTP_200_OK)
        for key in (
            "project",
            "members",
            "milestones",
            "tasks",
            "requirements",
            "comments",
            "timeline",
            "client_requests",
        ):
            self.assertIn(key, full_res.data)
        self.assertEqual(len(full_res.data["requirements"]), 1)
        self.assertEqual(len(full_res.data["comments"]), 1)
        self.assertEqual(len(full_res.data["timeline"]), 1)
        self.assertEqual(len(full_res.data["client_requests"]), 1)

        # 8) Non-PROJECTS department user gets 403 on all new endpoints
        for url in (
            "/api/projects/requirements/",
            f"/api/projects/requirements/{req_id}/toggle/",
            "/api/projects/comments/",
            "/api/projects/timeline/",
            "/api/projects/client-requests/",
            "/api/projects/workload/",
            "/api/projects/gantt/",
            f"/api/projects/{project.id}/full/",
        ):
            method = fin_client.post if url.endswith("/toggle/") else fin_client.get
            self.assertEqual(
                method(url).status_code,
                status.HTTP_403_FORBIDDEN,
                msg=f"Expected 403 for non-PROJECTS user on {url}",
            )

    def test_material_requests_access_and_creation(self):
        inventory_dept = Department.objects.get(code=Department.Code.INVENTORY)
        inv_user = self._make_user(
            "inv@reudetech.com", inventory_dept, self.emp_role, "EMP-INV-P1"
        )
        project = Project.objects.create(
            name="Orbital Relay",
            department=self.projects_dept,
            manager=self.proj_mgr,
            created_by=self.proj_mgr,
        )

        pm_client = self._client_for(self.proj_mgr)
        dev_client = self._client_for(self.proj_emp)
        fin_client = self._client_for(self.fin_user)
        inv_client = self._client_for(inv_user)

        # PROJECTS member can create a material request
        create_res = dev_client.post(
            "/api/projects/material-requests/",
            {
                "project": str(project.id),
                "product_sku": "THR-001",
                "product_name": "Ion Thruster Nozzle",
                "quantity": "3.00",
                "needed_by": str(timezone.localdate() + timedelta(days=14)),
                "notes": "For propulsion assembly",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(create_res.data["request_number"].startswith("MRQ-"))
        self.assertEqual(create_res.data["status"], ProjectMaterialRequest.Status.PENDING)
        self.assertEqual(create_res.data["requested_by"], self.proj_emp.id)

        # PROJECTS member can list material requests
        list_res = pm_client.get("/api/projects/material-requests/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data["count"], 1)

        # Other departments (FINANCE, INVENTORY) get 403 on /api/projects/material-requests/
        for other_client in (fin_client, inv_client):
            self.assertEqual(
                other_client.get("/api/projects/material-requests/").status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                other_client.post(
                    "/api/projects/material-requests/",
                    {
                        "project": str(project.id),
                        "product_sku": "THR-001",
                        "product_name": "Ion Thruster Nozzle",
                        "quantity": "1.00",
                    },
                    format="json",
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )

        # Unauthenticated gets 401
        self.assertEqual(
            APIClient().get("/api/projects/material-requests/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_sales_project_connect_workflow_and_rbac(self):
        sales_dept = Department.objects.get(code=Department.Code.SALES_MARKETING)
        sales_user = self._make_user(
            "sales.connect@reudetech.com", sales_dept, self.emp_role, "EMP-SLS-C1"
        )
        project = Project.objects.create(
            name="Acme Enterprise Rollout",
            department=self.projects_dept,
            manager=self.proj_mgr,
            created_by=self.proj_mgr,
        )

        sales_client = self._client_for(sales_user)
        pm_client = self._client_for(self.proj_mgr)
        fin_client = self._client_for(self.fin_user)

        # 1) Sales submits a Project Connect handoff
        create_res = sales_client.post(
            "/api/sales/project-connect/",
            {
                "title": "Acme CRM Implementation",
                "client_name": "Acme Corp",
                "sales_order_number": "SO-2026-042",
                "priority": "HIGH",
                "estimated_budget": "25000.00",
                "description": "Full CRM onboarding and data migration",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        req_id = create_res.data["id"]
        self.assertTrue(create_res.data["request_number"].startswith("SPR-"))
        self.assertEqual(create_res.data["status"], "PENDING")

        # 2) Sales can edit a PENDING handoff
        patch_sales_res = sales_client.patch(
            f"/api/sales/project-connect/{req_id}/",
            {"priority": "URGENT"},
            format="json",
        )
        self.assertEqual(patch_sales_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_sales_res.data["priority"], "URGENT")

        # 3) Projects can view and accept/link the handoff
        proj_list_res = pm_client.get("/api/projects/sales-connect/")
        self.assertEqual(proj_list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(proj_list_res.data["count"], 1)

        proj_update_res = pm_client.patch(
            f"/api/projects/sales-connect/{req_id}/",
            {
                "status": "ACCEPTED",
                "project": str(project.id),
                "project_notes": "Accepted and linked to Acme Enterprise Rollout.",
            },
            format="json",
        )
        self.assertEqual(proj_update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(proj_update_res.data["status"], "ACCEPTED")
        self.assertEqual(proj_update_res.data["project_name"], "Acme Enterprise Rollout")

        # 4) Sales sees the updated status & linked project, and cannot edit once non-PENDING
        sales_list_res = sales_client.get("/api/sales/project-connect/")
        self.assertEqual(sales_list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sales_list_res.data[0]["status"], "ACCEPTED")
        self.assertEqual(
            sales_list_res.data[0]["project_notes"],
            "Accepted and linked to Acme Enterprise Rollout.",
        )

        locked_res = sales_client.patch(
            f"/api/sales/project-connect/{req_id}/",
            {"title": "Should Fail"},
            format="json",
        )
        self.assertEqual(locked_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 5) Strict RBAC: Sales cannot access /api/projects/sales-connect/,
        #    Projects cannot access /api/sales/project-connect/,
        #    Finance cannot access either.
        self.assertEqual(
            sales_client.get("/api/projects/sales-connect/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            pm_client.get("/api/sales/project-connect/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            fin_client.get("/api/sales/project-connect/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            fin_client.get("/api/projects/sales-connect/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

