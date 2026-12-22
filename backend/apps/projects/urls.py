from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    MilestoneViewSet,
    ProjectClientRequestViewSet,
    ProjectCommentViewSet,
    ProjectMaterialRequestViewSet,
    ProjectRequirementViewSet,
    ProjectTimelineViewSet,
    ProjectViewSet,
    ProjectsDashboardView,
    ProjectsGanttView,
    ProjectsReportsView,
    ProjectsWorkloadView,
    SalesProjectConnectViewSet,
    TaskViewSet,
)

router = DefaultRouter()
router.register("milestones", MilestoneViewSet, basename="project-milestone")
router.register("tasks", TaskViewSet, basename="project-task")
router.register(
    "requirements", ProjectRequirementViewSet, basename="project-requirement"
)
router.register("comments", ProjectCommentViewSet, basename="project-comment")
router.register("timeline", ProjectTimelineViewSet, basename="project-timeline")
router.register(
    "client-requests",
    ProjectClientRequestViewSet,
    basename="project-client-request",
)
router.register(
    "material-requests",
    ProjectMaterialRequestViewSet,
    basename="project-material-request",
)
router.register(
    "sales-connect",
    SalesProjectConnectViewSet,
    basename="project-sales-connect",
)
router.register("", ProjectViewSet, basename="project")

urlpatterns = [
    path("dashboard/", ProjectsDashboardView.as_view(), name="projects-dashboard"),
    path("reports/", ProjectsReportsView.as_view(), name="projects-reports"),
    path("workload/", ProjectsWorkloadView.as_view(), name="projects-workload"),
    path("gantt/", ProjectsGanttView.as_view(), name="projects-gantt"),
    path("", include(router.urls)),
]
