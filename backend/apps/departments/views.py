from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember

from .models import Department
from .serializers import DepartmentSerializer


class DepartmentListView(generics.ListAPIView):
    """List departments accessible to the authenticated user."""

    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_super_admin:
            return Department.objects.filter(is_active=True)
        dept_codes = user.get_department_codes()
        return Department.objects.filter(code__in=dept_codes, is_active=True)


class DepartmentDetailView(generics.RetrieveAPIView):
    """Retrieve a single department (only if user is a member or Super Admin)."""

    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated, IsDepartmentMember]
    lookup_field = "code"
    queryset = Department.objects.filter(is_active=True)


class DepartmentPortalSummaryView(APIView):
    """Department-isolated portal summary endpoint."""

    permission_classes = [IsAuthenticated, IsDepartmentMember]

    def get(self, request, code):
        department = get_object_or_404(Department, code=code, is_active=True)
        return Response(
            {
                "department": DepartmentSerializer(department).data,
                "user_email": request.user.email,
                "is_super_admin": request.user.is_super_admin,
                "status": "active",
            }
        )
