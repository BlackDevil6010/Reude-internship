from rest_framework.permissions import SAFE_METHODS

from apps.accounts.permissions import IsDepartmentMember
from apps.departments.models import Department


def _has_active_projects_membership(user) -> bool:
    if not hasattr(user, "employee_profile"):
        return False
    return user.employee_profile.memberships.filter(
        is_active=True,
        department__code=Department.Code.PROJECTS,
    ).exists()


class IsProjectsDepartmentMember(IsDepartmentMember):
    """
    Projects portal permission:
    - PROJECTS department members have full access.
    - Super Admin has read-only oversight (SAFE_METHODS only) unless they also
      hold an active PROJECTS department membership.
    """

    message = (
        "Only Projects department members can modify Projects resources; "
        "Super Admin has read-only oversight."
    )

    def _resolve_department_code(self, request, view, obj=None):
        return Department.Code.PROJECTS

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            return _has_active_projects_membership(user)
        return _has_active_projects_membership(user)

    def has_object_permission(self, request, view, obj):
        return self.has_permission(request, view)
