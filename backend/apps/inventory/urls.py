from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CatalogOptionsView,
    InventoryDashboardView,
    InventoryReportView,
    ProductCategoryViewSet,
    ProductViewSet,
    StockTransactionViewSet,
)

router = DefaultRouter()
router.register(r"categories", ProductCategoryViewSet, basename="inventory-category")
router.register(r"products", ProductViewSet, basename="inventory-product")
router.register(r"stock-transactions", StockTransactionViewSet, basename="inventory-stock-transaction")

urlpatterns = [
    path("dashboard/", InventoryDashboardView.as_view(), name="inventory-dashboard"),
    path("reports/", InventoryReportView.as_view(), name="inventory-reports"),
    path("catalog-options/", CatalogOptionsView.as_view(), name="inventory-catalog-options"),
    path("", include(router.urls)),
]
