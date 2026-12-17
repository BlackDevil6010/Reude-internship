from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BudgetViewSet,
    ExpenseViewSet,
    FinanceDashboardView,
    FinanceReportsView,
    FinancialTransactionViewSet,
    InvoiceViewSet,
)

router = DefaultRouter()
router.register("budgets", BudgetViewSet, basename="finance-budget")
router.register("invoices", InvoiceViewSet, basename="finance-invoice")
router.register("transactions", FinancialTransactionViewSet, basename="finance-transaction")
router.register("expenses", ExpenseViewSet, basename="finance-expense")

urlpatterns = [
    path("dashboard/", FinanceDashboardView.as_view(), name="finance-dashboard"),
    path("reports/", FinanceReportsView.as_view(), name="finance-reports"),
    path("", include(router.urls)),
]
