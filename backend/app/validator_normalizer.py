"""Field-level validation and date/unit normalization (Layer 2)."""

from __future__ import annotations

import math
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any, Literal

from .models import (
    FieldValidationIssue,
    NormalizedRecord,
    ProcessingOutcome,
    RawRecord,
)

_ISO_DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_DMY_DATE_RE = re.compile(r"^(\d{2})/(\d{2})/(\d{4})$")
_FY_RE = re.compile(r"^(\d{4})-(\d{2})$")

KNOWN_FORMS = {
    "Incorporation",
    "Accounts",
    "Annual return",
    "Share allotment",
    "Director joined",
    "Director left",
    "Loan registered",
    "Loan repaid",
}

UNIT_FACTORS: dict[str, Decimal] = {
    "rupees": Decimal("0.00001"),  # divide by 100,000
    "lakhs": Decimal("1"),
    "crores": Decimal("100"),
}


def parse_supported_date(
    value: Any,
) -> tuple[date | None, Literal["YYYY-MM-DD", "DD/MM/YYYY"] | None, str | None]:
    """Parse only YYYY-MM-DD or declared DD/MM/YYYY calendar dates without timezone."""
    if value is None:
        return None, None, "Filing date is missing."
    if not isinstance(value, str):
        return None, None, f"Filing date must be a string, got {type(value).__name__}."

    text = value.strip()
    iso_match = _ISO_DATE_RE.match(text)
    if iso_match:
        year, month, day = map(int, iso_match.groups())
        try:
            return date(year, month, day), "YYYY-MM-DD", None
        except ValueError:
            return None, None, f"Impossible calendar date '{value}' in YYYY-MM-DD format."

    dmy_match = _DMY_DATE_RE.match(text)
    if dmy_match:
        day, month, year = map(int, dmy_match.groups())
        try:
            return date(year, month, day), "DD/MM/YYYY", None
        except ValueError:
            return None, None, f"Impossible calendar date '{value}' in DD/MM/YYYY format."

    return (
        None,
        None,
        f"Unsupported date format '{value}'. Only YYYY-MM-DD and DD/MM/YYYY are supported.",
    )


def parse_financial_year(value: Any) -> tuple[str | None, int | None, str | None]:
    """Validate Indian FY format YYYY-YY without inferring from filing date."""
    if value is None:
        return None, None, None
    if not isinstance(value, str):
        return None, None, f"Financial year must be a string, got {type(value).__name__}."

    text = value.strip()
    match = _FY_RE.match(text)
    if not match:
        return None, None, f"Invalid financial year format '{value}'. Expected YYYY-YY (e.g. 2021-22)."

    start_year = int(match.group(1))
    end_two = int(match.group(2))
    expected_end_two = (start_year + 1) % 100
    if end_two != expected_end_two:
        return (
            None,
            None,
            f"Inconsistent financial year '{value}': expected ending -{expected_end_two:02d}.",
        )
    return text, start_year, None


def parse_decimal_number(value: Any) -> tuple[Decimal | None, str | None]:
    """Convert JSON number (int/float, excluding bool/NaN/Inf) to Decimal."""
    if value is None:
        return None, "missing"
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None, f"Expected numeric value, got {type(value).__name__}."
    if isinstance(value, float) and not math.isfinite(value):
        return None, "Non-finite numeric value is not allowed."
    try:
        return Decimal(str(value)), None
    except InvalidOperation:
        return None, f"Invalid numeric value '{value}'."


def normalize_unit_value(
    raw_val: Any, unit_raw: Any
) -> tuple[Decimal | None, Literal["lakhs"] | None, str | None]:
    """Normalize supported financial units (rupees, lakhs, crores) to INR lakhs."""
    if not isinstance(unit_raw, str) or unit_raw not in UNIT_FACTORS:
        return None, None, f"Unsupported or missing unit '{unit_raw}'."
    dec_val, err = parse_decimal_number(raw_val)
    if err is not None or dec_val is None:
        return None, None, err
    if unit_raw == "rupees":
        return dec_val / Decimal("100000"), "lakhs", None
    return dec_val * UNIT_FACTORS[unit_raw], "lakhs", None


