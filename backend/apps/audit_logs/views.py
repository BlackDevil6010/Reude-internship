from django.db.models import Q
from rest_framework import generics, serializers

from apps.accounts.permissions import IsSuperAdmin

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor",
            "actor_email",
            "action",
            "resource_type",
            "resource_id",
            "method",
            "path",
            "status_code",
            "ip_address",
            "metadata",
            "created_at",
        ]
        read_only_fields = fields


class AuditLogListView(generics.ListAPIView):
    """View system audit logs with filtering and search (Super Admin only)."""

    serializer_class = AuditLogSerializer
    permission_classes = [IsSuperAdmin]

    def get_queryset(self):
        qs = AuditLog.objects.select_related("actor").all()
        params = self.request.query_params

        action = params.get("action")
        if action:
            qs = qs.filter(action__icontains=action)

        resource_type = params.get("resource_type")
        if resource_type:
            qs = qs.filter(resource_type__iexact=resource_type)

        actor = params.get("actor")
        if actor:
            qs = qs.filter(Q(actor_email__icontains=actor) | Q(actor_id__iexact=actor))

        search = params.get("search")
        if search:
            qs = qs.filter(
                Q(actor_email__icontains=search)
                | Q(action__icontains=search)
                | Q(resource_type__icontains=search)
                | Q(path__icontains=search)
            )

        return qs
