from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.db.models.functions import Coalesce
from rest_framework import serializers

from apps.inventory.services import receive_stock

from .models import (
    GoodsReceipt,
    GoodsReceiptItem,
    PurchaseOrder,
    PurchaseOrderItem,
    PurchaseRequest,
    Supplier,
)


class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = [
            "id",
            "name",
            "contact_name",
            "contact_email",
            "phone",
            "address",
            "payment_terms",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class PurchaseRequestSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    requested_by_email = serializers.EmailField(
        source="requested_by.email", read_only=True, default=None
    )

    class Meta:
        model = PurchaseRequest
        fields = [
            "id",
            "request_number",
            "product",
            "product_sku",
            "product_name",
            "quantity",
            "estimated_cost",
            "status",
            "justification",
            "requested_by",
            "requested_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "request_number",
            "requested_by",
            "created_at",
            "updated_at",
        ]

    def validate_quantity(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value


class PurchaseOrderItemSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "quantity",
            "unit_cost",
            "line_total",
        ]
        read_only_fields = ["id", "line_total"]

    def validate_quantity(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value


class PurchaseOrderSerializer(serializers.ModelSerializer):
    items = PurchaseOrderItemSerializer(many=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "po_number",
            "purchase_request",
            "supplier",
            "supplier_name",
            "status",
            "total_amount",
            "expected_delivery",
            "notes",
            "created_by",
            "created_by_email",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "po_number",
            "total_amount",
            "created_by",
            "created_at",
            "updated_at",
        ]

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        po = PurchaseOrder.objects.create(**validated_data)
        for item_data in items_data:
            if "unit_cost" not in item_data or item_data["unit_cost"] is None:
                item_data["unit_cost"] = item_data["product"].purchase_price
            PurchaseOrderItem.objects.create(purchase_order=po, **item_data)
        po.recalculate_total()
        if po.purchase_request_id:
            PurchaseRequest.objects.filter(pk=po.purchase_request_id).update(
                status=PurchaseRequest.Status.ORDERED
            )
        return po

    @transaction.atomic
    def update(self, instance, validated_data):
        items_data = validated_data.pop("items", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                if "unit_cost" not in item_data or item_data["unit_cost"] is None:
                    item_data["unit_cost"] = item_data["product"].purchase_price
                PurchaseOrderItem.objects.create(purchase_order=instance, **item_data)
        instance.recalculate_total()
        return instance


class GoodsReceiptItemSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = GoodsReceiptItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "quantity_received",
        ]
        read_only_fields = ["id"]

    def validate_quantity_received(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity received must be greater than zero.")
        return value


class GoodsReceiptSerializer(serializers.ModelSerializer):
    items = GoodsReceiptItemSerializer(many=True)
    po_number = serializers.CharField(
        source="purchase_order.po_number", read_only=True
    )
    received_by_email = serializers.EmailField(
        source="received_by.email", read_only=True, default=None
    )

    class Meta:
        model = GoodsReceipt
        fields = [
            "id",
            "receipt_number",
            "purchase_order",
            "po_number",
            "received_by",
            "received_by_email",
            "received_at",
            "notes",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "receipt_number",
            "received_by",
            "created_at",
            "updated_at",
        ]

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        if not items_data:
            raise serializers.ValidationError(
                {"items": "At least one received item is required."}
            )
        po = PurchaseOrder.objects.select_for_update().get(
            pk=validated_data["purchase_order"].pk
        )
        if po.status == PurchaseOrder.Status.CANCELLED:
            raise serializers.ValidationError(
                "Cannot receive goods for a cancelled PurchaseOrder."
            )

        receipt = GoodsReceipt.objects.create(**validated_data)
        for item_data in items_data:
            gr_item = GoodsReceiptItem.objects.create(
                goods_receipt=receipt, **item_data
            )
            receive_stock(
                product_id=gr_item.product_id,
                quantity=gr_item.quantity_received,
                reference_type="GoodsReceipt",
                reference_id=str(receipt.id),
                performed_by=receipt.received_by,
                notes=f"Received via {receipt.receipt_number} (PO {po.po_number})",
            )

        # Update PurchaseOrder status based on ordered vs received quantities
        ordered_total = po.items.aggregate(
            total=Coalesce(Sum("quantity"), Decimal("0.00"))
        )["total"]
        received_total = GoodsReceiptItem.objects.filter(
            goods_receipt__purchase_order=po
        ).aggregate(total=Coalesce(Sum("quantity_received"), Decimal("0.00")))["total"]

        if ordered_total > Decimal("0.00") and received_total >= ordered_total:
            po.status = PurchaseOrder.Status.RECEIVED
        else:
            po.status = PurchaseOrder.Status.PARTIALLY_RECEIVED
        po.save(update_fields=["status", "updated_at"])

        return receipt
