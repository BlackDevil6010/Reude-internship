from rest_framework import serializers

from .models import DailyStockSnapshot, Product, ProductCategory, StockTransaction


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
