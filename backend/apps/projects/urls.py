from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    MilestoneViewSet,
    ProjectViewSet,
    ProjectsDashboardView,
    ProjectsReportsView,
    TaskViewSet,
)

router = DefaultRouter()
router.register("milestones", MilestoneViewSet, basename="project-milestone")
router.register("tasks", TaskViewSet, basename="project-task")
router.register("", ProjectViewSet, basename="project")

urlpatterns = [
    path("dashboard/", ProjectsDashboardView.as_view(), name="projects-dashboard"),
    path("reports/", ProjectsReportsView.as_view(), name="projects-reports"),
    path("", include(router.urls)),
]
