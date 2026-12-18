from django.apps import apps
from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Permission, Role, User
from apps.accounts.permissions import IsSuperAdmin
from apps.accounts.serializers import PermissionSerializer, RoleSerializer
from apps.accounts.utils import revoke_user_tokens
from apps.analytics.engine import compute_company_kpis
from apps.audit_logs.models import AuditLog
from apps.audit_logs.utils import log_audit_event
from apps.departments.models import Department
from apps.employees.models import DepartmentMembership, EmployeeProfile
from apps.employees.serializers import EmployeeProfileSerializer

from .models import MasterDataConfig, SystemSetting
from .serializers import (
    MasterDataConfigSerializer,
    ProvisionEmployeeSerializer,
    SystemSettingSerializer,
)


def _filter_audit_activities(request):
    qs = AuditLog.objects.select_related("actor").all()
    params = request.query_params

    dept = params.get("department")
    if dept:
        dept_upper = dept.strip().upper()
        path_prefix_map = {
            "SALES_MARKETING": "/api/sales",
            "FINANCE": "/api/finance",
            "PROJECTS": "/api/projects",
            "INVENTORY": "/api/inventory",
        }
        prefix = path_prefix_map.get(dept_upper)
        if prefix:
            qs = qs.filter(
                Q(path__startswith=prefix)
                | Q(actor__employee_profile__memberships__department__code=dept_upper)
            ).distinct()
        else:
            qs = qs.filter(
                actor__employee_profile__memberships__department__code=dept_upper
            ).distinct()

    employee = params.get("employee")
    if employee:
        qs = qs.filter(
            Q(actor_email__icontains=employee)
            | Q(actor__employee_profile__employee_code__icontains=employee)
        )

    date_from = params.get("date_from")
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)

    date_to = params.get("date_to")
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)

    status_filter = params.get("status")
    if status_filter == "success":
        qs = qs.filter(status_code__lt=400)
    elif status_filter == "failed":
        qs = qs.filter(status_code__gte=400)

    return [
        {
            "id": str(log.id),
            "action": log.action,
            "actor_email": log.actor_email,
            "resource_type": log.resource_type,
            "resource_id": log.resource_id,
            "method": log.method,
            "path": log.path,
            "status_code": log.status_code,
            "created_at": log.created_at,
        }
        for log in qs[:50]
    ]


