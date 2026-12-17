from .utils import log_audit_event


class AuditLogMiddleware:
    """
    Logs sensitive /api/admin/ and /api/auth/ requests that were not already
    explicitly logged by a view.
    """

    SENSITIVE_PREFIXES = ("/api/admin/", "/api/auth/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        if getattr(request, "_audit_logged", False):
            return response

        path = request.path or ""
        if any(path.startswith(prefix) for prefix in self.SENSITIVE_PREFIXES):
            is_mutating = request.method in ("POST", "PUT", "PATCH", "DELETE")
            is_denied = response.status_code in (401, 403)
            if is_mutating or is_denied:
                if path.startswith("/api/admin/") and response.status_code == 403:
                    action = "ADMIN_ACCESS_DENIED"
                elif path.startswith("/api/admin/"):
                    action = f"ADMIN_{request.method}"
                else:
                    action = f"AUTH_{request.method}"

                log_audit_event(
                    action=action,
                    request=request,
                    status_code=response.status_code,
                    metadata={"query": request.META.get("QUERY_STRING", "")},
                )

        return response
