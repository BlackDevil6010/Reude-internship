from datetime import datetime, timezone as dt_timezone

from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class ActiveUserJWTAuthentication(JWTAuthentication):
    """
    Extends SimpleJWT authentication to enforce:
    - user.is_active is True
    - access token was not issued before tokens_valid_after (session revocation)
    - non-Super-Admin users have an active (non-suspended/terminated) EmployeeProfile
      and at least one active DepartmentMembership.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not user.is_active:
            raise AuthenticationFailed("Account has been deactivated.", code="user_inactive")

        if user.tokens_valid_after:
            issued_ts = validated_token.get("issued_ts") or validated_token.get("iat")
            if issued_ts is not None and float(issued_ts) < user.tokens_valid_after.timestamp():
                raise AuthenticationFailed(
                    "Session has been revoked. Please sign in again.",
                    code="token_revoked",
                )

        if not getattr(user, "is_super_admin", False):
            profile = getattr(user, "employee_profile", None)
            if profile and profile.employment_status in ("SUSPENDED", "TERMINATED"):
                raise AuthenticationFailed(
                    "Employee account is suspended or terminated.",
                    code="employee_inactive",
                )
            if not user.get_department_codes():
                raise AuthenticationFailed(
                    "No active department membership assigned.",
                    code="no_department",
                )
        return user
