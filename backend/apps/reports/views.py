from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember, IsSuperAdmin
from apps.analytics.engine import compute_company_kpis
from apps.departments.models import Department


class ExecutiveReportView(APIView):
    """Consolidated cross-department executive report (Super Admin only)."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        kpis = compute_company_kpis()
        return Response(
            {
                "report_type": "EXECUTIVE_SUMMARY",
                "company": "REUDE TECHNOLOGIES",
                "kpis": kpis,
            },
            status=status.HTTP_200_OK,
        )


class DepartmentReportView(APIView):
    """Department-isolated operational report."""

    permission_classes = [IsAuthenticated, IsDepartmentMember]

    def get(self, request, code):
        dept = Department.objects.filter(code=code, is_active=True).first()
        if not dept:
            return Response({"detail": "Department not found."}, status=status.HTTP_404_NOT_FOUND)
        kpis = compute_company_kpis()
        section_map = {
            Department.Code.SALES_MARKETING: kpis["sales_marketing"],
            Department.Code.FINANCE: kpis["finance"],
            Department.Code.PROJECTS: kpis["projects"],
            Department.Code.INVENTORY: kpis["inventory"],
        }
        return Response(
            {
                "department": {"code": dept.code, "name": dept.name},
                "metrics": section_map.get(dept.code, {}),
                "generated_at": kpis["generated_at"],
            },
            status=status.HTTP_200_OK,
        )
