from rest_framework.permissions import BasePermission, SAFE_METHODS

READ_ONLY_OVERSIGHT_MSG = (
    "Super Admin has read-only oversight of department operations; "
    "only department members can modify department records."
)


def _has_explicit_department_membership(user, dept_code: str) -> bool:
    if not dept_code or not hasattr(user, "employee_profile"):
        return False
    return user.employee_profile.memberships.filter(
        is_active=True,
        department__code=dept_code,
    ).exists()


def _has_explicit_module_permission(user, perm_code: str) -> bool:
    if not perm_code or not hasattr(user, "employee_profile"):
        return False
    return user.employee_profile.memberships.filter(
        is_active=True,
        role__permissions__code=perm_code,
    ).exists()


class IsSuperAdmin(BasePermission):
    """Allows access strictly to the single designated Super Admin (Owner)."""

    message = "Super Admin privileges are required to access this resource."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and getattr(user, "is_super_admin", False)
        )


class IsDepartmentMember(BasePermission):
    """
    Allows full access to users with an active DepartmentMembership in the target
    department. Super Admin has read-only (SAFE_METHODS) oversight unless they
    also hold an explicit DepartmentMembership for that department.
    """

    message = "You do not have access to this department."

    def _resolve_department_code(self, request, view, obj=None):
        if obj is not None:
            if hasattr(obj, "code") and obj.__class__.__name__ == "Department":
                return obj.code
            if hasattr(obj, "department") and obj.department is not None:
                return obj.department.code
        dept_code = getattr(view, "department_code", None)
        if dept_code:
            return dept_code
        kwargs = getattr(view, "kwargs", {}) or {}
        return kwargs.get("department_code") or kwargs.get("code")

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        dept_code = self._resolve_department_code(request, view)
        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            if _has_explicit_department_membership(user, dept_code):
                return True
            self.message = READ_ONLY_OVERSIGHT_MSG
            return False
        if not dept_code:
            return False
        return dept_code in user.get_department_codes()

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        dept_code = self._resolve_department_code(request, view, obj=obj)
        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            if _has_explicit_department_membership(user, dept_code):
                return True
            self.message = READ_ONLY_OVERSIGHT_MSG
            return False
        if not dept_code:
            return False
        return dept_code in user.get_department_codes()


class HasModulePermission(BasePermission):
    """
    Checks granular module permission code(s) defined on the view:
    - `view.required_permission` (str)
    - or `view.permission_map` (dict mapping HTTP method -> perm code)
    Super Admin has read-only (SAFE_METHODS) oversight unless they hold an
    explicit role permission via DepartmentMembership.
    """

    message = "You do not have the required module permission."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False

        perm_map = getattr(view, "permission_map", None)
        if perm_map and request.method in perm_map:
            required = perm_map[request.method]
        else:
            required = getattr(view, "required_permission", None)

        if user.is_super_admin:
            if request.method in SAFE_METHODS:
                return True
            if _has_explicit_module_permission(user, required):
                return True
            self.message = READ_ONLY_OVERSIGHT_MSG
            return False

        if not required:
            return False
        return user.has_module_permission(required)
