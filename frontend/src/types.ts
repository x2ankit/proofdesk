export type ProcessingOutcome =
  | "accepted"
  | "partially_usable"
  | "excluded_from_specific_analysis"
  | "untraceable";

export interface FieldValidationIssue {
  field: string;
  code: string;
  message: string;
  affected_analyses: string[];
}

export interface RawRecord {
  position: number;
  filing_id: string | null;
  form: string | null;
  raw_data: Record<string, unknown>;
}

export interface NormalizedRecord {
  position: number;
  raw_ref: number;
  filing_id: string | null;
  form: string | null;
  outcome: ProcessingOutcome;
  exclusions: string[];
  issues: FieldValidationIssue[];
  filed_raw: unknown;
  filed_date: string | null;
  filed_format: "YYYY-MM-DD" | "DD/MM/YYYY" | null;
  financial_year: string | null;
  fy_start_year: number | null;
  unit_raw: unknown;
  unit_normalized: "lakhs" | null;
  revenue_raw: unknown;
  revenue_lakhs: string | null;
  profit_raw: unknown;
  profit_lakhs: string | null;
  note: string | null;
  is_explicit_revision: boolean;
  duplicate_group_id: string | null;
  is_duplicate_representation: boolean;
  is_id_collision: boolean;
  possible_duplicate_of: string[];
  usable_for_chronology: boolean;
  usable_for_financials: boolean;
  usable_for_events: boolean;
}

export interface FinancialVersionSummary {
  position: number;
  filing_id: string;
  filed_date: string | null;
  filed_raw: unknown;
  unit_raw: unknown;
  revenue_raw: unknown;
  revenue_lakhs: string | null;
  profit_raw: unknown;
  profit_lakhs: string | null;
  note: string | null;
  is_explicit_revision: boolean;
  is_selected: boolean;
}

export interface SelectedFinancialRecord {
  financial_year: string;
  fy_start_year: number;
  selected_record_position: number;
  selected_filing_id: string;
  filed_date: string | null;
  unit_raw: unknown;
  revenue_raw: unknown;
  revenue_lakhs: string | null;
  profit_raw: unknown;
  profit_lakhs: string | null;
  margin_pct: string | null;
  margin_status:
    | "valid"
    | "undefined_zero_revenue"
    | "suppressed_negative_revenue"
    | "unavailable";
  version_count: number;
  all_versions: FinancialVersionSummary[];
  selection_reason: string;
  is_ambiguous_revision: boolean;
}

export interface FinancialYearCoverage {
  expected_years: string[];
  represented_years: string[];
  missing_years: string[];
  expected_count: number;
  represented_count: number;
  missing_count: number;
}

export interface FinancialComparison {
  from_year: string;
  to_year: string;
  from_filing_id: string;
  to_filing_id: string;
  intervening_missing_years: string[];
  is_consecutive: boolean;
  revenue_abs_change: string | null;
  revenue_pct_change: string | null;
  revenue_rule_note: string;
  profit_abs_change: string | null;
  profit_pct_change: string | null;
  profit_rule_note: string;
  margin_abs_change_pp: string | null;
}

export interface CorporateEvent {
  event_id: string;
  position: number;
  filing_id: string;
  form: string;
  event_type: string;
  filed_date: string;
  filed_raw: string;
  financial_year: string | null;
  summary: string;
  details: Record<string, unknown>;
  same_day_group_id: string | null;
}

export interface LoanChronologyCheck {
  repayment_filing_id: string;
  repayment_date: string;
  registration_filing_id: string;
  registration_date: string;
  days_difference: number;
  lender: string;
  amount_inr: string;
  same_facility_verified: boolean;
  classification: "Unresolved hypothesis";
  note: string;
}

export type DimensionLevel = "High" | "Medium" | "Low" | "None" | "Unknown";

export interface ParetoDimensions {
  movement_magnitude: DimensionLevel;
  cross_metric_consistency: DimensionLevel;
  data_quality_evidence: DimensionLevel;
  interpretive_impact: DimensionLevel;
}

export interface Finding {
  finding_id: string;
  rule_ref: string;
  title: string;
  classification:
    | "Confirmed data issue"
    | "Unusual financial pattern"
    | "Unresolved hypothesis";
  confidence: "High" | "Medium" | "Low";
  data_integrity_impact: "High" | "Medium" | "Low" | "None";
  financial_significance: "High" | "Medium" | "Low" | "Unknown";
  investigation_priority: "High" | "Medium" | "Low";
  pareto_tier: number | null;
  pareto_dimensions: ParetoDimensions;
  dominated_by: string[];
  source_filing_ids: string[];
  original_values: Record<string, unknown>;
  normalized_values: Record<string, unknown>;
  calculations: string[];
  limitations: string[];
  summary: string;
}

export interface Claim {
  claim_id: string;
  claim_type: string;
  statement: string;
  source_filing_ids: string[];
  values: Record<string, unknown>;
  classification: string | null;
}

export interface NarrativeParagraph {
  text: string;
  claim_ids: string[];
}

export interface NarrativeSection {
  section_id: string;
  title: string;
  paragraphs: NarrativeParagraph[];
  verified: boolean;
  fallback_used: boolean;
}

export interface ValidationSummary {
  total_records: number;
  accepted_count: number;
  partially_usable_count: number;
  excluded_count: number;
  untraceable_count: number;
  duplicate_representations_count: number;
  id_collisions_count: number;
  unknown_forms_count: number;
}

export interface CompanyProfile {
  company_name: string | null;
  source_note: string | null;
  incorporation_date: string | null;
  incorporation_filing_id: string | null;
  initial_capital_inr: string | null;
  initial_directors: string[];
  latest_shareholders: number | null;
  latest_shareholders_filing_id: string | null;
}

export interface AnalysisReport {
  status: "completed" | "empty";
  dataset_hash: string;
  methodology_version: string;
  processing_time_ms: number;
  company_profile: CompanyProfile;
  validation_summary: ValidationSummary;
  raw_records: RawRecord[];
  normalized_records: NormalizedRecord[];
  selected_financials: SelectedFinancialRecord[];
  fy_coverage: FinancialYearCoverage;
  financial_comparisons: FinancialComparison[];
  corporate_events: CorporateEvent[];
  loan_chronology_checks: LoanChronologyCheck[];
  findings: Finding[];
  evidence_registry: Claim[];
  narrative_sections: NarrativeSection[];
  limitations: string[];
  warnings: string[];
}

export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  methodology_version: string;
  max_file_size_bytes: number;
  max_records: number;
}
