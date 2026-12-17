from rest_framework import serializers

from apps.accounts.models import User

from .models import CommunicationMessage


def _get_user_employment_type(user: User) -> str:
    if user.is_super_admin:
        return "SUPER_ADMIN"
    profile = getattr(user, "employee_profile", None)
    if profile:
        return profile.employment_type
    return "EMPLOYEE"


class CommunicationMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_email = serializers.EmailField(source="sender.email", read_only=True)
    sender_type = serializers.SerializerMethodField()
    recipient_name = serializers.SerializerMethodField()

    class Meta:
        model = CommunicationMessage
        fields = [
            "id",
            "sender",
            "sender_name",
            "sender_email",
            "sender_type",
            "recipient",
            "recipient_name",
            "channel",
            "content",
            "created_at",
        ]
        read_only_fields = ["id", "sender", "created_at"]

    def get_sender_name(self, obj) -> str:
        return obj.sender.get_full_name()

    def get_sender_type(self, obj) -> str:
        return _get_user_employment_type(obj.sender)

    def get_recipient_name(self, obj) -> str | None:
        return obj.recipient.get_full_name() if obj.recipient else None
