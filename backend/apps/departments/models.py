import uuid

from django.db import models


class Department(models.Model):
    """Core operating department in REUDE TECHNOLOGIES."""

    class Code(models.TextChoices):
        SALES_MARKETING = "SALES_MARKETING", "Sales & Marketing"
        FINANCE = "FINANCE", "Finance"
        PROJECTS = "PROJECTS", "Project Management"
        INVENTORY = "INVENTORY", "Inventory Management"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(
        max_length=32,
        choices=Code.choices,
        unique=True,
        db_index=True,
    )
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    settings = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"
