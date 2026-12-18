from django.contrib.auth import authenticate, password_validation
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from apps.accounts.models import User


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        email = attrs.get("email", "").strip().lower()
        password = attrs.get("password", "")
        request = self.context.get("request")
        user = authenticate(request=request, username=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account has been deactivated.")
        if not getattr(user, "is_super_admin", False):
            profile = getattr(user, "employee_profile", None)
            if profile and profile.employment_status in ("SUSPENDED", "TERMINATED"):
                raise serializers.ValidationError("This employee account is suspended or terminated.")
            if not user.get_department_codes():
                raise serializers.ValidationError(
                    "Your account has no active department assignment. Contact your administrator."
                )
        attrs["user"] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        try:
            uid = force_str(urlsafe_base64_decode(attrs["uid"]))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise serializers.ValidationError("Invalid reset link.")

        if not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError("Invalid or expired reset token.")

        password_validation.validate_password(attrs["new_password"], user=user)
        attrs["user"] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)

    def validate_current_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        user = self.context["request"].user
        password_validation.validate_password(value, user=user)
        return value


class PublicRegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["email", "first_name", "last_name", "password"]

    def validate(self, attrs):
        initial = getattr(self, "initial_data", {}) or {}
        if initial.get("is_super_admin") in (True, "true", "True", "1", 1):
            raise serializers.ValidationError(
                {"is_super_admin": "Super Admin cannot be created via public registration."}
            )
        role_val = str(initial.get("role", "")).upper()
        if role_val == "SUPER_ADMIN":
            raise serializers.ValidationError(
                {"role": "Super Admin role cannot be assigned via public registration."}
            )
        forbidden = [
            f
            for f in ("department", "department_code", "role", "role_code", "permissions", "is_staff", "is_superuser")
            if f in initial and initial.get(f) not in (None, "", [])
        ]
        if forbidden:
            raise serializers.ValidationError(
                {forbidden[0]: "Department, role, or privilege fields cannot be set via public registration."}
            )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)
