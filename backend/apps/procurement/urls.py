from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    GoodsReceiptViewSet,
    PurchaseOrderViewSet,
    PurchaseRequestViewSet,
    SupplierViewSet,
)

router = DefaultRouter()
router.register(r"suppliers", SupplierViewSet, basename="procurement-supplier")
router.register(r"purchase-requests", PurchaseRequestViewSet, basename="procurement-pr")
router.register(r"purchase-orders", PurchaseOrderViewSet, basename="procurement-po")
router.register(r"goods-receipts", GoodsReceiptViewSet, basename="procurement-gr")

urlpatterns = [
    path("", include(router.urls)),
]
