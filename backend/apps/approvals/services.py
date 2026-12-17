from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit_logs.utils import log_audit_event
from apps.departments.models import Department
from apps.notifications.models import Notification
from apps.notifications.services import create_notification, notify_department

from .models import ApprovalAction, ApprovalRequest


@transaction.atomic
def submit_approval_request(
    *,
    request_type: str,
    title: str,
    requested_by,
    amount: Decimal = Decimal("0.00"),
    description: str = "",
    source_department_code: str | None = None,
    target_department_code: str = Department.Code.FINANCE,
    reference_type: str = "",
    reference_id: str = "",
    metadata: dict | None = None,
) -> ApprovalRequest:
    """Create an ApprovalRequest, log SUBMITTED action, and notify target department."""
    source_dept = (
        Department.objects.filter(code=source_department_code).first()
        if source_department_code
        else None
    )
    target_dept = (
        Department.objects.filter(code=target_department_code).first()
        if target_department_code
        else None
    )

    req = ApprovalRequest.objects.create(
        request_type=request_type,
        title=title,
        description=description,
        amount=amount,
        source_department=source_dept,
        target_department=target_dept,
        reference_type=reference_type,
        reference_id=str(reference_id) if reference_id else "",
        requested_by=requested_by,
        metadata=metadata or {},
    )
    ApprovalAction.objects.create(
        approval_request=req,
        actor=requested_by,
        action=ApprovalAction.Action.SUBMITTED,
        comment=description,
    )

    if target_dept:
        notify_department(
            target_dept.code,
            title=f"New {req.get_request_type_display()} Approval",
            message=f"{title} (${amount}) submitted by {requested_by.get_full_name()}.",
            category=Notification.Category.APPROVAL,
            link="/finance/approvals",
            reference_type="ApprovalRequest",
            reference_id=str(req.id),
        )

    log_audit_event(
        "APPROVAL_SUBMITTED",
        actor=requested_by,
        resource_type="ApprovalRequest",
        resource_id=str(req.id),
        metadata={"request_type": request_type, "amount": str(amount)},
    )
    return req


@transaction.atomic
def decide_approval_request(
    approval_request: ApprovalRequest,
    *,
    actor,
    decision: str,
    comment: str = "",
    request=None,
) -> ApprovalRequest:
    """Transition a PENDING ApprovalRequest to APPROVED or REJECTED."""
    if approval_request.status != ApprovalRequest.Status.PENDING:
        raise ValidationError(
            f"Approval request is already {approval_request.status} and cannot be decided."
        )
    if decision not in (ApprovalRequest.Status.APPROVED, ApprovalRequest.Status.REJECTED):
        raise ValidationError("Decision must be APPROVED or REJECTED.")

    approval_request.status = decision
    approval_request.reviewed_by = actor
    approval_request.reviewed_at = timezone.now()
    approval_request.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])

    action_type = (
        ApprovalAction.Action.APPROVED
        if decision == ApprovalRequest.Status.APPROVED
        else ApprovalAction.Action.REJECTED
    )
    ApprovalAction.objects.create(
        approval_request=approval_request,
        actor=actor,
        action=action_type,
        comment=comment,
    )

    create_notification(
        recipient=approval_request.requested_by,
        title=f"Approval {decision.title()}: {approval_request.title}",
        message=comment or f"Your request was {decision.lower()} by {actor.get_full_name()}.",
        category=(
            Notification.Category.SUCCESS
            if decision == ApprovalRequest.Status.APPROVED
            else Notification.Category.WARNING
        ),
        reference_type="ApprovalRequest",
        reference_id=str(approval_request.id),
    )

    log_audit_event(
        f"APPROVAL_{decision}",
        actor=actor,
        request=request,
        resource_type="ApprovalRequest",
        resource_id=str(approval_request.id),
        metadata={"comment": comment, "request_type": approval_request.request_type},
    )

    # Sync decision back to Finance Expense or Procurement PurchaseRequest
    _sync_approval_decision(approval_request, actor=actor, decision=decision, comment=comment)
    return approval_request


def _sync_approval_decision(approval_request: ApprovalRequest, *, actor, decision: str, comment: str):
    """Synchronize approval decisions with linked Finance Expense or PurchaseRequest."""
    ref_type = (approval_request.reference_type or "").upper()
    ref_id = approval_request.reference_id
    if not ref_id:
        return

    if ref_type == "EXPENSE":
        from apps.finance.models import Expense
        from apps.finance.services import approve_expense, reject_expense

        expense = Expense.objects.filter(pk=ref_id, status=Expense.Status.PENDING).first()
        if expense:
            if decision == ApprovalRequest.Status.APPROVED:
                approve_expense(expense, approved_by=actor)
            else:
                reject_expense(expense, approved_by=actor, reason=comment)

    elif ref_type == "PURCHASEREQUEST":
        from apps.procurement.models import PurchaseRequest

        pr = PurchaseRequest.objects.filter(pk=ref_id).first()
        if pr:
            pr.status = (
                PurchaseRequest.Status.APPROVED
                if decision == ApprovalRequest.Status.APPROVED
                else PurchaseRequest.Status.REJECTED
            )
            pr.save(update_fields=["status", "updated_at"])


@transaction.atomic
def mark_approval_processed(
    approval_request: ApprovalRequest,
    *,
    actor,
    comment: str = "",
    request=None,
) -> ApprovalRequest:
    """Transition an APPROVED ApprovalRequest to PROCESSED."""
    if approval_request.status != ApprovalRequest.Status.APPROVED:
        raise ValidationError("Only APPROVED requests can be marked as PROCESSED.")

    approval_request.status = ApprovalRequest.Status.PROCESSED
    approval_request.processed_at = timezone.now()
    approval_request.save(update_fields=["status", "processed_at", "updated_at"])

    ApprovalAction.objects.create(
        approval_request=approval_request,
        actor=actor,
        action=ApprovalAction.Action.PROCESSED,
        comment=comment,
    )
    log_audit_event(
        "APPROVAL_PROCESSED",
        actor=actor,
        request=request,
        resource_type="ApprovalRequest",
        resource_id=str(approval_request.id),
        metadata={"comment": comment},
    )
    return approval_request
