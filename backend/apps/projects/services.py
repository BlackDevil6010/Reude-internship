from decimal import Decimal

from django.apps import apps
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.audit_logs.utils import log_audit_event
from apps.departments.models import Department
from apps.finance.services import create_expense_request

from .models import Project


@transaction.atomic
def request_project_expense(
    project: Project,
    *,
    title: str,
    category: str,
    amount: Decimal,
    description: str = "",
    expense_date=None,
    requested_by=None,
    request=None,
) -> dict:
    """
    Create a Finance Expense (PENDING) and, when the approvals app is available,
    a cross-department ApprovalRequest linked to the project.
    """
    if amount is None or amount <= Decimal("0.00"):
        raise ValidationError("Expense amount must be greater than zero.")

    projects_dept = project.department or Department.objects.filter(
        code=Department.Code.PROJECTS
    ).first()
    finance_dept = Department.objects.filter(code=Department.Code.FINANCE).first()

    expense = create_expense_request(
        title=title,
        category=category,
        amount=amount,
        department=projects_dept,
        project_id=project.id,
        description=description or f"Project expense for {project.name} ({project.code})",
        expense_date=expense_date,
        submitted_by=requested_by,
    )

    approval_request_id = None
    try:
        ApprovalRequest = apps.get_model("approvals", "ApprovalRequest")
    except LookupError:
        ApprovalRequest = None

    if ApprovalRequest is not None and hasattr(ApprovalRequest, "objects"):
        try:
            approval = ApprovalRequest.objects.create(
                request_type="EXPENSE",
                title=f"[{project.code}] {title}",
                description=description or f"Project expense request for {project.name}",
                amount=amount,
                source_department=projects_dept,
                target_department=finance_dept,
                reference_type="EXPENSE",
                reference_id=expense.id,
                requested_by=requested_by,
                metadata={
                    "project_id": str(project.id),
                    "project_code": project.code,
                    "project_name": project.name,
                    "expense_id": str(expense.id),
                    "expense_number": expense.expense_number,
                },
            )
            approval_request_id = str(approval.id)
        except Exception:
            # If approvals schema differs or isn't migrated yet, keep Expense intact
            approval_request_id = None

    log_audit_event(
        "projects.expense.requested",
        actor=requested_by,
        request=request,
        resource_type="Project",
        resource_id=str(project.id),
        metadata={
            "expense_id": str(expense.id),
            "amount": str(amount),
            "approval_request_id": approval_request_id,
        },
    )

    return {
        "expense": expense,
        "approval_request_id": approval_request_id,
    }
