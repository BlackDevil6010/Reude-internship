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
from apps.departments.csv_import import process_csv_import
from apps.inventory.services import InsufficientStockError
from apps.projects.models import SalesProjectConnectRequest
from apps.projects.serializers import SalesProjectConnectRequestSerializer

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


class IsInventoryFulfillmentOnly(BasePermission):
    """
    Narrowly scoped workflow permission for Inventory fulfillment queue:
    - INVENTORY department members can view minimal fulfillment items and fulfill confirmed orders.
    - Super Admin has read-only oversight.
    """

    message = "Only Inventory members can access the fulfillment queue."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            return request.method in SAFE_METHODS
        return "INVENTORY" in user.get_department_codes()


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

    @action(detail=False, methods=["post"], url_path="import-csv")
    def import_csv(self, request):
        def validate_row(row):
            full_name = row.get("full_name", "")
            email = (row.get("email") or "").lower()
            if not full_name or not email or "@" not in email:
                raise ValueError("Valid 'full_name' and 'email' are required.")
            is_dup = Lead.objects.filter(email__iexact=email).exists()
            return (
                {
                    "full_name": full_name,
                    "email": email,
                    "phone": row.get("phone", ""),
                    "company": row.get("company", ""),
                    "source": row.get("source") or "CSV Import",
                    "notes": row.get("notes", ""),
                },
                email,
                is_dup,
            )

        def create_row(item, user):
            Lead.objects.create(assigned_to=user, **item)

        return process_csv_import(
            request,
            required_columns=["full_name", "email"],
            row_validator=validate_row,
            row_creator=create_row,
            resource_type="Lead",
            audit_action="SALES_LEADS_CSV_IMPORTED",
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
    permission_classes = [IsDepartmentMember]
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

    @action(detail=True, methods=["get"], url_path="workflow-status")
    def workflow_status(self, request, pk=None):
        """Limited fulfillment and invoice payment status for Sales without exposing Finance ledger."""
        from apps.finance.models import Invoice

        order = self.get_object()
        invoices = list(
            Invoice.objects.filter(sales_order_id=order.id).values(
                "invoice_number", "status"
            )
        )
        return Response(
            {
                "order_id": str(order.id),
                "order_number": order.order_number,
                "fulfillment_status": order.status,
                "invoices": invoices,
            },
            status=status.HTTP_200_OK,
        )


class SalesFulfillmentQueueView(APIView):
    """
    Narrowly scoped cross-department workflow API for Inventory:
    exposes ONLY SKU, product name, quantity, fulfillment status, and delivery reference.
    No customer PII, pricing, or CRM data is exposed.
    """

    permission_classes = [IsInventoryFulfillmentOnly]

    def get(self, request):
        orders = (
            SalesOrder.objects.filter(
                status__in=[SalesOrder.Status.CONFIRMED, SalesOrder.Status.FULFILLED]
            )
            .prefetch_related("items__product")
            .order_by("-created_at")[:100]
        )
        payload = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "fulfillment_status": o.status,
                "delivery_reference": f"SO-{o.order_number}",
                "created_at": o.created_at,
                "items": [
                    {
                        "product_id": str(item.product_id),
                        "product_sku": item.product.sku,
                        "product_name": item.product.name,
                        "quantity": item.quantity,
                    }
                    for item in o.items.all()
                ],
            }
            for o in orders
        ]
        return Response(payload, status=status.HTTP_200_OK)


class SalesFulfillmentActionView(APIView):
    """Allow Inventory to fulfill a confirmed SalesOrder via the scoped workflow endpoint."""

    permission_classes = [IsInventoryFulfillmentOnly]

    def post(self, request, pk):
        from django.shortcuts import get_object_or_404

        order = get_object_or_404(SalesOrder, pk=pk)
        try:
            fulfilled, low_stock_alerts = fulfill_sales_order(
                order=order, user=request.user
            )
        except (InsufficientStockError, DjangoValidationError) as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "id": str(fulfilled.id),
                "order_number": fulfilled.order_number,
                "fulfillment_status": fulfilled.status,
                "delivery_reference": f"SO-{fulfilled.order_number}",
                "low_stock_alerts": low_stock_alerts,
            },
            status=status.HTTP_200_OK,
        )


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


class SalesProjectConnectView(APIView):
    """
    Cross-department Project Connect endpoint for Sales & Marketing:
    allows Sales to submit project handoff / delivery requests to Projects
    and track their status and linked project updates.
    """

    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def get(self, request):
        qs = SalesProjectConnectRequest.objects.select_related(
            "project", "created_by", "handled_by"
        ).all()
        req_status = request.query_params.get("status")
        priority = request.query_params.get("priority")
        search = request.query_params.get("search")
        if req_status:
            qs = qs.filter(status=req_status)
        if priority:
            qs = qs.filter(priority=priority)
        if search:
            qs = qs.filter(
                Q(request_number__icontains=search)
                | Q(title__icontains=search)
                | Q(client_name__icontains=search)
                | Q(sales_order_number__icontains=search)
                | Q(project__name__icontains=search)
            )
        serializer = SalesProjectConnectRequestSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = SalesProjectConnectRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save(
            created_by=request.user,
            status=SalesProjectConnectRequest.Status.PENDING,
            project=None,
            project_notes="",
            handled_by=None,
        )
        return Response(
            SalesProjectConnectRequestSerializer(instance).data,
            status=status.HTTP_201_CREATED,
        )


class SalesProjectConnectDetailView(APIView):
    """Allow Sales to update or withdraw a PENDING Project Connect request."""

    permission_classes = [IsDepartmentMember]
    department_code = "SALES_MARKETING"

    def patch(self, request, pk):
        from django.shortcuts import get_object_or_404

        instance = get_object_or_404(SalesProjectConnectRequest, pk=pk)
        if instance.status != SalesProjectConnectRequest.Status.PENDING:
            return Response(
                {"detail": "Only PENDING requests can be edited by Sales."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        allowed_fields = {
            "title",
            "client_name",
            "sales_order_number",
            "priority",
            "target_delivery_date",
            "estimated_budget",
            "description",
        }
        filtered_data = {k: v for k, v in request.data.items() if k in allowed_fields}
        serializer = SalesProjectConnectRequestSerializer(
            instance, data=filtered_data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        from django.shortcuts import get_object_or_404

        instance = get_object_or_404(SalesProjectConnectRequest, pk=pk)
        if instance.status != SalesProjectConnectRequest.Status.PENDING:
            return Response(
                {"detail": "Only PENDING requests can be deleted by Sales."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

