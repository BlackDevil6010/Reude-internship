from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from .models import (
    DailyStockSnapshot,
    InventoryInvoice,
    InventoryInvoiceItem,
    InventorySettings,
    Product,
    ProductCategory,
    SalesForecast,
    StockTransaction,
)


class ProductCategorySerializer(serializers.ModelSerializer):
    parent_name = serializers.CharField(source="parent.name", read_only=True, default=None)

    class Meta:
        model = ProductCategory
        fields = [
            "id",
            "name",
            "parent",
            "parent_name",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    available_quantity = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    is_low_stock = serializers.BooleanField(read_only=True)
    is_out_of_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "sku",
            "code",
            "name",
            "description",
            "category",
            "category_name",
            "uom",
            "purchase_price",
            "selling_price",
            "quantity_on_hand",
            "reserved_quantity",
            "available_quantity",
            "reorder_level",
            "supplier",
            "location",
            "is_low_stock",
            "is_out_of_stock",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "reserved_quantity", "created_at", "updated_at"]


class StockTransactionSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    performed_by_email = serializers.EmailField(
        source="performed_by.email", read_only=True, default=None
    )

    class Meta:
        model = StockTransaction
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "tx_type",
            "quantity",
            "reference_type",
            "reference_id",
            "notes",
            "performed_by",
            "performed_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "performed_by", "created_at", "updated_at"]


class DailyStockSnapshotSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    captured_by_email = serializers.EmailField(
        source="captured_by.email", read_only=True, default=None
    )

    class Meta:
        model = DailyStockSnapshot
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "snapshot_date",
            "opening_stock",
            "stock_in",
            "stock_out",
            "closing_stock",
            "notes",
            "captured_by",
            "captured_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "captured_by", "created_at", "updated_at"]


class InventoryInvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryInvoiceItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "unit",
            "quantity",
            "unit_price",
            "line_total",
        ]
        read_only_fields = ["id", "product_sku", "product_name", "line_total"]

    def validate_quantity(self, value):
        if value is None or value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value

    def validate_unit_price(self, value):
        if value is None or value < Decimal("0.00"):
            raise serializers.ValidationError("Unit price cannot be negative.")
        return value


class InventoryInvoiceSerializer(serializers.ModelSerializer):
    items = InventoryInvoiceItemSerializer(many=True)
    invoice_number = serializers.CharField(max_length=64, required=False, allow_blank=True)
    invoice_date = serializers.DateField(required=False, default=timezone.localdate)
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )

    class Meta:
        model = InventoryInvoice
        fields = [
            "id",
            "invoice_number",
            "invoice_date",
            "customer_name",
            "customer_email",
            "customer_phone",
            "customer_address",
            "subtotal",
            "tax_rate",
            "tax_amount",
            "discount_amount",
            "total_amount",
            "currency",
            "status",
            "payment_method",
            "notes",
            "stock_deducted",
            "items",
            "created_by",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "subtotal",
            "tax_amount",
            "total_amount",
            "stock_deducted",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def to_internal_value(self, data):
        if isinstance(data, dict) and isinstance(data.get("status"), str):
            data = dict(data)
            data["status"] = data["status"].strip().upper()
        return super().to_internal_value(data)

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("Invoice must include at least one item.")
        return value


class SalesForecastSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    submitted_by_email = serializers.EmailField(
        source="submitted_by.email", read_only=True, default=None
    )

    class Meta:
        model = SalesForecast
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "customer_segment",
            "expected_qty",
            "expected_date",
            "confidence",
            "status",
            "notes",
            "submitted_by",
            "submitted_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "submitted_by", "created_at", "updated_at"]

    def validate_expected_qty(self, value):
        if value is None or value <= Decimal("0.00"):
            raise serializers.ValidationError("Expected quantity must be greater than zero.")
        return value


class InventorySettingsSerializer(serializers.ModelSerializer):
    updated_by_email = serializers.EmailField(
        source="updated_by.email", read_only=True, default=None
    )

    class Meta:
        model = InventorySettings
        fields = [
            "id",
            "company_name",
            "tagline",
            "email",
            "phone",
            "address",
            "website",
            "tax_id",
            "invoice_prefix",
            "next_invoice_number",
            "default_tax_rate",
            "default_tax_label",
            "default_payment_terms",
            "default_notes",
            "default_reorder_level",
            "default_unit",
            "updated_by",
            "updated_by_email",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_by", "updated_at"]

