import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q


class Permission(models.Model):
    """Granular module permission (e.g., 'sales.view', 'finance.approve')."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=100, unique=True, db_index=True)
    name = models.CharField(max_length=150)
    module = models.CharField(max_length=50, db_index=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["module", "code"]

    def __str__(self):
        return self.code


class Role(models.Model):
    """System or custom role with a set of permissions."""

    SUPER_ADMIN_CODE = "SUPER_ADMIN"
    DEPT_MANAGER_CODE = "DEPT_MANAGER"
    DEPT_EMPLOYEE_CODE = "DEPT_EMPLOYEE"
    INTERN_CODE = "INTERN"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=50, unique=True, db_index=True)
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    permissions = models.ManyToManyField(Permission, blank=True, related_name="roles")
    is_system_role = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class UserManager(BaseUserManager):
    """Custom manager for email-based authentication and single Super Admin enforcement."""

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("The Email field must be set.")
        email = self.normalize_email(email)
        # Never allow public/standard create_user to elevate to super admin
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        extra_fields["is_super_admin"] = False

        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("The Email field must be set.")
        if not password:
            raise ValueError("Super Admin must have a password.")

        existing = self.filter(is_super_admin=True).first()
        if existing and existing.email.lower() != self.normalize_email(email).lower():
            raise ValidationError(
                "A Super Admin account already exists. Only one Super Admin is permitted."
            )

        email = self.normalize_email(email)
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        extra_fields["is_super_admin"] = True
        extra_fields.setdefault("is_active", True)

        if existing:
            existing.set_password(password)
            for key, value in extra_fields.items():
                setattr(existing, key, value)
            existing.save(using=self._db)
            return existing

        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user


class User(AbstractBaseUser, PermissionsMixin):
    """Custom User model using UUID primary key and email login."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    is_super_admin = models.BooleanField(default=False)
    must_change_password = models.BooleanField(default=False)
    tokens_valid_after = models.DateTimeField(null=True, blank=True)
    mfa_enabled = models.BooleanField(default=False)
    last_login_ip = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["is_super_admin"],
                condition=Q(is_super_admin=True),
                name="unique_single_super_admin",
            )
        ]

    def __str__(self):
        return self.email

    def get_full_name(self):
        full_name = f"{self.first_name} {self.last_name}".strip()
        return full_name or self.email

    def get_active_memberships(self):
        if hasattr(self, "employee_profile"):
            if self.employee_profile.employment_status in ("SUSPENDED", "TERMINATED"):
                return []
            return self.employee_profile.memberships.select_related(
                "department", "role"
            ).filter(is_active=True, department__is_active=True)
        return []

    def has_module_permission(self, perm_code: str) -> bool:
        if not self.is_active:
            return False
        if self.is_super_admin:
            return True
        if not hasattr(self, "employee_profile"):
            return False
        if self.employee_profile.employment_status in ("SUSPENDED", "TERMINATED"):
            return False
        return self.employee_profile.memberships.filter(
            is_active=True,
            department__is_active=True,
            role__permissions__code=perm_code,
        ).exists()

    def get_department_codes(self) -> list[str]:
        if self.is_super_admin:
            return ["SALES_MARKETING", "FINANCE", "PROJECTS", "INVENTORY"]
        if not hasattr(self, "employee_profile"):
            return []
        if self.employee_profile.employment_status in ("SUSPENDED", "TERMINATED"):
            return []
        return list(
            self.employee_profile.memberships.filter(
                is_active=True, department__is_active=True
            ).values_list("department__code", flat=True)
        )
