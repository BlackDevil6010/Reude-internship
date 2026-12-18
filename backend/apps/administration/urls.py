from django.urls import path

from .views import (
    AdminApprovalPoliciesView,
    AdminEmployeeActivityView,
    AdminEmployeeDetailView,
    AdminEmployeeProvisionView,
    AdminEmployeeResetPasswordView,
    AdminEmployeeRevokeMembershipView,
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
    path("employees/<uuid:pk>/reset-password/", AdminEmployeeResetPasswordView.as_view(), name="admin-employee-reset-password"),
    path("employees/<uuid:pk>/revoke-membership/", AdminEmployeeRevokeMembershipView.as_view(), name="admin-employee-revoke-membership"),
    path("employees/<uuid:pk>/activity/", AdminEmployeeActivityView.as_view(), name="admin-employee-activity"),
    path("roles/", AdminRoleListCreateView.as_view(), name="admin-roles"),
    path("roles/<uuid:pk>/", AdminRoleDetailView.as_view(), name="admin-role-detail"),
    path("permissions/", AdminPermissionListView.as_view(), name="admin-permissions"),
    path("master-data/", MasterDataView.as_view(), name="admin-master-data"),
    path("master-data/baseline/", MasterDataBaselineView.as_view(), name="admin-master-data-baseline"),
    path("settings/", AdminSystemSettingsView.as_view(), name="admin-settings"),
    path("approval-policies/", AdminApprovalPoliciesView.as_view(), name="admin-approval-policies"),
]
