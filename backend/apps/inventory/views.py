from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import DecimalField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import Coalesce
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember
from apps.departments.csv_import import parse_decimal, process_csv_import

from .models import Product, ProductCategory, StockTransaction
from .serializers import (
    ProductCategorySerializer,
    ProductSerializer,
    StockTransactionSerializer,
)
from .services import InsufficientStockError, record_stock_movement


class ProductCategoryViewSet(viewsets.ModelViewSet):
    queryset = ProductCategory.objects.select_related("parent").all()
    serializer_class = ProductCategorySerializer
    permission_classes = [IsDepartmentMember]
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
    permission_classes = [IsDepartmentMember]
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

    @action(detail=False, methods=["post"], url_path="import-csv")
    def import_csv(self, request):
        def validate_row(row):
            sku = row.get("sku", "")
            name = row.get("name", "")
            if not sku or not name:
                raise ValueError("Both 'sku' and 'name' are required.")
            purchase_price = parse_decimal(row.get("purchase_price", "0"), "purchase_price")
            selling_price = parse_decimal(row.get("selling_price", "0"), "selling_price")
            qty = parse_decimal(row.get("quantity_on_hand", "0"), "quantity_on_hand")
            reorder = parse_decimal(row.get("reorder_level", "0"), "reorder_level")
            is_dup = Product.objects.filter(sku__iexact=sku).exists()
            return (
                {
                    "sku": sku,
                    "code": row.get("code") or sku,
                    "name": name,
                    "uom": row.get("uom") or "PCS",
                    "purchase_price": str(purchase_price),
                    "selling_price": str(selling_price),
                    "quantity_on_hand": str(qty),
                    "reorder_level": str(reorder),
                },
                sku.lower(),
                is_dup,
            )

        def create_row(item, user):
            Product.objects.create(
                sku=item["sku"],
                code=item["code"],
                name=item["name"],
                uom=item["uom"],
                purchase_price=parse_decimal(item["purchase_price"], "purchase_price"),
                selling_price=parse_decimal(item["selling_price"], "selling_price"),
                quantity_on_hand=parse_decimal(item["quantity_on_hand"], "quantity_on_hand"),
                reorder_level=parse_decimal(item["reorder_level"], "reorder_level"),
            )

        return process_csv_import(
            request,
            required_columns=["sku", "name", "selling_price"],
            row_validator=validate_row,
            row_creator=create_row,
            resource_type="Product",
            audit_action="INVENTORY_PRODUCTS_CSV_IMPORTED",
        )


class CatalogOptionsView(APIView):
    """
    Narrowly scoped catalog reference endpoint for cross-department workflows
    (e.g. Sales order creation): exposes ONLY id, sku, name, unit_price, and is_available.
    Does not expose cost_price, reorder_level, or exact stock quantities.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        products = Product.objects.filter(is_active=True).order_by("name")
        return Response(
            [
                {
                    "id": str(p.id),
                    "sku": p.sku,
                    "name": p.name,
                    "unit_price": str(p.selling_price),
                    "is_available": p.quantity_on_hand > p.reserved_quantity,
                }
                for p in products
            ],
            status=status.HTTP_200_OK,
        )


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
