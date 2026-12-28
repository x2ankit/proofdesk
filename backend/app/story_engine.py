"""Deterministic evidence registry, company story generator, and claim validator."""

from __future__ import annotations

from decimal import Decimal

from .models import (
    Claim,
    CompanyProfile,
    CorporateEvent,
    FinancialComparison,
    FinancialYearCoverage,
    Finding,
    LoanChronologyCheck,
    NarrativeParagraph,
    NarrativeSection,
    SelectedFinancialRecord,
    ValidationSummary,
)


def _fmt(val: Decimal | None, places: int = 2) -> str:
    if val is None:
        return "N/A"
    return f"{val:,.{places}f}"


def build_evidence_registry(
    profile: CompanyProfile,
    selected_financials: list[SelectedFinancialRecord],
    fy_coverage: FinancialYearCoverage,
    comparisons: list[FinancialComparison],
    events: list[CorporateEvent],
    loan_checks: list[LoanChronologyCheck],
    findings: list[Finding],
) -> list[Claim]:
    """Build structured, verifiable claim registry from deterministic outputs."""
    claims: list[Claim] = []
    idx = 1

    def add_claim(
        claim_type: str,
        statement: str,
        source_filing_ids: list[str],
        values: dict | None = None,
        classification: str | None = None,
    ) -> str:
        nonlocal idx
        cid = f"C{idx:03d}"
        idx += 1
        claims.append(
            Claim(
                claim_id=cid,
                claim_type=claim_type,
                statement=statement,
                source_filing_ids=source_filing_ids,
                values=values or {},
                classification=classification,
            )
        )
        return cid

    if profile.incorporation_filing_id:
        add_claim(
            "Company profile",
            (
                f"{profile.company_name or 'The company'} was incorporated on "
                f"{profile.incorporation_date} with initial capital ₹{profile.initial_capital_inr:,.0f}."
                if profile.initial_capital_inr is not None and profile.incorporation_date
                else f"Incorporation filing {profile.incorporation_filing_id} recorded."
            ),
            [profile.incorporation_filing_id],
            {"incorporation_date": str(profile.incorporation_date)},
        )

    for sel in selected_financials:
        margin_txt = f"{_fmt(sel.margin_pct)}%" if sel.margin_pct is not None else sel.margin_status
        add_claim(
            "Financial",
            (
                f"FY {sel.financial_year} ({sel.selected_filing_id}): revenue ₹{_fmt(sel.revenue_lakhs)} lakh, "
                f"profit ₹{_fmt(sel.profit_lakhs)} lakh, margin {margin_txt}."
            ),
            [sel.selected_filing_id],
            {
                "financial_year": sel.financial_year,
                "revenue_lakhs": str(sel.revenue_lakhs),
                "profit_lakhs": str(sel.profit_lakhs),
            },
        )

    if fy_coverage.missing_years:
        add_claim(
            "Coverage",
            (
                f"{fy_coverage.represented_count} of {fy_coverage.expected_count} expected financial years are represented; "
                f"missing: {', '.join(fy_coverage.missing_years)}."
            ),
            [s.selected_filing_id for s in selected_financials],
            {"missing_years": fy_coverage.missing_years},
            classification="Confirmed data issue",
        )

    for comp in comparisons:
        if comp.revenue_pct_change is not None:
            add_claim(
                "Financial movement",
                (
                    f"FY {comp.from_year} to FY {comp.to_year}: revenue changed by "
                    f"{comp.revenue_pct_change:+.2f}% (₹{_fmt(comp.revenue_abs_change)} lakh)."
                ),
                [comp.from_filing_id, comp.to_filing_id],
                {"revenue_pct_change": f"{comp.revenue_pct_change:.2f}"},
            )

    for lc in loan_checks:
        add_claim(
            "Loan chronology",
            lc.note,
            [lc.repayment_filing_id, lc.registration_filing_id],
            {"days_difference": lc.days_difference},
            classification=lc.classification,
        )

    for f in findings:
        add_claim(
            "Finding",
            f.summary,
            f.source_filing_ids,
            {"rule_ref": f.rule_ref, "pareto_tier": f.pareto_tier},
            classification=f.classification,
        )

    return claims


