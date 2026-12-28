"""Verification tests against the frozen Methodology v1.1 and supplied filings.json."""

from __future__ import annotations

from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_original_filings_dataset_end_to_end():
    resp = client.get("/api/sample")
    assert resp.status_code == 200
    data = resp.json()

    assert data["status"] == "completed"
    assert data["methodology_version"] == "v1.1"
    assert data["company_profile"]["company_name"] == "Tarangini Packaging Private Limited"

    # 19 raw records preserved, S1081 duplicate counted once
    vs = data["validation_summary"]
    assert vs["total_records"] == 19
    assert vs["accepted_count"] == 19
    assert vs["duplicate_representations_count"] == 1
    assert vs["id_collisions_count"] == 0
    assert len(data["raw_records"]) == 19

    # FY coverage: 9 expected, 8 represented, 1 missing (2020-21)
    cov = data["fy_coverage"]
    assert cov["expected_count"] == 9
    assert cov["represented_count"] == 8
    assert cov["missing_count"] == 1
    assert cov["missing_years"] == ["2020-21"]

    # Selected financials by FY
    by_fy = {row["financial_year"]: row for row in data["selected_financials"]}

    # S1014: 1840000 rupees -> 18.40 lakhs, -310000 -> -3.10 lakhs
    assert Decimal(str(by_fy["2016-17"]["revenue_lakhs"])) == Decimal("18.4")
    assert Decimal(str(by_fy["2016-17"]["profit_lakhs"])) == Decimal("-3.1")
    assert by_fy["2016-17"]["margin_status"] == "valid"

    # S1171 selected over S1166 for 2021-22, both retained
    fy2122 = by_fy["2021-22"]
    assert fy2122["selected_filing_id"] == "S1171"
    assert fy2122["version_count"] == 2
    assert {v["filing_id"] for v in fy2122["all_versions"]} == {"S1166", "S1171"}
    assert Decimal(str(fy2122["revenue_lakhs"])) == Decimal("412.9")
    assert Decimal(str(fy2122["profit_lakhs"])) == Decimal("29.8")

    # S1204: 6.38 crores -> 638 lakhs
    assert Decimal(str(by_fy["2022-23"]["revenue_lakhs"])) == Decimal("638.00")
    assert Decimal(str(by_fy["2022-23"]["profit_lakhs"])) == Decimal("54.00")

    # S1239: preserved in lakhs (8.91)
    assert Decimal(str(by_fy["2023-24"]["revenue_lakhs"])) == Decimal("8.91")

    # Non-consecutive gap disclosure (2019-20 -> 2021-22)
    comps = {(c["from_year"], c["to_year"]): c for c in data["financial_comparisons"]}
    gap_comp = comps[("2019-20", "2021-22")]
    assert gap_comp["is_consecutive"] is False
    assert gap_comp["intervening_missing_years"] == ["2020-21"]
    assert "Non-consecutive" in gap_comp["revenue_rule_note"]

    # S1204 -> S1239 (-98.60%) and S1239 -> S1266 (+12521.77%)
    drop_comp = comps[("2022-23", "2023-24")]
    assert round(Decimal(str(drop_comp["revenue_pct_change"])), 2) == Decimal("-98.60")
    rise_comp = comps[("2023-24", "2024-25")]
    assert round(Decimal(str(rise_comp["revenue_pct_change"])), 2) == Decimal("12521.77")

    # Same-day director events S1130 & S1131 on 2020-12-02
    same_day = [e for e in data["corporate_events"] if e["filed_date"] == "2020-12-02"]
    assert len(same_day) == 2
    assert same_day[0]["same_day_group_id"] == "SAMEDAY-2020-12-02"
    assert same_day[1]["same_day_group_id"] == "SAMEDAY-2020-12-02"

    # Share allotment S1077 quotient = 300
    allotment = next(e for e in data["corporate_events"] if e["filing_id"] == "S1077")
    assert Decimal(allotment["details"]["arithmetic_quotient_inr_per_share"]) == Decimal("300")

    # Loan chronology: S1190 precedes S1102 by 204 days, Unresolved hypothesis
    assert len(data["loan_chronology_checks"]) == 1
    lc = data["loan_chronology_checks"][0]
    assert lc["repayment_filing_id"] == "S1190"
    assert lc["registration_filing_id"] == "S1102"
    assert lc["days_difference"] == 204
    assert lc["same_facility_verified"] is False
    assert lc["classification"] == "Unresolved hypothesis"

    # Narrative sections verified against evidence registry
    assert len(data["narrative_sections"]) == 8
    assert all(sec["verified"] and not sec["fallback_used"] for sec in data["narrative_sections"])
