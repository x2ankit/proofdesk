"""JSON ingestion, size/count limit enforcement, and root structure validation."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

from .config import settings
from .models import RawRecord


class IngestionError(Exception):
    """Raised when input fails size, syntax, root structure, or record count checks."""

    def __init__(self, code: str, message: str, status_code: int = 400, details: list[str] | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or []


@dataclass(frozen=True)
class ParsedDataset:
    """Validated root JSON payload and immutable Layer 1 raw records."""

    dataset_hash: str
    company: str | None
    note: str | None
    raw_records: list[RawRecord]
    root_warnings: list[str]


def parse_filings_bytes(
    raw_bytes: bytes,
    *,
    max_file_size_bytes: int | None = None,
    max_records: int | None = None,
) -> ParsedDataset:
    """Parse raw JSON bytes into validated root metadata and immutable RawRecord list."""
    size_limit = max_file_size_bytes if max_file_size_bytes is not None else settings.max_file_size_bytes
    record_limit = max_records if max_records is not None else settings.max_records

    if len(raw_bytes) == 0:
        raise IngestionError(
            code="EMPTY_INPUT",
            message="Uploaded payload is empty. Expected a JSON object containing a 'filings' array.",
            status_code=400,
        )

    if len(raw_bytes) > size_limit:
        raise IngestionError(
            code="FILE_TOO_LARGE",
            message=(
                f"Input size ({len(raw_bytes)} bytes) exceeds the maximum allowed limit "
                f"of {size_limit} bytes (10 MB)."
            ),
            status_code=413,
        )

    dataset_hash = hashlib.sha256(raw_bytes).hexdigest()

    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise IngestionError(
            code="INVALID_ENCODING",
            message="Input must be valid UTF-8 encoded JSON.",
            status_code=400,
            details=[str(exc)],
        ) from exc

    try:
        payload: Any = json.loads(text)
    except json.JSONDecodeError as exc:
        raise IngestionError(
            code="INVALID_JSON",
            message=f"Malformed JSON syntax at line {exc.lineno}, column {exc.colno}: {exc.msg}.",
            status_code=400,
        ) from exc

    if not isinstance(payload, dict):
        raise IngestionError(
            code="INVALID_ROOT_STRUCTURE",
            message=f"JSON root must be an object, got {type(payload).__name__}.",
            status_code=400,
        )

    if "filings" not in payload:
        raise IngestionError(
            code="MISSING_FILINGS_ARRAY",
            message="JSON root object must contain a 'filings' array.",
            status_code=400,
        )

    filings_raw = payload["filings"]
    if not isinstance(filings_raw, list):
        raise IngestionError(
            code="INVALID_FILINGS_TYPE",
            message=f"Root field 'filings' must be an array, got {type(filings_raw).__name__}.",
            status_code=400,
        )

    if len(filings_raw) > record_limit:
        raise IngestionError(
            code="RECORD_LIMIT_EXCEEDED",
            message=(
                f"Record count ({len(filings_raw)}) exceeds the maximum allowed limit "
                f"of {record_limit} records."
            ),
            status_code=413,
        )

    root_warnings: list[str] = []
    company = payload.get("company")
    if company is not None and not isinstance(company, str):
        root_warnings.append("Root 'company' field is not a string and was ignored.")
        company = None
    elif isinstance(company, str):
        company = company.strip() or None

    note = payload.get("note")
    if note is not None and not isinstance(note, str):
        root_warnings.append("Root 'note' field is not a string and was ignored.")
        note = None

    raw_records: list[RawRecord] = []
    for idx, item in enumerate(filings_raw):
        if isinstance(item, dict):
            raw_id = item.get("id")
            filing_id = raw_id.strip() if isinstance(raw_id, str) and raw_id.strip() else None
            raw_form = item.get("form")
            form = raw_form.strip() if isinstance(raw_form, str) and raw_form.strip() else None
            raw_records.append(
                RawRecord(
                    position=idx,
                    filing_id=filing_id,
                    form=form,
                    raw_data=dict(item),
                )
            )
        else:
            # Preserve non-dict entry wrapped so position and raw value are never lost
            raw_records.append(
                RawRecord(
                    position=idx,
                    filing_id=None,
                    form=None,
                    raw_data={"_non_object_record": item},
                )
            )

    return ParsedDataset(
        dataset_hash=dataset_hash,
        company=company,
        note=note,
        raw_records=raw_records,
        root_warnings=root_warnings,
    )
