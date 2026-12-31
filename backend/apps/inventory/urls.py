from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CatalogOptionsView,
    DailyStockPlanningView,
    DailyStockSnapshotCreateView,
    DemandPlanningView,
    InventoryDashboardView,
    InventoryHistoryView,
    InventoryInvoiceViewSet,
    InventoryProjectRequestActionView,
    InventoryProjectRequestsView,
    InventoryReportView,
    InventorySettingsView,
    ProductCategoryViewSet,
    ProductViewSet,
    SalesForecastViewSet,
    StockTransactionViewSet,
    WeeklyStockPlanningView,
)

router = DefaultRouter()
router.register(r"categories", ProductCategoryViewSet, basename="inventory-category")
router.register(r"products", ProductViewSet, basename="inventory-product")
router.register(r"stock-transactions", StockTransactionViewSet, basename="inventory-stock-transaction")
router.register(r"invoices", InventoryInvoiceViewSet, basename="inventory-invoice")
router.register(r"planning/forecasts", SalesForecastViewSet, basename="inventory-planning-forecast")

urlpatterns = [
    path("dashboard/", InventoryDashboardView.as_view(), name="inventory-dashboard"),
    path("reports/", InventoryReportView.as_view(), name="inventory-reports"),
    path("history/", InventoryHistoryView.as_view(), name="inventory-history"),
    path("settings/", InventorySettingsView.as_view(), name="inventory-settings"),
    path("catalog-options/", CatalogOptionsView.as_view(), name="inventory-catalog-options"),
    path("planning/daily-stock/", DailyStockPlanningView.as_view(), name="inventory-planning-daily-stock"),
    path("planning/daily-stock/snapshot/", DailyStockSnapshotCreateView.as_view(), name="inventory-planning-daily-stock-snapshot"),
    path("planning/weekly-stock/", WeeklyStockPlanningView.as_view(), name="inventory-planning-weekly-stock"),
    path("planning/demand/", DemandPlanningView.as_view(), name="inventory-planning-demand"),
    path("project-requests/", InventoryProjectRequestsView.as_view(), name="inventory-project-requests"),
    path(
        "project-requests/<uuid:pk>/reserve/",
        InventoryProjectRequestActionView.as_view(),
        {"action_type": "reserve"},
        name="inventory-project-request-reserve",
    ),
    path(
        "project-requests/<uuid:pk>/issue/",
        InventoryProjectRequestActionView.as_view(),
        {"action_type": "issue"},
        name="inventory-project-request-issue",
    ),
    path("", include(router.urls)),
]
