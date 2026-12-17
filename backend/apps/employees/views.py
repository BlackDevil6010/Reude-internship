from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import EmployeeProfile
from .serializers import EmployeeProfileSerializer


class EmployeeListView(generics.ListAPIView):
    """
    List employee profiles.
    Super Admin sees all employees; non-admins see only employees in their own departments.
    """

    serializer_class = EmployeeProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = EmployeeProfile.objects.select_related("user").prefetch_related(
            "memberships__department", "memberships__role"
        )
        if user.is_super_admin:
            return qs
        dept_codes = user.get_department_codes()
        if not dept_codes:
            return qs.filter(user=user)
        return qs.filter(
            memberships__department__code__in=dept_codes,
            memberships__is_active=True,
        ).distinct()


class MyEmployeeProfileView(APIView):
    """Retrieve the authenticated user's own employee profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = getattr(request.user, "employee_profile", None)
        if not profile:
            return Response({"detail": "No employee profile found."}, status=404)
        return Response(EmployeeProfileSerializer(profile).data)
