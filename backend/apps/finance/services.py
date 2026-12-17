from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.audit_logs.utils import log_audit_event
from apps.departments.models import Department

from .models import Budget, Expense, FinancialTransaction, Invoice


def create_invoice_from_sales_order(
    *,
    sales_order_id,
    customer_name: str,
    amount: Decimal,
    customer_id=None,
    customer_email: str = "",
    due_date=None,
    created_by=None,
    status: str = Invoice.Status.DRAFT,
    notes: str = "",
) -> Invoice:
    """
    Controlled internal service helper for Sales -> Finance integration.
    Generates an Invoice linked to a confirmed SalesOrder without exposing
    Finance endpoints to non-Finance users.
    """
    if due_date is None:
        due_date = timezone.localdate() + timedelta(days=30)

    existing = None
    if sales_order_id:
        existing = Invoice.objects.filter(sales_order_id=sales_order_id).first()
    if existing:
        return existing

    return Invoice.objects.create(
        sales_order_id=sales_order_id,
        customer_id=customer_id,
        customer_name=customer_name,
        customer_email=customer_email,
        amount=amount,
        due_date=due_date,
        status=status,
        notes=notes,
        created_by=created_by,
    )


@transaction.atomic
def record_invoice_payment(
    invoice: Invoice,
    *,
    amount: Decimal,
    recorded_by=None,
    payment_method: str = "BANK_TRANSFER",
    description: str = "",
    transaction_date=None,
    request=None,
) -> tuple[Invoice, FinancialTransaction]:
    """Record a payment against an Invoice and log an INCOME FinancialTransaction."""
    if amount is None or amount <= Decimal("0.00"):
        raise ValidationError("Payment amount must be greater than zero.")

    remaining = invoice.balance_due
    if invoice.status == Invoice.Status.PAID or remaining <= Decimal("0.00"):
        raise ValidationError("This invoice is already fully paid.")
    if amount > remaining:
        raise ValidationError(
            f"Payment amount ({amount}) exceeds remaining balance ({remaining})."
        )

    invoice.paid_amount = invoice.paid_amount + amount
    if invoice.paid_amount >= invoice.amount:
        invoice.status = Invoice.Status.PAID
    else:
        invoice.status = Invoice.Status.PARTIAL
    invoice.save(update_fields=["paid_amount", "status", "updated_at"])

    tx = FinancialTransaction.objects.create(
        transaction_type=FinancialTransaction.TransactionType.INCOME,
        category="INVOICE_PAYMENT",
        amount=amount,
        reference_type="INVOICE",
        reference_id=invoice.id,
        invoice=invoice,
        payment_method=payment_method or "BANK_TRANSFER",
        description=description or f"Payment for {invoice.invoice_number}",
        transaction_date=transaction_date or timezone.localdate(),
        recorded_by=recorded_by,
    )

    log_audit_event(
        "finance.invoice.payment_recorded",
        actor=recorded_by,
        request=request,
        resource_type="Invoice",
        resource_id=str(invoice.id),
        metadata={"amount": str(amount), "transaction_id": str(tx.id)},
    )
    return invoice, tx


def create_expense_request(
    *,
    title: str,
    category: str,
    amount: Decimal,
    department=None,
    department_code: str | None = None,
    budget: Budget | None = None,
    project_id=None,
    purchase_request_id=None,
    description: str = "",
    expense_date=None,
    submitted_by=None,
) -> Expense:
    """
    Controlled internal service helper for Projects / Procurement -> Finance integration.
    Creates a PENDING Expense record linked to a project or purchase request.
    """
    if amount is None or amount <= Decimal("0.00"):
        raise ValidationError("Expense amount must be greater than zero.")

    if department is None and department_code:
        department = Department.objects.filter(code=department_code).first()

    if budget is None and department is not None:
        fiscal_year = str((expense_date or timezone.localdate()).year)
        budget = Budget.objects.filter(
            department=department,
            fiscal_year=fiscal_year,
            status=Budget.Status.ACTIVE,
        ).first()

    return Expense.objects.create(
        title=title,
        category=category,
        amount=amount,
        department=department,
        budget=budget,
        project_id=project_id,
        purchase_request_id=purchase_request_id,
        status=Expense.Status.PENDING,
        description=description,
        expense_date=expense_date or timezone.localdate(),
        submitted_by=submitted_by,
    )


