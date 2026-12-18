from django.contrib.auth.tokens import default_token_generator
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.models import User
from apps.accounts.serializers import UserSerializer
from apps.audit_logs.utils import get_client_ip, log_audit_event

from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PublicRegisterSerializer,
)


class LoginView(APIView):
    permission_classes = [AllowAny]
    serializer_class = LoginSerializer

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            log_audit_event(
                "AUTH_LOGIN_FAILED",
                actor_email=str(request.data.get("email", ""))[:255],
                request=request,
                status_code=status.HTTP_401_UNAUTHORIZED,
                metadata={"errors": serializer.errors},
            )
            return Response(serializer.errors, status=status.HTTP_401_UNAUTHORIZED)

        user = serializer.validated_data["user"]
        user.last_login = timezone.now()
        user.last_login_ip = get_client_ip(request)
        user.save(update_fields=["last_login", "last_login_ip"])

        refresh = RefreshToken.for_user(user)
        refresh["issued_ts"] = timezone.now().timestamp()
        log_audit_event(
            "AUTH_LOGIN_SUCCESS",
            actor=user,
            request=request,
            resource_type="User",
            resource_id=str(user.id),
            status_code=status.HTTP_200_OK,
        )
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class CustomTokenRefreshView(TokenRefreshView):
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        raw_refresh = request.data.get("refresh")
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                user_id = token.get("user_id")
                user = User.objects.filter(pk=user_id).first()
                if not user or not user.is_active:
                    return Response(
                        {"detail": "Account is deactivated."},
                        status=status.HTTP_401_UNAUTHORIZED,
                    )
                if not user.is_super_admin:
                    profile = getattr(user, "employee_profile", None)
                    if profile and profile.employment_status in ("SUSPENDED", "TERMINATED"):
                        return Response(
                            {"detail": "Employee account is suspended or terminated."},
                            status=status.HTTP_401_UNAUTHORIZED,
                        )
                    if not user.get_department_codes():
                        return Response(
                            {"detail": "No active department membership assigned."},
                            status=status.HTTP_401_UNAUTHORIZED,
                        )
            except TokenError:
                pass
        return super().post(request, *args, **kwargs)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password", "updated_at"])

        log_audit_event(
            "AUTH_PASSWORD_CHANGED",
            actor=user,
            request=request,
            resource_type="User",
            resource_id=str(user.id),
            status_code=status.HTTP_200_OK,
        )
        return Response(
            {
                "detail": "Password changed successfully.",
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = LogoutSerializer

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or expired refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        log_audit_event(
            "AUTH_LOGOUT",
            actor=request.user,
            request=request,
            resource_type="User",
            resource_id=str(request.user.id),
            status_code=status.HTTP_200_OK,
        )
        return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    serializer_class = PasswordResetRequestSerializer

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()

        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            log_audit_event(
                "AUTH_PASSWORD_RESET_REQUESTED",
                actor=user,
                request=request,
                resource_type="User",
                resource_id=str(user.id),
                status_code=status.HTTP_200_OK,
                metadata={"uid_generated": bool(uid and token)},
            )

        return Response(
            {"detail": "If an account exists for that email, reset instructions have been issued."},
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    serializer_class = PasswordResetConfirmSerializer

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])

        log_audit_event(
            "AUTH_PASSWORD_RESET_CONFIRMED",
            actor=user,
            request=request,
            resource_type="User",
            resource_id=str(user.id),
            status_code=status.HTTP_200_OK,
        )
        return Response({"detail": "Password has been reset successfully."}, status=status.HTTP_200_OK)


class PublicRegisterView(APIView):
    """
    Standard user registration endpoint.
    Strictly forbids setting is_super_admin or Super Admin role.
    """

    permission_classes = [AllowAny]
    serializer_class = PublicRegisterSerializer

    def post(self, request):
        serializer = PublicRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        log_audit_event(
            "AUTH_USER_REGISTERED",
            actor=user,
            request=request,
            resource_type="User",
            resource_id=str(user.id),
            status_code=status.HTTP_201_CREATED,
        )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
