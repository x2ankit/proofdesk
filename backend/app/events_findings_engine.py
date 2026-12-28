"""Corporate events, loan chronology, unusual movement detection, and Pareto prioritisation."""

from __future__ import annotations

from collections import defaultdict
from decimal import Decimal
from typing import Any

from .models import (
    CompanyProfile,
    CorporateEvent,
    DimensionLevel,
    FinancialComparison,
    FinancialYearCoverage,
    Finding,
    LoanChronologyCheck,
    NormalizedRecord,
    ParetoDimensions,
    ProcessingOutcome,
    SelectedFinancialRecord,
)
from .reconciler import ReconciliationResult

_LEVEL_RANK: dict[DimensionLevel, int | None] = {
    "None": 0,
    "Low": 1,
    "Medium": 2,
    "High": 3,
    "Unknown": None,  # Unknown is never treated as Low
}


def _fmt_dec(val: Decimal | None, places: int = 2) -> str:
    if val is None:
        return "N/A"
    return f"{val:,.{places}f}"


def extract_company_profile(
    company_name: str | None,
    source_note: str | None,
    deduplicated: list[NormalizedRecord],
) -> CompanyProfile:
    """Extract company identity, incorporation details, and latest shareholder count."""
    inc_rec = next(
        (r for r in deduplicated if r.form == "Incorporation" and r.filing_id is not None),
        None,
    )
    annual_returns = [
        r
        for r in deduplicated
        if r.form == "Annual return" and r.shareholders is not None and r.filing_id is not None
    ]
    latest_ar = None
    if annual_returns:
        dated = [r for r in annual_returns if r.filed_date is not None]
        latest_ar = max(dated, key=lambda r: (r.filed_date, r.position)) if dated else annual_returns[-1]

    return CompanyProfile(
        company_name=company_name,
        source_note=source_note,
        incorporation_date=inc_rec.filed_date if inc_rec else None,
        incorporation_filing_id=inc_rec.filing_id if inc_rec else None,
        initial_capital_inr=inc_rec.capital_inr if inc_rec else None,
        initial_directors=list(inc_rec.directors) if inc_rec and inc_rec.directors else [],
        latest_shareholders=latest_ar.shareholders if latest_ar else None,
        latest_shareholders_filing_id=latest_ar.filing_id if latest_ar else None,
    )


