"""
Root URL configuration for REUDE TECHNOLOGIES Unified Company OS.
"""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    return Response({"status": "ok", "service": "reude-os-backend"})


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    # OpenAPI / Swagger docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Phase 1 Core APIs
    path("api/auth/", include("apps.authentication.urls")),
    path("api/accounts/", include("apps.accounts.urls")),
    path("api/departments/", include("apps.departments.urls")),
    path("api/employees/", include("apps.employees.urls")),
    path("api/admin/", include("apps.administration.urls")),
    path("api/audit-logs/", include("apps.audit_logs.urls")),
    # Phase 3 & 4 Shared Services & BI
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/approvals/", include("apps.approvals.urls")),
    path("api/analytics/", include("apps.analytics.urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/communications/", include("apps.communications.urls")),
    # Phase 2 & 3 Domain Modules
    path("api/sales/", include("apps.sales.urls")),
    path("api/marketing/", include("apps.marketing.urls")),
    path("api/inventory/", include("apps.inventory.urls")),
    path("api/procurement/", include("apps.procurement.urls")),
    path("api/finance/", include("apps.finance.urls")),
    path("api/projects/", include("apps.projects.urls")),
]
