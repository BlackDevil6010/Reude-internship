from django.urls import path

from .views import DepartmentDetailView, DepartmentListView, DepartmentPortalSummaryView

app_name = "departments"

urlpatterns = [
    path("", DepartmentListView.as_view(), name="department-list"),
    path("<str:code>/", DepartmentDetailView.as_view(), name="department-detail"),
    path("<str:code>/dashboard/", DepartmentPortalSummaryView.as_view(), name="department-dashboard"),
]
