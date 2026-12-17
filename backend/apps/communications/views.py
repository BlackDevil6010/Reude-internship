from django.db.models import Q
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .models import CommunicationMessage
from .serializers import CommunicationMessageSerializer


class CommunicationsDirectoryView(APIView):
    """Return active users so Super Admin, Employees, and Interns can find and message each other."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        users = (
            User.objects.filter(is_active=True)
            .select_related("employee_profile")
            .prefetch_related(
                "employee_profile__memberships__department",
                "employee_profile__memberships__role",
            )
            .order_by("-is_super_admin", "first_name", "email")
        )
        directory = []
        for u in users:
            if u.is_super_admin:
                emp_type = "SUPER_ADMIN"
                dept_name = "Executive"
                role_name = "Super Admin"
            else:
                profile = getattr(u, "employee_profile", None)
                emp_type = profile.employment_type if profile else "EMPLOYEE"
                membership = (
                    profile.memberships.filter(is_active=True).first()
                    if profile
                    else None
                )
                dept_name = membership.department.name if membership else "Unassigned"
                role_name = membership.role.name if membership and membership.role else "Member"

            directory.append(
                {
                    "id": str(u.id),
                    "full_name": u.get_full_name(),
                    "email": u.email,
                    "is_super_admin": u.is_super_admin,
                    "employment_type": emp_type,
                    "department_name": dept_name,
                    "role_name": role_name,
                }
            )
        return Response(directory, status=status.HTTP_200_OK)


class CommunicationMessageListCreateView(APIView):
    """List channel or DM messages, or send a new message."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        dm_user = request.query_params.get("dm_user")
        channel = request.query_params.get("channel") or "general"

        qs = CommunicationMessage.objects.select_related(
            "sender", "sender__employee_profile", "recipient"
        )
        if dm_user:
            qs = qs.filter(
                Q(sender=request.user, recipient_id=dm_user)
                | Q(sender_id=dm_user, recipient=request.user)
            )
        else:
            qs = qs.filter(recipient__isnull=True, channel=channel)

        return Response(
            CommunicationMessageSerializer(qs[:200], many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = CommunicationMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        recipient = serializer.validated_data.get("recipient")
        channel = serializer.validated_data.get("channel") or ("dm" if recipient else "general")
        if recipient:
            channel = "dm"

        msg = CommunicationMessage.objects.create(
            sender=request.user,
            recipient=recipient,
            channel=channel,
            content=serializer.validated_data["content"],
        )

        if recipient and recipient.id != request.user.id:
            create_notification(
                recipient=recipient,
                title=f"New Message from {request.user.get_full_name()}",
                message=msg.content[:120],
                category=Notification.Category.INFO,
                link="/communications",
                reference_type="CommunicationMessage",
                reference_id=str(msg.id),
            )

        return Response(
            CommunicationMessageSerializer(msg).data,
            status=status.HTTP_201_CREATED,
        )
