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
from apps.finance.models import Budget, Expense, FinancialTransaction, Invoice
from apps.finance.services import create_invoice_from_sales_order

urlpatterns = [
    path("api/auth/", include("apps.authentication.urls")),
    path("api/finance/", include("apps.finance.urls")),
]


@override_settings(ROOT_URLCONF=__name__)
class FinanceAppTests(TestCase):
    def setUp(self):
        call_command("seed_departments", stdout=StringIO())
        self.finance_dept = Department.objects.get(code=Department.Code.FINANCE)
        self.sales_dept = Department.objects.get(code=Department.Code.SALES_MARKETING)
        self.mgr_role = Role.objects.get(code=Role.DEPT_MANAGER_CODE)
        self.emp_role = Role.objects.get(code=Role.DEPT_EMPLOYEE_CODE)

        self.fin_mgr = self._make_user(
            "fin.mgr@reudetech.com", self.finance_dept, self.mgr_role, "EMP-FM1"
        )
        self.fin_emp = self._make_user(
            "fin.emp@reudetech.com", self.finance_dept, self.emp_role, "EMP-FE1"
        )
        self.sales_user = self._make_user(
            "sales@reudetech.com", self.sales_dept, self.mgr_role, "EMP-SM1"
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

    def test_strict_finance_department_isolation(self):
        sales_client = self._client_for(self.sales_user)
        self.assertEqual(
            sales_client.get("/api/finance/dashboard/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            sales_client.get("/api/finance/invoices/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        fin_client = self._client_for(self.fin_emp)
        self.assertEqual(
            fin_client.get("/api/finance/dashboard/").status_code,
            status.HTTP_200_OK,
        )

    def test_invoice_payment_and_dashboard_trends(self):
        fin_client = self._client_for(self.fin_emp)
        inv = create_invoice_from_sales_order(
            sales_order_id="11111111-1111-1111-1111-111111111111",
            customer_name="Acme Corp",
            amount=Decimal("1000.00"),
            due_date=timezone.localdate() + timedelta(days=15),
            created_by=self.fin_emp,
            status=Invoice.Status.SENT,
        )

        res = fin_client.post(
            f"/api/finance/invoices/{inv.id}/record-payment/",
            {"amount": "400.00", "payment_method": "WIRE"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        inv.refresh_from_db()
        self.assertEqual(inv.status, Invoice.Status.PARTIAL)
        self.assertEqual(inv.paid_amount, Decimal("400.00"))
        self.assertEqual(FinancialTransaction.objects.count(), 1)

        dash = fin_client.get("/api/finance/dashboard/")
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data["total_income"], 400.0)
        self.assertEqual(dash.data["outstanding_invoices"]["count"], 1)
        self.assertEqual(dash.data["outstanding_invoices"]["amount"], 600.0)

    def test_budget_and_expense_workflow(self):
        mgr_client = self._client_for(self.fin_mgr)
        emp_client = self._client_for(self.fin_emp)

        budget_res = mgr_client.post(
            "/api/finance/budgets/",
            {
                "department": str(self.finance_dept.id),
                "fiscal_year": str(timezone.localdate().year),
                "name": "Finance Ops",
                "allocated_amount": "5000.00",
            },
            format="json",
        )
        self.assertEqual(budget_res.status_code, status.HTTP_201_CREATED)
        budget_id = budget_res.data["id"]

        exp_res = emp_client.post(
            "/api/finance/expenses/",
            {
                "title": "Cloud Hosting",
                "category": "INFRASTRUCTURE",
                "amount": "1200.00",
                "department": str(self.finance_dept.id),
                "budget": budget_id,
            },
            format="json",
        )
        self.assertEqual(exp_res.status_code, status.HTTP_201_CREATED)
        exp_id = exp_res.data["id"]

        # Employee cannot approve
        self.assertEqual(
            emp_client.post(f"/api/finance/expenses/{exp_id}/approve/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Manager approves & pays
        self.assertEqual(
            mgr_client.post(f"/api/finance/expenses/{exp_id}/approve/").status_code,
            status.HTTP_200_OK,
        )
        pay_res = mgr_client.post(
            f"/api/finance/expenses/{exp_id}/pay/",
            {"payment_method": "ACH"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, status.HTTP_200_OK)

        budget = Budget.objects.get(id=budget_id)
        self.assertEqual(budget.spent_amount, Decimal("1200.00"))
        self.assertEqual(Expense.objects.get(id=exp_id).status, Expense.Status.PAID)

        rep = mgr_client.get("/api/finance/reports/")
        self.assertEqual(rep.status_code, status.HTTP_200_OK)
        self.assertIn("budget_summary", rep.data)

    def test_super_admin_read_only_oversight(self):
        admin = User.objects.create_superuser(
            email="owner@reudetech.com", password="OwnerPassword123!"
        )
        admin_client = self._client_for(admin)

        self.assertEqual(
            admin_client.get("/api/finance/dashboard/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            admin_client.get("/api/finance/invoices/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            admin_client.post(
                "/api/finance/budgets/",
                {
                    "department": str(self.finance_dept.id),
                    "fiscal_year": "2026",
                    "allocated_amount": "1000.00",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