class CompanyOverviewView(APIView):
    """Super Admin company-wide overview with real cross-department KPIs."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        kpis = compute_company_kpis()
        return Response(
            {
                "company": "REUDE TECHNOLOGIES",
                "metrics": {
                    "total_users": User.objects.count(),
                    "active_employees": EmployeeProfile.objects.filter(
                        employment_status=EmployeeProfile.Status.ACTIVE
                    ).count(),
                    "total_employees": EmployeeProfile.objects.count(),
                    "departments": Department.objects.filter(is_active=True).count(),
                    "audit_events": AuditLog.objects.count(),
                },
                "kpis": kpis,
                "recent_activities": _filter_audit_activities(request),
            }
        )


class DepartmentMonitoringView(APIView):
    """Super Admin monitoring endpoint for each of the 4 core departments."""

    permission_classes = [IsSuperAdmin]

    DEPT_KEY_MAP = {
        "sales": (Department.Code.SALES_MARKETING, "sales_marketing"),
        "finance": (Department.Code.FINANCE, "finance"),
        "projects": (Department.Code.PROJECTS, "projects"),
        "inventory": (Department.Code.INVENTORY, "inventory"),
    }

    def get(self, request, dept_slug):
        if dept_slug not in self.DEPT_KEY_MAP:
            return Response(
                {"detail": f"Unknown monitoring department '{dept_slug}'."},
                status=status.HTTP_404_NOT_FOUND,
            )
        dept_code, kpi_key = self.DEPT_KEY_MAP[dept_slug]
        dept = Department.objects.filter(code=dept_code).first()
        kpis = compute_company_kpis()

        employees = EmployeeProfile.objects.filter(
            memberships__department__code=dept_code,
            memberships__is_active=True,
        ).select_related("user").distinct()

        return Response(
            {
                "department": {
                    "code": dept_code,
                    "name": dept.name if dept else dept_code,
                    "active_headcount": employees.count(),
                },
                "kpis": kpis.get(kpi_key, {}),
                "employees": EmployeeProfileSerializer(employees, many=True).data,
                "generated_at": kpis["generated_at"],
            },
            status=status.HTTP_200_OK,
        )


class AdminEmployeeProvisionView(APIView):
    """List all employees or provision a new employee (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        employees = EmployeeProfile.objects.select_related("user").prefetch_related(
            "memberships__department", "memberships__role"
        )
        return Response(EmployeeProfileSerializer(employees, many=True).data)

    def post(self, request):
        serializer = ProvisionEmployeeSerializer(
            data=request.data, context={"actor": request.user}
        )
        serializer.is_valid(raise_exception=True)
        profile = serializer.save()

        log_audit_event(
            "ADMIN_EMPLOYEE_PROVISIONED",
            actor=request.user,
            request=request,
            resource_type="EmployeeProfile",
            resource_id=str(profile.id),
            status_code=status.HTTP_201_CREATED,
            metadata={
                "employee_code": profile.employee_code,
                "email": profile.user.email,
                "department": request.data.get("department_code"),
                "role": request.data.get("role_code"),
            },
        )
        return Response(
            EmployeeProfileSerializer(profile).data,
            status=status.HTTP_201_CREATED,
        )


class AdminEmployeeDetailView(APIView):
    """Retrieve or update an employee's status, department, or role (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        return Response(EmployeeProfileSerializer(profile).data)

    def patch(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        user = profile.user

        if "first_name" in request.data:
            user.first_name = request.data["first_name"]
        if "last_name" in request.data:
            user.last_name = request.data["last_name"]
        if "is_active" in request.data:
            user.is_active = bool(request.data["is_active"])
            if not user.is_active:
                profile.employment_status = EmployeeProfile.Status.SUSPENDED
            elif profile.employment_status == EmployeeProfile.Status.SUSPENDED:
                profile.employment_status = EmployeeProfile.Status.ACTIVE
        user.save()

        if "job_title" in request.data:
            profile.job_title = request.data["job_title"]
        if "employment_status" in request.data:
            profile.employment_status = request.data["employment_status"]
        if "employment_type" in request.data:
            profile.employment_type = request.data["employment_type"]
        profile.save()

        if not user.is_active or profile.employment_status in (
            EmployeeProfile.Status.SUSPENDED,
            EmployeeProfile.Status.TERMINATED,
        ):
            revoke_user_tokens(user)

        dept_code = request.data.get("department_code")
        role_code = request.data.get("role_code")
        if dept_code and role_code:
            if str(role_code).upper() == Role.SUPER_ADMIN_CODE:
                return Response(
                    {"role_code": ["Cannot assign SUPER_ADMIN role."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            dept = get_object_or_404(Department, code=dept_code)
            role = get_object_or_404(Role, code=role_code)
            if request.data.get("replace_department", True):
                DepartmentMembership.objects.filter(employee=profile).exclude(
                    department=dept
                ).update(is_active=False, is_primary=False)
            DepartmentMembership.objects.update_or_create(
                employee=profile,
                department=dept,
                defaults={
                    "role": role,
                    "is_active": True,
                    "is_primary": True,
                    "assigned_by": request.user,
                },
            )

        log_audit_event(
            "ADMIN_EMPLOYEE_UPDATED",
            actor=request.user,
            request=request,
            resource_type="EmployeeProfile",
            resource_id=str(profile.id),
            status_code=status.HTTP_200_OK,
            metadata={"updated_fields": list(request.data.keys())},
        )
        return Response(EmployeeProfileSerializer(profile).data, status=status.HTTP_200_OK)


class AdminEmployeeResetPasswordView(APIView):
    """Securely reset an employee's password and force change on next login (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        new_password = request.data.get("new_password") or request.data.get("password")
        if not new_password or len(str(new_password)) < 8:
            return Response(
                {"new_password": ["Password must be at least 8 characters."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = profile.user
        try:
            password_validation.validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response(
                {"new_password": list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.must_change_password = bool(request.data.get("must_change_password", True))
        user.save(update_fields=["password", "must_change_password", "updated_at"])
        revoke_user_tokens(user)

        log_audit_event(
            "ADMIN_EMPLOYEE_PASSWORD_RESET",
            actor=request.user,
            request=request,
            resource_type="EmployeeProfile",
            resource_id=str(profile.id),
            status_code=status.HTTP_200_OK,
            metadata={"email": user.email},
        )
        return Response(
            {"detail": "Employee password reset successfully. Active sessions revoked."},
            status=status.HTTP_200_OK,
        )


class AdminEmployeeRevokeMembershipView(APIView):
    """Revoke a department membership for an employee and invalidate sessions if none remain."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        dept_code = request.data.get("department_code")
        qs = DepartmentMembership.objects.filter(employee=profile, is_active=True)
        if dept_code:
            qs = qs.filter(department__code=dept_code)
        revoked_count = qs.update(is_active=False, is_primary=False)
        if not profile.memberships.filter(is_active=True).exists():
            revoke_user_tokens(profile.user)

        log_audit_event(
            "ADMIN_MEMBERSHIP_REVOKED",
            actor=request.user,
            request=request,
            resource_type="EmployeeProfile",
            resource_id=str(profile.id),
            status_code=status.HTTP_200_OK,
            metadata={"department_code": dept_code or "ALL", "revoked_count": revoked_count},
        )
        return Response(EmployeeProfileSerializer(profile).data, status=status.HTTP_200_OK)


class AdminEmployeeActivityView(APIView):
    """Review audit log activity for a specific employee (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        logs = AuditLog.objects.filter(actor=profile.user).order_by("-created_at")[:50]
        return Response(
            [
                {
                    "id": str(l.id),
                    "action": l.action,
                    "resource_type": l.resource_type,
                    "resource_id": l.resource_id,
                    "method": l.method,
                    "path": l.path,
                    "status_code": l.status_code,
                    "created_at": l.created_at,
                }
                for l in logs
            ],
            status=status.HTTP_200_OK,
        )


class AdminRoleListCreateView(generics.ListCreateAPIView):
    """List or create RBAC roles (Super Admin only)."""

    queryset = Role.objects.prefetch_related("permissions").all()
    serializer_class = RoleSerializer
    permission_classes = [IsSuperAdmin]

    def perform_create(self, serializer):
        role = serializer.save()
        log_audit_event(
            "ADMIN_ROLE_CREATED",
            actor=self.request.user,
            request=self.request,
            resource_type="Role",
            resource_id=str(role.id),
            status_code=status.HTTP_201_CREATED,
            metadata={"code": role.code, "name": role.name},
        )


class AdminRoleDetailView(generics.RetrieveUpdateAPIView):
    """Retrieve or update a role's permissions (Super Admin only)."""

    queryset = Role.objects.prefetch_related("permissions").all()
    serializer_class = RoleSerializer
    permission_classes = [IsSuperAdmin]

    def perform_update(self, serializer):
        role = serializer.save()
        log_audit_event(
            "ADMIN_ROLE_UPDATED",
            actor=self.request.user,
            request=self.request,
            resource_type="Role",
            resource_id=str(role.id),
            status_code=status.HTTP_200_OK,
            metadata={"code": role.code},
        )


class AdminPermissionListView(generics.ListAPIView):
    """List all granular RBAC permissions (Super Admin only)."""

    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_classes = [IsSuperAdmin]


def _mask_secret(val: str) -> str:
    if not val:
        return ""
    s = str(val)
    if s.startswith("••••"):
        return s
    if len(s) <= 4:
        return "••••"
    return f"••••{s[-4:]}"


def _get_master_data_instance() -> MasterDataConfig:
    instance = MasterDataConfig.objects.first()
    if instance is None:
        instance = MasterDataConfig.objects.create()
    return instance


def _get_model_count(app_label: str, model_name: str) -> int:
    try:
        model = apps.get_model(app_label, model_name)
        return model.objects.count()
    except LookupError:
        return 0


class MasterDataView(APIView):
    """Manage shared company baseline master data & summary counts (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def _build_payload(self, instance: MasterDataConfig) -> dict:
        data = MasterDataConfigSerializer(instance).data
        data["summary"] = {
            "product_categories_count": _get_model_count("inventory", "ProductCategory"),
            "customers_count": _get_model_count("sales", "Customer"),
            "departments_count": Department.objects.filter(is_active=True).count(),
        }
        return data

    def get(self, request):
        instance = _get_master_data_instance()
        return Response(self._build_payload(instance), status=status.HTTP_200_OK)

    def patch(self, request):
        instance = _get_master_data_instance()
        serializer = MasterDataConfigSerializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by=request.user)
        log_audit_event(
            "ADMIN_MASTER_DATA_UPDATED",
            actor=request.user,
            request=request,
            resource_type="MasterDataConfig",
            resource_id=str(updated.id),
            status_code=status.HTTP_200_OK,
            metadata={"updated_fields": list(request.data.keys())},
        )
        return Response(self._build_payload(updated), status=status.HTTP_200_OK)


class MasterDataBaselineView(APIView):
    """Read-only shared baseline master data accessible to all authenticated departments."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        instance = _get_master_data_instance()
        return Response(
            {
                "company_name": instance.company_name,
                "company_email": instance.company_email,
                "company_address": instance.company_address,
                "tax_id": instance.tax_id,
                "currency": instance.currency,
                "default_tax_rate": str(instance.default_tax_rate),
                "fiscal_year_start": instance.fiscal_year_start,
            },
            status=status.HTTP_200_OK,
        )


class AdminSystemSettingsView(APIView):
    """View or update system, alert, backup, and integration settings (Super Admin only)."""

    permission_classes = [IsSuperAdmin]
    SETTINGS_KEY = "system_integration_settings"

    DEFAULT_SETTINGS = {
        "automated_alerts_enabled": True,
        "low_stock_alert_enabled": True,
        "overdue_invoice_alert_enabled": True,
        "email_notifications_enabled": True,
        "notification_digest_frequency": "DAILY",
        "backup_enabled": True,
        "backup_frequency": "DAILY",
        "backup_retention_days": 30,
        "integrations": {
            "smtp_host": "",
            "slack_webhook_url": "",
            "stripe_api_key_masked": "",
            "erp_webhook_secret_masked": "",
        },
    }

    def _masked_response(self, raw: dict) -> dict:
        merged = {**self.DEFAULT_SETTINGS, **(raw or {})}
        integ = {**self.DEFAULT_SETTINGS["integrations"], **(merged.get("integrations") or {})}
        integ["stripe_api_key_masked"] = _mask_secret(integ.get("stripe_api_key_masked", ""))
        integ["erp_webhook_secret_masked"] = _mask_secret(
            integ.get("erp_webhook_secret_masked", "")
        )
        merged["integrations"] = integ
        return merged

    def get(self, request):
        setting = SystemSetting.objects.filter(key=self.SETTINGS_KEY).first()
        raw = setting.value if setting and isinstance(setting.value, dict) else {}
        return Response(self._masked_response(raw), status=status.HTTP_200_OK)

    def put(self, request):
        key = request.data.get("key")
        if not key:
            return Response({"key": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        setting, created = SystemSetting.objects.update_or_create(
            key=key,
            defaults={
                "value": request.data.get("value", {}),
                "description": request.data.get("description", ""),
                "updated_by": request.user,
            },
        )
        log_audit_event(
            "ADMIN_SETTINGS_UPDATED",
            actor=request.user,
            request=request,
            resource_type="SystemSetting",
            resource_id=str(setting.id),
            status_code=status.HTTP_200_OK,
            metadata={"key": setting.key, "created": created},
        )
        return Response(SystemSettingSerializer(setting).data, status=status.HTTP_200_OK)

    def patch(self, request):
        if not isinstance(request.data, dict):
            return Response(
                {"detail": "Expected a JSON object of settings."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing = SystemSetting.objects.filter(key=self.SETTINGS_KEY).first()
        current = existing.value if existing and isinstance(existing.value, dict) else {}
        merged = {**self.DEFAULT_SETTINGS, **current}

        for field in (
            "automated_alerts_enabled",
            "low_stock_alert_enabled",
            "overdue_invoice_alert_enabled",
            "email_notifications_enabled",
            "notification_digest_frequency",
            "backup_enabled",
            "backup_frequency",
            "backup_retention_days",
        ):
            if field in request.data:
                merged[field] = request.data[field]

        if "integrations" in request.data and isinstance(request.data["integrations"], dict):
            cur_integ = {**self.DEFAULT_SETTINGS["integrations"], **(merged.get("integrations") or {})}
            inc_integ = request.data["integrations"]
            for k in ("smtp_host", "slack_webhook_url"):
                if k in inc_integ:
                    cur_integ[k] = inc_integ[k]
            for secret_k in ("stripe_api_key_masked", "erp_webhook_secret_masked"):
                if secret_k in inc_integ:
                    val = str(inc_integ[secret_k] or "")
                    if not val.startswith("••••"):
                        cur_integ[secret_k] = val
            merged["integrations"] = cur_integ

        setting, _ = SystemSetting.objects.update_or_create(
            key=self.SETTINGS_KEY,
            defaults={
                "value": merged,
                "description": "System, notification, backup, and integration settings",
                "updated_by": request.user,
            },
        )
        log_audit_event(
            "ADMIN_SETTINGS_UPDATED",
            actor=request.user,
            request=request,
            resource_type="SystemSetting",
            resource_id=str(setting.id),
            status_code=status.HTTP_200_OK,
            metadata={"updated_fields": list(request.data.keys())},
        )
        return Response(self._masked_response(merged), status=status.HTTP_200_OK)


class AdminApprovalPoliciesView(APIView):
    """Manage company-wide approval threshold policies (Super Admin only)."""

    permission_classes = [IsSuperAdmin]
    POLICY_KEY = "approval_policies"

    DEFAULT_POLICY = {
        "expense_threshold": 5000,
        "discount_threshold_pct": 15,
        "project_budget_override_threshold": 10000,
        "purchase_threshold": 2500,
    }

    def get(self, request):
        setting = SystemSetting.objects.filter(key=self.POLICY_KEY).first()
        return Response(setting.value if setting else self.DEFAULT_POLICY)

    def put(self, request):
        setting, _ = SystemSetting.objects.update_or_create(
            key=self.POLICY_KEY,
            defaults={
                "value": request.data,
                "description": "Company-wide approval workflow policies",
                "updated_by": request.user,
            },
        )
        log_audit_event(
            "ADMIN_APPROVAL_POLICY_UPDATED",
            actor=request.user,
            request=request,
            resource_type="SystemSetting",
            resource_id=str(setting.id),
            status_code=status.HTTP_200_OK,
            metadata={"policy": setting.value},
        )
        return Response(setting.value, status=status.HTTP_200_OK)
