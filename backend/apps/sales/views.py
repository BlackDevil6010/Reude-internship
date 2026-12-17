from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import Coalesce
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember
from apps.inventory.services import InsufficientStockError

from .models import (
    Customer,
    Lead,
    Opportunity,
    SalesOrder,
    SalesTarget,
)
from .serializers import (
    CustomerSerializer,
    LeadSerializer,
    OpportunitySerializer,
    SalesOrderSerializer,
    SalesTargetSerializer,
)
from .services import (
    cancel_sales_order,
    confirm_sales_order,
    convert_lead_to_customer_and_opportunity,
    fulfill_sales_order,
)


class IsSalesOrOrderCrossDeptPermission(BasePermission):
    """
    SALES_MARKETING and Super Admin have full access.
    INVENTORY has read access + fulfill action.
    FINANCE has read-only access.
    """

    message = "You do not have permission to access sales orders."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            return True
        depts = set(user.get_department_codes())
        if "SALES_MARKETING" in depts:
            return True
        if "INVENTORY" in depts:
            if request.method in SAFE_METHODS or getattr(view, "action", None) == "fulfill":
                return True
        if "FINANCE" in depts and request.method in SAFE_METHODS:
            return True
        return False


class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.select_related("account_manager").all()
    serializer_class = CustomerSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        status_param = params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        search = params.get("search")
        if search:
            qs = qs.filter(
                Q(company_name__icontains=search)
                | Q(contact_name__icontains=search)
                | Q(email__icontains=search)
            )
        return qs


class LeadViewSet(viewsets.ModelViewSet):
    queryset = Lead.objects.select_related("campaign", "assigned_to").all()
    serializer_class = LeadSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        status_param = params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        campaign_id = params.get("campaign")
        if campaign_id:
            qs = qs.filter(campaign_id=campaign_id)
        search = params.get("search")
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(company__icontains=search)
                | Q(email__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        lead = serializer.save()
        if lead.campaign_id:
            lead.campaign.__class__.objects.filter(pk=lead.campaign_id).update(
                leads_generated=F("leads_generated") + 1
            )

    @action(detail=True, methods=["post"])
    def convert(self, request, pk=None):
        lead = self.get_object()
        try:
            customer, opportunity = convert_lead_to_customer_and_opportunity(
                lead=lead,
                opportunity_title=request.data.get("opportunity_title", ""),
                estimated_value=Decimal(str(request.data.get("estimated_value", "0.00"))),
                expected_close=request.data.get("expected_close") or None,
                owner=request.user,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "lead": LeadSerializer(lead).data,
                "customer": CustomerSerializer(customer).data,
                "opportunity": OpportunitySerializer(opportunity).data,
            },
            status=status.HTTP_200_OK,
        )


class OpportunityViewSet(viewsets.ModelViewSet):
    queryset = Opportunity.objects.select_related("customer", "lead", "owner").all()
    serializer_class = OpportunitySerializer
    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        stage = params.get("stage")
        if stage:
            qs = qs.filter(stage=stage)
        customer_id = params.get("customer")
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        search = params.get("search")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(customer__company_name__icontains=search))
        return qs


