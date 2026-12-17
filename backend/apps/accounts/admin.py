from django.contrib import admin

from .models import Permission, Role, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("email", "first_name", "last_name", "is_super_admin", "is_active", "created_at")
    search_fields = ("email", "first_name", "last_name")
    list_filter = ("is_super_admin", "is_active", "mfa_enabled")
    readonly_fields = ("id", "created_at", "updated_at", "last_login")


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "is_system_role", "created_at")
    search_fields = ("code", "name")


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "module")
    search_fields = ("code", "name", "module")
