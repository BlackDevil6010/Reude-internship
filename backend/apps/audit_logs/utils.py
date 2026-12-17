import logging

from .models import AuditLog

logger = logging.getLogger("apps.audit_logs")


def get_client_ip(request):
    if request is None:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit_event(
    action: str,
    *,
    actor=None,
    actor_email: str = "",
    request=None,
    resource_type: str = "",
    resource_id: str = "",
    status_code: int | None = None,
    metadata: dict | None = None,
):
    """Create an AuditLog entry safely without breaking the primary request."""
    try:
        user = actor
        if user is None and request is not None:
            req_user = getattr(request, "user", None)
            if req_user is not None and getattr(req_user, "is_authenticated", False):
                user = req_user

        resolved_email = actor_email or (getattr(user, "email", "") if user else "")
        method = getattr(request, "method", "") if request is not None else ""
        path = getattr(request, "path", "")[:255] if request is not None else ""
        ip_address = get_client_ip(request)
        user_agent = (
            request.META.get("HTTP_USER_AGENT", "")[:512]
            if request is not None
            else ""
        )

        entry = AuditLog.objects.create(
            actor=user,
            actor_email=resolved_email,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id else "",
            method=method,
            path=path,
            status_code=status_code,
            ip_address=ip_address,
            user_agent=user_agent,
            metadata=metadata or {},
        )
        if request is not None:
            request._audit_logged = True
        return entry
    except Exception as exc:
        logger.exception("Failed to write AuditLog for action=%s: %s", action, exc)
        return None