@transaction.atomic
def approve_expense(expense: Expense, *, approved_by, request=None) -> Expense:
    if expense.status != Expense.Status.PENDING:
        raise ValidationError(
            f"Only PENDING expenses can be approved (current status: {expense.status})."
        )
    expense.status = Expense.Status.APPROVED
    expense.approved_by = approved_by
    expense.approved_at = timezone.now()
    expense.rejection_reason = ""
    expense.save(
        update_fields=["status", "approved_by", "approved_at", "rejection_reason", "updated_at"]
    )
    log_audit_event(
        "finance.expense.approved",
        actor=approved_by,
        request=request,
        resource_type="Expense",
        resource_id=str(expense.id),
        metadata={"amount": str(expense.amount)},
    )
    return expense


@transaction.atomic
def reject_expense(
    expense: Expense, *, rejected_by, reason: str = "", request=None
) -> Expense:
    if expense.status != Expense.Status.PENDING:
        raise ValidationError(
            f"Only PENDING expenses can be rejected (current status: {expense.status})."
        )
    expense.status = Expense.Status.REJECTED
    expense.approved_by = rejected_by
    expense.approved_at = timezone.now()
    expense.rejection_reason = reason
    expense.save(
        update_fields=["status", "approved_by", "approved_at", "rejection_reason", "updated_at"]
    )
    log_audit_event(
        "finance.expense.rejected",
        actor=rejected_by,
        request=request,
        resource_type="Expense",
        resource_id=str(expense.id),
        metadata={"reason": reason},
    )
    return expense


@transaction.atomic
def pay_expense(
    expense: Expense,
    *,
    paid_by,
    payment_method: str = "BANK_TRANSFER",
    transaction_date=None,
    request=None,
) -> tuple[Expense, FinancialTransaction]:
    if expense.status not in (Expense.Status.APPROVED, Expense.Status.PENDING):
        raise ValidationError(
            f"Cannot pay expense with status {expense.status}."
        )
    if expense.status == Expense.Status.PENDING:
        expense.approved_by = paid_by
        expense.approved_at = timezone.now()

    expense.status = Expense.Status.PAID
    expense.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])

    tx = FinancialTransaction.objects.create(
        transaction_type=FinancialTransaction.TransactionType.EXPENSE,
        category=expense.category,
        amount=expense.amount,
        reference_type="EXPENSE",
        reference_id=expense.id,
        expense=expense,
        payment_method=payment_method or "BANK_TRANSFER",
        description=f"Disbursement for {expense.expense_number}: {expense.title}",
        transaction_date=transaction_date or timezone.localdate(),
        recorded_by=paid_by,
    )

    budget = expense.budget
    if budget is None and expense.department is not None:
        fiscal_year = str(expense.expense_date.year)
        budget = Budget.objects.filter(
            department=expense.department,
            fiscal_year=fiscal_year,
            status=Budget.Status.ACTIVE,
        ).first()
        if budget is not None:
            expense.budget = budget
            expense.save(update_fields=["budget", "updated_at"])

    if budget is not None:
        budget.spent_amount = budget.spent_amount + expense.amount
        if budget.spent_amount >= budget.allocated_amount and budget.status == Budget.Status.ACTIVE:
            budget.status = Budget.Status.EXHAUSTED
        budget.save(update_fields=["spent_amount", "status", "updated_at"])

    log_audit_event(
        "finance.expense.paid",
        actor=paid_by,
        request=request,
        resource_type="Expense",
        resource_id=str(expense.id),
        metadata={"amount": str(expense.amount), "transaction_id": str(tx.id)},
    )
    return expense, tx
