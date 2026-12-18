import csv
import io
from decimal import Decimal, InvalidOperation

from django.db import transaction
from rest_framework import status
from rest_framework.response import Response

from apps.audit_logs.utils import log_audit_event


def _extract_csv_text(request) -> str:
    uploaded = request.FILES.get("file")
    if uploaded is not None:
        raw = uploaded.read()
        return raw.decode("utf-8-sig") if isinstance(raw, bytes) else str(raw)
    csv_content = request.data.get("csv_content") or ""
    return str(csv_content)


def process_csv_import(
    request,
    *,
    required_columns: list[str],
    row_validator,
    row_creator,
    resource_type: str,
    audit_action: str,
) -> Response:
    """
    Shared CSV import pipeline supporting:
    - preview mode (?preview=true or request.data.get("preview") in (True, "true", "1"))
    - header & row validation
    - duplicate detection (in-file and database)
    - row-level error reporting
    - transactional commit via transaction.atomic()
    - AuditLog recording
    """
    preview_param = str(
        request.query_params.get("preview", request.data.get("preview", "false"))
    ).lower()
    is_preview = preview_param in ("true", "1", "yes")

    csv_text = _extract_csv_text(request).strip()
    if not csv_text:
        return Response(
            {"detail": "No CSV file or csv_content provided."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    reader = csv.DictReader(io.StringIO(csv_text))
    if not reader.fieldnames:
        return Response(
            {"detail": "CSV file has no header row."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    normalized_headers = {h.strip() for h in reader.fieldnames if h}
    missing = [col for col in required_columns if col not in normalized_headers]
    if missing:
        return Response(
            {"detail": f"Missing required CSV columns: {', '.join(missing)}"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    valid_items = []
    errors = []
    duplicates = []
    seen_keys = set()
    total_rows = 0

    for row_num, raw_row in enumerate(reader, start=2):
        total_rows += 1
        row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
        try:
            cleaned, dedup_key, is_db_dup = row_validator(row)
        except (ValueError, InvalidOperation) as exc:
            errors.append({"row": row_num, "error": str(exc)})
            continue

        if is_db_dup or (dedup_key and dedup_key in seen_keys):
            duplicates.append({"row": row_num, "key": dedup_key, "reason": "Duplicate record"})
            continue

        if dedup_key:
            seen_keys.add(dedup_key)
        valid_items.append(cleaned)

    payload = {
        "preview": is_preview,
        "total_rows": total_rows,
        "valid_count": len(valid_items),
        "duplicate_count": len(duplicates),
        "error_count": len(errors),
        "duplicates": duplicates[:50],
        "errors": errors[:50],
        "preview_rows": valid_items[:20] if is_preview else [],
    }

    if is_preview:
        return Response(payload, status=status.HTTP_200_OK)

    if errors:
        return Response(
            {**payload, "detail": "Import aborted due to validation errors."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    created_count = 0
    with transaction.atomic():
        for item in valid_items:
            row_creator(item, request.user)
            created_count += 1

    log_audit_event(
        audit_action,
        actor=request.user,
        request=request,
        resource_type=resource_type,
        status_code=status.HTTP_201_CREATED,
        metadata={
            "created_count": created_count,
            "duplicate_count": len(duplicates),
        },
    )
    payload["created_count"] = created_count
    return Response(payload, status=status.HTTP_201_CREATED)


def parse_decimal(value: str, field_name: str, *, allow_zero: bool = True) -> Decimal:
    try:
        dec = Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise ValueError(f"Invalid decimal for '{field_name}': {value}")
    if allow_zero and dec < 0:
        raise ValueError(f"'{field_name}' cannot be negative.")
    if not allow_zero and dec <= 0:
        raise ValueError(f"'{field_name}' must be greater than zero.")
    return dec
