"""End-to-end deterministic analysis pipeline."""

from __future__ import annotations

import time

from .config import settings
from .events_findings_engine import (
    check_loan_chronology,
    extract_company_profile,
    extract_corporate_events,
    generate_findings,
)
from .financial_engine import (
    compute_comparisons,
    compute_fy_coverage,
    compute_margins,
)
from .models import (
    AnalysisReport,
    ProcessingOutcome,
    ValidationSummary,
)
from .parser import parse_filings_bytes
from .reconciler import reconcile_records
from .story_engine import build_evidence_registry, generate_company_story
from .validator_normalizer import KNOWN_FORMS, validate_and_normalize_record


def run_analysis_pipeline(
    raw_bytes: bytes,
    *,
    max_file_size_bytes: int | None = None,
    max_records: int | None = None,
) -> AnalysisReport:
    """Execute the deterministic 3-layer analysis pipeline on raw JSON bytes."""
    t0 = time.perf_counter()

    parsed = parse_filings_bytes(
        raw_bytes,
        max_file_size_bytes=max_file_size_bytes,
        max_records=max_records,
    )

    normalized = [validate_and_normalize_record(r) for r in parsed.raw_records]
    reconciliation = reconcile_records(normalized)

    selected_financials = reconciliation.selected_financials
    fy_coverage = compute_fy_coverage(selected_financials)
    compute_margins(selected_financials)
    comparisons = compute_comparisons(selected_financials)

    profile = extract_company_profile(
        parsed.company, parsed.note, reconciliation.deduplicated_records
    )
    events = extract_corporate_events(reconciliation.deduplicated_records)
    loan_checks = check_loan_chronology(reconciliation.deduplicated_records)

    findings = generate_findings(
        normalized=normalized,
        reconciliation=reconciliation,
        selected_financials=selected_financials,
        fy_coverage=fy_coverage,
        comparisons=comparisons,
        loan_checks=loan_checks,
    )

    unknown_forms_count = sum(
        1 for r in normalized if r.form is not None and r.form not in KNOWN_FORMS
    )
    validation_summary = ValidationSummary(
        total_records=len(normalized),
        accepted_count=sum(1 for r in normalized if r.outcome == ProcessingOutcome.ACCEPTED),
        partially_usable_count=sum(
            1 for r in normalized if r.outcome == ProcessingOutcome.PARTIALLY_USABLE
        ),
        excluded_count=sum(1 for r in normalized if r.outcome == ProcessingOutcome.EXCLUDED),
        untraceable_count=sum(1 for r in normalized if r.outcome == ProcessingOutcome.UNTRACEABLE),
        duplicate_representations_count=sum(
            len(g) - 1 for g in reconciliation.duplicate_id_groups.values()
        ),
        id_collisions_count=len(reconciliation.collision_id_groups),
        unknown_forms_count=unknown_forms_count,
    )

    limitations = [
        "Filing dates do not establish underlying transaction dates (Methodology v1.1).",
        "Temporal proximity between corporate events does not establish causality.",
        "INR is the working currency based on dataset field names and context.",
        "Reported revenue and profit retain source terminology without assuming specific accounting definitions.",
        "Statistical anomaly detection and formal financial materiality require broader historical data and full financial statements.",
    ]
    if any(s.version_count > 1 for s in selected_financials):
        limitations.append(
            "Formal legal supersession of revised filings cannot be verified from JSON records alone (VER 003)."
        )
    if fy_coverage.missing_years:
        limitations.append(
            f"Missing financial year(s) ({', '.join(fy_coverage.missing_years)}) are unavailable, never zero or interpolated."
        )
    if loan_checks:
        limitations.append(
            "Loan repayment and registration filings lack explicit facility identifiers; same-facility linkage is unverified."
        )

    evidence_registry = build_evidence_registry(
        profile=profile,
        selected_financials=selected_financials,
        fy_coverage=fy_coverage,
        comparisons=comparisons,
        events=events,
        loan_checks=loan_checks,
        findings=findings,
    )

    narrative_sections = generate_company_story(
        profile=profile,
        validation_summary=validation_summary,
        selected_financials=selected_financials,
        fy_coverage=fy_coverage,
        comparisons=comparisons,
        events=events,
        loan_checks=loan_checks,
        findings=findings,
        registry=evidence_registry,
        limitations=limitations,
    )

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    status = "empty" if len(normalized) == 0 else "completed"

    return AnalysisReport(
        status=status,
        dataset_hash=parsed.dataset_hash,
        methodology_version=settings.methodology_version,
        processing_time_ms=elapsed_ms,
        company_profile=profile,
        validation_summary=validation_summary,
        raw_records=parsed.raw_records,
        normalized_records=normalized,
        selected_financials=selected_financials,
        fy_coverage=fy_coverage,
        financial_comparisons=comparisons,
        corporate_events=events,
        loan_chronology_checks=loan_checks,
        findings=findings,
        evidence_registry=evidence_registry,
        narrative_sections=narrative_sections,
        limitations=limitations,
        warnings=parsed.root_warnings,
    )
