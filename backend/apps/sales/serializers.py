from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.db.models.functions import Coalesce
from rest_framework import serializers

from .models import (
    Customer,
    Lead,
    Opportunity,
    SalesOrder,
    SalesOrderItem,
    SalesRecord,
    SalesTarget,
)


class CustomerSerializer(serializers.ModelSerializer):
    account_manager_email = serializers.EmailField(
        source="account_manager.email", read_only=True, default=None
    )

    class Meta:
        model = Customer
        fields = [
            "id",
            "company_name",
            "contact_name",
            "email",
            "phone",
            "address",
            "status",
            "account_manager",
            "account_manager_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class LeadSerializer(serializers.ModelSerializer):
    campaign_name = serializers.CharField(
        source="campaign.name", read_only=True, default=None
    )
    assigned_to_email = serializers.EmailField(
        source="assigned_to.email", read_only=True, default=None
    )

    class Meta:
        model = Lead
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "company",
            "source",
            "campaign",
            "campaign_name",
            "status",
            "assigned_to",
            "assigned_to_email",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class OpportunitySerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        source="customer.company_name", read_only=True
    )
    lead_name = serializers.CharField(
        source="lead.full_name", read_only=True, default=None
    )
    owner_email = serializers.EmailField(
        source="owner.email", read_only=True, default=None
    )

    class Meta:
        model = Opportunity
        fields = [
            "id",
            "title",
            "lead",
            "lead_name",
            "customer",
            "customer_name",
            "stage",
            "value",
            "probability",
            "expected_close",
            "owner",
            "owner_email",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class SalesOrderItemSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = SalesOrderItem
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "quantity",
            "unit_price",
            "line_total",
        ]
        read_only_fields = ["id", "line_total"]

    def validate_quantity(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Quantity must be greater than zero.")
        return value


class SalesOrderSerializer(serializers.ModelSerializer):
    items = SalesOrderItemSerializer(many=True)
    customer_name = serializers.CharField(
        source="customer.company_name", read_only=True
    )
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )

    class Meta:
        model = SalesOrder
        fields = [
            "id",
            "order_number",
            "customer",
            "customer_name",
            "opportunity",
            "status",
            "subtotal",
            "tax_amount",
            "total_amount",
            "notes",
            "created_by",
            "created_by_email",
            "ordered_at",
            "confirmed_at",
            "fulfilled_at",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "order_number",
            "status",
            "subtotal",
            "total_amount",
            "created_by",
            "confirmed_at",
            "fulfilled_at",
            "created_at",
            "updated_at",
        ]

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        order = SalesOrder.objects.create(**validated_data)
        for item_data in items_data:
            if "unit_price" not in item_data or item_data["unit_price"] is None:
                item_data["unit_price"] = item_data["product"].selling_price
            SalesOrderItem.objects.create(sales_order=order, **item_data)
        order.recalculate_totals()
        return order

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.status != SalesOrder.Status.DRAFT:
            raise serializers.ValidationError(
                "Only DRAFT sales orders can be modified."
            )
        items_data = validated_data.pop("items", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                if "unit_price" not in item_data or item_data["unit_price"] is None:
                    item_data["unit_price"] = item_data["product"].selling_price
                SalesOrderItem.objects.create(sales_order=instance, **item_data)
        instance.recalculate_totals()
        return instance


class SalesRecordSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        source="customer.company_name", read_only=True
    )
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=None
    )

    class Meta:
        model = SalesRecord
        fields = [
            "id",
            "customer",
            "customer_name",
            "sale_date",
            "amount",
            "status",
            "description",
            "created_by",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]

    def validate_amount(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Amount cannot be negative.")
        return value


class SalesTargetSerializer(serializers.ModelSerializer):
    assigned_to_email = serializers.EmailField(
        source="assigned_to.email", read_only=True, default=None
    )
    attainment_percentage = serializers.DecimalField(
        max_digits=7, decimal_places=2, read_only=True
    )
    actual_revenue = serializers.SerializerMethodField()
    remaining_amount = serializers.SerializerMethodField()
    achievement_percentage = serializers.SerializerMethodField()

    class Meta:
        model = SalesTarget
        fields = [
            "id",
            "title",
            "period_start",
            "period_end",
            "target_amount",
            "achieved_amount",
            "attainment_percentage",
            "actual_revenue",
            "remaining_amount",
            "achievement_percentage",
            "assigned_to",
            "assigned_to_email",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def _get_actual_revenue_decimal(self, obj: SalesTarget) -> Decimal:
        cache_attr = "_cached_actual_revenue"
        if hasattr(obj, cache_attr):
            return getattr(obj, cache_attr)

        records_total = SalesRecord.objects.filter(
            status=SalesRecord.Status.COMPLETED,
            sale_date__gte=obj.period_start,
            sale_date__lte=obj.period_end,
        ).aggregate(total=Coalesce(Sum("amount"), Decimal("0.00")))["total"]

        orders_total = SalesOrder.objects.filter(
            status__in=[SalesOrder.Status.CONFIRMED, SalesOrder.Status.FULFILLED],
            ordered_at__date__gte=obj.period_start,
            ordered_at__date__lte=obj.period_end,
        ).aggregate(total=Coalesce(Sum("total_amount"), Decimal("0.00")))["total"]

        computed = records_total + orders_total
        if computed > Decimal("0.00"):
            actual = computed
        elif obj.achieved_amount and obj.achieved_amount > Decimal("0.00"):
            actual = obj.achieved_amount
        else:
            actual = Decimal("0.00")

        actual = actual.quantize(Decimal("0.01"))
        setattr(obj, cache_attr, actual)
        return actual

    def get_actual_revenue(self, obj: SalesTarget) -> str:
        return str(self._get_actual_revenue_decimal(obj))

    def get_remaining_amount(self, obj: SalesTarget) -> str:
        actual = self._get_actual_revenue_decimal(obj)
        remaining = max(obj.target_amount - actual, Decimal("0.00")).quantize(
            Decimal("0.01")
        )
        return str(remaining)

    def get_achievement_percentage(self, obj: SalesTarget) -> str:
        if not obj.target_amount or obj.target_amount <= Decimal("0.00"):
            return "0.00"
        actual = self._get_actual_revenue_decimal(obj)
        pct = ((actual / obj.target_amount) * Decimal("100")).quantize(
            Decimal("0.01")
        )
        return str(pct)
