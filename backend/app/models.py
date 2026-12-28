"""Pydantic data models for the three-layer analytical pipeline."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ProcessingOutcome(str, Enum):
    """Four mandatory record processing outcomes per PRD v1.1 & ADR v1.0."""

    ACCEPTED = "accepted"
    PARTIALLY_USABLE = "partially_usable"
    EXCLUDED = "excluded_from_specific_analysis"
    UNTRACEABLE = "untraceable"


class FieldValidationIssue(BaseModel):
    """Field-level validation error or warning with affected analyses."""

    field: str
    code: str
    message: str
    affected_analyses: list[str] = Field(default_factory=list)


class RawRecord(BaseModel):
    """Layer 1: Immutable source record as parsed from JSON."""

    model_config = ConfigDict(frozen=True)

    position: int
    filing_id: str | None = None
    form: str | None = None
    raw_data: dict[str, Any]


class NormalizedRecord(BaseModel):
    """Layer 2: Validated and normalized representation preserving raw values."""

    position: int
    raw_ref: int
    filing_id: str | None = None
    form: str | None = None
    outcome: ProcessingOutcome
    exclusions: list[str] = Field(default_factory=list)
    issues: list[FieldValidationIssue] = Field(default_factory=list)

    # Date fields (no timezone, calendar date only)
    filed_raw: Any = None
    filed_date: date | None = None
    filed_format: Literal["YYYY-MM-DD", "DD/MM/YYYY"] | None = None

    # Financial year
    financial_year: str | None = None
    fy_start_year: int | None = None

    # Financial fields (original + normalized INR lakhs)
    unit_raw: Any = None
    unit_normalized: Literal["lakhs"] | None = None
    revenue_raw: Any = None
    revenue_lakhs: Decimal | None = None
    profit_raw: Any = None
    profit_lakhs: Decimal | None = None

    # Other form-specific fields
    capital_inr: Decimal | None = None
    shares: int | None = None
    raised_inr: Decimal | None = None
    amount_inr: Decimal | None = None
    shareholders: int | None = None
    directors: list[str] | None = None
    director_name: str | None = None
    lender: str | None = None
    note: str | None = None
    is_explicit_revision: bool = False

    # Reconciliation metadata
    duplicate_group_id: str | None = None
    is_duplicate_representation: bool = False
    is_id_collision: bool = False
    possible_duplicate_of: list[str] = Field(default_factory=list)

    # Usability flags
    usable_for_chronology: bool = False
    usable_for_financials: bool = False
    usable_for_events: bool = False


class FinancialVersionSummary(BaseModel):
    """Version metadata for an Accounts filing in a financial year."""

    position: int
    filing_id: str
    filed_date: date | None = None
    filed_raw: Any = None
    unit_raw: Any = None
    revenue_raw: Any = None
    revenue_lakhs: Decimal | None = None
    profit_raw: Any = None
    profit_lakhs: Decimal | None = None
    note: str | None = None
    is_explicit_revision: bool = False
    is_selected: bool = False


class SelectedFinancialRecord(BaseModel):
    """Layer 3: Selected analytical financial observation for a financial year."""

    financial_year: str
    fy_start_year: int
    selected_record_position: int
    selected_filing_id: str
    filed_date: date | None = None
    unit_raw: Any = None
    revenue_raw: Any = None
    revenue_lakhs: Decimal | None = None
    profit_raw: Any = None
    profit_lakhs: Decimal | None = None
    margin_pct: Decimal | None = None
    margin_status: Literal["valid", "undefined_zero_revenue", "suppressed_negative_revenue", "unavailable"]
    version_count: int
    all_versions: list[FinancialVersionSummary] = Field(default_factory=list)
    selection_reason: str
    is_ambiguous_revision: bool = False


class FinancialYearCoverage(BaseModel):
    """Expected, represented, and missing financial years."""

    expected_years: list[str] = Field(default_factory=list)
    represented_years: list[str] = Field(default_factory=list)
    missing_years: list[str] = Field(default_factory=list)
    expected_count: int = 0
    represented_count: int = 0
    missing_count: int = 0


class FinancialComparison(BaseModel):
    """Comparison between adjacent represented financial years."""

    from_year: str
    to_year: str
    from_filing_id: str
    to_filing_id: str
    intervening_missing_years: list[str] = Field(default_factory=list)
    is_consecutive: bool
    revenue_abs_change: Decimal | None = None
    revenue_pct_change: Decimal | None = None
    revenue_rule_note: str
    profit_abs_change: Decimal | None = None
    profit_pct_change: Decimal | None = None
    profit_rule_note: str
    margin_abs_change_pp: Decimal | None = None


class CorporateEvent(BaseModel):
    """Chronological corporate event extracted from validated filings."""

    event_id: str
    position: int
    filing_id: str
    form: str
    event_type: str
    filed_date: date
    filed_raw: str
    financial_year: str | None = None
    summary: str
    details: dict[str, Any] = Field(default_factory=dict)
    same_day_group_id: str | None = None


class LoanChronologyCheck(BaseModel):
    """Comparison of loan repayment and registration filing dates."""

    repayment_filing_id: str
    repayment_date: date
    registration_filing_id: str
    registration_date: date
    days_difference: int
    lender: str
    amount_inr: Decimal
    same_facility_verified: bool = False
    classification: Literal["Unresolved hypothesis"] = "Unresolved hypothesis"
    note: str


DimensionLevel = Literal["High", "Medium", "Low", "None", "Unknown"]


class ParetoDimensions(BaseModel):
    """Four independent dimensions for reproducible Pareto prioritisation."""

    movement_magnitude: DimensionLevel
    cross_metric_consistency: DimensionLevel
    data_quality_evidence: DimensionLevel
    interpretive_impact: DimensionLevel


class Finding(BaseModel):
    """Evidence-backed analytical finding."""

    finding_id: str
    rule_ref: str
    title: str
    classification: Literal[
        "Confirmed data issue",
        "Unusual financial pattern",
        "Unresolved hypothesis",
    ]
    confidence: Literal["High", "Medium", "Low"]
    data_integrity_impact: Literal["High", "Medium", "Low", "None"]
    financial_significance: Literal["High", "Medium", "Low", "Unknown"]
    investigation_priority: Literal["High", "Medium", "Low"]
    pareto_tier: int | None = None
    pareto_dimensions: ParetoDimensions
    dominated_by: list[str] = Field(default_factory=list)
    source_filing_ids: list[str] = Field(default_factory=list)
    original_values: dict[str, Any] = Field(default_factory=dict)
    normalized_values: dict[str, Any] = Field(default_factory=dict)
    calculations: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    summary: str


class Claim(BaseModel):
    """Structured verified claim in the evidence registry."""

    claim_id: str
    claim_type: str
    statement: str
    source_filing_ids: list[str] = Field(default_factory=list)
    values: dict[str, Any] = Field(default_factory=dict)
    classification: str | None = None


class NarrativeParagraph(BaseModel):
    """A single narrative paragraph linked to verified claim IDs."""

    text: str
    claim_ids: list[str] = Field(default_factory=list)


class NarrativeSection(BaseModel):
    """One section of the deterministic company story."""

    section_id: str
    title: str
    paragraphs: list[NarrativeParagraph] = Field(default_factory=list)
    verified: bool = True
    fallback_used: bool = False


class ValidationSummary(BaseModel):
    """Counts of records across the four mandatory processing outcomes."""

    total_records: int = 0
    accepted_count: int = 0
    partially_usable_count: int = 0
    excluded_count: int = 0
    untraceable_count: int = 0
    duplicate_representations_count: int = 0
    id_collisions_count: int = 0
    unknown_forms_count: int = 0


class CompanyProfile(BaseModel):
    """Extracted company identity and governance summary."""

    company_name: str | None = None
    source_note: str | None = None
    incorporation_date: date | None = None
    incorporation_filing_id: str | None = None
    initial_capital_inr: Decimal | None = None
    initial_directors: list[str] = Field(default_factory=list)
    latest_shareholders: int | None = None
    latest_shareholders_filing_id: str | None = None


class AnalysisReport(BaseModel):
    """Complete deterministic analysis output."""

    status: Literal["completed", "empty"]
    dataset_hash: str
    methodology_version: str
    processing_time_ms: float
    company_profile: CompanyProfile
    validation_summary: ValidationSummary
    raw_records: list[RawRecord] = Field(default_factory=list)
    normalized_records: list[NormalizedRecord] = Field(default_factory=list)
    selected_financials: list[SelectedFinancialRecord] = Field(default_factory=list)
    fy_coverage: FinancialYearCoverage = Field(default_factory=FinancialYearCoverage)
    financial_comparisons: list[FinancialComparison] = Field(default_factory=list)
    corporate_events: list[CorporateEvent] = Field(default_factory=list)
    loan_chronology_checks: list[LoanChronologyCheck] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    evidence_registry: list[Claim] = Field(default_factory=list)
    narrative_sections: list[NarrativeSection] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
