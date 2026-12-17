from apps.accounts.models import User
from apps.employees.models import DepartmentMembership

from .models import Notification


def create_notification(
    *,
    recipient,
    title: str,
    message: str,
    category: str = Notification.Category.INFO,
    link: str = "",
    reference_type: str = "",
    reference_id: str = "",
) -> Notification:
    """Create a notification for a single user."""
    return Notification.objects.create(
        recipient=recipient,
        title=title,
        message=message,
        category=category,
        link=link,
        reference_type=reference_type,
        reference_id=str(reference_id) if reference_id else "",
    )


def notify_department(
    department_code: str,
    *,
    title: str,
    message: str,
    category: str = Notification.Category.INFO,
    link: str = "",
    reference_type: str = "",
    reference_id: str = "",
) -> list[Notification]:
    """Notify all active members of a department (plus Super Admin)."""
    member_user_ids = list(
        DepartmentMembership.objects.filter(
            department__code=department_code,
            is_active=True,
            employee__user__is_active=True,
        ).values_list("employee__user_id", flat=True)
    )
    super_admin_ids = list(
        User.objects.filter(is_super_admin=True, is_active=True).values_list("id", flat=True)
    )
    recipient_ids = set(member_user_ids) | set(super_admin_ids)
    notifications = [
        Notification(
            recipient_id=uid,
            title=title,
            message=message,
            category=category,
            link=link,
            reference_type=reference_type,
            reference_id=str(reference_id) if reference_id else "",
        )
        for uid in recipient_ids
    ]
    return Notification.objects.bulk_create(notifications)