def extract_corporate_events(deduplicated: list[NormalizedRecord]) -> list[CorporateEvent]:
    """Build chronological corporate event ledger (CORP 001 - CORP 005, DATE 005)."""
    eligible = [
        r
        for r in deduplicated
        if r.usable_for_chronology and r.filed_date is not None and r.filing_id is not None
    ]
    # Sort strictly by calendar date; preserve source position for same-day records without inventing order
    eligible.sort(key=lambda r: (r.filed_date, r.position))

    date_counts: dict[Any, int] = defaultdict(int)
    for r in eligible:
        date_counts[r.filed_date] += 1

    events: list[CorporateEvent] = []
    for idx, r in enumerate(eligible, start=1):
        assert r.filed_date is not None and r.filing_id is not None
        same_day_gid = (
            f"SAMEDAY-{r.filed_date.isoformat()}" if date_counts[r.filed_date] > 1 else None
        )
        form = r.form or "Unknown"
        details: dict[str, Any] = {}
        event_type = form

        if form == "Incorporation":
            dirs = ", ".join(r.directors) if r.directors else "unspecified directors"
            cap = f"₹{r.capital_inr:,.0f}" if r.capital_inr is not None else "unspecified capital"
            summary = f"Company incorporated with directors ({dirs}) and capital {cap}."
            details = {"directors": r.directors, "capital_inr": str(r.capital_inr) if r.capital_inr is not None else None}
        elif form == "Accounts":
            rev_s = f"₹{_fmt_dec(r.revenue_lakhs)} lakh" if r.revenue_lakhs is not None else "N/A"
            prof_s = f"₹{_fmt_dec(r.profit_lakhs)} lakh" if r.profit_lakhs is not None else "N/A"
            rev_tag = " (Explicitly Revised)" if r.is_explicit_revision else ""
            summary = f"Accounts filed for FY {r.financial_year or 'N/A'}{rev_tag}: revenue {rev_s}, profit {prof_s}."
            details = {
                "financial_year": r.financial_year,
                "unit_raw": r.unit_raw,
                "revenue_lakhs": str(r.revenue_lakhs) if r.revenue_lakhs is not None else None,
                "profit_lakhs": str(r.profit_lakhs) if r.profit_lakhs is not None else None,
                "is_explicit_revision": r.is_explicit_revision,
            }
        elif form == "Annual return":
            sh_s = str(r.shareholders) if r.shareholders is not None else "N/A"
            summary = f"Annual return filed for FY {r.financial_year or 'N/A'} reporting {sh_s} shareholders."
            details = {"financial_year": r.financial_year, "shareholders": r.shareholders}
        elif form == "Share allotment":
            if r.shares is not None and r.shares > 0 and r.raised_inr is not None:
                quotient = r.raised_inr / Decimal(r.shares)
                summary = (
                    f"Share allotment of {r.shares:,} shares raising ₹{r.raised_inr:,.0f} "
                    f"(arithmetic quotient ₹{_fmt_dec(quotient)} per reported share; not a verified issue price)."
                )
                details = {
                    "shares": r.shares,
                    "raised_inr": str(r.raised_inr),
                    "arithmetic_quotient_inr_per_share": str(quotient),
                }
            else:
                summary = "Share allotment filing recorded."
                details = {"shares": r.shares, "raised_inr": str(r.raised_inr) if r.raised_inr is not None else None}
        elif form == "Director joined":
            summary = f"Director appointment filed: {r.director_name or 'unspecified'}."
            details = {"name": r.director_name}
        elif form == "Director left":
            summary = f"Director departure filed: {r.director_name or 'unspecified'}."
            details = {"name": r.director_name}
        elif form in ("Loan registered", "Loan repaid"):
            amt_s = f"₹{r.amount_inr:,.0f}" if r.amount_inr is not None else "unspecified amount"
            summary = f"{form} with {r.lender or 'unspecified lender'} for {amt_s}."
            details = {"lender": r.lender, "amount_inr": str(r.amount_inr) if r.amount_inr is not None else None}
        else:
            summary = f"Filing of form '{form}' recorded (unknown form semantics preserved)."

        events.append(
            CorporateEvent(
                event_id=f"EVT-{idx:03d}",
                position=r.position,
                filing_id=r.filing_id,
                form=form,
                event_type=event_type,
                filed_date=r.filed_date,
                filed_raw=str(r.filed_raw),
                financial_year=r.financial_year,
                summary=summary,
                details=details,
                same_day_group_id=same_day_gid,
            )
        )

    return events


def check_loan_chronology(deduplicated: list[NormalizedRecord]) -> list[LoanChronologyCheck]:
    """Compare Loan repaid vs Loan registered filing dates (LOAN 001 - LOAN 004)."""
    regs = [
        r
        for r in deduplicated
        if r.form == "Loan registered"
        and r.usable_for_chronology
        and r.filed_date is not None
        and r.lender
        and r.amount_inr is not None
        and r.filing_id
    ]
    repays = [
        r
        for r in deduplicated
        if r.form == "Loan repaid"
        and r.usable_for_chronology
        and r.filed_date is not None
        and r.lender
        and r.amount_inr is not None
        and r.filing_id
    ]

    checks: list[LoanChronologyCheck] = []
    for rep in repays:
        for reg in regs:
            if (
                rep.lender
                and reg.lender
                and rep.lender.lower() == reg.lender.lower()
                and rep.amount_inr == reg.amount_inr
                and rep.filed_date is not None
                and reg.filed_date is not None
            ):
                if rep.filed_date < reg.filed_date:
                    diff = (reg.filed_date - rep.filed_date).days
                    checks.append(
                        LoanChronologyCheck(
                            repayment_filing_id=rep.filing_id or "",
                            repayment_date=rep.filed_date,
                            registration_filing_id=reg.filing_id or "",
                            registration_date=reg.filed_date,
                            days_difference=diff,
                            lender=rep.lender,
                            amount_inr=rep.amount_inr,
                            same_facility_verified=False,
                            classification="Unresolved hypothesis",
                            note=(
                                f"Repayment filing {rep.filing_id} ({rep.filed_date}) precedes registration "
                                f"filing {reg.filing_id} ({reg.filed_date}) by {diff} calendar days. "
                                "Without explicit facility identifiers, same-facility linkage is unverified."
                            ),
                        )
                    )
    return checks


