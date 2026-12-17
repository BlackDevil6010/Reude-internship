import logging
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.inventory.services import (
    InsufficientStockError,
    fulfill_reserved_stock,
    release_stock,
    reserve_stock,
)

from .models import Customer, Lead, Opportunity, SalesOrder

logger = logging.getLogger("apps.sales")


@transaction.atomic
def convert_lead_to_customer_and_opportunity(
    *,
    lead: Lead,
    opportunity_title: str = "",
    estimated_value: Decimal = Decimal("0.00"),
    expected_close=None,
    owner=None,
) -> tuple[Customer, Opportunity]:
    """Convert a Lead into a Customer + Opportunity and update campaign conversions."""
    if lead.status == Lead.Status.CONVERTED:
        raise ValidationError("Lead has already been converted.")

    customer = Customer.objects.filter(email__iexact=lead.email).first()
    if not customer:
        customer = Customer.objects.create(
            company_name=lead.company or lead.full_name,
            contact_name=lead.full_name,
            email=lead.email,
            phone=lead.phone,
            status=Customer.Status.ACTIVE,
            account_manager=owner or lead.assigned_to,
        )

    opportunity = Opportunity.objects.create(
        title=opportunity_title or f"{customer.company_name} - New Opportunity",
        lead=lead,
        customer=customer,
        stage=Opportunity.Stage.QUALIFICATION,
        value=estimated_value,
        probability=40,
        expected_close=expected_close,
        owner=owner or lead.assigned_to,
    )

    lead.status = Lead.Status.CONVERTED
    lead.save(update_fields=["status", "updated_at"])

    if lead.campaign_id:
        lead.campaign.__class__.objects.filter(pk=lead.campaign_id).update(
            conversions=F("conversions") + 1
        )

    return customer, opportunity


@transaction.atomic
def confirm_sales_order(*, order: SalesOrder, user=None) -> SalesOrder:
    """
    Integration A (Confirm):
    Checks available stock (quantity_on_hand - reserved_quantity) for every item,
    reserves stock atomically, and transitions order DRAFT -> CONFIRMED.
    Raises InsufficientStockError / ValidationError if invalid or insufficient.
    """
    locked_order = SalesOrder.objects.select_for_update().get(pk=order.pk)
    if locked_order.status != SalesOrder.Status.DRAFT:
        raise ValidationError(
            f"Only DRAFT orders can be confirmed (current status: {locked_order.status})."
        )

    items = list(locked_order.items.select_related("product").all())
    if not items:
        raise ValidationError("Cannot confirm a SalesOrder with no line items.")

    for item in items:
        reserve_stock(
            product_id=item.product_id,
            quantity=item.quantity,
            reference_type="SalesOrder",
            reference_id=str(locked_order.id),
            performed_by=user,
            notes=f"Reserved for {locked_order.order_number}",
        )

    locked_order.status = SalesOrder.Status.CONFIRMED
    locked_order.confirmed_at = timezone.now()
    locked_order.recalculate_totals(save=False)
    locked_order.save(
        update_fields=["status", "confirmed_at", "subtotal", "total_amount", "updated_at"]
    )

    # Integration B: Auto-generate Finance Invoice for confirmed SalesOrder
    try:
        from apps.finance.services import create_invoice_from_sales_order
        from apps.notifications.models import Notification
        from apps.notifications.services import notify_department

        invoice = create_invoice_from_sales_order(
            sales_order_id=locked_order.id,
            customer_id=locked_order.customer_id,
            customer_name=locked_order.customer.company_name,
            customer_email=locked_order.customer.email,
            amount=locked_order.total_amount,
            created_by=user,
            notes=f"Auto-generated from Sales Order {locked_order.order_number}",
        )
        notify_department(
            "FINANCE",
            title=f"New Invoice {invoice.invoice_number}",
            message=f"Sales Order {locked_order.order_number} confirmed (${locked_order.total_amount}).",
            category=Notification.Category.INFO,
            link="/finance/invoices",
            reference_type="Invoice",
            reference_id=str(invoice.id),
        )
    except Exception as exc:
        logger.warning("Integration B (Sales->Finance invoice) skipped: %s", exc)

    return locked_order


@transaction.atomic
def cancel_sales_order(*, order: SalesOrder, user=None) -> SalesOrder:
    """
    Integration A (Cancel):
    Releases reserved stock if order was CONFIRMED, then marks CANCELLED.
    """
    locked_order = SalesOrder.objects.select_for_update().get(pk=order.pk)
    if locked_order.status == SalesOrder.Status.FULFILLED:
        raise ValidationError("Fulfilled orders cannot be cancelled.")
    if locked_order.status == SalesOrder.Status.CANCELLED:
        raise ValidationError("Order is already cancelled.")

    if locked_order.status == SalesOrder.Status.CONFIRMED:
        for item in locked_order.items.select_related("product").all():
            release_stock(
                product_id=item.product_id,
                quantity=item.quantity,
                reference_type="SalesOrder",
                reference_id=str(locked_order.id),
                performed_by=user,
                notes=f"Released on cancellation of {locked_order.order_number}",
            )

    locked_order.status = SalesOrder.Status.CANCELLED
    locked_order.save(update_fields=["status", "updated_at"])
    return locked_order


@transaction.atomic
def fulfill_sales_order(*, order: SalesOrder, user=None) -> tuple[SalesOrder, list[dict]]:
    """
    Integration A (Fulfill):
    Deducts quantity_on_hand & reserved_quantity, records StockTransaction (OUT),
    and performs low-stock check (available <= reorder_level) for each item.
    Returns (SalesOrder, low_stock_alerts).
    """
    locked_order = SalesOrder.objects.select_for_update().get(pk=order.pk)
    if locked_order.status != SalesOrder.Status.CONFIRMED:
        raise ValidationError(
            f"Only CONFIRMED orders can be fulfilled (current status: {locked_order.status})."
        )

    low_stock_alerts = []
    for item in locked_order.items.select_related("product").all():
        _, is_low = fulfill_reserved_stock(
            product_id=item.product_id,
            quantity=item.quantity,
            reference_type="SalesOrder",
            reference_id=str(locked_order.id),
            performed_by=user,
            notes=f"Fulfilled {locked_order.order_number}",
        )
        if is_low:
            item.product.refresh_from_db()
            low_stock_alerts.append(
                {
                    "product_id": str(item.product.id),
                    "sku": item.product.sku,
                    "name": item.product.name,
                    "available_quantity": str(item.product.available_quantity),
                    "reorder_level": str(item.product.reorder_level),
                }
            )
            logger.warning(
                "Low stock alert triggered for %s (%s): available=%s, reorder_level=%s",
                item.product.name,
                item.product.sku,
                item.product.available_quantity,
                item.product.reorder_level,
            )

    locked_order.status = SalesOrder.Status.FULFILLED
    locked_order.fulfilled_at = timezone.now()
    locked_order.save(update_fields=["status", "fulfilled_at", "updated_at"])
    return locked_order, low_stock_alerts
