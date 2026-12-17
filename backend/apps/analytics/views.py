from rest_framework import generics, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsSuperAdmin
from apps.audit_logs.utils import log_audit_event

from .engine import compute_company_kpis, run_growth_intelligence_engine
from .models import Recommendation


class RecommendationSerializer(serializers.ModelSerializer):
    reviewed_by_email = serializers.EmailField(source="reviewed_by.email", read_only=True)

    class Meta:
        model = Recommendation
        fields = [
            "id",
            "rule_code",
            "title",
            "category",
            "priority",
            "status",
            "summary",
            "recommended_action",
            "expected_impact",
            "supporting_data",
            "reviewed_by",
            "reviewed_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "rule_code",
            "title",
            "category",
            "priority",
            "summary",
            "recommended_action",
            "expected_impact",
            "supporting_data",
            "reviewed_by",
            "created_at",
            "updated_at",
        ]


class RecommendationListView(generics.ListAPIView):
    queryset = Recommendation.objects.select_related("reviewed_by").all()
    serializer_class = RecommendationSerializer
    permission_classes = [IsSuperAdmin]


class RecommendationGenerateView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request):
        recs = run_growth_intelligence_engine()
        log_audit_event(
            "BI_RECOMMENDATIONS_GENERATED",
            actor=request.user,
            request=request,
            resource_type="Recommendation",
            metadata={"count": len(recs)},
        )
        return Response(
            RecommendationSerializer(recs, many=True).data,
            status=status.HTTP_200_OK,
        )


class RecommendationDetailView(generics.RetrieveUpdateAPIView):
    queryset = Recommendation.objects.all()
    serializer_class = RecommendationSerializer
    permission_classes = [IsSuperAdmin]

    def perform_update(self, serializer):
        rec = serializer.save(reviewed_by=self.request.user)
        log_audit_event(
            "BI_RECOMMENDATION_UPDATED",
            actor=self.request.user,
            request=self.request,
            resource_type="Recommendation",
            resource_id=str(rec.id),
            metadata={"status": rec.status},
        )


class CompanyKPIView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response(compute_company_kpis(), status=status.HTTP_200_OK)