def _dominates(a: ParetoDimensions, b: ParetoDimensions) -> bool:
    """Return True iff candidate A dominates B across the four dimensions without weights."""
    dims_a = [
        _LEVEL_RANK[a.movement_magnitude],
        _LEVEL_RANK[a.cross_metric_consistency],
        _LEVEL_RANK[a.data_quality_evidence],
        _LEVEL_RANK[a.interpretive_impact],
    ]
    dims_b = [
        _LEVEL_RANK[b.movement_magnitude],
        _LEVEL_RANK[b.cross_metric_consistency],
        _LEVEL_RANK[b.data_quality_evidence],
        _LEVEL_RANK[b.interpretive_impact],
    ]
    strictly_greater = False
    for va, vb in zip(dims_a, dims_b):
        if va is None or vb is None:
            # Unknown evidence cannot be assumed low concern or dominated
            if va != vb:
                return False
            continue
        if va < vb:
            return False
        if va > vb:
            strictly_greater = True
    return strictly_greater


def _assign_pareto_tiers(findings: list[Finding]) -> None:
    """Assign reproducible Pareto tiers (1 = non-dominated frontier) without arbitrary tie-breaking."""
    if not findings:
        return

    # Group findings by unique 4-dimension tuple (at most 5^4 = 625 unique tuples)
    dim_to_indices: dict[tuple[DimensionLevel, DimensionLevel, DimensionLevel, DimensionLevel], list[int]] = defaultdict(list)
    dim_obj_by_key: dict[tuple[DimensionLevel, DimensionLevel, DimensionLevel, DimensionLevel], ParetoDimensions] = {}
    for idx, f in enumerate(findings):
        d = f.pareto_dimensions
        key = (
            d.movement_magnitude,
            d.cross_metric_consistency,
            d.data_quality_evidence,
            d.interpretive_impact,
        )
        dim_to_indices[key].append(idx)
        dim_obj_by_key[key] = d

    unique_keys = list(dim_to_indices.keys())
    dominators_of_key: dict[tuple[DimensionLevel, DimensionLevel, DimensionLevel, DimensionLevel], list[str]] = {}
    for k_i in unique_keys:
        dom_ids: list[str] = []
        for k_j in unique_keys:
            if k_i != k_j and _dominates(dim_obj_by_key[k_j], dim_obj_by_key[k_i]):
                for f_idx in dim_to_indices[k_j]:
                    dom_ids.append(findings[f_idx].finding_id)
        dominators_of_key[k_i] = dom_ids

    for idx, f in enumerate(findings):
        d = f.pareto_dimensions
        key = (
            d.movement_magnitude,
            d.cross_metric_consistency,
            d.data_quality_evidence,
            d.interpretive_impact,
        )
        f.dominated_by = dominators_of_key[key]

    remaining_keys = set(unique_keys)
    tier = 1
    while remaining_keys:
        frontier_keys = [
            k_i
            for k_i in remaining_keys
            if not any(
                _dominates(dim_obj_by_key[k_j], dim_obj_by_key[k_i])
                for k_j in remaining_keys
                if k_j != k_i
            )
        ]
        if not frontier_keys:
            frontier_keys = list(remaining_keys)
        for k in frontier_keys:
            for idx in dim_to_indices[k]:
                findings[idx].pareto_tier = tier
                if tier == 1:
                    findings[idx].investigation_priority = "High"
                elif tier == 2:
                    findings[idx].investigation_priority = "Medium"
                else:
                    findings[idx].investigation_priority = "Low"
            remaining_keys.remove(k)
        tier += 1


