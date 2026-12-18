from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.departments.models import Department

from .models import ApprovalRequest
from .serializers import ApprovalDecisionSerializer, ApprovalRequestSerializer
from .services import decide_approval_request, mark_approval_processed, submit_approval_request


class CanDecideApproval(BasePermission):
    """Only Super Admin or Finance department members can approve/reject/process approvals."""

    message = "Only Super Admin or Finance department members can decide approval requests."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            return True
        return Department.Code.FINANCE in user.get_department_codes() or user.has_module_permission(
            "approvals.manage"
        )


class ApprovalRequestListCreateView(generics.ListCreateAPIView):
    """List approval requests visible to the user or submit a new approval request."""

    serializer_class = ApprovalRequestSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = ApprovalRequest.objects.select_related(
            "source_department", "target_department", "requested_by", "reviewed_by"
        ).prefetch_related("actions__actor")

        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())

        req_type = self.request.query_params.get("request_type")
        if req_type:
            qs = qs.filter(request_type=req_type.upper())

        if user.is_super_admin or Department.Code.FINANCE in user.get_department_codes():
            return qs

        dept_codes = user.get_department_codes()
        return qs.filter(
            Q(requested_by=user) | Q(source_department__code__in=dept_codes)
        ).distinct()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        source_dept = serializer.validated_data.get("source_department")
        target_dept = serializer.validated_data.get("target_department")

        if request.user.is_super_admin:
            resolved_source_code = source_dept.code if source_dept else None
        else:
            user_depts = request.user.get_department_codes()
            if source_dept and source_dept.code not in user_depts:
                raise PermissionDenied(
                    "Cannot submit an approval request on behalf of another department."
                )
            resolved_source_code = (
                source_dept.code if source_dept else (user_depts[0] if user_depts else None)
            )

        req = submit_approval_request(
            request_type=serializer.validated_data["request_type"],
            title=serializer.validated_data["title"],
            description=serializer.validated_data.get("description", ""),
            amount=serializer.validated_data.get("amount", 0),
            source_department_code=resolved_source_code,
            target_department_code=target_dept.code if target_dept else Department.Code.FINANCE,
            reference_type=serializer.validated_data.get("reference_type", ""),
            reference_id=serializer.validated_data.get("reference_id", ""),
            metadata=serializer.validated_data.get("metadata", {}),
            requested_by=request.user,
        )
        return Response(
            ApprovalRequestSerializer(req).data,
            status=status.HTTP_201_CREATED,
        )


class ApprovalApproveView(APIView):
    permission_classes = [CanDecideApproval]

    def post(self, request, pk):
        approval = get_object_or_404(ApprovalRequest, pk=pk)
        ser = ApprovalDecisionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        updated = decide_approval_request(
            approval,
            actor=request.user,
            decision=ApprovalRequest.Status.APPROVED,
            comment=ser.validated_data.get("comment", ""),
            request=request,
        )
        return Response(ApprovalRequestSerializer(updated).data, status=status.HTTP_200_OK)


class ApprovalRejectView(APIView):
    permission_classes = [CanDecideApproval]

    def post(self, request, pk):
        approval = get_object_or_404(ApprovalRequest, pk=pk)
        ser = ApprovalDecisionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        updated = decide_approval_request(
            approval,
            actor=request.user,
            decision=ApprovalRequest.Status.REJECTED,
            comment=ser.validated_data.get("comment", ""),
            request=request,
        )
        return Response(ApprovalRequestSerializer(updated).data, status=status.HTTP_200_OK)


class ApprovalProcessView(APIView):
    permission_classes = [CanDecideApproval]

    def post(self, request, pk):
        approval = get_object_or_404(ApprovalRequest, pk=pk)
        ser = ApprovalDecisionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        updated = mark_approval_processed(
            approval,
            actor=request.user,
            comment=ser.validated_data.get("comment", ""),
            request=request,
        )
        return Response(ApprovalRequestSerializer(updated).data, status=status.HTTP_200_OK)
