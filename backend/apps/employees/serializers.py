from rest_framework import serializers

from .models import DepartmentMembership, EmployeeProfile


class DepartmentMembershipSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    role_code = serializers.CharField(source="role.code", read_only=True)
    role_name = serializers.CharField(source="role.name", read_only=True)

    class Meta:
        model = DepartmentMembership
        fields = [
            "id",
            "department",
            "department_code",
            "department_name",
            "role",
            "role_code",
            "role_name",
            "is_primary",
            "is_active",
            "assigned_at",
        ]
        read_only_fields = ["id", "assigned_at"]


class EmployeeProfileSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    full_name = serializers.SerializerMethodField()
    memberships = DepartmentMembershipSerializer(many=True, read_only=True)

    class Meta:
        model = EmployeeProfile
        fields = [
            "id",
            "user",
            "email",
            "first_name",
            "last_name",
            "is_active",
            "full_name",
            "employee_code",
            "employment_type",
            "job_title",
            "phone",
            "hire_date",
            "employment_status",
            "manager",
            "memberships",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user", "created_at", "updated_at"]

    def get_full_name(self, obj) -> str:
        return obj.user.get_full_name()
