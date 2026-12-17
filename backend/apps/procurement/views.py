from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.permissions import IsDepartmentMember

from .models import GoodsReceipt, PurchaseOrder, PurchaseRequest, Supplier
from .serializers import (
    GoodsReceiptSerializer,
    PurchaseOrderSerializer,
    PurchaseRequestSerializer,
    SupplierSerializer,
)


class IsInventoryOrFinanceReadOnly(BasePermission):
    """INVENTORY + Super Admin full access; FINANCE read-only access to POs."""

    message = "You do not have permission to access procurement records."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            return True
        depts = set(user.get_department_codes())
        if "INVENTORY" in depts:
            return True
        if "FINANCE" in depts and request.method in SAFE_METHODS:
            return True
        return False


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get_queryset(self):
        qs = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(contact_name__icontains=search)
                | Q(contact_email__icontains=search)
            )
        return qs


class PurchaseRequestViewSet(viewsets.ModelViewSet):
    queryset = PurchaseRequest.objects.select_related("product", "requested_by").all()
    serializer_class = PurchaseRequestSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(request_number__icontains=search)
                | Q(product__name__icontains=search)
                | Q(product__sku__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        pr = serializer.save(requested_by=self.request.user)
        # Integration C: Submit PurchaseRequest into unified Approvals -> Finance workflow
        from apps.approvals.models import ApprovalRequest
        from apps.approvals.services import submit_approval_request

        submit_approval_request(
            request_type=ApprovalRequest.RequestType.PURCHASE_REQUEST,
            title=f"Purchase Request {pr.request_number}: {pr.product.name} (x{pr.quantity})",
            description=pr.reason or f"Replenishment request for {pr.product.sku}",
            amount=pr.estimated_cost,
            source_department_code="INVENTORY",
            target_department_code="FINANCE",
            reference_type="PurchaseRequest",
            reference_id=str(pr.id),
            requested_by=self.request.user,
            metadata={
                "request_number": pr.request_number,
                "product_id": str(pr.product_id),
                "quantity": pr.quantity,
            },
        )


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    queryset = (
        PurchaseOrder.objects.select_related("supplier", "purchase_request", "created_by")
        .prefetch_related("items__product")
        .all()
    )
    serializer_class = PurchaseOrderSerializer
    permission_classes = [IsInventoryOrFinanceReadOnly]
    department_code = "INVENTORY"

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        supplier_id = self.request.query_params.get("supplier")
        if supplier_id:
            qs = qs.filter(supplier_id=supplier_id)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(po_number__icontains=search) | Q(supplier__name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class GoodsReceiptViewSet(viewsets.ModelViewSet):
    queryset = (
        GoodsReceipt.objects.select_related("purchase_order", "received_by")
        .prefetch_related("items__product")
        .all()
    )
    serializer_class = GoodsReceiptSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        qs = super().get_queryset()
        po_id = self.request.query_params.get("purchase_order")
        if po_id:
            qs = qs.filter(purchase_order_id=po_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(received_by=self.request.user)
