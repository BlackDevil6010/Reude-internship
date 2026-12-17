from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import DecimalField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import Coalesce
from rest_framework import status, viewsets
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember

from .models import Product, ProductCategory, StockTransaction
from .serializers import (
    ProductCategorySerializer,
    ProductSerializer,
    StockTransactionSerializer,
)
from .services import InsufficientStockError, record_stock_movement


class IsInventoryOrCatalogReadOnly(BasePermission):
    """
    INVENTORY members and Super Admin have full access.
    SALES_MARKETING, PROJECTS, and FINANCE members have read-only access to the product catalog.
    """

    READ_DEPTS = {"SALES_MARKETING", "PROJECTS", "FINANCE", "INVENTORY"}
    message = "You do not have permission to access inventory catalog."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_super_admin:
            return True
        depts = set(user.get_department_codes())
        if "INVENTORY" in depts:
            return True
        if request.method in SAFE_METHODS and (depts & self.READ_DEPTS):
            return True
        return False


class ProductCategoryViewSet(viewsets.ModelViewSet):
    queryset = ProductCategory.objects.select_related("parent").all()
    serializer_class = ProductCategorySerializer
    permission_classes = [IsInventoryOrCatalogReadOnly]
    department_code = "INVENTORY"

    def get_queryset(self):
        qs = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(description__icontains=search))
        return qs


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related("category").all()
    serializer_class = ProductSerializer
    permission_classes = [IsInventoryOrCatalogReadOnly]
    department_code = "INVENTORY"

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        category = params.get("category")
        if category:
            qs = qs.filter(category_id=category)
        is_active = params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        low_stock = params.get("low_stock")
        if low_stock == "true":
            qs = qs.filter(
                quantity_on_hand__lte=F("reserved_quantity") + F("reorder_level")
            )
        out_of_stock = params.get("out_of_stock")
        if out_of_stock == "true":
            qs = qs.filter(quantity_on_hand__lte=F("reserved_quantity"))
        search = params.get("search")
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(sku__icontains=search)
                | Q(code__icontains=search)
            )
        return qs


class StockTransactionViewSet(viewsets.ModelViewSet):
    queryset = StockTransaction.objects.select_related("product", "performed_by").all()
    serializer_class = StockTransactionSerializer
    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        product_id = params.get("product")
        if product_id:
            qs = qs.filter(product_id=product_id)
        tx_type = params.get("tx_type")
        if tx_type:
            qs = qs.filter(tx_type=tx_type)
        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            tx = record_stock_movement(
                product=data["product"],
                tx_type=data["tx_type"],
                quantity=data["quantity"],
                reference_type=data.get("reference_type") or "Manual",
                reference_id=data.get("reference_id") or "",
                notes=data.get("notes") or "",
                performed_by=request.user,
            )
        except (InsufficientStockError, DjangoValidationError) as exc:
            msg = getattr(exc, "message", str(exc))
            return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            self.get_serializer(tx).data,
            status=status.HTTP_201_CREATED,
        )


class InventoryDashboardView(APIView):
    """Inventory dashboard summary stats, valuation, low-stock alerts, and recent movements."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        products = Product.objects.all()
        active_products = products.filter(is_active=True)

        totals = active_products.aggregate(
            total_on_hand=Coalesce(Sum("quantity_on_hand"), Decimal("0.00")),
            total_reserved=Coalesce(Sum("reserved_quantity"), Decimal("0.00")),
            cost_valuation=Coalesce(
                Sum(
                    ExpressionWrapper(
                        F("quantity_on_hand") * F("purchase_price"),
                        output_field=DecimalField(max_digits=18, decimal_places=2),
                    )
                ),
                Decimal("0.00"),
            ),
            retail_valuation=Coalesce(
                Sum(
                    ExpressionWrapper(
                        F("quantity_on_hand") * F("selling_price"),
                        output_field=DecimalField(max_digits=18, decimal_places=2),
                    )
                ),
                Decimal("0.00"),
            ),
        )

        available_stock = totals["total_on_hand"] - totals["total_reserved"]
        low_stock_qs = active_products.filter(
            quantity_on_hand__lte=F("reserved_quantity") + F("reorder_level")
        )
        out_of_stock_qs = active_products.filter(
            quantity_on_hand__lte=F("reserved_quantity")
        )
        recent_txs = StockTransaction.objects.select_related("product", "performed_by")[:10]

        return Response(
            {
                "total_products": products.count(),
                "active_products": active_products.count(),
                "total_categories": ProductCategory.objects.filter(is_active=True).count(),
                "total_on_hand": str(totals["total_on_hand"]),
                "total_reserved": str(totals["total_reserved"]),
                "available_stock": str(available_stock),
                "low_stock_count": low_stock_qs.count(),
                "out_of_stock_count": out_of_stock_qs.count(),
                "inventory_valuation": str(totals["cost_valuation"]),
                "retail_valuation": str(totals["retail_valuation"]),
                "low_stock_products": ProductSerializer(low_stock_qs[:10], many=True).data,
                "recent_movements": StockTransactionSerializer(recent_txs, many=True).data,
            }
        )


class InventoryReportView(APIView):
    """Inventory valuation and category breakdown report."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        categories = ProductCategory.objects.all()
        breakdown = []
        for cat in categories:
            agg = cat.products.filter(is_active=True).aggregate(
                total_units=Coalesce(Sum("quantity_on_hand"), Decimal("0.00")),
                valuation=Coalesce(
                    Sum(
                        ExpressionWrapper(
                            F("quantity_on_hand") * F("purchase_price"),
                            output_field=DecimalField(max_digits=18, decimal_places=2),
                        )
                    ),
                    Decimal("0.00"),
                ),
            )
            breakdown.append(
                {
                    "category_id": str(cat.id),
                    "category_name": cat.name,
                    "product_count": cat.products.filter(is_active=True).count(),
                    "total_units": str(agg["total_units"]),
                    "valuation": str(agg["valuation"]),
                }
            )
        return Response({"category_breakdown": breakdown})
