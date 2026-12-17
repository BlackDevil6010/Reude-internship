from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CustomerViewSet,
    LeadViewSet,
    OpportunityViewSet,
    SalesDashboardView,
    SalesOrderViewSet,
    SalesReportView,
    SalesTargetViewSet,
)

router = DefaultRouter()
router.register(r"customers", CustomerViewSet, basename="sales-customer")
router.register(r"leads", LeadViewSet, basename="sales-lead")
router.register(r"opportunities", OpportunityViewSet, basename="sales-opportunity")
router.register(r"orders", SalesOrderViewSet, basename="sales-order")
router.register(r"targets", SalesTargetViewSet, basename="sales-target")

urlpatterns = [
    path("dashboard/", SalesDashboardView.as_view(), name="sales-dashboard"),
    path("reports/", SalesReportView.as_view(), name="sales-reports"),
    path("", include(router.urls)),
]