def generate_findings(
    normalized: list[NormalizedRecord],
    reconciliation: ReconciliationResult,
    selected_financials: list[SelectedFinancialRecord],
    fy_coverage: FinancialYearCoverage,
    comparisons: list[FinancialComparison],
    loan_checks: list[LoanChronologyCheck],
) -> list[Finding]:
    """Generate all deterministic, evidence-backed findings with Pareto prioritisation."""
    findings: list[Finding] = []
    counter = 1

    def next_id() -> str:
        nonlocal counter
        fid = f"FND-{counter:03d}"
        counter += 1
        return fid

    # 1. Untraceable records
    untraceable = [r for r in normalized if r.outcome == ProcessingOutcome.UNTRACEABLE]
    if untraceable:
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="PRD-INGEST-UNTRACEABLE",
                title=f"{len(untraceable)} untraceable record(s) missing valid filing ID",
                classification="Confirmed data issue",
                confidence="High",
                data_integrity_impact="High",
                financial_significance="Unknown",
                investigation_priority="High",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="High",
                    interpretive_impact="Unknown",
                ),
                source_filing_ids=[],
                original_values={"record_positions": [r.position for r in untraceable]},
                normalized_values={},
                calculations=[],
                limitations=["Records without valid filing IDs cannot be attributed to a verifiable source."],
                summary=(
                    f"{len(untraceable)} record(s) at position(s) {[r.position for r in untraceable]} "
                    "lack a valid filing ID and were marked untraceable."
                ),
            )
        )

    # 2. Duplicate representations (DUP 001 / DUP 002)
    for fid, group in reconciliation.duplicate_id_groups.items():
        raw_dates = [str(r.filed_raw) for r in group]
        norm_date = group[0].filed_date.isoformat() if group[0].filed_date else "N/A"
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="DUP 001 / DUP 002",
                title=f"Duplicate representation detected for filing {fid}",
                classification="Confirmed data issue",
                confidence="High",
                data_integrity_impact="Medium",
                financial_significance="Low",
                investigation_priority="Medium",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="High",
                    interpretive_impact="Low",
                ),
                source_filing_ids=[fid],
                original_values={"positions": [r.position for r in group], "filed_raw": raw_dates},
                normalized_values={"resolved_date": norm_date, "analytical_count": 1},
                calculations=[f"{len(group)} raw records with identical normalized content reconciled to 1 analytical observation."],
                limitations=["Source dataset contains repeated representation; both raw records remain preserved."],
                summary=(
                    f"Filing {fid} appears {len(group)} times with identical normalized content "
                    f"(raw dates: {', '.join(raw_dates)} -> {norm_date}). Counted once in analytical calculations."
                ),
            )
        )

    # 3. Identifier collisions (DUP 003)
    for fid, group in reconciliation.collision_id_groups.items():
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="DUP 003",
                title=f"Identifier collision detected for filing ID {fid}",
                classification="Confirmed data issue",
                confidence="High",
                data_integrity_impact="High",
                financial_significance="Unknown",
                investigation_priority="High",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="High",
                    interpretive_impact="Unknown",
                ),
                source_filing_ids=[fid],
                original_values={"positions": [r.position for r in group]},
                normalized_values={"preserved_count": len(group)},
                calculations=[],
                limitations=["Conflicting records share the same filing ID; neither was overwritten."],
                summary=f"Filing ID {fid} appears {len(group)} times with conflicting content. Both records preserved.",
            )
        )

    # 4. Possible duplicates with different IDs (DUP 004)
    for fy, id_a, id_b in reconciliation.possible_duplicate_pairs:
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="DUP 004",
                title=f"Possible duplicate Accounts filings for FY {fy} ({id_a}, {id_b})",
                classification="Unresolved hypothesis",
                confidence="Medium",
                data_integrity_impact="Medium",
                financial_significance="Low",
                investigation_priority="Medium",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="Medium",
                    interpretive_impact="Low",
                ),
                source_filing_ids=[id_a, id_b],
                original_values={"financial_year": fy},
                normalized_values={},
                calculations=[],
                limitations=["Distinct filing IDs share identical FY and financial figures; confirmation requires external registry check."],
                summary=f"Filings {id_a} and {id_b} report identical normalized revenue and profit for FY {fy}.",
            )
        )

    # 5. Missing financial years (FY 002 / FY 003)
    if fy_coverage.missing_years:
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="FY 002 / FY 003",
                title=f"Missing financial year(s): {', '.join(fy_coverage.missing_years)}",
                classification="Confirmed data issue",
                confidence="High",
                data_integrity_impact="High",
                financial_significance="High",
                investigation_priority="High",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="High",
                    interpretive_impact="High",
                ),
                source_filing_ids=[r.selected_filing_id for r in selected_financials],
                original_values={"represented_years": fy_coverage.represented_years},
                normalized_values={
                    "expected_count": fy_coverage.expected_count,
                    "represented_count": fy_coverage.represented_count,
                    "missing_years": fy_coverage.missing_years,
                },
                calculations=[
                    f"{fy_coverage.expected_count} expected - {fy_coverage.represented_count} represented = {fy_coverage.missing_count} missing."
                ],
                limitations=[
                    "Missing years are treated as unavailable, never zero or interpolated.",
                    "Whether the missing filing is absent from the official registry cannot be established from the JSON alone.",
                ],
                summary=(
                    f"Out of {fy_coverage.expected_count} expected financial years, {fy_coverage.represented_count} are represented "
                    f"and {fy_coverage.missing_count} is missing ({', '.join(fy_coverage.missing_years)})."
                ),
            )
        )

    # 6. Revision filings & ambiguous revisions (VER 002 / VER 004)
    for sel in selected_financials:
        if sel.version_count > 1:
            ids = [v.filing_id for v in sel.all_versions]
            calcs = []
            if len(sel.all_versions) >= 2:
                orig = sel.all_versions[0]
                rev = next((v for v in sel.all_versions if v.is_selected), sel.all_versions[-1])
                if orig.revenue_lakhs is not None and rev.revenue_lakhs is not None:
                    calcs.append(
                        f"Revenue change: {_fmt_dec(rev.revenue_lakhs - orig.revenue_lakhs)} lakh "
                        f"({_fmt_dec(orig.revenue_lakhs)} -> {_fmt_dec(rev.revenue_lakhs)})."
                    )
                if orig.profit_lakhs is not None and rev.profit_lakhs is not None:
                    calcs.append(
                        f"Profit change: {_fmt_dec(rev.profit_lakhs - orig.profit_lakhs)} lakh "
                        f"({_fmt_dec(orig.profit_lakhs)} -> {_fmt_dec(rev.profit_lakhs)})."
                    )
            findings.append(
                Finding(
                    finding_id=next_id(),
                    rule_ref="VER 004" if sel.is_ambiguous_revision else "VER 002",
                    title=(
                        f"Ambiguous multiple Accounts filings for FY {sel.financial_year}"
                        if sel.is_ambiguous_revision
                        else f"Revised Accounts filing selected for FY {sel.financial_year} ({sel.selected_filing_id})"
                    ),
                    classification="Unresolved hypothesis" if sel.is_ambiguous_revision else "Confirmed data issue",
                    confidence="Medium" if sel.is_ambiguous_revision else "High",
                    data_integrity_impact="Medium" if sel.is_ambiguous_revision else "Low",
                    financial_significance="Medium",
                    investigation_priority="Medium",
                    pareto_dimensions=ParetoDimensions(
                        movement_magnitude="Low",
                        cross_metric_consistency="Low",
                        data_quality_evidence="Medium",
                        interpretive_impact="Medium",
                    ),
                    source_filing_ids=ids,
                    original_values={"versions": [v.model_dump(mode="json") for v in sel.all_versions]},
                    normalized_values={"selected_filing_id": sel.selected_filing_id},
                    calculations=calcs,
                    limitations=[
                        "Formal legal supersession cannot be established without external regulatory confirmation (VER 003)."
                    ],
                    summary=sel.selection_reason,
                )
            )

    # 7. Field-level validation exclusions (invalid dates, unsupported units, missing/negative values)
    invalid_records = [
        r
        for r in normalized
        if r.outcome in (ProcessingOutcome.PARTIALLY_USABLE, ProcessingOutcome.EXCLUDED)
        and r.filing_id is not None
    ]
    for r in invalid_records:
        issue_msgs = "; ".join(i.message for i in r.issues)
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="ADR-PARTIAL-VAL",
                title=f"Partial/excluded record validation issues on {r.filing_id}",
                classification="Confirmed data issue",
                confidence="High",
                data_integrity_impact="Medium",
                financial_significance="Unknown" if not r.usable_for_financials else "Low",
                investigation_priority="Medium",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="None",
                    data_quality_evidence="High",
                    interpretive_impact="Unknown" if not r.usable_for_financials else "Low",
                ),
                source_filing_ids=[r.filing_id] if r.filing_id else [],
                original_values={"filed_raw": r.filed_raw, "unit_raw": r.unit_raw, "revenue_raw": r.revenue_raw, "profit_raw": r.profit_raw},
                normalized_values={"outcome": r.outcome.value, "exclusions": r.exclusions},
                calculations=[],
                limitations=[f"Affected analyses excluded: {', '.join(r.exclusions) or 'none'}."],
                summary=f"Filing {r.filing_id} ({r.outcome.value}): {issue_msgs}",
            )
        )

    # 8. Negative revenue flags (FIN 004)
    for sel in selected_financials:
        if sel.margin_status == "suppressed_negative_revenue":
            findings.append(
                Finding(
                    finding_id=next_id(),
                    rule_ref="FIN 004",
                    title=f"Negative revenue reported in FY {sel.financial_year} ({sel.selected_filing_id})",
                    classification="Confirmed data issue",
                    confidence="High",
                    data_integrity_impact="High",
                    financial_significance="High",
                    investigation_priority="High",
                    pareto_dimensions=ParetoDimensions(
                        movement_magnitude="High",
                        cross_metric_consistency="High",
                        data_quality_evidence="High",
                        interpretive_impact="High",
                    ),
                    source_filing_ids=[sel.selected_filing_id],
                    original_values={"revenue_raw": sel.revenue_raw, "unit_raw": sel.unit_raw},
                    normalized_values={"revenue_lakhs": str(sel.revenue_lakhs)},
                    calculations=["Conventional margin and percentage growth suppressed per FIN 004."],
                    limitations=["Accounting definition of negative revenue requires source statement review."],
                    summary=f"Filing {sel.selected_filing_id} reports negative revenue ({sel.revenue_lakhs} lakh) for FY {sel.financial_year}.",
                )
            )

    # 9. Loan chronology checks (LOAN 004)
    for lc in loan_checks:
        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="LOAN 001 / LOAN 003 / LOAN 004",
                title=f"Loan repayment filing {lc.repayment_filing_id} precedes registration filing {lc.registration_filing_id}",
                classification="Unresolved hypothesis",
                confidence="High",
                data_integrity_impact="Medium",
                financial_significance="Medium",
                investigation_priority="Medium",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude="None",
                    cross_metric_consistency="Medium",
                    data_quality_evidence="Medium",
                    interpretive_impact="Medium",
                ),
                source_filing_ids=[lc.repayment_filing_id, lc.registration_filing_id],
                original_values={
                    "repayment_date": lc.repayment_date.isoformat(),
                    "registration_date": lc.registration_date.isoformat(),
                    "lender": lc.lender,
                    "amount_inr": str(lc.amount_inr),
                },
                normalized_values={"days_difference": lc.days_difference},
                calculations=[
                    f"{lc.registration_date.isoformat()} - {lc.repayment_date.isoformat()} = {lc.days_difference} calendar days."
                ],
                limitations=[
                    "Filing dates do not establish transaction dates.",
                    "Without explicit facility identifiers, same-facility linkage is unverified.",
                ],
                summary=lc.note,
            )
        )

    # 10. Unusual financial movements (ANM 001 - ANM 006) without arbitrary fixed thresholds
    sel_by_fy = {s.financial_year: s for s in selected_financials}
    for comp in comparisons:
        prev_sel = sel_by_fy.get(comp.from_year)
        curr_sel = sel_by_fy.get(comp.to_year)
        if not prev_sel or not curr_sel:
            continue

        # Identify structurally notable movements:
        # (a) Order-of-magnitude shifts (>= 2x or <= 0.5x in revenue), OR
        # (b) Profit sign transitions, OR
        # (c) Divergent revenue vs profit directions
        rev_ratio_notable = False
        if (
            prev_sel.revenue_lakhs is not None
            and curr_sel.revenue_lakhs is not None
            and prev_sel.revenue_lakhs > Decimal("0")
            and curr_sel.revenue_lakhs > Decimal("0")
        ):
            ratio = curr_sel.revenue_lakhs / prev_sel.revenue_lakhs
            if ratio >= Decimal("2") or ratio <= Decimal("0.5"):
                rev_ratio_notable = True

        profit_sign_flip = (
            prev_sel.profit_lakhs is not None
            and curr_sel.profit_lakhs is not None
            and (
                (prev_sel.profit_lakhs < 0 and curr_sel.profit_lakhs > 0)
                or (prev_sel.profit_lakhs > 0 and curr_sel.profit_lakhs < 0)
            )
        )

        divergent_direction = (
            comp.revenue_abs_change is not None
            and comp.profit_abs_change is not None
            and (
                (comp.revenue_abs_change > 0 and comp.profit_abs_change < 0)
                or (comp.revenue_abs_change < 0 and comp.profit_abs_change > 0)
            )
        )

        if not (rev_ratio_notable or profit_sign_flip or divergent_direction):
            continue

        # Assess four Pareto dimensions independently
        unit_changed = str(prev_sel.unit_raw) != str(curr_sel.unit_raw)
        has_gap = not comp.is_consecutive

        # Movement magnitude
        if (
            comp.revenue_pct_change is not None
            and abs(comp.revenue_pct_change) >= Decimal("90")
        ) or (
            comp.revenue_abs_change is not None
            and abs(comp.revenue_abs_change) >= Decimal("500")
        ):
            mag: DimensionLevel = "High"
        elif rev_ratio_notable or profit_sign_flip:
            mag = "Medium"
        else:
            mag = "Low"

        # Cross-metric consistency
        if divergent_direction or profit_sign_flip:
            cons: DimensionLevel = "High"
        elif (
            comp.margin_abs_change_pp is not None
            and abs(comp.margin_abs_change_pp) >= Decimal("5")
        ):
            cons = "Medium"
        else:
            cons = "Low"

        # Data quality evidence
        if unit_changed or has_gap:
            dq: DimensionLevel = "Medium"
        else:
            dq = "Low"

        # Interpretive impact
        imp: DimensionLevel = "High" if mag == "High" or profit_sign_flip else "Medium"

        rev_pct_s = (
            f"{comp.revenue_pct_change:+.2f}%"
            if comp.revenue_pct_change is not None
            else "N/A"
        )
        calcs = [
            f"Revenue: ₹{_fmt_dec(prev_sel.revenue_lakhs)} lakh -> ₹{_fmt_dec(curr_sel.revenue_lakhs)} lakh ({rev_pct_s}).",
            f"Profit: ₹{_fmt_dec(prev_sel.profit_lakhs)} lakh -> ₹{_fmt_dec(curr_sel.profit_lakhs)} lakh (abs Δ ₹{_fmt_dec(comp.profit_abs_change)} lakh).",
        ]
        if prev_sel.margin_pct is not None and curr_sel.margin_pct is not None:
            calcs.append(
                f"Margin: {_fmt_dec(prev_sel.margin_pct)}% -> {_fmt_dec(curr_sel.margin_pct)}%."
            )

        limitations = [
            "A large financial movement is an unusual financial pattern requiring investigation, not automatically a confirmed data error (ANM 006).",
        ]
        if unit_changed:
            limitations.append(
                f"Reported unit changed between periods ({prev_sel.unit_raw} -> {curr_sel.unit_raw}); unit {curr_sel.unit_raw} is preserved unless corroborating evidence establishes an error."
            )
        if has_gap:
            limitations.append(
                f"Intervening missing year(s): {', '.join(comp.intervening_missing_years)}."
            )

        findings.append(
            Finding(
                finding_id=next_id(),
                rule_ref="ANM 001 / ANM 002 / ANM 003 / ANM 006",
                title=f"Unusual financial movement: FY {comp.from_year} to FY {comp.to_year} ({comp.from_filing_id} -> {comp.to_filing_id})",
                classification="Unusual financial pattern",
                confidence="High",
                data_integrity_impact="Low",
                financial_significance="High" if mag == "High" else "Medium",
                investigation_priority="High",
                pareto_dimensions=ParetoDimensions(
                    movement_magnitude=mag,
                    cross_metric_consistency=cons,
                    data_quality_evidence=dq,
                    interpretive_impact=imp,
                ),
                source_filing_ids=[comp.from_filing_id, comp.to_filing_id],
                original_values={
                    comp.from_filing_id: {
                        "unit": prev_sel.unit_raw,
                        "revenue": prev_sel.revenue_raw,
                        "profit": prev_sel.profit_raw,
                    },
                    comp.to_filing_id: {
                        "unit": curr_sel.unit_raw,
                        "revenue": curr_sel.revenue_raw,
                        "profit": curr_sel.profit_raw,
                    },
                },
                normalized_values={
                    comp.from_year: {
                        "revenue_lakhs": str(prev_sel.revenue_lakhs),
                        "profit_lakhs": str(prev_sel.profit_lakhs),
                    },
                    comp.to_year: {
                        "revenue_lakhs": str(curr_sel.revenue_lakhs),
                        "profit_lakhs": str(curr_sel.profit_lakhs),
                    },
                },
                calculations=calcs,
                limitations=limitations,
                summary=(
                    f"Between FY {comp.from_year} ({comp.from_filing_id}) and FY {comp.to_year} ({comp.to_filing_id}), "
                    f"revenue moved from ₹{_fmt_dec(prev_sel.revenue_lakhs)} lakh to ₹{_fmt_dec(curr_sel.revenue_lakhs)} lakh ({rev_pct_s}) "
                    f"and profit moved from ₹{_fmt_dec(prev_sel.profit_lakhs)} lakh to ₹{_fmt_dec(curr_sel.profit_lakhs)} lakh."
                ),
            )
        )

    _assign_pareto_tiers(findings)
    findings.sort(key=lambda f: (f.pareto_tier or 999, f.finding_id))
    return findings
