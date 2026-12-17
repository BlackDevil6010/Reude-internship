from django.urls import path

from .views import (
    CompanyKPIView,
    RecommendationDetailView,
    RecommendationGenerateView,
    RecommendationListView,
)

app_name = "analytics"

urlpatterns = [
    path("kpis/", CompanyKPIView.as_view(), name="company-kpis"),
    path("recommendations/", RecommendationListView.as_view(), name="recommendation-list"),
    path(
        "recommendations/generate/",
        RecommendationGenerateView.as_view(),
        name="recommendation-generate",
    ),
    path(
        "recommendations/<uuid:pk>/",
        RecommendationDetailView.as_view(),
        name="recommendation-detail",
    ),
]
