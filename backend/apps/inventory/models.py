import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models


class ProductCategory(models.Model):
    """Hierarchical product category for inventory classification."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120, unique=True, db_index=True)
    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subcategories",
    )
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Product Categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Product(models.Model):
    """Inventory product / SKU with on-hand and reserved stock tracking."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sku = models.CharField(max_length=64, unique=True, db_index=True)
    code = models.CharField(max_length=64, unique=True, db_index=True, blank=True)
    name = models.CharField(max_length=200, db_index=True)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        ProductCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products",
    )
    uom = models.CharField(max_length=32, default="PCS")
    purchase_price = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    selling_price = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    quantity_on_hand = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    reserved_quantity = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    reorder_level = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    supplier = models.CharField(max_length=255, blank=True, default="")
    location = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = self.sku
        super().save(*args, **kwargs)

    @property
    def available_quantity(self) -> Decimal:
        return self.quantity_on_hand - self.reserved_quantity

    @property
    def is_low_stock(self) -> bool:
        return self.available_quantity <= self.reorder_level

    @property
    def is_out_of_stock(self) -> bool:
        return self.available_quantity <= Decimal("0.00")

    def __str__(self):
        return f"{self.sku} - {self.name}"


class StockTransaction(models.Model):
    """Immutable ledger of all stock movements and reservations."""

    class TxType(models.TextChoices):
        IN = "IN", "Stock In"
        OUT = "OUT", "Stock Out"
        ADJUSTMENT = "ADJUSTMENT", "Adjustment"
        TRANSFER = "TRANSFER", "Transfer"
        RESERVE = "RESERVE", "Reserve"
        RELEASE = "RELEASE", "Release"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="stock_transactions",
    )
    tx_type = models.CharField(
        max_length=20,
        choices=TxType.choices,
        db_index=True,
    )
    quantity = models.DecimalField(max_digits=14, decimal_places=2)
    reference_type = models.CharField(max_length=64, blank=True, db_index=True)
    reference_id = models.CharField(max_length=64, blank=True, db_index=True)
    notes = models.TextField(blank=True)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_transactions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.tx_type} {self.quantity} of {self.product.sku}"


class DailyStockSnapshot(models.Model):
    """End-of-day stock snapshot per product for daily/weekly planning."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="daily_snapshots",
    )
    snapshot_date = models.DateField(db_index=True)
    opening_stock = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    stock_in = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    stock_out = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    closing_stock = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    notes = models.TextField(blank=True)
    captured_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="daily_stock_snapshots",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-snapshot_date", "product__sku"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "snapshot_date"],
                name="unique_daily_stock_snapshot_product_date",
            )
        ]

    def __str__(self):
        return f"{self.product.sku} @ {self.snapshot_date} (close: {self.closing_stock})"


class InventoryInvoice(models.Model):
    """Dispatch / sales invoice created by Inventory that atomically deducts/restores stock."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        CANCELLED = "CANCELLED", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(max_length=64, unique=True, db_index=True)
    invoice_date = models.DateField(db_index=True)
    customer_name = models.CharField(max_length=255)
    customer_email = models.CharField(max_length=255, blank=True, default="")
    customer_phone = models.CharField(max_length=64, blank=True, default="")
    customer_address = models.TextField(blank=True, default="")
    subtotal = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    tax_rate = models.DecimalField(
        max_digits=6, decimal_places=2, default=Decimal("0.00")
    )
    tax_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    discount_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    total_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    currency = models.CharField(max_length=12, default="INR")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    payment_method = models.CharField(max_length=100, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    stock_deducted = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_invoices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.invoice_number} - {self.customer_name} ({self.status})"


class InventoryInvoiceItem(models.Model):
    """Line item belonging to an InventoryInvoice."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice = models.ForeignKey(
        InventoryInvoice,
        on_delete=models.CASCADE,
        related_name="items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="invoice_items",
    )
    product_sku = models.CharField(max_length=64, blank=True, default="")
    product_name = models.CharField(max_length=200, blank=True, default="")
    unit = models.CharField(max_length=32, default="pcs")
    quantity = models.DecimalField(max_digits=14, decimal_places=2)
    unit_price = models.DecimalField(max_digits=14, decimal_places=2)
    line_total = models.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        ordering = ["id"]

    def save(self, *args, **kwargs):
        if self.product_id:
            if not self.product_sku:
                self.product_sku = self.product.sku
            if not self.product_name:
                self.product_name = self.product.name
        self.line_total = (self.quantity or Decimal("0.00")) * (
            self.unit_price or Decimal("0.00")
        )
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.product_sku} x {self.quantity}"


class SalesForecast(models.Model):
    """Early S&OP demand forecast signal for inventory planning."""

    class Confidence(models.TextChoices):
        HIGH = "HIGH", "High"
        MEDIUM = "MEDIUM", "Medium"
        LOW = "LOW", "Low"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        CONVERTED = "CONVERTED", "Converted"
        ARCHIVED = "ARCHIVED", "Archived"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="sales_forecasts",
    )
    customer_segment = models.CharField(max_length=255, default="Enterprise Sales")
    expected_qty = models.DecimalField(max_digits=14, decimal_places=2)
    expected_date = models.DateField(db_index=True)
    confidence = models.CharField(
        max_length=16,
        choices=Confidence.choices,
        default=Confidence.MEDIUM,
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    notes = models.TextField(blank=True, default="")
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sales_forecasts",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Forecast {self.product.sku} x {self.expected_qty} ({self.status})"


class InventorySettings(models.Model):
    """Singleton org-wide inventory and invoice settings."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    singleton_key = models.CharField(max_length=32, unique=True, default="default")
    company_name = models.CharField(
        max_length=255, default="REUDE Technologies Private Limited"
    )
    tagline = models.CharField(
        max_length=255,
        blank=True,
        default="Engineering & Advanced Hardware Systems",
    )
    email = models.CharField(max_length=255, blank=True, default="contact@reude.in")
    phone = models.CharField(max_length=64, blank=True, default="+91 44 2847 1920")
    address = models.TextField(
        blank=True,
        default="REUDE Tech Park, Guindy Industrial Estate, Chennai, Tamil Nadu 600032",
    )
    website = models.CharField(max_length=255, blank=True, default="https://reude.in/")
    tax_id = models.CharField(
        max_length=64, blank=True, default="GSTIN33AABCR1234F1Z8"
    )
    invoice_prefix = models.CharField(max_length=32, default="INV-")
    next_invoice_number = models.PositiveIntegerField(default=1001)
    default_tax_rate = models.DecimalField(
        max_digits=6, decimal_places=2, default=Decimal("18.00")
    )
    default_tax_label = models.CharField(max_length=32, default="GST")
    default_payment_terms = models.CharField(
        max_length=120, default="Due on Receipt"
    )
    default_notes = models.TextField(
        blank=True,
        default=(
            "Goods once sold cannot be returned without prior written authorization. "
            "Payment accepted via RTGS/NEFT or corporate card."
        ),
    )
    default_reorder_level = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("5.00")
    )
    default_unit = models.CharField(max_length=32, default="units")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_settings_updates",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Inventory Settings"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(singleton_key="default")
        return obj

    def __str__(self):
        return f"InventorySettings ({self.company_name})"

