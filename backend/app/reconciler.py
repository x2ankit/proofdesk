"""Duplicate detection and financial version reconciliation (Layer 2 -> Layer 3)."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from .models import (
    FinancialVersionSummary,
    NormalizedRecord,
    SelectedFinancialRecord,
)


def _canonical_signature(rec: NormalizedRecord) -> tuple[Any, ...]:
    """Canonical representation after safe normalization (dates & units)."""
    return (
        rec.form,
        rec.filed_date.isoformat() if rec.filed_date else str(rec.filed_raw),
        rec.financial_year,
        rec.revenue_lakhs if rec.revenue_lakhs is not None else rec.revenue_raw,
        rec.profit_lakhs if rec.profit_lakhs is not None else rec.profit_raw,
        rec.capital_inr,
        rec.shares,
        rec.raised_inr,
        rec.amount_inr,
        rec.shareholders,
        tuple(rec.directors) if rec.directors is not None else None,
        rec.director_name,
        rec.lender,
        rec.note,
    )


@dataclass
class ReconciliationResult:
    """Outputs of duplicate reconciliation and financial version selection."""

    deduplicated_records: list[NormalizedRecord]
    duplicate_id_groups: dict[str, list[NormalizedRecord]]
    collision_id_groups: dict[str, list[NormalizedRecord]]
    possible_duplicate_pairs: list[tuple[str, str, str]]  # (fy, id_a, id_b)
    selected_financials: list[SelectedFinancialRecord]


def reconcile_records(normalized: list[NormalizedRecord]) -> ReconciliationResult:
    """Detect duplicates/collisions and select latest explicitly revised Accounts per FY."""
    by_id: dict[str, list[NormalizedRecord]] = defaultdict(list)
    for rec in normalized:
        if rec.filing_id is not None:
            by_id[rec.filing_id].append(rec)

    duplicate_id_groups: dict[str, list[NormalizedRecord]] = {}
    collision_id_groups: dict[str, list[NormalizedRecord]] = {}
    deduplicated: list[NormalizedRecord] = []

    for rec in normalized:
        if rec.filing_id is None:
            # Untraceable records are never merged
            deduplicated.append(rec)

    for filing_id, group in by_id.items():
        if len(group) == 1:
            deduplicated.append(group[0])
            continue

        sigs = [_canonical_signature(r) for r in group]
        if all(s == sigs[0] for s in sigs[1:]):
            # DUP 001 / DUP 002: Identical duplicate representations
            group_id = f"DUP-{filing_id}"
            for idx, r in enumerate(group):
                r.duplicate_group_id = group_id
                r.is_duplicate_representation = True
                if idx == 0:
                    deduplicated.append(r)
            duplicate_id_groups[filing_id] = group
        else:
            # DUP 003: Identifier collision — preserve all records, flag collision
            group_id = f"COL-{filing_id}"
            for r in group:
                r.duplicate_group_id = group_id
                r.is_id_collision = True
                deduplicated.append(r)
            collision_id_groups[filing_id] = group

    # Restore original position order
    deduplicated.sort(key=lambda r: r.position)

    # DUP 004: Same FY and normalized values with different IDs -> possible duplicate
    possible_duplicate_pairs: list[tuple[str, str, str]] = []
    accounts_by_fy_vals: dict[tuple[str, Any, Any], list[NormalizedRecord]] = defaultdict(list)
    for r in deduplicated:
        if (
            r.form == "Accounts"
            and r.usable_for_financials
            and r.financial_year is not None
            and r.filing_id is not None
        ):
            key = (r.financial_year, r.revenue_lakhs, r.profit_lakhs)
            accounts_by_fy_vals[key].append(r)

    for (fy, _, _), recs in accounts_by_fy_vals.items():
        distinct_ids = []
        for r in recs:
            if r.filing_id and r.filing_id not in distinct_ids:
                distinct_ids.append(r.filing_id)
        if len(distinct_ids) > 1:
            for i in range(len(distinct_ids)):
                for j in range(i + 1, len(distinct_ids)):
                    id_a, id_b = distinct_ids[i], distinct_ids[j]
                    possible_duplicate_pairs.append((fy, id_a, id_b))
            for r in recs:
                others = [fid for fid in distinct_ids if fid != r.filing_id]
                r.possible_duplicate_of = others

    # VER 001 - VER 004: Group Accounts by financial year and select version
    fy_groups: dict[str, list[NormalizedRecord]] = defaultdict(list)
    for r in deduplicated:
        if r.form == "Accounts" and r.usable_for_financials and r.financial_year is not None:
            fy_groups[r.financial_year].append(r)

    selected_financials: list[SelectedFinancialRecord] = []
    for fy in sorted(fy_groups.keys(), key=lambda y: fy_groups[y][0].fy_start_year or 0):
        versions = fy_groups[fy]
        fy_start = versions[0].fy_start_year or 0

        is_ambiguous = False
        if len(versions) == 1:
            chosen = versions[0]
            reason = "Single valid Accounts filing for financial year."
        else:
            explicit_revs = [v for v in versions if v.is_explicit_revision]
            if explicit_revs:
                # Pick latest explicitly revised candidate by filed_date (or position if undated)
                dated_revs = [v for v in explicit_revs if v.filed_date is not None]
                if dated_revs:
                    max_date = max(v.filed_date for v in dated_revs if v.filed_date is not None)
                    top_revs = [v for v in dated_revs if v.filed_date == max_date]
                    if len(top_revs) > 1:
                        is_ambiguous = True
                        chosen = top_revs[-1]
                        reason = (
                            f"Multiple explicitly revised filings share the latest date {max_date}; "
                            f"selected {chosen.filing_id} with ambiguity flagged."
                        )
                    else:
                        chosen = top_revs[0]
                        reason = (
                            f"Selected {chosen.filing_id} as the latest explicitly revised candidate "
                            f"(filed {chosen.filed_date}); earlier version(s) retained."
                        )
                else:
                    is_ambiguous = True
                    chosen = explicit_revs[-1]
                    reason = (
                        f"Explicitly revised filing(s) lack valid filing dates; "
                        f"selected {chosen.filing_id} by source order with ambiguity flagged."
                    )
            else:
                # Multiple versions with NO explicit revision marker -> ambiguous
                is_ambiguous = True
                dated = [v for v in versions if v.filed_date is not None]
                if dated:
                    chosen = max(dated, key=lambda v: (v.filed_date, v.position))
                else:
                    chosen = versions[-1]
                reason = (
                    f"Multiple Accounts filings exist for FY {fy} without an explicit revision marker; "
                    f"selected {chosen.filing_id} provisionally with ambiguity flagged."
                )

        version_summaries = [
            FinancialVersionSummary(
                position=v.position,
                filing_id=v.filing_id or f"pos-{v.position}",
                filed_date=v.filed_date,
                filed_raw=v.filed_raw,
                unit_raw=v.unit_raw,
                revenue_raw=v.revenue_raw,
                revenue_lakhs=v.revenue_lakhs,
                profit_raw=v.profit_raw,
                profit_lakhs=v.profit_lakhs,
                note=v.note,
                is_explicit_revision=v.is_explicit_revision,
                is_selected=(v.position == chosen.position),
            )
            for v in versions
        ]

        selected_financials.append(
            SelectedFinancialRecord(
                financial_year=fy,
                fy_start_year=fy_start,
                selected_record_position=chosen.position,
                selected_filing_id=chosen.filing_id or f"pos-{chosen.position}",
                filed_date=chosen.filed_date,
                unit_raw=chosen.unit_raw,
                revenue_raw=chosen.revenue_raw,
                revenue_lakhs=chosen.revenue_lakhs,
                profit_raw=chosen.profit_raw,
                profit_lakhs=chosen.profit_lakhs,
                margin_pct=None,  # populated by financial_engine
                margin_status="unavailable",
                version_count=len(versions),
                all_versions=version_summaries,
                selection_reason=reason,
                is_ambiguous_revision=is_ambiguous,
            )
        )

    return ReconciliationResult(
        deduplicated_records=deduplicated,
        duplicate_id_groups=duplicate_id_groups,
        collision_id_groups=collision_id_groups,
        possible_duplicate_pairs=possible_duplicate_pairs,
        selected_financials=selected_financials,
    )
