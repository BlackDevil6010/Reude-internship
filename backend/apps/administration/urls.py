from django.urls import path

from .views import (
    AdminApprovalPoliciesView,
    AdminEmployeeDetailView,
    AdminEmployeeProvisionView,
    AdminPermissionListView,
    AdminRoleDetailView,
    AdminRoleListCreateView,
    AdminSystemSettingsView,
    CompanyOverviewView,
    DepartmentMonitoringView,
    MasterDataBaselineView,
    MasterDataView,
)

app_name = "administration"

urlpatterns = [
    path("overview/", CompanyOverviewView.as_view(), name="company-overview"),
    path("monitoring/<str:dept_slug>/", DepartmentMonitoringView.as_view(), name="dept-monitoring"),
    path("employees/", AdminEmployeeProvisionView.as_view(), name="admin-employees"),
    path("employees/<uuid:pk>/", AdminEmployeeDetailView.as_view(), name="admin-employee-detail"),
    path("roles/", AdminRoleListCreateView.as_view(), name="admin-roles"),
    path("roles/<uuid:pk>/", AdminRoleDetailView.as_view(), name="admin-role-detail"),
    path("permissions/", AdminPermissionListView.as_view(), name="admin-permissions"),
    path("master-data/", MasterDataView.as_view(), name="admin-master-data"),
    path("master-data/baseline/", MasterDataBaselineView.as_view(), name="admin-master-data-baseline"),
    path("settings/", AdminSystemSettingsView.as_view(), name="admin-settings"),
    path("approval-policies/", AdminApprovalPoliciesView.as_view(), name="admin-approval-policies"),
]
