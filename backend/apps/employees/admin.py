from django.contrib import admin

from .models import DepartmentMembership, EmployeeProfile


@admin.register(EmployeeProfile)
class EmployeeProfileAdmin(admin.ModelAdmin):
    list_display = ("employee_code", "user", "job_title", "employment_status")
    search_fields = ("employee_code", "user__email", "job_title")
    list_filter = ("employment_status",)


@admin.register(DepartmentMembership)
class DepartmentMembershipAdmin(admin.ModelAdmin):
    list_display = ("employee", "department", "role", "is_primary", "is_active")
    list_filter = ("department", "role", "is_active")
