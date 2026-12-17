from rest_framework import serializers

from .models import ApprovalAction, ApprovalRequest


class ApprovalActionSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True)
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = ApprovalAction
        fields = ["id", "actor", "actor_email", "actor_name", "action", "comment", "created_at"]
        read_only_fields = fields

    def get_actor_name(self, obj) -> str:
        return obj.actor.get_full_name()


class ApprovalRequestSerializer(serializers.ModelSerializer):
    requested_by_email = serializers.EmailField(source="requested_by.email", read_only=True)
    requested_by_name = serializers.SerializerMethodField()
    reviewed_by_email = serializers.EmailField(source="reviewed_by.email", read_only=True)
    source_department_code = serializers.CharField(
        source="source_department.code", read_only=True, default=None
    )
    target_department_code = serializers.CharField(
        source="target_department.code", read_only=True, default=None
    )
    actions = ApprovalActionSerializer(many=True, read_only=True)

    class Meta:
        model = ApprovalRequest
        fields = [
            "id",
            "request_type",
            "title",
            "description",
            "amount",
            "source_department",
            "source_department_code",
            "target_department",
            "target_department_code",
            "reference_type",
            "reference_id",
            "status",
            "requested_by",
            "requested_by_email",
            "requested_by_name",
            "reviewed_by",
            "reviewed_by_email",
            "reviewed_at",
            "processed_at",
            "metadata",
            "actions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "requested_by",
            "reviewed_by",
            "reviewed_at",
            "processed_at",
            "created_at",
            "updated_at",
        ]

    def get_requested_by_name(self, obj) -> str:
        return obj.requested_by.get_full_name()


class ApprovalDecisionSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, default="")
