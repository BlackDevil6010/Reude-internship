from decimal import Decimal

from rest_framework import serializers

from .models import Budget, Expense, FinancialTransaction, Invoice


class BudgetSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    remaining_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    utilization_pct = serializers.FloatField(read_only=True)

    class Meta:
        model = Budget
        fields = [
            "id",
            "department",
            "department_name",
            "department_code",
            "fiscal_year",
            "name",
            "allocated_amount",
            "spent_amount",
            "remaining_amount",
            "utilization_pct",
            "status",
            "notes",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "spent_amount", "created_by", "created_at", "updated_at"]

    def validate_allocated_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Allocated amount must be greater than zero.")
        return value


class InvoiceSerializer(serializers.ModelSerializer):
    balance_due = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True)

    class Meta:
        model = Invoice
        fields = [
            "id",
            "invoice_number",
            "customer_id",
            "customer_name",
            "customer_email",
            "sales_order_id",
            "amount",
            "paid_amount",
            "balance_due",
            "issue_date",
            "due_date",
            "status",
            "notes",
            "created_by",
            "created_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "paid_amount", "created_by", "created_at", "updated_at"]

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Invoice amount must be greater than zero.")
        return value


class RecordPaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    payment_method = serializers.CharField(
        max_length=50, required=False, default="BANK_TRANSFER"
    )
    description = serializers.CharField(required=False, allow_blank=True, default="")
    transaction_date = serializers.DateField(required=False)

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Payment amount must be greater than zero.")
        return value


class FinancialTransactionSerializer(serializers.ModelSerializer):
    recorded_by_email = serializers.EmailField(
        source="recorded_by.email", read_only=True
    )

    class Meta:
        model = FinancialTransaction
        fields = [
            "id",
            "reference_no",
            "transaction_type",
            "category",
            "amount",
            "reference_type",
            "reference_id",
            "invoice",
            "expense",
            "payment_method",
            "description",
            "transaction_date",
            "recorded_by",
            "recorded_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "recorded_by", "created_at", "updated_at"]

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Transaction amount must be greater than zero.")
        return value


class ExpenseSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    submitted_by_email = serializers.EmailField(
        source="submitted_by.email", read_only=True
    )
    approved_by_email = serializers.EmailField(
        source="approved_by.email", read_only=True
    )

    class Meta:
        model = Expense
        fields = [
            "id",
            "expense_number",
            "title",
            "category",
            "amount",
            "department",
            "department_name",
            "department_code",
            "budget",
            "project_id",
            "purchase_request_id",
            "status",
            "description",
            "expense_date",
            "submitted_by",
            "submitted_by_email",
            "approved_by",
            "approved_by_email",
            "approved_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "submitted_by",
            "approved_by",
            "approved_at",
            "rejection_reason",
            "created_at",
            "updated_at",
        ]

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value


class ExpenseRejectSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class ExpensePaySerializer(serializers.Serializer):
    payment_method = serializers.CharField(
        max_length=50, required=False, default="BANK_TRANSFER"
    )
    transaction_date = serializers.DateField(required=False)
