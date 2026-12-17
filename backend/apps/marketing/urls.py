from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CampaignAnalyticsSummaryView, CampaignViewSet

router = DefaultRouter()
router.register(r"campaigns", CampaignViewSet, basename="marketing-campaign")

urlpatterns = [
    path("analytics/", CampaignAnalyticsSummaryView.as_view(), name="marketing-analytics"),
    path("", include(router.urls)),
]
