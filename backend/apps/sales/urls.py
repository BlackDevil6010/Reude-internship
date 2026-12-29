from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CustomerViewSet,
    LeadViewSet,
    OpportunityViewSet,
    SalesDashboardView,
    SalesFulfillmentActionView,
    SalesFulfillmentQueueView,
    SalesOrderViewSet,
    SalesProjectConnectDetailView,
    SalesProjectConnectView,
    SalesRecordViewSet,
    SalesReportView,
    SalesTargetViewSet,
)

router = DefaultRouter()
router.register(r"customers", CustomerViewSet, basename="sales-customer")
router.register(r"leads", LeadViewSet, basename="sales-lead")
router.register(r"opportunities", OpportunityViewSet, basename="sales-opportunity")
router.register(r"orders", SalesOrderViewSet, basename="sales-order")
router.register(r"records", SalesRecordViewSet, basename="sales-record")
router.register(r"targets", SalesTargetViewSet, basename="sales-target")

urlpatterns = [
    path("dashboard/", SalesDashboardView.as_view(), name="sales-dashboard"),
    path("reports/", SalesReportView.as_view(), name="sales-reports"),
    path("fulfillment-queue/", SalesFulfillmentQueueView.as_view(), name="sales-fulfillment-queue"),
    path(
        "fulfillment-queue/<uuid:pk>/fulfill/",
        SalesFulfillmentActionView.as_view(),
        name="sales-fulfillment-action",
    ),
    path("project-connect/", SalesProjectConnectView.as_view(), name="sales-project-connect"),
    path(
        "project-connect/<uuid:pk>/",
        SalesProjectConnectDetailView.as_view(),
        name="sales-project-connect-detail",
    ),
    path("", include(router.urls)),
]
