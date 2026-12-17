import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


def _generate_code(prefix: str) -> str:
    date_part = timezone.localdate().strftime("%Y%m%d")
    short_uuid = uuid.uuid4().hex[:6].upper()
    return f"{prefix}-{date_part}-{short_uuid}"


class Budget(models.Model):
    """Departmental budget allocation and spend tracking per fiscal year."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        ACTIVE = "ACTIVE", "Active"
        EXHAUSTED = "EXHAUSTED", "Exhausted"
        CLOSED = "CLOSED", "Closed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="budgets",
    )
    fiscal_year = models.CharField(max_length=16, db_index=True)
    name = models.CharField(max_length=150, blank=True)
    allocated_amount = models.DecimalField(max_digits=14, decimal_places=2)
    spent_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_budgets",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-fiscal_year", "department__name"]
        indexes = [
            models.Index(fields=["department", "fiscal_year"]),
        ]

    def __str__(self):
        label = self.name or self.department.name
        return f"{label} ({self.fiscal_year})"

    @property
    def remaining_amount(self) -> Decimal:
        return self.allocated_amount - self.spent_amount

    @property
    def utilization_pct(self) -> float:
        if not self.allocated_amount:
            return 0.0
        return round(float((self.spent_amount / self.allocated_amount) * 100), 2)


class Invoice(models.Model):
    """Customer invoice (standalone or generated from a confirmed SalesOrder)."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SENT = "SENT", "Sent"
        PARTIAL = "PARTIAL", "Partially Paid"
        PAID = "PAID", "Paid"
        OVERDUE = "OVERDUE", "Overdue"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(
        max_length=50, unique=True, db_index=True, blank=True
    )
    customer_id = models.UUIDField(null=True, blank=True, db_index=True)
    customer_name = models.CharField(max_length=200)
    customer_email = models.EmailField(blank=True)
    sales_order_id = models.UUIDField(null=True, blank=True, db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    paid_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    issue_date = models.DateField(default=timezone.localdate)
    due_date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_invoices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.invoice_number:
            self.invoice_number = _generate_code("INV")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.invoice_number} - {self.customer_name}"

    @property
    def balance_due(self) -> Decimal:
        remaining = self.amount - self.paid_amount
        return remaining if remaining > Decimal("0.00") else Decimal("0.00")


class Expense(models.Model):
    """Operational, procurement, or project expense claim."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        PAID = "PAID", "Paid"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expense_number = models.CharField(
        max_length=50, unique=True, db_index=True, blank=True
    )
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=100, db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="expenses",
    )
    budget = models.ForeignKey(
        Budget,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="expenses",
    )
    project_id = models.UUIDField(null=True, blank=True, db_index=True)
    purchase_request_id = models.UUIDField(null=True, blank=True, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    description = models.TextField(blank=True)
    expense_date = models.DateField(default=timezone.localdate)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="submitted_expenses",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="approved_expenses",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.expense_number:
            self.expense_number = _generate_code("EXP")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.expense_number} - {self.title}"


class FinancialTransaction(models.Model):
    """Immutable financial ledger entry (INCOME or EXPENSE)."""

    class TransactionType(models.TextChoices):
        INCOME = "INCOME", "Income"
        EXPENSE = "EXPENSE", "Expense"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference_no = models.CharField(
        max_length=64, unique=True, db_index=True, blank=True
    )
    transaction_type = models.CharField(
        max_length=20,
        choices=TransactionType.choices,
        db_index=True,
    )
    category = models.CharField(max_length=100, db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    reference_type = models.CharField(max_length=50, blank=True, db_index=True)
    reference_id = models.UUIDField(null=True, blank=True, db_index=True)
    invoice = models.ForeignKey(
        Invoice,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="transactions",
    )
    expense = models.ForeignKey(
        Expense,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="transactions",
    )
    payment_method = models.CharField(max_length=50, blank=True, default="BANK_TRANSFER")
    description = models.TextField(blank=True)
    transaction_date = models.DateField(default=timezone.localdate, db_index=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recorded_transactions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-transaction_date", "-created_at"]

    def save(self, *args, **kwargs):
        if not self.reference_no:
            self.reference_no = _generate_code("TXN")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.reference_no} ({self.transaction_type}: {self.amount})"
