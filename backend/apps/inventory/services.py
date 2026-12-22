from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F

from .models import Product, StockTransaction


class InsufficientStockError(ValidationError):
    """Raised when available stock is insufficient for reservation or deduction."""


@transaction.atomic
def reserve_stock(
    *,
    product_id,
    quantity: Decimal,
    reference_type: str = "SalesOrder",
    reference_id: str = "",
    performed_by=None,
    notes: str = "",
) -> StockTransaction:
    """Lock product row, verify available stock, and increment reserved_quantity."""
    if quantity <= Decimal("0.00"):
        raise ValidationError("Reservation quantity must be greater than zero.")

    product = Product.objects.select_for_update().get(pk=product_id)
    available = product.quantity_on_hand - product.reserved_quantity
    if available < quantity:
        raise InsufficientStockError(
            f"Insufficient available stock for '{product.name}' ({product.sku}): "
            f"available {available}, requested {quantity}."
        )

    product.reserved_quantity = F("reserved_quantity") + quantity
    product.save(update_fields=["reserved_quantity", "updated_at"])

    return StockTransaction.objects.create(
        product=product,
        tx_type=StockTransaction.TxType.RESERVE,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=str(reference_id),
        notes=notes,
        performed_by=performed_by,
    )


@transaction.atomic
def release_stock(
    *,
    product_id,
    quantity: Decimal,
    reference_type: str = "SalesOrder",
    reference_id: str = "",
    performed_by=None,
    notes: str = "",
) -> StockTransaction:
    """Release previously reserved stock on a product."""
    if quantity <= Decimal("0.00"):
        raise ValidationError("Release quantity must be greater than zero.")

    product = Product.objects.select_for_update().get(pk=product_id)
    release_qty = min(quantity, product.reserved_quantity)
    if release_qty <= Decimal("0.00"):
        return None

    product.reserved_quantity = F("reserved_quantity") - release_qty
    product.save(update_fields=["reserved_quantity", "updated_at"])

    return StockTransaction.objects.create(
        product=product,
        tx_type=StockTransaction.TxType.RELEASE,
        quantity=release_qty,
        reference_type=reference_type,
        reference_id=str(reference_id),
        notes=notes,
        performed_by=performed_by,
    )


@transaction.atomic
def fulfill_reserved_stock(
    *,
    product_id,
    quantity: Decimal,
    reference_type: str = "SalesOrder",
    reference_id: str = "",
    performed_by=None,
    notes: str = "",
) -> tuple[StockTransaction, bool]:
    """
    Deduct both quantity_on_hand and reserved_quantity upon fulfillment.
    Returns (StockTransaction, is_low_stock_after).
    """
    if quantity <= Decimal("0.00"):
        raise ValidationError("Fulfillment quantity must be greater than zero.")

    product = Product.objects.select_for_update().get(pk=product_id)
    if product.quantity_on_hand < quantity:
        raise InsufficientStockError(
            f"Insufficient on-hand stock for '{product.name}' ({product.sku}): "
            f"on hand {product.quantity_on_hand}, requested {quantity}."
        )

    deduct_reserved = min(quantity, product.reserved_quantity)
    product.quantity_on_hand = product.quantity_on_hand - quantity
    product.reserved_quantity = product.reserved_quantity - deduct_reserved
    product.save(update_fields=["quantity_on_hand", "reserved_quantity", "updated_at"])

    tx = StockTransaction.objects.create(
        product=product,
        tx_type=StockTransaction.TxType.OUT,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=str(reference_id),
        notes=notes,
        performed_by=performed_by,
    )

    is_low = (product.quantity_on_hand - product.reserved_quantity) <= product.reorder_level
    return tx, is_low


@transaction.atomic
def receive_stock(
    *,
    product_id,
    quantity: Decimal,
    reference_type: str = "GoodsReceipt",
    reference_id: str = "",
    performed_by=None,
    notes: str = "",
) -> StockTransaction:
    """Increment quantity_on_hand (e.g. from GoodsReceipt) and record IN transaction."""
    if quantity <= Decimal("0.00"):
        raise ValidationError("Receipt quantity must be greater than zero.")

    product = Product.objects.select_for_update().get(pk=product_id)
    product.quantity_on_hand = F("quantity_on_hand") + quantity
    product.save(update_fields=["quantity_on_hand", "updated_at"])

    return StockTransaction.objects.create(
        product=product,
        tx_type=StockTransaction.TxType.IN,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=str(reference_id),
        notes=notes,
        performed_by=performed_by,
    )


