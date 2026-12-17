from rest_framework import serializers

from .models import Campaign


class CampaignSerializer(serializers.ModelSerializer):
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )
    conversion_rate = serializers.DecimalField(
        max_digits=7, decimal_places=2, read_only=True
    )
    cost_per_lead = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )

    class Meta:
        model = Campaign
        fields = [
            "id",
            "name",
            "channel",
            "budget",
            "spent",
            "start_date",
            "end_date",
            "status",
            "leads_generated",
            "conversions",
            "conversion_rate",
            "cost_per_lead",
            "description",
            "created_by",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]
