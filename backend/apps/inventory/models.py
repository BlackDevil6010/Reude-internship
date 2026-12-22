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