class SalesOrderViewSet(viewsets.ModelViewSet):
    queryset = (
        SalesOrder.objects.select_related("customer", "opportunity", "created_by")
        .prefetch_related("items__product")
        .all()
    )
    serializer_class = SalesOrderSerializer
    permission_classes = [IsSalesOrOrderCrossDeptPermission]
    department_code = "SALES_MARKETING"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        status_param = params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        customer_id = params.get("customer")
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        search = params.get("search")
        if search:
            qs = qs.filter(
                Q(order_number__icontains=search)
                | Q(customer__company_name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        order = self.get_object()
        try:
            confirmed = confirm_sales_order(order=order, user=request.user)
        except (InsufficientStockError, DjangoValidationError) as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(SalesOrderSerializer(confirmed).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        order = self.get_object()
        try:
            cancelled = cancel_sales_order(order=order, user=request.user)
        except DjangoValidationError as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(SalesOrderSerializer(cancelled).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def fulfill(self, request, pk=None):
        order = self.get_object()
        try:
            fulfilled, low_stock_alerts = fulfill_sales_order(
                order=order, user=request.user
            )
        except (InsufficientStockError, DjangoValidationError) as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data = SalesOrderSerializer(fulfilled).data
        data["low_stock_alerts"] = low_stock_alerts
        return Response(data, status=status.HTTP_200_OK)


class SalesTargetViewSet(viewsets.ModelViewSet):
    queryset = SalesTarget.objects.select_related("assigned_to").all()
    serializer_class = SalesTargetSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"


class SalesDashboardView(APIView):
    """Sales & pipeline KPIs for the Sales & Marketing portal."""

    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get(self, request):
        orders = SalesOrder.objects.all()
        confirmed_or_fulfilled = orders.filter(
            status__in=[SalesOrder.Status.CONFIRMED, SalesOrder.Status.FULFILLED]
        )
        revenue = confirmed_or_fulfilled.aggregate(
            total=Coalesce(Sum("total_amount"), Decimal("0.00"))
        )["total"]

        pipeline_value = Opportunity.objects.exclude(
            stage__in=[Opportunity.Stage.WON, Opportunity.Stage.LOST]
        ).aggregate(total=Coalesce(Sum("value"), Decimal("0.00")))["total"]

        won_value = Opportunity.objects.filter(
            stage=Opportunity.Stage.WON
        ).aggregate(total=Coalesce(Sum("value"), Decimal("0.00")))["total"]

        total_leads = Lead.objects.count()
        converted_leads = Lead.objects.filter(status=Lead.Status.CONVERTED).count()
        conversion_rate = (
            (Decimal(converted_leads) / Decimal(total_leads) * Decimal("100")).quantize(
                Decimal("0.01")
            )
            if total_leads > 0
            else Decimal("0.00")
        )

        recent_orders = SalesOrder.objects.select_related("customer").prefetch_related(
            "items__product"
        )[:5]

        return Response(
            {
                "total_customers": Customer.objects.filter(
                    status=Customer.Status.ACTIVE
                ).count(),
                "total_leads": total_leads,
                "converted_leads": converted_leads,
                "lead_conversion_rate": str(conversion_rate),
                "open_opportunities": Opportunity.objects.exclude(
                    stage__in=[Opportunity.Stage.WON, Opportunity.Stage.LOST]
                ).count(),
                "pipeline_value": str(pipeline_value),
                "won_opportunity_value": str(won_value),
                "total_orders": orders.count(),
                "confirmed_orders": orders.filter(
                    status=SalesOrder.Status.CONFIRMED
                ).count(),
                "fulfilled_orders": orders.filter(
                    status=SalesOrder.Status.FULFILLED
                ).count(),
                "total_sales_revenue": str(revenue),
                "recent_orders": SalesOrderSerializer(recent_orders, many=True).data,
            }
        )


class SalesReportView(APIView):
    """Structured sales pipeline, order status, and target attainment report."""

    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get(self, request):
        orders_by_status = list(
            SalesOrder.objects.values("status").annotate(
                count=Count("id"),
                total_amount=Coalesce(Sum("total_amount"), Decimal("0.00")),
            )
        )
        pipeline_by_stage = list(
            Opportunity.objects.values("stage").annotate(
                count=Count("id"),
                total_value=Coalesce(Sum("value"), Decimal("0.00")),
            )
        )
        leads_by_status = list(Lead.objects.values("status").annotate(count=Count("id")))
        targets = SalesTargetSerializer(SalesTarget.objects.all(), many=True).data

        return Response(
            {
                "orders_by_status": orders_by_status,
                "pipeline_by_stage": pipeline_by_stage,
                "leads_by_status": leads_by_status,
                "targets": targets,
            }
        )
