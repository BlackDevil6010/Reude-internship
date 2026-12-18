from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import Role, User
from apps.departments.models import Department
from apps.employees.models import DepartmentMembership, EmployeeProfile

from .models import MasterDataConfig, SystemSetting


class MasterDataConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = MasterDataConfig
        fields = [
            "id",
            "company_name",
            "company_email",
            "company_address",
            "tax_id",
            "currency",
            "default_tax_rate",
            "fiscal_year_start",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]


class ProvisionEmployeeSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    employee_code = serializers.CharField(max_length=32, required=False, allow_blank=True)
    employment_type = serializers.ChoiceField(
        choices=EmployeeProfile.EmploymentType.choices,
        required=False,
        default=EmployeeProfile.EmploymentType.EMPLOYEE,
    )
    job_title = serializers.CharField(max_length=120, required=False, default="", allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, default="", allow_blank=True)
    department_code = serializers.ChoiceField(choices=Department.Code.choices)
    role_code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    role_id = serializers.UUIDField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)
    must_change_password = serializers.BooleanField(required=False, default=True)

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return email

    def validate_employee_code(self, value):
        if value and EmployeeProfile.objects.filter(employee_code=value).exists():
            raise serializers.ValidationError("An employee with this code already exists.")
        return value

    def validate(self, attrs):
        role_code = (attrs.get("role_code") or "").strip().upper()
        role_id = attrs.get("role_id")

        if role_id:
            role = Role.objects.filter(pk=role_id).first()
            if not role:
                raise serializers.ValidationError({"role_id": "Selected role does not exist."})
        elif role_code:
            role = Role.objects.filter(code=role_code).first()
            if not role:
                raise serializers.ValidationError({"role_code": f"Role '{role_code}' does not exist."})
        else:
            role = Role.objects.filter(code=Role.DEPT_EMPLOYEE_CODE).first()
            if not role:
                raise serializers.ValidationError({"role_code": "A valid role is required."})

        if role.code == Role.SUPER_ADMIN_CODE:
            raise serializers.ValidationError("Cannot assign SUPER_ADMIN role via employee provisioning.")

        attrs["_resolved_role"] = role
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        department = Department.objects.get(code=validated_data["department_code"])
        role = validated_data["_resolved_role"]
        actor = self.context.get("actor")

        emp_code = validated_data.get("employee_code")
        if not emp_code:
            seq = EmployeeProfile.objects.count() + 1
            emp_code = f"EMP-{seq:04d}"
            while EmployeeProfile.objects.filter(employee_code=emp_code).exists():
                seq += 1
                emp_code = f"EMP-{seq:04d}"

        is_active = validated_data.get("is_active", True)
        must_change_password = validated_data.get("must_change_password", True)

        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            first_name=validated_data["first_name"],
            last_name=validated_data["last_name"],
            is_active=is_active,
            must_change_password=must_change_password,
        )
        profile = EmployeeProfile.objects.create(
            user=user,
            employee_code=emp_code,
            employment_type=validated_data.get(
                "employment_type", EmployeeProfile.EmploymentType.EMPLOYEE
            ),
            job_title=validated_data.get("job_title", ""),
            phone=validated_data.get("phone", ""),
            employment_status=(
                EmployeeProfile.Status.ACTIVE
                if is_active
                else EmployeeProfile.Status.SUSPENDED
            ),
        )
        DepartmentMembership.objects.create(
            employee=profile,
            department=department,
            role=role,
            is_primary=True,
            is_active=is_active,
            assigned_by=actor,
        )
        return profile


class SystemSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = SystemSetting
        fields = ["id", "key", "value", "description", "updated_at"]
        read_only_fields = ["id", "updated_at"]