def _parse_non_negative_int(value: Any) -> tuple[int | None, str | None]:
    if value is None:
        return None, "missing"
    if isinstance(value, bool) or not isinstance(value, int):
        return None, f"Expected integer, got {type(value).__name__}."
    if value < 0:
        return None, f"Expected non-negative integer, got {value}."
    return value, None


def validate_and_normalize_record(raw: RawRecord) -> NormalizedRecord:
    """Validate individual fields and normalize values without mutating RawRecord."""
    data = raw.raw_data
    issues: list[FieldValidationIssue] = []
    exclusions: list[str] = []

    if "_non_object_record" in data:
        issues.append(
            FieldValidationIssue(
                field="record",
                code="INVALID_RECORD_TYPE",
                message="Filing entry must be a JSON object.",
                affected_analyses=["all"],
            )
        )
        return NormalizedRecord(
            position=raw.position,
            raw_ref=raw.position,
            outcome=ProcessingOutcome.UNTRACEABLE,
            exclusions=["all"],
            issues=issues,
        )

    # 1. Filing ID check (untraceable if missing/empty/non-string)
    raw_id = data.get("id")
    if not isinstance(raw_id, str) or not raw_id.strip():
        issues.append(
            FieldValidationIssue(
                field="id",
                code="MISSING_FILING_ID",
                message="Filing ID is missing or invalid; record is untraceable for attributed findings.",
                affected_analyses=["source_attributed_findings", "financial_selection", "timeline"],
            )
        )
        return NormalizedRecord(
            position=raw.position,
            raw_ref=raw.position,
            filing_id=None,
            form=raw.form,
            outcome=ProcessingOutcome.UNTRACEABLE,
            exclusions=["source_attributed_findings", "financial_selection", "timeline"],
            issues=issues,
            filed_raw=data.get("filed"),
            unit_raw=data.get("unit"),
            revenue_raw=data.get("revenue"),
            profit_raw=data.get("profit"),
        )

    filing_id = raw_id.strip()

    # 2. Form check
    raw_form = data.get("form")
    form: str | None = None
    if not isinstance(raw_form, str) or not raw_form.strip():
        issues.append(
            FieldValidationIssue(
                field="form",
                code="MISSING_FORM",
                message="Filing form is missing or invalid.",
                affected_analyses=["form_specific_analysis"],
            )
        )
        exclusions.append("form_specific_analysis")
    else:
        form = raw_form.strip()
        if form not in KNOWN_FORMS:
            issues.append(
                FieldValidationIssue(
                    field="form",
                    code="UNKNOWN_FORM",
                    message=f"Unknown filing form '{form}' preserved without inventing semantics.",
                    affected_analyses=[],
                )
            )

    # 3. Date check
    filed_raw = data.get("filed")
    filed_date, filed_format, date_err = parse_supported_date(filed_raw)
    if date_err:
        issues.append(
            FieldValidationIssue(
                field="filed",
                code="INVALID_DATE",
                message=date_err,
                affected_analyses=["chronology", "timeline"],
            )
        )
        exclusions.append("chronology")

    usable_for_chronology = filed_date is not None

    # 4. Financial year check (optional on non-financial forms, required on Accounts & Annual return)
    fy_raw = data.get("financial_year")
    fy_str, fy_start, fy_err = parse_financial_year(fy_raw)
    if fy_err:
        issues.append(
            FieldValidationIssue(
                field="financial_year",
                code="INVALID_FINANCIAL_YEAR",
                message=fy_err,
                affected_analyses=["financial_year_grouping"],
            )
        )

    # 5. Note / explicit revision marker
    raw_note = data.get("note")
    note = raw_note.strip() if isinstance(raw_note, str) and raw_note.strip() else None
    is_explicit_revision = bool(note and "revised" in note.lower()) or bool(
        data.get("revised") is True
    )

    # Form-specific fields
    unit_raw = data.get("unit")
    unit_normalized: Literal["lakhs"] | None = None
    revenue_raw = data.get("revenue")
    revenue_lakhs: Decimal | None = None
    profit_raw = data.get("profit")
    profit_lakhs: Decimal | None = None
    capital_inr: Decimal | None = None
    shares: int | None = None
    raised_inr: Decimal | None = None
    amount_inr: Decimal | None = None
    shareholders: int | None = None
    directors: list[str] | None = None
    director_name: str | None = None
    lender: str | None = None

    usable_for_financials = False
    usable_for_events = False

    if form == "Accounts":
        if fy_str is None and fy_err is None:
            issues.append(
                FieldValidationIssue(
                    field="financial_year",
                    code="MISSING_FINANCIAL_YEAR",
                    message="Accounts filing is missing 'financial_year'; cannot infer from filing date.",
                    affected_analyses=["financial_year_grouping", "financial_analysis"],
                )
            )
        if fy_str is None:
            exclusions.append("financial_year_grouping")

        if not isinstance(unit_raw, str) or unit_raw not in UNIT_FACTORS:
            issues.append(
                FieldValidationIssue(
                    field="unit",
                    code="INVALID_OR_MISSING_UNIT",
                    message=f"Unsupported or missing unit '{unit_raw}'; financial normalization excluded.",
                    affected_analyses=["financial_normalization"],
                )
            )
            exclusions.append("financial_normalization")
        else:
            unit_normalized = "lakhs"

        # Validate revenue independently
        rev_dec, rev_err = parse_decimal_number(revenue_raw)
        if rev_err == "missing":
            issues.append(
                FieldValidationIssue(
                    field="revenue",
                    code="MISSING_REVENUE",
                    message="Revenue is missing; revenue and margin calculations unavailable.",
                    affected_analyses=["revenue_analysis", "margin_analysis"],
                )
            )
            exclusions.append("revenue_analysis")
        elif rev_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="revenue",
                    code="INVALID_REVENUE",
                    message=f"Invalid revenue value: {rev_err}",
                    affected_analyses=["revenue_analysis", "margin_analysis"],
                )
            )
            exclusions.append("revenue_analysis")
        elif unit_normalized == "lakhs":
            revenue_lakhs, _, _ = normalize_unit_value(revenue_raw, unit_raw)

        # Validate profit independently
        prof_dec, prof_err = parse_decimal_number(profit_raw)
        if prof_err == "missing":
            issues.append(
                FieldValidationIssue(
                    field="profit",
                    code="MISSING_PROFIT",
                    message="Profit is missing; profit and margin calculations unavailable.",
                    affected_analyses=["profit_analysis", "margin_analysis"],
                )
            )
            exclusions.append("profit_analysis")
        elif prof_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="profit",
                    code="INVALID_PROFIT",
                    message=f"Invalid profit value: {prof_err}",
                    affected_analyses=["profit_analysis", "margin_analysis"],
                )
            )
            exclusions.append("profit_analysis")
        elif unit_normalized == "lakhs":
            profit_lakhs, _, _ = normalize_unit_value(profit_raw, unit_raw)

        usable_for_financials = (
            fy_str is not None
            and unit_normalized == "lakhs"
            and (revenue_lakhs is not None or profit_lakhs is not None)
        )
        usable_for_events = usable_for_chronology

    elif form == "Incorporation":
        raw_dirs = data.get("directors")
        if isinstance(raw_dirs, list) and all(isinstance(d, str) and d.strip() for d in raw_dirs):
            directors = [d.strip() for d in raw_dirs]
        else:
            issues.append(
                FieldValidationIssue(
                    field="directors",
                    code="INVALID_OR_MISSING_DIRECTORS",
                    message="Incorporation directors list is missing or invalid.",
                    affected_analyses=["director_profile"],
                )
            )
        cap_dec, cap_err = parse_decimal_number(data.get("capital_inr"))
        if cap_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="capital_inr",
                    code="INVALID_OR_MISSING_CAPITAL",
                    message=f"Invalid or missing capital_inr: {cap_err}",
                    affected_analyses=["capital_profile"],
                )
            )
        else:
            capital_inr = cap_dec
        usable_for_events = usable_for_chronology

    elif form == "Annual return":
        if fy_str is None and fy_err is None:
            issues.append(
                FieldValidationIssue(
                    field="financial_year",
                    code="MISSING_FINANCIAL_YEAR",
                    message="Annual return is missing 'financial_year'.",
                    affected_analyses=["annual_return_fy"],
                )
            )
        sh_val, sh_err = _parse_non_negative_int(data.get("shareholders"))
        if sh_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="shareholders",
                    code="INVALID_OR_MISSING_SHAREHOLDERS",
                    message=f"Invalid or missing shareholders count: {sh_err}",
                    affected_analyses=["shareholder_tracking"],
                )
            )
        else:
            shareholders = sh_val
        usable_for_events = usable_for_chronology

    elif form == "Share allotment":
        sh_val, sh_err = _parse_non_negative_int(data.get("shares"))
        if sh_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="shares",
                    code="INVALID_OR_MISSING_SHARES",
                    message=f"Invalid or missing shares count: {sh_err}",
                    affected_analyses=["share_allotment_arithmetic"],
                )
            )
        else:
            shares = sh_val

        raised_dec, raised_err = parse_decimal_number(data.get("raised_inr"))
        if raised_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="raised_inr",
                    code="INVALID_OR_MISSING_RAISED_INR",
                    message=f"Invalid or missing raised_inr: {raised_err}",
                    affected_analyses=["share_allotment_arithmetic"],
                )
            )
        else:
            raised_inr = raised_dec
        usable_for_events = usable_for_chronology

    elif form in ("Director joined", "Director left"):
        raw_name = data.get("name")
        if isinstance(raw_name, str) and raw_name.strip():
            director_name = raw_name.strip()
        else:
            issues.append(
                FieldValidationIssue(
                    field="name",
                    code="INVALID_OR_MISSING_DIRECTOR_NAME",
                    message="Director name is missing or invalid.",
                    affected_analyses=["director_events"],
                )
            )
        usable_for_events = usable_for_chronology

    elif form in ("Loan registered", "Loan repaid"):
        raw_lender = data.get("lender")
        if isinstance(raw_lender, str) and raw_lender.strip():
            lender = raw_lender.strip()
        else:
            issues.append(
                FieldValidationIssue(
                    field="lender",
                    code="INVALID_OR_MISSING_LENDER",
                    message="Lender name is missing or invalid.",
                    affected_analyses=["loan_chronology"],
                )
            )
        amt_dec, amt_err = parse_decimal_number(data.get("amount_inr"))
        if amt_err is not None:
            issues.append(
                FieldValidationIssue(
                    field="amount_inr",
                    code="INVALID_OR_MISSING_LOAN_AMOUNT",
                    message=f"Invalid or missing amount_inr: {amt_err}",
                    affected_analyses=["loan_chronology"],
                )
            )
        else:
            amount_inr = amt_dec
        usable_for_events = usable_for_chronology

    else:
        # Unknown or missing form
        usable_for_events = usable_for_chronology

    # Determine overall processing outcome (four mandatory states)
    blocking_issues = [i for i in issues if i.code != "UNKNOWN_FORM"]
    if not blocking_issues:
        outcome = ProcessingOutcome.ACCEPTED
    elif usable_for_financials or usable_for_chronology or usable_for_events:
        outcome = ProcessingOutcome.PARTIALLY_USABLE
    else:
        outcome = ProcessingOutcome.EXCLUDED

    # Deduplicate exclusions while preserving order
    seen_excl: set[str] = set()
    unique_exclusions = []
    for ex in exclusions:
        if ex not in seen_excl:
            seen_excl.add(ex)
            unique_exclusions.append(ex)

    return NormalizedRecord(
        position=raw.position,
        raw_ref=raw.position,
        filing_id=filing_id,
        form=form,
        outcome=outcome,
        exclusions=unique_exclusions,
        issues=issues,
        filed_raw=filed_raw,
        filed_date=filed_date,
        filed_format=filed_format,
        financial_year=fy_str,
        fy_start_year=fy_start,
        unit_raw=unit_raw,
        unit_normalized=unit_normalized,
        revenue_raw=revenue_raw,
        revenue_lakhs=revenue_lakhs,
        profit_raw=profit_raw,
        profit_lakhs=profit_lakhs,
        capital_inr=capital_inr,
        shares=shares,
        raised_inr=raised_inr,
        amount_inr=amount_inr,
        shareholders=shareholders,
        directors=directors,
        director_name=director_name,
        lender=lender,
        note=note,
        is_explicit_revision=is_explicit_revision,
        usable_for_chronology=usable_for_chronology,
        usable_for_financials=usable_for_financials,
        usable_for_events=usable_for_events,
    )
