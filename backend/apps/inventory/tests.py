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
from apps.inventory.models import (
    DailyStockSnapshot,
    Product,
    ProductCategory,
    StockTransaction,
)
from apps.procurement.models import PurchaseRequest
from apps.sales.models import Customer, SalesOrder, SalesOrderItem

urlpatterns = [
    path("api/auth/", include("apps.authentication.urls")),
    path("api/inventory/", include("apps.inventory.urls")),
]


@override_settings(ROOT_URLCONF=__name__)
class InventoryPlanningTests(TestCase):
    def setUp(self):
        call_command("seed_departments", stdout=StringIO())
        self.inventory_dept = Department.objects.get(code=Department.Code.INVENTORY)
        self.sales_dept = Department.objects.get(code=Department.Code.SALES_MARKETING)
        self.finance_dept = Department.objects.get(code=Department.Code.FINANCE)
        self.emp_role = Role.objects.get(code=Role.DEPT_EMPLOYEE_CODE)

        self.inv_user = self._make_user(
            "inv.emp@reudetech.com", self.inventory_dept, self.emp_role, "EMP-INV1"
        )
        self.sales_user = self._make_user(
            "sales.emp@reudetech.com", self.sales_dept, self.emp_role, "EMP-SLS1"
        )
        self.fin_user = self._make_user(
            "fin.emp@reudetech.com", self.finance_dept, self.emp_role, "EMP-FIN1"
        )

        self.category = ProductCategory.objects.create(name="Propulsion")
        self.product = Product.objects.create(
            sku="THR-001",
            name="Ion Thruster Nozzle",
            category=self.category,
            purchase_price=Decimal("500.00"),
            selling_price=Decimal("800.00"),
            quantity_on_hand=Decimal("20.00"),
            reserved_quantity=Decimal("5.00"),
            reorder_level=Decimal("10.00"),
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

    def test_strict_inventory_department_access(self):
        unauth = APIClient()
        self.assertEqual(
            unauth.get("/api/inventory/planning/daily-stock/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        for non_inv_user in (self.sales_user, self.fin_user):
            client = self._client_for(non_inv_user)
            self.assertEqual(
                client.get("/api/inventory/planning/daily-stock/").status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                client.post(
                    "/api/inventory/planning/daily-stock/snapshot/",
                    {"notes": "Should fail"},
                    format="json",
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                client.get("/api/inventory/planning/weekly-stock/").status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                client.get("/api/inventory/planning/demand/").status_code,
                status.HTTP_403_FORBIDDEN,
            )

        inv_client = self._client_for(self.inv_user)
        self.assertEqual(
            inv_client.get("/api/inventory/planning/daily-stock/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            inv_client.post(
                "/api/inventory/planning/daily-stock/snapshot/",
                {"notes": "EOD check"},
                format="json",
            ).status_code,
            status.HTTP_201_CREATED,
        )
        self.assertEqual(
            inv_client.get("/api/inventory/planning/weekly-stock/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            inv_client.get("/api/inventory/planning/demand/").status_code,
            status.HTTP_200_OK,
        )

    def test_daily_snapshot_and_weekly_stock_planning(self):
        inv_client = self._client_for(self.inv_user)
        StockTransaction.objects.create(
            product=self.product,
            tx_type=StockTransaction.TxType.IN,
            quantity=Decimal("12.00"),
            reference_type="GoodsReceipt",
            performed_by=self.inv_user,
        )
        StockTransaction.objects.create(
            product=self.product,
            tx_type=StockTransaction.TxType.OUT,
            quantity=Decimal("4.00"),
            reference_type="SalesOrder",
            performed_by=self.inv_user,
        )

        today_str = timezone.localdate().isoformat()
        snap_res = inv_client.post(
            "/api/inventory/planning/daily-stock/snapshot/",
            {
                "product": str(self.product.id),
                "snapshot_date": today_str,
                "notes": "Daily close",
            },
            format="json",
        )
        self.assertEqual(snap_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(snap_res.data["count"], 1)

        snap = DailyStockSnapshot.objects.get(
            product=self.product, snapshot_date=timezone.localdate()
        )
        self.assertEqual(snap.stock_in, Decimal("12.00"))
        self.assertEqual(snap.stock_out, Decimal("4.00"))
        self.assertEqual(snap.closing_stock, Decimal("20.00"))
        self.assertEqual(snap.opening_stock, Decimal("12.00"))

        daily_res = inv_client.get("/api/inventory/planning/daily-stock/?days=7")
        self.assertEqual(daily_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(daily_res.data["daily"]), 7)
        today_entry = daily_res.data["daily"][-1]
        self.assertEqual(today_entry["date"], today_str)
        self.assertTrue(today_entry["has_snapshot"])
        self.assertEqual(Decimal(today_entry["closing_stock"]), Decimal("20.00"))

        weekly_res = inv_client.get("/api/inventory/planning/weekly-stock/")
        self.assertEqual(weekly_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(weekly_res.data["weeks"]), 1)
        self.assertEqual(Decimal(weekly_res.data["weeks"][0]["total_in"]), Decimal("12.00"))
        self.assertEqual(Decimal(weekly_res.data["weeks"][0]["total_out"]), Decimal("4.00"))
        self.assertEqual(Decimal(weekly_res.data["weeks"][0]["net_change"]), Decimal("8.00"))

    def test_demand_planning_computation(self):
        inv_client = self._client_for(self.inv_user)
        customer = Customer.objects.create(
            company_name="Orbital Dynamics",
            contact_name="Alex Vance",
            email="ops@orbital.test",
        )

        # DRAFT order -> unreserved demand = 25
        draft_order = SalesOrder.objects.create(
            customer=customer, status=SalesOrder.Status.DRAFT, created_by=self.sales_user
        )
        SalesOrderItem.objects.create(
            sales_order=draft_order,
            product=self.product,
            quantity=Decimal("25.00"),
            unit_price=Decimal("800.00"),
        )

        # CONFIRMED order -> reserved demand = 5 (already in product.reserved_quantity)
        confirmed_order = SalesOrder.objects.create(
            customer=customer, status=SalesOrder.Status.CONFIRMED, created_by=self.sales_user
        )
        SalesOrderItem.objects.create(
            sales_order=confirmed_order,
            product=self.product,
            quantity=Decimal("5.00"),
            unit_price=Decimal("800.00"),
        )

        # Open PurchaseRequest -> incoming supply = 8
        PurchaseRequest.objects.create(
            product=self.product,
            quantity=Decimal("8.00"),
            status=PurchaseRequest.Status.APPROVED,
            requested_by=self.inv_user,
        )

        # Recent OUT StockTransaction -> 3
        StockTransaction.objects.create(
            product=self.product,
            tx_type=StockTransaction.TxType.OUT,
            quantity=Decimal("3.00"),
            performed_by=self.inv_user,
        )

        res = inv_client.get("/api/inventory/planning/demand/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 1)
        item = res.data["items"][0]

        # available = 20 - 5 = 15
        # sales_demand = 25 + 5 = 30
        # unreserved_demand = 25
        # shortfall = max(0, 25 - 15) = 10
        # recommended_reorder = max(0, 25 + 10 (reorder_level) - 15 (available) - 8 (incoming_pr)) = 12
        self.assertEqual(item["sku"], "THR-001")
        self.assertEqual(Decimal(item["available"]), Decimal("15.00"))
        self.assertEqual(Decimal(item["sales_demand"]), Decimal("30.00"))
        self.assertEqual(Decimal(item["unreserved_demand"]), Decimal("25.00"))
        self.assertEqual(Decimal(item["incoming_pr"]), Decimal("8.00"))
        self.assertEqual(Decimal(item["recent_out_30d"]), Decimal("3.00"))
        self.assertEqual(Decimal(item["shortfall"]), Decimal("10.00"))
        self.assertEqual(Decimal(item["recommended_reorder"]), Decimal("12.00"))
