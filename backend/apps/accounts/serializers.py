from rest_framework import serializers

from .models import Permission, Role, User


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["id", "code", "name", "module", "description", "created_at"]
        read_only_fields = ["id", "created_at"]


class RoleSerializer(serializers.ModelSerializer):
    permissions = PermissionSerializer(many=True, read_only=True)
    permission_ids = serializers.PrimaryKeyRelatedField(
        queryset=Permission.objects.all(),
        many=True,
        write_only=True,
        required=False,
        source="permissions",
    )

    class Meta:
        model = Role
        fields = [
            "id",
            "code",
            "name",
            "description",
            "permissions",
            "permission_ids",
            "is_system_role",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_system_role", "created_at", "updated_at"]


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    departments = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    employee_code = serializers.SerializerMethodField()
    job_title = serializers.SerializerMethodField()
    employment_status = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "is_active",
            "is_super_admin",
            "must_change_password",
            "mfa_enabled",
            "employee_code",
            "job_title",
            "employment_status",
            "departments",
            "permissions",
            "last_login",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "is_super_admin",
            "last_login",
            "created_at",
        ]

    def get_full_name(self, obj) -> str:
        return obj.get_full_name()

    def get_employee_code(self, obj) -> str | None:
        profile = getattr(obj, "employee_profile", None)
        return profile.employee_code if profile else None

    def get_job_title(self, obj) -> str | None:
        if obj.is_super_admin:
            return "Company Owner"
        profile = getattr(obj, "employee_profile", None)
        return profile.job_title if profile else None

    def get_employment_status(self, obj) -> str | None:
        profile = getattr(obj, "employee_profile", None)
        return profile.employment_status if profile else None

    def get_departments(self, obj) -> list[dict]:
        if obj.is_super_admin:
            return [{"code": "ALL", "name": "All Departments", "role": "SUPER_ADMIN"}]
        memberships = obj.get_active_memberships()
        return [
            {
                "code": m.department.code,
                "name": m.department.name,
                "role": m.role.code if m.role else None,
                "role_name": m.role.name if m.role else None,
            }
            for m in memberships
        ]

    def get_permissions(self, obj) -> list[str]:
        if obj.is_super_admin:
            return ["*"]
        if not hasattr(obj, "employee_profile"):
            return []
        codes = set()
        for m in obj.get_active_memberships():
            if m.role:
                codes.update(m.role.permissions.values_list("code", flat=True))
        return sorted(codes)