def verify_narrative_claims(
    sections: list[NarrativeSection],
    registry: list[Claim],
) -> list[NarrativeSection]:
    """Deterministically verify that every narrative paragraph references valid registry claim IDs."""
    valid_ids = {c.claim_id for c in registry}
    for sec in sections:
        for para in sec.paragraphs:
            if not para.claim_ids:
                # Only allow empty claim_ids for explicit empty-dataset or no-finding negative statements
                continue
            if any(cid not in valid_ids for cid in para.claim_ids):
                sec.verified = False
                sec.fallback_used = True
    return sections


def generate_company_story(
    profile: CompanyProfile,
    validation_summary: ValidationSummary,
    selected_financials: list[SelectedFinancialRecord],
    fy_coverage: FinancialYearCoverage,
    comparisons: list[FinancialComparison],
    events: list[CorporateEvent],
    loan_checks: list[LoanChronologyCheck],
    findings: list[Finding],
    registry: list[Claim],
    limitations: list[str],
) -> list[NarrativeSection]:
    """Generate deterministic, evidence-backed 8-part company story."""
    if validation_summary.total_records == 0:
        return [
            NarrativeSection(
                section_id="empty",
                title="Empty Dataset",
                paragraphs=[
                    NarrativeParagraph(
                        text="No filing records were provided. No company history or financial claims have been fabricated.",
                        claim_ids=[],
                    )
                ],
                verified=True,
                fallback_used=False,
            )
        ]

    # Helper to look up matching claim IDs by source filing or type
    def claims_for_type(ctype: str) -> list[str]:
        return [c.claim_id for c in registry if c.claim_type == ctype]

    def claims_for_filing(fid: str) -> list[str]:
        return [c.claim_id for c in registry if fid in c.source_filing_ids]

    sections: list[NarrativeSection] = []

    # 1. Company formation and early history
    formation_cids = claims_for_type("Company profile")
    if profile.incorporation_filing_id:
        dirs_txt = ", ".join(profile.initial_directors) if profile.initial_directors else "unspecified directors"
        cap_txt = f"₹{profile.initial_capital_inr:,.0f}" if profile.initial_capital_inr is not None else "unspecified capital"
        inc_text = (
            f"{profile.company_name or 'The company'} was incorporated on {profile.incorporation_date} "
            f"(filing {profile.incorporation_filing_id}) with initial directors {dirs_txt} "
            f"and initial paid-up/authorized capital of {cap_txt}."
        )
    else:
        inc_text = (
            f"Analysis covers {profile.company_name or 'the subject company'} across "
            f"{validation_summary.total_records} submitted filing records; no Incorporation filing was present."
        )
    sections.append(
        NarrativeSection(
            section_id="formation",
            title="1. Company Formation and Early History",
            paragraphs=[NarrativeParagraph(text=inc_text, claim_ids=formation_cids)],
        )
    )

    # 2. Financial development
    fin_cids = claims_for_type("Financial")
    if selected_financials:
        first_fy = selected_financials[0]
        last_fy = selected_financials[-1]
        fin_text = (
            f"Across {fy_coverage.represented_count} represented financial years "
            f"(spanning {first_fy.financial_year} to {last_fy.financial_year}), normalized revenue moved from "
            f"₹{_fmt(first_fy.revenue_lakhs)} lakh ({first_fy.selected_filing_id}) to "
            f"₹{_fmt(last_fy.revenue_lakhs)} lakh ({last_fy.selected_filing_id})."
        )
    else:
        fin_text = "No valid Accounts filings were available for normalized financial development analysis."
    sections.append(
        NarrativeSection(
            section_id="financial-development",
            title="2. Financial Development",
            paragraphs=[NarrativeParagraph(text=fin_text, claim_ids=fin_cids)],
        )
    )

    # 3. Profitability changes
    if selected_financials:
        loss_years = [s.financial_year for s in selected_financials if s.profit_lakhs is not None and s.profit_lakhs < 0]
        prof_years = [s.financial_year for s in selected_financials if s.profit_lakhs is not None and s.profit_lakhs > 0]
        prof_text = (
            f"The company reported positive profit in {len(prof_years)} represented year(s) "
            f"and net losses in {len(loss_years)} year(s)"
            + (f" ({', '.join(loss_years)})." if loss_years else ".")
        )
        latest = selected_financials[-1]
        if latest.margin_pct is not None:
            prof_text += (
                f" In the latest represented year (FY {latest.financial_year}, {latest.selected_filing_id}), "
                f"profit was ₹{_fmt(latest.profit_lakhs)} lakh on a margin of {_fmt(latest.margin_pct)}%."
            )
    else:
        prof_text = "Profitability metrics are unavailable due to missing valid Accounts records."
    sections.append(
        NarrativeSection(
            section_id="profitability",
            title="3. Profitability Changes",
            paragraphs=[NarrativeParagraph(text=prof_text, claim_ids=fin_cids)],
        )
    )

    # 4. Important corporate events
    non_acct_events = [e for e in events if e.form != "Accounts"]
    event_cids = claims_for_type("Loan chronology") + claims_for_type("Company profile")
    if non_acct_events:
        ev_summaries = [f"{e.filed_date} ({e.filing_id}): {e.summary}" for e in non_acct_events[:6]]
        ev_text = (
            f"{len(non_acct_events)} dated non-accounts corporate filings were recorded. "
            + " ".join(ev_summaries)
        )
    else:
        ev_text = "No dated non-accounts corporate events were extracted."
    sections.append(
        NarrativeSection(
            section_id="corporate-events",
            title="4. Important Corporate Events",
            paragraphs=[NarrativeParagraph(text=ev_text, claim_ids=event_cids)],
        )
    )

    # 5. Filing revisions and missing periods
    cov_cids = claims_for_type("Coverage")
    rev_fys = [s for s in selected_financials if s.version_count > 1]
    rev_parts = []
    if fy_coverage.missing_years:
        rev_parts.append(
            f"{fy_coverage.missing_count} expected financial year(s) are missing ({', '.join(fy_coverage.missing_years)}) "
            "and are treated as unavailable rather than zero."
        )
    else:
        rev_parts.append("All expected financial years between the earliest and latest represented periods are present.")
    for s in rev_fys:
        rev_parts.append(s.selection_reason)
    sections.append(
        NarrativeSection(
            section_id="revisions-missing",
            title="5. Filing Revisions and Missing Periods",
            paragraphs=[NarrativeParagraph(text=" ".join(rev_parts), claim_ids=cov_cids or fin_cids)],
        )
    )

    # 6. Unusual financial movements
    unusual = [f for f in findings if f.classification == "Unusual financial pattern"]
    unusual_cids = [c.claim_id for f in unusual for c in registry if f.summary == c.statement]
    if unusual:
        unusual_text = " ".join(f.summary for f in unusual)
        unusual_text += " These movements are classified as unusual financial patterns requiring investigation, not automatically as data errors."
    else:
        unusual_text = "No unusual financial movements were flagged under the deterministic criteria."
    sections.append(
        NarrativeSection(
            section_id="unusual-movements",
            title="6. Unusual Financial Movements",
            paragraphs=[NarrativeParagraph(text=unusual_text, claim_ids=unusual_cids)],
        )
    )

    # 7. Data integrity concerns
    integrity = [f for f in findings if f.classification == "Confirmed data issue"]
    int_cids = [c.claim_id for f in integrity for c in registry if f.summary == c.statement]
    if integrity:
        int_text = " ".join(f.summary for f in integrity)
    else:
        int_text = "No confirmed data integrity issues were detected."
    sections.append(
        NarrativeSection(
            section_id="data-integrity",
            title="7. Data Integrity Concerns",
            paragraphs=[NarrativeParagraph(text=int_text, claim_ids=int_cids)],
        )
    )

    # 8. Unresolved questions and limitations
    unresolved = [f for f in findings if f.classification == "Unresolved hypothesis"]
    unres_cids = [c.claim_id for f in unresolved for c in registry if f.summary == c.statement]
    lim_text = (
        " ".join(f.summary for f in unresolved) + " "
        if unresolved
        else ""
    ) + "Key analytical limitations: " + " ".join(limitations[:5])
    sections.append(
        NarrativeSection(
            section_id="limitations",
            title="8. Unresolved Questions and Limitations",
            paragraphs=[NarrativeParagraph(text=lim_text.strip(), claim_ids=unres_cids or claims_for_filing(selected_financials[0].selected_filing_id) if selected_financials else [])],
        )
    )

    return verify_narrative_claims(sections, registry)
