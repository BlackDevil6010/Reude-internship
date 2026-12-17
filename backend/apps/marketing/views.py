from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember

from .models import Campaign
from .serializers import CampaignSerializer


class CampaignViewSet(viewsets.ModelViewSet):
    queryset = Campaign.objects.select_related("created_by").all()
    serializer_class = CampaignSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        status_param = params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        channel = params.get("channel")
        if channel:
            qs = qs.filter(channel=channel)
        search = params.get("search")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class CampaignAnalyticsSummaryView(APIView):
    """Analytics summary across all marketing campaigns."""

    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get(self, request):
        qs = Campaign.objects.all()
        agg = qs.aggregate(
            total_campaigns=Count("id"),
            total_budget=Coalesce(Sum("budget"), Decimal("0.00")),
            total_spent=Coalesce(Sum("spent"), Decimal("0.00")),
            total_leads=Coalesce(Sum("leads_generated"), 0),
            total_conversions=Coalesce(Sum("conversions"), 0),
        )
        total_leads = agg["total_leads"] or 0
        total_conversions = agg["total_conversions"] or 0
        total_spent = agg["total_spent"] or Decimal("0.00")

        conversion_rate = (
            (Decimal(total_conversions) / Decimal(total_leads) * Decimal("100")).quantize(
                Decimal("0.01")
            )
            if total_leads > 0
            else Decimal("0.00")
        )
        avg_cpl = (
            (total_spent / Decimal(total_leads)).quantize(Decimal("0.01"))
            if total_leads > 0
            else Decimal("0.00")
        )

        by_channel = list(
            qs.values("channel").annotate(
                count=Count("id"),
                budget=Coalesce(Sum("budget"), Decimal("0.00")),
                spent=Coalesce(Sum("spent"), Decimal("0.00")),
                leads=Coalesce(Sum("leads_generated"), 0),
                conversions=Coalesce(Sum("conversions"), 0),
            )
        )
        by_status = list(qs.values("status").annotate(count=Count("id")))

        return Response(
            {
                "total_campaigns": agg["total_campaigns"],
                "active_campaigns": qs.filter(status=Campaign.Status.ACTIVE).count(),
                "total_budget": str(agg["total_budget"]),
                "total_spent": str(total_spent),
                "total_leads": total_leads,
                "total_conversions": total_conversions,
                "overall_conversion_rate": str(conversion_rate),
                "average_cost_per_lead": str(avg_cpl),
                "by_channel": by_channel,
                "by_status": by_status,
            }
        )
