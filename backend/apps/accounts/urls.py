from django.urls import path

from .views import PermissionListView, RoleListView

app_name = "accounts"

urlpatterns = [
    path("roles/", RoleListView.as_view(), name="role-list"),
    path("permissions/", PermissionListView.as_view(), name="permission-list"),
]
