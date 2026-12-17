from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.departments.models import Department
from apps.notifications.models import Notification


class CommunicationsAndInternTests(TestCase):
    """Tests for Intern provisioning and internal Communications (channels + DMs)."""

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

    def test_intern_provisioning_and_communications(self):
        # Provision an Intern via Super Admin
        intern_res = self.owner_client.post(
            "/api/admin/employees/",
            {
                "email": "intern@reudetech.com",
                "password": "InternPassword123!",
                "first_name": "Alex",
                "last_name": "Intern",
                "employment_type": "INTERN",
                "department_code": Department.Code.PROJECTS,
                "role_code": Role.INTERN_CODE,
                "job_title": "Engineering Intern",
            },
            format="json",
        )
        self.assertEqual(intern_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(intern_res.data["employment_type"], "INTERN")

        intern_client = APIClient()
        login_res = intern_client.post(
            "/api/auth/login/",
            {"email": "intern@reudetech.com", "password": "InternPassword123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        intern_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")

        # Directory lists Super Admin + Intern
        dir_res = intern_client.get("/api/communications/directory/")
        self.assertEqual(dir_res.status_code, status.HTTP_200_OK)
        types = {u["email"]: u["employment_type"] for u in dir_res.data}
        self.assertEqual(types["owner@reudetech.com"], "SUPER_ADMIN")
        self.assertEqual(types["intern@reudetech.com"], "INTERN")

        # Channel message
        post_chan = intern_client.post(
            "/api/communications/messages/",
            {"channel": "general", "content": "Hello team from Projects Intern!"},
            format="json",
        )
        self.assertEqual(post_chan.status_code, status.HTTP_201_CREATED)
        get_chan = self.owner_client.get("/api/communications/messages/?channel=general")
        self.assertEqual(get_chan.status_code, status.HTTP_200_OK)
        self.assertEqual(len(get_chan.data), 1)

        # Direct message creates notification
        owner = User.objects.get(email="owner@reudetech.com")
        intern = User.objects.get(email="intern@reudetech.com")
        dm_res = self.owner_client.post(
            "/api/communications/messages/",
            {"recipient": str(intern.id), "content": "Welcome aboard Alex!"},
            format="json",
        )
        self.assertEqual(dm_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Notification.objects.filter(recipient=intern).exists())

        dm_hist = intern_client.get(f"/api/communications/messages/?dm_user={owner.id}")
        self.assertEqual(dm_hist.status_code, status.HTTP_200_OK)
        self.assertEqual(len(dm_hist.data), 1)
        self.assertEqual(dm_hist.data[0]["content"], "Welcome aboard Alex!")
