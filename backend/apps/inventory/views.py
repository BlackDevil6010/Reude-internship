from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import DecimalField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDepartmentMember
from apps.departments.csv_import import parse_decimal, process_csv_import
from apps.procurement.models import PurchaseRequest
from apps.projects.models import ProjectMaterialRequest
from apps.sales.models import SalesOrder, SalesOrderItem

from .models import DailyStockSnapshot, Product, ProductCategory, StockTransaction
from .serializers import (
    DailyStockSnapshotSerializer,
    ProductCategorySerializer,
    ProductSerializer,
    StockTransactionSerializer,
)
from .services import (
    InsufficientStockError,
    issue_project_material_request,
    record_stock_movement,
    reserve_project_material_request,
)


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


def _classify_tx_delta(tx: StockTransaction) -> tuple[Decimal, Decimal]:
    """Return (stock_in, stock_out) contribution for a single StockTransaction."""
    qty = abs(tx.quantity or Decimal("0.00"))
    if tx.tx_type == StockTransaction.TxType.IN:
        return qty, Decimal("0.00")
    if tx.tx_type == StockTransaction.TxType.OUT:
        return Decimal("0.00"), qty
    if tx.tx_type == StockTransaction.TxType.ADJUSTMENT:
        if (tx.quantity or Decimal("0.00")) >= Decimal("0.00"):
            return qty, Decimal("0.00")
        return Decimal("0.00"), qty
    return Decimal("0.00"), Decimal("0.00")


