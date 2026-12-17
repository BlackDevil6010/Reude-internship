from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from .models import Permission, Role
from .permissions import IsSuperAdmin
from .serializers import PermissionSerializer, RoleSerializer


class RoleListView(generics.ListAPIView):
    """List roles for authenticated users."""

    queryset = Role.objects.prefetch_related("permissions").all()
    serializer_class = RoleSerializer
    permission_classes = [IsAuthenticated]


class PermissionListView(generics.ListAPIView):
    """List granular permissions (Super Admin only)."""

    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_classes = [IsSuperAdmin]
