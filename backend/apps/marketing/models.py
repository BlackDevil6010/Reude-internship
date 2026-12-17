import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models


class Campaign(models.Model):
    """Marketing campaign with budget, spend, and conversion tracking."""

    class Channel(models.TextChoices):
        EMAIL = "EMAIL", "Email"
        SOCIAL = "SOCIAL", "Social Media"
        SEARCH = "SEARCH", "Search / SEM"
        EVENT = "EVENT", "Event / Trade Show"
        REFERRAL = "REFERRAL", "Referral"
        DIRECT = "DIRECT", "Direct Outreach"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        ACTIVE = "ACTIVE", "Active"
        PAUSED = "PAUSED", "Paused"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, db_index=True)
    channel = models.CharField(
        max_length=32,
        choices=Channel.choices,
        default=Channel.DIGITAL if hasattr(Channel, "DIGITAL") else Channel.SOCIAL,
        db_index=True,
    )
    budget = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    spent = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    leads_generated = models.PositiveIntegerField(default=0)
    conversions = models.PositiveIntegerField(default=0)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_campaigns",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def conversion_rate(self) -> Decimal:
        if self.leads_generated == 0:
            return Decimal("0.00")
        return (Decimal(self.conversions) / Decimal(self.leads_generated) * Decimal("100")).quantize(
            Decimal("0.01")
        )

    @property
    def cost_per_lead(self) -> Decimal:
        if self.leads_generated == 0:
            return Decimal("0.00")
        return (self.spent / Decimal(self.leads_generated)).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.name} ({self.channel})"
