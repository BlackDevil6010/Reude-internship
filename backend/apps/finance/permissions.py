from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import Role
from apps.accounts.permissions import IsDepartmentMember
from apps.departments.models import Department


def _has_active_membership(user, dept_code: str, role_code: str | None = None) -> bool:
    if not hasattr(user, "employee_profile"):
        return False
    qs = user.employee_profile.memberships.filter(
        is_active=True,
        department__code=dept_code,
    )
    if role_code:
        qs = qs.filter(role__code=role_code)
    return qs.exists()


class IsFinanceDepartmentMember(IsDepartmentMember):
    """
    Strict Finance portal permission:
    - FINANCE department members have full access.
    - Super Admin has read-only oversight (SAFE_METHODS only) unless they also
      hold an active FINANCE department membership.
    """

    message = (
        "Only Finance department members can modify Finance resources; "
        "Super Admin has read-only oversight."
    )

    def _resolve_department_code(self, request, view, obj=None):
        return Department.Code.FINANCE

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            return _has_active_membership(user, Department.Code.FINANCE)
        return _has_active_membership(user, Department.Code.FINANCE)

    def has_object_permission(self, request, view, obj):
        return self.has_permission(request, view)


class IsFinanceManagerOrSuperAdmin(BasePermission):
    """Allows Finance Department Managers (and read-only SAFE_METHODS for Super Admin)."""

    message = "Finance Manager privileges are required to perform this action."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            return _has_active_membership(
                user, Department.Code.FINANCE, role_code=Role.DEPT_MANAGER_CODE
            )
        return _has_active_membership(
            user, Department.Code.FINANCE, role_code=Role.DEPT_MANAGER_CODE
        )