@transaction.atomic
def record_stock_movement(
    *,
    product: Product,
    tx_type: str,
    quantity: Decimal,
    reference_type: str = "Manual",
    reference_id: str = "",
    performed_by=None,
    notes: str = "",
) -> StockTransaction:
    """Apply manual IN, OUT, ADJUSTMENT, or TRANSFER stock movement."""
    if quantity == Decimal("0.00"):
        raise ValidationError("Quantity cannot be zero.")

    locked = Product.objects.select_for_update().get(pk=product.pk)

    if tx_type == StockTransaction.TxType.IN:
        if quantity < Decimal("0.00"):
            raise ValidationError("IN quantity must be positive.")
        locked.quantity_on_hand += quantity
    elif tx_type == StockTransaction.TxType.OUT:
        if quantity < Decimal("0.00"):
            raise ValidationError("OUT quantity must be positive.")
        available = locked.quantity_on_hand - locked.reserved_quantity
        if available < quantity:
            raise InsufficientStockError(
                f"Insufficient available stock: {available} available, {quantity} requested."
            )
        locked.quantity_on_hand -= quantity
    elif tx_type == StockTransaction.TxType.ADJUSTMENT:
        new_on_hand = locked.quantity_on_hand + quantity
        if new_on_hand < locked.reserved_quantity:
            raise InsufficientStockError(
                "Adjustment would drop quantity_on_hand below reserved_quantity."
            )
        locked.quantity_on_hand = new_on_hand
    elif tx_type == StockTransaction.TxType.TRANSFER:
        # Transfer logs movement; quantity remains in company inventory unless negative
        if quantity < Decimal("0.00"):
            raise ValidationError("TRANSFER quantity must be positive.")
    else:
        raise ValidationError(f"Unsupported manual transaction type: {tx_type}")

    locked.save(update_fields=["quantity_on_hand", "updated_at"])
    return StockTransaction.objects.create(
        product=locked,
        tx_type=tx_type,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=str(reference_id),
        notes=notes,
        performed_by=performed_by,
    )


@transaction.atomic
def reserve_project_material_request(*, request_id, performed_by=None):
    """Atomically reserve inventory stock for a PENDING ProjectMaterialRequest."""
    from apps.projects.models import ProjectMaterialRequest

    material_req = (
        ProjectMaterialRequest.objects.select_for_update()
        .select_related("project")
        .get(pk=request_id)
    )
    if material_req.status != ProjectMaterialRequest.Status.PENDING:
        raise ValidationError(
            f"Only PENDING material requests can be reserved (current status: {material_req.status})."
        )

    product = Product.objects.filter(sku=material_req.product_sku).first()
    if product is None:
        raise ValidationError(
            f"Product with SKU '{material_req.product_sku}' not found in inventory."
        )

    reserve_stock(
        product_id=product.id,
        quantity=material_req.quantity,
        reference_type="ProjectMaterialRequest",
        reference_id=str(material_req.id),
        performed_by=performed_by,
        notes=f"Reserved for project material request {material_req.request_number}",
    )

    material_req.status = ProjectMaterialRequest.Status.RESERVED
    material_req.save(update_fields=["status", "updated_at"])
    return material_req


@transaction.atomic
def issue_project_material_request(*, request_id, performed_by=None):
    """Atomically issue inventory stock for a PENDING or RESERVED ProjectMaterialRequest."""
    from apps.projects.models import ProjectMaterialRequest

    material_req = (
        ProjectMaterialRequest.objects.select_for_update()
        .select_related("project")
        .get(pk=request_id)
    )
    if material_req.status not in (
        ProjectMaterialRequest.Status.PENDING,
        ProjectMaterialRequest.Status.RESERVED,
    ):
        raise ValidationError(
            f"Cannot issue material request with status '{material_req.status}'."
        )

    product = Product.objects.filter(sku=material_req.product_sku).first()
    if product is None:
        raise ValidationError(
            f"Product with SKU '{material_req.product_sku}' not found in inventory."
        )

    notes = f"Issued for project material request {material_req.request_number}"
    if material_req.status == ProjectMaterialRequest.Status.RESERVED:
        fulfill_reserved_stock(
            product_id=product.id,
            quantity=material_req.quantity,
            reference_type="ProjectMaterialRequest",
            reference_id=str(material_req.id),
            performed_by=performed_by,
            notes=notes,
        )
    else:
        record_stock_movement(
            product=product,
            tx_type=StockTransaction.TxType.OUT,
            quantity=material_req.quantity,
            reference_type="ProjectMaterialRequest",
            reference_id=str(material_req.id),
            performed_by=performed_by,
            notes=notes,
        )

    material_req.status = ProjectMaterialRequest.Status.ISSUED
    material_req.save(update_fields=["status", "updated_at"])
    return material_req
