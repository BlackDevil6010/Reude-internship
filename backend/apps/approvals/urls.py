from django.urls import path

from .views import (
    ApprovalApproveView,
    ApprovalProcessView,
    ApprovalRejectView,
    ApprovalRequestListCreateView,
)

app_name = "approvals"

urlpatterns = [
    path("", ApprovalRequestListCreateView.as_view(), name="approval-list-create"),
    path("<uuid:pk>/approve/", ApprovalApproveView.as_view(), name="approval-approve"),
    path("<uuid:pk>/reject/", ApprovalRejectView.as_view(), name="approval-reject"),
    path("<uuid:pk>/process/", ApprovalProcessView.as_view(), name="approval-process"),
]
