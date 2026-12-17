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
from apps.projects.models import Milestone, Project, ProjectMember, Task, TaskComment

urlpatterns = [
    path("api/auth/", include("apps.authentication.urls")),
    path("api/projects/", include("apps.projects.urls")),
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
