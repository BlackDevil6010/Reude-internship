from django.urls import path

from .views import DepartmentReportView, ExecutiveReportView

app_name = "reports"

urlpatterns = [
    path("executive/", ExecutiveReportView.as_view(), name="executive-report"),
    path("department/<str:code>/", DepartmentReportView.as_view(), name="department-report"),
]
