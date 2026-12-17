from decimal import Decimal
import uuid

from django.conf import settings
from django.db import models


class MasterDataConfig(models.Model):
    """Shared company-wide baseline configuration consumed by all departments."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company_name = models.CharField(max_length=200, default="REUDE TECHNOLOGIES")
    company_email = models.EmailField(default="info@reudetech.com")
    company_address = models.TextField(blank=True, default="")
    tax_id = models.CharField(max_length=64, blank=True, default="")
    currency = models.CharField(max_length=10, default="USD")
    default_tax_rate = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("0.00")
    )
    fiscal_year_start = models.CharField(max_length=10, default="01-01")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="updated_master_data",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Master Data Configuration"

    def __str__(self):
        return f"{self.company_name} ({self.currency})"


class SystemSetting(models.Model):
    """Global system configuration key-value store managed by Super Admin."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    key = models.CharField(max_length=100, unique=True, db_index=True)
    value = models.JSONField(default=dict)
    description = models.TextField(blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="updated_settings",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return self.key
