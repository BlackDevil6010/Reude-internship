from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.departments.models import Department
from apps.employees.models import EmployeeProfile
from apps.finance.models import FinancialTransaction
from apps.inventory.models import Product
from apps.projects.models import Project
from apps.sales.models import Customer, Lead


class MandatoryDepartmentPrivacyAndIntegrationTests(TestCase):
    """
    Covers Section 14 mandatory tests:
    - Test 1..4: Department privacy (Sales, Finance, Projects, Inventory)
    - Test 5: Super Admin full access & Company Overview
    - Test 6: API security, ID/param manipulation, session revocation, password change
    - Test 7: Data synchronization & CSV import preview/commit
    """

    def setUp(self):
        call_command("seed_departments", stdout=StringIO())
        call_command(
            "init_super_admin",
            email="owner@reudetech.com",
            password="OwnerPassword123!",
            first_name="Reude",
            last_name="Owner",
            stdout=StringIO(),
        )
        self.owner = User.objects.get(email="owner@reudetech.com")
        self.owner_client, _ = self._login("owner@reudetech.com", "OwnerPassword123!")

        self.sales_user = self._provision_employee(
            "sales.emp@reudetech.com", "SalesPass123!", "SALES_MARKETING", "Sales", "Rep"
        )
        self.finance_user = self._provision_employee(
            "finance.emp@reudetech.com", "FinancePass123!", "FINANCE", "Finance", "Analyst"
        )
        self.projects_user = self._provision_employee(
            "projects.emp@reudetech.com", "ProjectsPass123!", "PROJECTS", "Project", "Lead"
        )
        self.inventory_user = self._provision_employee(
            "inventory.emp@reudetech.com", "InventoryPass123!", "INVENTORY", "Inventory", "Clerk"
        )

        self.sales_client, _ = self._login("sales.emp@reudetech.com", "SalesPass123!")
        self.finance_client, _ = self._login("finance.emp@reudetech.com", "FinancePass123!")
        self.projects_client, _ = self._login("projects.emp@reudetech.com", "ProjectsPass123!")
        self.inventory_client, _ = self._login("inventory.emp@reudetech.com", "InventoryPass123!")

    def _login(self, email, password):
        client = APIClient()
        res = client.post("/api/auth/login/", {"email": email, "password": password}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return client, res.data

    def _provision_employee(self, email, password, dept_code, first_name, last_name):
        res = self.owner_client.post(
            "/api/admin/employees/",
            {
                "email": email,
                "password": password,
                "first_name": first_name,
                "last_name": last_name,
                "department_code": dept_code,
                "role_code": Role.DEPT_EMPLOYEE_CODE,
                "must_change_password": False,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        return User.objects.get(email=email)

    def test_1_sales_privacy(self):
        self.assertEqual(self.sales_client.get("/api/sales/dashboard/").status_code, 200)
        self.assertEqual(self.sales_client.get("/api/finance/dashboard/").status_code, 403)
        self.assertEqual(self.sales_client.get("/api/finance/invoices/").status_code, 403)
        self.assertEqual(self.sales_client.get("/api/projects/dashboard/").status_code, 403)
        self.assertEqual(self.sales_client.get("/api/inventory/dashboard/").status_code, 403)
        self.assertEqual(self.sales_client.get("/api/inventory/products/").status_code, 403)
        self.assertEqual(self.sales_client.get("/api/admin/overview/").status_code, 403)

    def test_2_finance_privacy(self):
        self.assertEqual(self.finance_client.get("/api/finance/dashboard/").status_code, 200)
        self.assertEqual(self.finance_client.get("/api/sales/dashboard/").status_code, 403)
        self.assertEqual(self.finance_client.get("/api/sales/orders/").status_code, 403)
        self.assertEqual(self.finance_client.get("/api/projects/dashboard/").status_code, 403)
        self.assertEqual(self.finance_client.get("/api/inventory/dashboard/").status_code, 403)
        self.assertEqual(self.finance_client.get("/api/procurement/purchase-orders/").status_code, 403)
        self.assertEqual(self.finance_client.get("/api/admin/overview/").status_code, 403)

    def test_3_project_privacy(self):
        self.assertEqual(self.projects_client.get("/api/projects/dashboard/").status_code, 200)
        self.assertEqual(self.projects_client.get("/api/sales/dashboard/").status_code, 403)
        self.assertEqual(self.projects_client.get("/api/finance/dashboard/").status_code, 403)
        self.assertEqual(self.projects_client.get("/api/inventory/dashboard/").status_code, 403)
        self.assertEqual(self.projects_client.get("/api/admin/overview/").status_code, 403)

    def test_4_inventory_privacy(self):
        self.assertEqual(self.inventory_client.get("/api/inventory/dashboard/").status_code, 200)
        self.assertEqual(self.inventory_client.get("/api/sales/dashboard/").status_code, 403)
        self.assertEqual(self.inventory_client.get("/api/sales/orders/").status_code, 403)
        self.assertEqual(self.inventory_client.get("/api/finance/dashboard/").status_code, 403)
        self.assertEqual(self.inventory_client.get("/api/projects/dashboard/").status_code, 403)
        self.assertEqual(self.inventory_client.get("/api/admin/overview/").status_code, 403)

    def test_5_super_admin_access(self):
        self.assertEqual(self.owner_client.get("/api/admin/overview/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/admin/employees/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/analytics/kpis/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/reports/executive/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/sales/dashboard/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/finance/dashboard/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/projects/dashboard/").status_code, 200)
        self.assertEqual(self.owner_client.get("/api/inventory/dashboard/").status_code, 200)

    def test_6_api_security_and_session_revocation(self):
        # 1. Public registration cannot assign department or role
        reg_res = APIClient().post(
            "/api/auth/register/",
            {
                "email": "rogue@reudetech.com",
                "first_name": "Rogue",
                "last_name": "User",
                "password": "StrongPassword123!",
                "department_code": "FINANCE",
            },
            format="json",
        )
        self.assertEqual(reg_res.status_code, 400)

        # 2. Approval request cannot spoof another department
        fin_dept = Department.objects.get(code="FINANCE")
        spoof_res = self.sales_client.post(
            "/api/approvals/",
            {
                "request_type": "EXPENSE",
                "title": "Spoofed Dept",
                "amount": "100.00",
                "source_department": str(fin_dept.id),
            },
            format="json",
        )
        self.assertEqual(spoof_res.status_code, 403)

        # 3. Narrowly scoped cross-dept endpoints hide confidential fields
        Product.objects.create(
            sku="SKU-SEC-1",
            code="SKU-SEC-1",
            name="Secure Widget",
            purchase_price="10.00",
            selling_price="25.00",
            quantity_on_hand=50,
            reorder_level=5,
        )
        cat_opts = self.sales_client.get("/api/inventory/catalog-options/")
        self.assertEqual(cat_opts.status_code, 200)
        self.assertEqual(len(cat_opts.data), 1)
        self.assertNotIn("purchase_price", cat_opts.data[0])
        self.assertNotIn("quantity_on_hand", cat_opts.data[0])

        # 4. Deactivating employee immediately invalidates existing access token
        sales_profile = self.sales_user.employee_profile
        deact = self.owner_client.patch(
            f"/api/admin/employees/{sales_profile.id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(deact.status_code, 200)
        self.assertEqual(self.sales_client.get("/api/sales/dashboard/").status_code, 401)

        # 5. Password reset sets must_change_password=True and change-password clears it
        fin_profile = self.finance_user.employee_profile
        reset_res = self.owner_client.post(
            f"/api/admin/employees/{fin_profile.id}/reset-password/",
            {"new_password": "TempPassword999!", "must_change_password": True},
            format="json",
        )
        self.assertEqual(reset_res.status_code, 200)
        # Old finance token is now invalid
        self.assertEqual(self.finance_client.get("/api/finance/dashboard/").status_code, 401)
        # Login with temporary password
        temp_client, login_data = self._login("finance.emp@reudetech.com", "TempPassword999!")
        self.assertTrue(login_data["user"]["must_change_password"])
        chg_res = temp_client.post(
            "/api/auth/change-password/",
            {"current_password": "TempPassword999!", "new_password": "NewSecurePassword999!"},
            format="json",
        )
        self.assertEqual(chg_res.status_code, 200)
        self.assertFalse(chg_res.data["user"]["must_change_password"])

    def test_7_data_synchronization_and_csv_import(self):
        # CSV Preview + Commit for Sales Leads
        csv_body = "full_name,email,company\nAlice Buyer,alice@acme.com,Acme Inc\nBob Buyer,bob@acme.com,Acme Inc\n"
        preview = self.sales_client.post(
            "/api/sales/leads/import-csv/?preview=true",
            {"csv_content": csv_body},
            format="json",
        )
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.data["valid_count"], 2)
        self.assertEqual(Lead.objects.count(), 0)

        commit = self.sales_client.post(
            "/api/sales/leads/import-csv/?preview=false",
            {"csv_content": csv_body},
            format="json",
        )
        self.assertEqual(commit.status_code, 201)
        self.assertEqual(Lead.objects.count(), 2)

        # Finance Transaction
        fin_tx = self.finance_client.post(
            "/api/finance/transactions/",
            {
                "transaction_type": "INCOME",
                "category": "Software Sales",
                "amount": "5000.00",
                "description": "Q4 License",
            },
            format="json",
        )
        self.assertEqual(fin_tx.status_code, 201)

        # Project creation
        proj = self.projects_client.post(
            "/api/projects/",
            {"name": "Enterprise Rollout", "status": "ACTIVE"},
            format="json",
        )
        self.assertEqual(proj.status_code, 201)

        # Inventory Product creation
        prod = self.inventory_client.post(
            "/api/inventory/products/",
            {
                "sku": "SKU-SYNC-1",
                "code": "SKU-SYNC-1",
                "name": "Sync Server",
                "purchase_price": "100.00",
                "selling_price": "200.00",
                "quantity_on_hand": "10.00",
                "reorder_level": "2.00",
            },
            format="json",
        )
        self.assertEqual(prod.status_code, 201)

        # Verify Owner Overview reflects real PostgreSQL aggregates
        overview = self.owner_client.get("/api/admin/overview/")
        self.assertEqual(overview.status_code, 200)
        kpis = overview.data["kpis"]
        self.assertEqual(kpis["sales_marketing"]["total_leads"], 2)
        self.assertEqual(kpis["finance"]["total_income"], 5000.0)
        self.assertEqual(kpis["projects"]["active_projects"], 1)
        self.assertEqual(kpis["inventory"]["total_products"], 1)
        self.assertEqual(kpis["inventory"]["inventory_value"], 2000.0)
