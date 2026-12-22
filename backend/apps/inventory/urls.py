from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CatalogOptionsView,
    DailyStockPlanningView,
    DailyStockSnapshotCreateView,
    DemandPlanningView,
    InventoryDashboardView,
    InventoryReportView,
    ProductCategoryViewSet,
    ProductViewSet,
    StockTransactionViewSet,
    WeeklyStockPlanningView,
)

router = DefaultRouter()
router.register(r"categories", ProductCategoryViewSet, basename="inventory-category")
router.register(r"products", ProductViewSet, basename="inventory-product")
router.register(r"stock-transactions", StockTransactionViewSet, basename="inventory-stock-transaction")

urlpatterns = [
    path("dashboard/", InventoryDashboardView.as_view(), name="inventory-dashboard"),
    path("reports/", InventoryReportView.as_view(), name="inventory-reports"),
    path("catalog-options/", CatalogOptionsView.as_view(), name="inventory-catalog-options"),
    path("planning/daily-stock/", DailyStockPlanningView.as_view(), name="inventory-planning-daily-stock"),
    path("planning/daily-stock/snapshot/", DailyStockSnapshotCreateView.as_view(), name="inventory-planning-daily-stock-snapshot"),
    path("planning/weekly-stock/", WeeklyStockPlanningView.as_view(), name="inventory-planning-weekly-stock"),
    path("planning/demand/", DemandPlanningView.as_view(), name="inventory-planning-demand"),
    path("", include(router.urls)),
]
