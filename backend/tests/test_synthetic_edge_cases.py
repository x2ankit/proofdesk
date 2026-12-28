"""Synthetic edge-case tests for Methodology v1.1 and ADR v1.0."""

from __future__ import annotations

import json
from decimal import Decimal

from app.pipeline import run_analysis_pipeline


def _run(filings: list[dict], company: str = "Synthetic Test Co"):
    payload = json.dumps({"company": company, "filings": filings}).encode("utf-8")
    return run_analysis_pipeline(payload)


def test_dates_and_units_rejection():
    report = _run([
        {
            "id": "D1",
            "form": "Accounts",
            "filed": "2021-02-29",  # impossible non-leap day
            "financial_year": "2020-21",
            "unit": "lakhs",
            "revenue": 100,
            "profit": 10,
        },
        {
            "id": "D2",
            "form": "Accounts",
            "filed": "2022-05-01T10:00:00Z",  # unsupported timestamp
            "financial_year": "2021-22",
            "unit": "USD",  # unsupported unit
            "revenue": 200,
            "profit": 20,
        },
    ])
    n_by_id = {r.filing_id: r for r in report.normalized_records}
    assert n_by_id["D1"].filed_date is None
    assert n_by_id["D1"].usable_for_chronology is False
    assert n_by_id["D1"].usable_for_financials is True
    assert n_by_id["D1"].outcome.value == "partially_usable"

    assert n_by_id["D2"].filed_date is None
    assert n_by_id["D2"].unit_normalized is None
    assert n_by_id["D2"].usable_for_financials is False
    assert n_by_id["D2"].outcome.value == "excluded_from_specific_analysis"


def test_partial_validation_missing_profit_keeps_revenue():
    report = _run([
        {
            "id": "P1",
            "form": "Accounts",
            "filed": "bad-date",
            "financial_year": "2022-23",
            "unit": "lakhs",
            "revenue": 150.5,
            "profit": None,
        }
    ])
    rec = report.normalized_records[0]
    assert rec.outcome.value == "partially_usable"
    assert rec.revenue_lakhs == Decimal("150.5")
    assert rec.profit_lakhs is None
    assert rec.usable_for_chronology is False
    assert rec.usable_for_financials is True
    assert report.selected_financials[0].margin_status == "unavailable"


def test_untraceable_and_unknown_form():
    report = _run([
        {"form": "Accounts", "filed": "2022-01-01", "financial_year": "2021-22", "unit": "lakhs", "revenue": 10, "profit": 1},
        {"id": "U1", "form": "Custom Regulatory Notice", "filed": "2022-02-01", "extra": 42},
    ])
    assert report.validation_summary.untraceable_count == 1
    assert report.validation_summary.unknown_forms_count == 1
    assert report.normalized_records[1].outcome.value == "accepted"
    assert report.normalized_records[1].form == "Custom Regulatory Notice"


def test_identifier_collision_and_possible_duplicate():
    report = _run([
        {"id": "C1", "form": "Accounts", "filed": "2021-10-01", "financial_year": "2020-21", "unit": "lakhs", "revenue": 100, "profit": 10},
        {"id": "C1", "form": "Accounts", "filed": "2021-10-01", "financial_year": "2020-21", "unit": "lakhs", "revenue": 120, "profit": 15},
        {"id": "PD1", "form": "Accounts", "filed": "2022-10-01", "financial_year": "2021-22", "unit": "lakhs", "revenue": 200, "profit": 20},
        {"id": "PD2", "form": "Accounts", "filed": "2022-10-05", "financial_year": "2021-22", "unit": "lakhs", "revenue": 200, "profit": 20},
    ])
    assert report.validation_summary.id_collisions_count == 1
    rules = {f.rule_ref for f in report.findings}
    assert "DUP 003" in rules
    assert "DUP 004" in rules


def test_zero_and_negative_revenue_and_sign_transitions():
    report = _run([
        {"id": "F1", "form": "Accounts", "filed": "2020-10-01", "financial_year": "2019-20", "unit": "lakhs", "revenue": 100, "profit": -20},
        {"id": "F2", "form": "Accounts", "filed": "2021-10-01", "financial_year": "2020-21", "unit": "lakhs", "revenue": 0, "profit": 0},
        {"id": "F3", "form": "Accounts", "filed": "2022-10-01", "financial_year": "2021-22", "unit": "lakhs", "revenue": -50, "profit": -10},
    ])
    by_fy = {s.financial_year: s for s in report.selected_financials}
    assert by_fy["2019-20"].margin_status == "valid"
    assert by_fy["2019-20"].margin_pct == Decimal("-20")
    assert by_fy["2020-21"].margin_status == "undefined_zero_revenue"
    assert by_fy["2021-22"].margin_status == "suppressed_negative_revenue"

    comps = {(c.from_year, c.to_year): c for c in report.financial_comparisons}
    c1 = comps[("2019-20", "2020-21")]
    assert c1.revenue_pct_change == Decimal("-100")
    assert c1.profit_pct_change is None  # negative -> zero suppressed

    c2 = comps[("2020-21", "2021-22")]
    assert c2.revenue_pct_change is None  # negative revenue suppressed


def test_ambiguous_revision_and_non_accounts_narrative_verification():
    # Ambiguous revision (VER 004): two Accounts filings in same FY without explicit revision note
    report_amb = _run([
        {"id": "A1", "form": "Accounts", "filed": "2022-10-01", "financial_year": "2021-22", "unit": "lakhs", "revenue": 100, "profit": 10},
        {"id": "A2", "form": "Accounts", "filed": "2022-11-01", "financial_year": "2021-22", "unit": "lakhs", "revenue": 110, "profit": 12},
    ])
    assert report_amb.selected_financials[0].is_ambiguous_revision is True
    assert any(f.rule_ref == "VER 004" for f in report_amb.findings)

    # Non-Accounts dataset: all 8 narrative sections remain verified without fallback
    report_inc = _run([
        {"id": "INC1", "form": "Incorporation", "filed": "2020-01-15", "financial_year": None, "directors": ["A"], "capital_inr": 100000},
    ])
    assert len(report_inc.narrative_sections) == 8
    assert all(sec.verified and not sec.fallback_used for sec in report_inc.narrative_sections)
