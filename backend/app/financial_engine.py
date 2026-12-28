"""Deterministic financial calculations using Decimal arithmetic."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from .models import (
    FinancialComparison,
    FinancialYearCoverage,
    SelectedFinancialRecord,
)


def compute_fy_coverage(
    selected_financials: list[SelectedFinancialRecord],
) -> FinancialYearCoverage:
    """Compute expected, represented, and missing financial years (FY 001 - FY 004)."""
    if not selected_financials:
        return FinancialYearCoverage()

    represented_starts = sorted({rec.fy_start_year for rec in selected_financials})
    min_start = represented_starts[0]
    max_start = represented_starts[-1]

    expected_years = [f"{y}-{(y + 1) % 100:02d}" for y in range(min_start, max_start + 1)]
    represented_set = {rec.financial_year for rec in selected_financials}
    represented_years = [fy for fy in expected_years if fy in represented_set]
    missing_years = [fy for fy in expected_years if fy not in represented_set]

    return FinancialYearCoverage(
        expected_years=expected_years,
        represented_years=represented_years,
        missing_years=missing_years,
        expected_count=len(expected_years),
        represented_count=len(represented_years),
        missing_count=len(missing_years),
    )


def compute_margins(selected_financials: list[SelectedFinancialRecord]) -> None:
    """Populate margin_pct and margin_status in place per FIN 001 - FIN 004."""
    for rec in selected_financials:
        rev = rec.revenue_lakhs
        prof = rec.profit_lakhs
        if rev is None or prof is None:
            rec.margin_pct = None
            rec.margin_status = "unavailable"
        elif rev < Decimal("0"):
            rec.margin_pct = None
            rec.margin_status = "suppressed_negative_revenue"
        elif rev == Decimal("0"):
            rec.margin_pct = None
            rec.margin_status = "undefined_zero_revenue"
        else:
            rec.margin_pct = (prof / rev) * Decimal("100")
            rec.margin_status = "valid"


def _compute_metric_change(
    prev: Decimal | None,
    curr: Decimal | None,
    *,
    metric_kind: Literal["revenue", "profit"],
) -> tuple[Decimal | None, Decimal | None, str]:
    """Compute absolute and percentage change under FIN 004 - FIN 008 rules."""
    if prev is None or curr is None:
        return None, None, "Comparison unavailable (missing value)."

    abs_change = curr - prev
    zero = Decimal("0")

    if metric_kind == "revenue" and (prev < zero or curr < zero):
        return (
            abs_change,
            None,
            "Negative revenue encountered; conventional percentage growth suppressed for review (FIN 004).",
        )

    if prev > zero and curr > zero:
        pct = (abs_change / prev) * Decimal("100")
        return abs_change, pct, "Calculated percentage change."

    if prev > zero and curr == zero:
        return abs_change, Decimal("-100"), "Decline to zero (-100%)."

    if prev > zero and curr < zero:
        pct = (abs_change / prev) * Decimal("100")
        return (
            abs_change,
            pct,
            "Sign transition (positive to negative); percentage change calculated and flagged.",
        )

    if prev < zero and curr > zero:
        return (
            abs_change,
            None,
            "Sign transition (negative to positive); percentage change suppressed, absolute change reported.",
        )

    if prev < zero and curr == zero:
        return (
            abs_change,
            None,
            "Transition from negative to zero; percentage change suppressed, absolute change reported.",
        )

    if prev < zero and curr < zero:
        direction = "improvement (smaller loss)" if abs_change > zero else (
            "worsening (larger loss)" if abs_change < zero else "unchanged loss"
        )
        return (
            abs_change,
            None,
            f"Both periods negative ({direction}); percentage change suppressed, absolute change reported.",
        )

    # prev == 0
    if curr != zero:
        return abs_change, None, "Undefined percentage change (zero baseline)."

    return Decimal("0"), None, "Undefined percentage change (zero baseline), zero absolute change."


def compute_comparisons(
    selected_financials: list[SelectedFinancialRecord],
) -> list[FinancialComparison]:
    """Compare adjacent represented financial years with gap disclosure (FIN 007)."""
    if len(selected_financials) < 2:
        return []

    ordered = sorted(selected_financials, key=lambda r: r.fy_start_year)
    comparisons: list[FinancialComparison] = []

    for i in range(1, len(ordered)):
        prev = ordered[i - 1]
        curr = ordered[i]

        gap_years = [
            f"{y}-{(y + 1) % 100:02d}"
            for y in range(prev.fy_start_year + 1, curr.fy_start_year)
        ]
        is_consecutive = len(gap_years) == 0

        rev_abs, rev_pct, rev_note = _compute_metric_change(
            prev.revenue_lakhs, curr.revenue_lakhs, metric_kind="revenue"
        )
        prof_abs, prof_pct, prof_note = _compute_metric_change(
            prev.profit_lakhs, curr.profit_lakhs, metric_kind="profit"
        )

        if not is_consecutive:
            gap_disclosure = (
                f" Non-consecutive comparison across {len(gap_years)} missing intervening year(s): "
                f"{', '.join(gap_years)} (cumulative change, not ordinary YoY)."
            )
            rev_note = rev_note + gap_disclosure
            prof_note = prof_note + gap_disclosure

        margin_diff: Decimal | None = None
        if prev.margin_pct is not None and curr.margin_pct is not None:
            margin_diff = curr.margin_pct - prev.margin_pct

        comparisons.append(
            FinancialComparison(
                from_year=prev.financial_year,
                to_year=curr.financial_year,
                from_filing_id=prev.selected_filing_id,
                to_filing_id=curr.selected_filing_id,
                intervening_missing_years=gap_years,
                is_consecutive=is_consecutive,
                revenue_abs_change=rev_abs,
                revenue_pct_change=rev_pct,
                revenue_rule_note=rev_note,
                profit_abs_change=prof_abs,
                profit_pct_change=prof_pct,
                profit_rule_note=prof_note,
                margin_abs_change_pp=margin_diff,
            )
        )

    return comparisons