class DailyStockPlanningView(APIView):
    """Daily stock movement series and captured end-of-day snapshots."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        try:
            raw_days = int(request.query_params.get("days", 14))
        except (TypeError, ValueError):
            raw_days = 14
        days = min(90, max(7, raw_days))

        product_id = request.query_params.get("product")
        products_qs = Product.objects.filter(is_active=True)
        tx_qs = StockTransaction.objects.all()
        snap_qs = DailyStockSnapshot.objects.select_related("product", "captured_by").all()

        if product_id:
            products_qs = products_qs.filter(pk=product_id)
            tx_qs = tx_qs.filter(product_id=product_id)
            snap_qs = snap_qs.filter(product_id=product_id)

        totals = products_qs.aggregate(
            total_on_hand=Coalesce(Sum("quantity_on_hand"), Decimal("0.00")),
            total_reserved=Coalesce(Sum("reserved_quantity"), Decimal("0.00")),
        )
        total_on_hand_now = totals["total_on_hand"]
        total_reserved_now = totals["total_reserved"]

        today = timezone.localdate()
        start_date = today - timedelta(days=days - 1)

        day_map = {}
        for i in range(days - 1, -1, -1):
            d = today - timedelta(days=i)
            key = d.isoformat()
            day_map[key] = {
                "date": key,
                "stock_in": Decimal("0.00"),
                "stock_out": Decimal("0.00"),
                "tx_count": 0,
                "snapshot_closing": None,
                "snapshot_opening": None,
                "has_snapshot": False,
            }

        for tx in tx_qs.filter(created_at__date__gte=start_date, created_at__date__lte=today):
            tx_date = timezone.localtime(tx.created_at).date().isoformat()
            entry = day_map.get(tx_date)
            if not entry:
                continue
            s_in, s_out = _classify_tx_delta(tx)
            entry["stock_in"] += s_in
            entry["stock_out"] += s_out
            entry["tx_count"] += 1

        recent_snapshots = list(snap_qs.order_by("-snapshot_date")[:120])
        for snap in recent_snapshots:
            key = snap.snapshot_date.isoformat()
            if key in day_map:
                entry = day_map[key]
                entry["has_snapshot"] = True
                entry["snapshot_closing"] = (entry["snapshot_closing"] or Decimal("0.00")) + snap.closing_stock
                entry["snapshot_opening"] = (entry["snapshot_opening"] or Decimal("0.00")) + snap.opening_stock

        series = list(day_map.values())
        running_close = total_on_hand_now
        for i in range(len(series) - 1, -1, -1):
            day = series[i]
            net_change = day["stock_in"] - day["stock_out"]
            closing = (
                day["snapshot_closing"]
                if day["snapshot_closing"] is not None
                else running_close
            )
            opening = (
                day["snapshot_opening"]
                if day["snapshot_opening"] is not None
                else max(Decimal("0.00"), closing - net_change)
            )
            day["opening_stock"] = str(opening)
            day["stock_in"] = str(day["stock_in"])
            day["stock_out"] = str(day["stock_out"])
            day["net_change"] = str(net_change)
            day["closing_stock"] = str(closing)
            day["available_stock"] = str(max(Decimal("0.00"), closing - total_reserved_now))
            day.pop("snapshot_closing", None)
            day.pop("snapshot_opening", None)
            running_close = opening

        return Response(
            {
                "days": days,
                "daily": series,
                "snapshots": DailyStockSnapshotSerializer(recent_snapshots, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class DailyStockSnapshotCreateView(APIView):
    """Capture or update a DailyStockSnapshot for a product (or all active products)."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def post(self, request):
        raw_date = request.data.get("snapshot_date") or request.data.get("date")
        if raw_date:
            try:
                snapshot_date = date.fromisoformat(str(raw_date)[:10])
            except ValueError:
                return Response(
                    {"detail": "Invalid snapshot_date format. Use YYYY-MM-DD."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            snapshot_date = timezone.localdate()

        notes = str(request.data.get("notes") or "End-of-day stock snapshot").strip()
        product_id = request.data.get("product") or request.data.get("product_id")

        if product_id:
            try:
                products = [Product.objects.get(pk=product_id)]
            except Product.DoesNotExist:
                return Response(
                    {"detail": "Product not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            products = list(Product.objects.filter(is_active=True).order_by("sku"))

        created_snapshots = []
        for product in products:
            day_txs = StockTransaction.objects.filter(
                product=product, created_at__date=snapshot_date
            )
            computed_in = Decimal("0.00")
            computed_out = Decimal("0.00")
            for tx in day_txs:
                s_in, s_out = _classify_tx_delta(tx)
                computed_in += s_in
                computed_out += s_out

            if product_id and request.data.get("stock_in") is not None:
                stock_in = Decimal(str(request.data["stock_in"]))
            else:
                stock_in = computed_in

            if product_id and request.data.get("stock_out") is not None:
                stock_out = Decimal(str(request.data["stock_out"]))
            else:
                stock_out = computed_out

            if product_id and request.data.get("closing_stock") is not None:
                closing_stock = Decimal(str(request.data["closing_stock"]))
            else:
                closing_stock = product.quantity_on_hand

            if product_id and request.data.get("opening_stock") is not None:
                opening_stock = Decimal(str(request.data["opening_stock"]))
            else:
                opening_stock = max(
                    Decimal("0.00"), closing_stock - (stock_in - stock_out)
                )

            snap, _ = DailyStockSnapshot.objects.update_or_create(
                product=product,
                snapshot_date=snapshot_date,
                defaults={
                    "opening_stock": opening_stock,
                    "stock_in": stock_in,
                    "stock_out": stock_out,
                    "closing_stock": closing_stock,
                    "notes": notes,
                    "captured_by": request.user,
                },
            )
            created_snapshots.append(snap)

        return Response(
            {
                "count": len(created_snapshots),
                "snapshots": DailyStockSnapshotSerializer(created_snapshots, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )


class WeeklyStockPlanningView(APIView):
    """Weekly aggregated stock IN/OUT/net movement summary."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        tx_qs = StockTransaction.objects.order_by("-created_at")
        product_id = request.query_params.get("product")
        if product_id:
            tx_qs = tx_qs.filter(product_id=product_id)

        week_map = {}
        for tx in tx_qs[:2000]:
            local_d = timezone.localtime(tx.created_at).date()
            monday = local_d - timedelta(days=local_d.weekday())
            week_key = monday.isoformat()
            if week_key not in week_map:
                week_map[week_key] = {
                    "week_start": week_key,
                    "total_in": Decimal("0.00"),
                    "total_out": Decimal("0.00"),
                    "tx_count": 0,
                }
            entry = week_map[week_key]
            s_in, s_out = _classify_tx_delta(tx)
            entry["total_in"] += s_in
            entry["total_out"] += s_out
            entry["tx_count"] += 1

        weeks = []
        for week_key in sorted(week_map.keys()):
            entry = week_map[week_key]
            net = entry["total_in"] - entry["total_out"]
            weeks.append(
                {
                    "week_start": entry["week_start"],
                    "total_in": str(entry["total_in"]),
                    "total_out": str(entry["total_out"]),
                    "net_change": str(net),
                    "tx_count": entry["tx_count"],
                }
            )

        return Response({"weeks": weeks}, status=status.HTTP_200_OK)


class DemandPlanningView(APIView):
    """
    Demand planning computed from Product, StockTransaction, SalesOrderItem,
    and PurchaseRequest records.
    """

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        products = Product.objects.filter(is_active=True).select_related("category").order_by("sku")

        # SalesOrderItem demand: DRAFT (unreserved) + CONFIRMED (reserved)
        sales_rows = (
            SalesOrderItem.objects.filter(
                sales_order__status__in=[
                    SalesOrder.Status.DRAFT,
                    SalesOrder.Status.CONFIRMED,
                ]
            )
            .values("product_id", "sales_order__status")
            .annotate(total_qty=Coalesce(Sum("quantity"), Decimal("0.00")))
        )
        sales_demand_by_pid = {}
        unreserved_sales_by_pid = {}
        for row in sales_rows:
            pid = row["product_id"]
            qty = row["total_qty"]
            sales_demand_by_pid[pid] = sales_demand_by_pid.get(pid, Decimal("0.00")) + qty
            if row["sales_order__status"] == SalesOrder.Status.DRAFT:
                unreserved_sales_by_pid[pid] = (
                    unreserved_sales_by_pid.get(pid, Decimal("0.00")) + qty
                )

        # Open PurchaseRequests (incoming supply)
        pr_rows = (
            PurchaseRequest.objects.filter(
                status__in=[
                    PurchaseRequest.Status.PENDING_APPROVAL,
                    PurchaseRequest.Status.APPROVED,
                    PurchaseRequest.Status.ORDERED,
                ]
            )
            .values("product_id")
            .annotate(total_qty=Coalesce(Sum("quantity"), Decimal("0.00")))
        )
        incoming_pr_by_pid = {row["product_id"]: row["total_qty"] for row in pr_rows}

        # Recent 30-day OUT StockTransactions
        thirty_days_ago = timezone.now() - timedelta(days=30)
        out_tx_rows = (
            StockTransaction.objects.filter(
                tx_type=StockTransaction.TxType.OUT,
                created_at__gte=thirty_days_ago,
            )
            .values("product_id")
            .annotate(total_qty=Coalesce(Sum("quantity"), Decimal("0.00")))
        )
        recent_out_by_pid = {row["product_id"]: row["total_qty"] for row in out_tx_rows}

        items = []
        for p in products:
            on_hand = p.quantity_on_hand
            reserved = p.reserved_quantity
            available = max(Decimal("0.00"), on_hand - reserved)
            reorder_level = p.reorder_level
            sales_demand = sales_demand_by_pid.get(p.id, Decimal("0.00"))
            unreserved_demand = unreserved_sales_by_pid.get(p.id, Decimal("0.00"))
            incoming_pr = incoming_pr_by_pid.get(p.id, Decimal("0.00"))
            recent_out_30d = recent_out_by_pid.get(p.id, Decimal("0.00"))
            shortfall = max(Decimal("0.00"), unreserved_demand - available)
            recommended_reorder = max(
                Decimal("0.00"),
                unreserved_demand + reorder_level - available - incoming_pr,
            )
            items.append(
                {
                    "product_id": str(p.id),
                    "sku": p.sku,
                    "name": p.name,
                    "category_name": p.category.name if p.category else None,
                    "on_hand": str(on_hand),
                    "reserved": str(reserved),
                    "available": str(available),
                    "reorder_level": str(reorder_level),
                    "sales_demand": str(sales_demand),
                    "unreserved_demand": str(unreserved_demand),
                    "incoming_pr": str(incoming_pr),
                    "recent_out_30d": str(recent_out_30d),
                    "shortfall": str(shortfall),
                    "recommended_reorder": str(recommended_reorder),
                }
            )

        return Response({"count": len(items), "items": items}, status=status.HTTP_200_OK)


def _serialize_project_request(req: ProjectMaterialRequest) -> dict:
    """
    Narrowly scoped cross-department payload for Inventory.
    Excludes client, financial, and project-internal fields.
    """
    return {
        "id": str(req.id),
        "request_number": req.request_number,
        "project_name": req.project.name,
        "product_sku": req.product_sku,
        "product_name": req.product_name,
        "quantity": str(req.quantity),
        "needed_by": req.needed_by.isoformat() if req.needed_by else None,
        "status": req.status,
        "created_at": req.created_at.isoformat(),
    }


class InventoryProjectRequestsView(APIView):
    """
    Narrowly scoped project material requests queue for Inventory:
    exposes ONLY {id, request_number, project_name, product_sku, product_name,
    quantity, needed_by, status, created_at}.
    """

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def get(self, request):
        qs = ProjectMaterialRequest.objects.select_related("project").order_by(
            "-created_at"
        )
        req_status = request.query_params.get("status")
        if req_status:
            qs = qs.filter(status=req_status)
        return Response(
            [_serialize_project_request(r) for r in qs],
            status=status.HTTP_200_OK,
        )


class InventoryProjectRequestActionView(APIView):
    """Allow Inventory to reserve or issue stock for a ProjectMaterialRequest."""

    permission_classes = [IsDepartmentMember]
    department_code = "INVENTORY"

    def post(self, request, pk, action_type=None):
        try:
            if action_type == "reserve":
                material_req = reserve_project_material_request(
                    request_id=pk, performed_by=request.user
                )
            elif action_type == "issue":
                material_req = issue_project_material_request(
                    request_id=pk, performed_by=request.user
                )
            else:
                return Response(
                    {"detail": "Unsupported action."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except ProjectMaterialRequest.DoesNotExist:
            return Response(
                {"detail": "Material request not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        except (InsufficientStockError, DjangoValidationError) as exc:
            return Response(
                {"detail": getattr(exc, "message", str(exc))},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            _serialize_project_request(material_req),
            status=status.HTTP_200_OK,
        )
