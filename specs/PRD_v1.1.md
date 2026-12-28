# FileSure: A Company's Story
## Product Requirements v1.1

Requirements frozen. Methodology v1.1 aligned.

**Product objective:** Transform raw company filings into an understandable, evidence backed account of a company's financial history, corporate events and potential data issues.

Every financial claim and business event must follow the frozen Analytical Methodology v1.1.

## 1. Target users and core problems

**Primary users:** Business analysts, investors, financial researchers and due diligence professionals.

**Secondary users:** Founders, management teams, accountants and corporate researchers.

The product must address five core problems:
1. Raw filing records are difficult to interpret.
2. Financial figures use inconsistent units and reporting periods.
3. Duplicates, revisions and missing records distort financial history.
4. Unusual financial movements are difficult to investigate.
5. Business events and financial claims lack clear supporting evidence.

The primary user should be able to understand what happened, when it happened, what the reported figures show and what still needs investigation.

## 2. Application features

### A. Dataset ingestion and validation

Must accept JSON company filing data and:
- Validate JSON syntax, root structure and filing records.
- Validate fields and data types according to filing type.
- Validate units, numeric values and dates.
- Preserve original source records.
- Identify missing fields, unsupported formats and invalid values.
- Report record counts and validation outcomes.
- Retain unknown filing forms without inventing their meanings.

Four mandatory record processing outcomes:

| Outcome | Definition | Required behaviour |
|---|---|---|
| Accepted | Required fields and values are valid | Include in applicable analysis |
| Partially usable | Some fields are missing or invalid | Preserve record and use valid information only |
| Excluded from specific analysis | Required information for a particular calculation or operation is unavailable | Explain the exclusion and affected outputs |
| Untraceable | Filing ID is missing or unusable | Do not publish findings requiring unsupported source attribution |

A record may be usable for one analysis and excluded from another. An invalid filing date prevents chronological use but does not automatically invalidate otherwise valid financial values.

### B. Company profile and chronology

Must extract and present:
- Company identity and incorporation details.
- Director appointments and departures.
- Share allotments and shareholder counts.
- Loan registration and repayment filings.
- Chronological filing history.

Requirements:
- Sort using valid parsed calendar dates.
- Treat same day events as simultaneous at available date precision.
- Preserve original filing references.
- Do not infer causal relationships or direct replacements from temporal proximity.
- Distinguish filing dates from transaction dates.

Expected output: A chronological company history with dated events, filing references and relevant limitations.

### C. Financial history and analysis

Must:
- Normalize financial values to INR lakhs under the dataset assumption.
- Preserve original reported values and units.
- Detect duplicate financial records.
- Retain original and revised filing versions.
- Select the latest explicitly revised candidate for the primary analytical view.
- Identify expected, represented and missing financial years.
- Calculate revenue, profit and profit margins.
- Calculate meaningful absolute and percentage changes.
- Disclose non consecutive financial year comparisons.
- Handle negative profit, zero revenue, negative revenue and missing values according to Methodology v1.1.

Expected output: A traceable financial history containing reported and normalized figures, margins, changes, revisions and missing periods.

### D. Unusual financial pattern detection

Evaluate financial movements using four independent dimensions:
1. Movement magnitude: absolute and meaningful relative changes in revenue, profit and margins.
2. Cross metric consistency: whether revenue, profit and margins move consistently or diverge.
3. Data quality evidence: unit changes, revisions, missing periods, duplicates and incomplete records.
4. Interpretive impact: how materially the finding could change the understanding of company performance.

Do not use arbitrary thresholds, weighted scores or statistically unsupported confidence.

#### Reproducible Pareto prioritisation

Each candidate must have an evidence backed assessment for all four dimensions.
1. Compare candidates using the same four dimensions and documented assessment criteria.
2. A candidate dominates another only if it is at least as concerning in every dimension and strictly more concerning in at least one.
3. Dominated candidates receive a lower priority than the candidates dominating them.
4. Candidates that do not dominate one another remain incomparable and may share the same priority rank.
5. Do not break ties using arbitrary numerical weights, subjective scores or undocumented preferences.
6. Missing evidence must be marked unknown, not automatically treated as low concern.
7. Every comparison must retain the evidence supporting each dimension.

Assessments must use the same normalized financial observations, selected filing versions and rule definitions. If evidence changes, the ranking must be recalculated.

Expected output: A ranked or grouped investigation report explaining why each candidate has its position. Priority must never change a finding's classification or confidence.

### E. Filing integrity and evidence reporting

Identify:
- Duplicate IDs and identifier collisions.
- Repeated financial records.
- Invalid and unsupported units.
- Missing financial years.
- Missing or invalid values.
- Filing date chronology concerns.
- Revision differences.
- Unusual financial movements.

Every finding must contain:
- Finding identifier and rule reference.
- Classification.
- Confidence.
- Data integrity impact.
- Financial significance.
- Investigation priority.
- Source filing IDs.
- Original and normalized values where applicable.
- Reproducible calculations.
- Limitations and unresolved questions.

### F. Company story generation

Generate an evidence backed narrative covering:
1. Company formation and early history.
2. Financial development.
3. Profitability changes.
4. Important corporate events.
5. Filing revisions and missing periods.
6. Unusual financial movements.
7. Data integrity concerns.
8. Unresolved questions and limitations.

Every narrative statement must be traceable to a source filing or reproducible calculation. The narrative must not invent explanations for revenue changes, financing events, management changes or business performance.

### G. Usability and accessibility

- Understandable to a first time reviewer.
- Core content and functionality work on laptop and mobile viewports.
- Reviewer can understand the journey from raw filing data to final company story.
- Financial findings, evidence and limitations are clearly distinguishable.
- Product communicates when analysis is incomplete or unavailable.

### H. Exportable reports — Optional

- Downloadable analysis reports.
- Exportable financial history.
- Exportable data quality findings.

These must not introduce figures or conclusions that differ from the primary analysis.

### I. Additional analytical capabilities — Optional

- Multiple company comparisons.
- Historical statistical anomaly detection.
- External filing verification.
- Additional input formats.
- Advanced search and filtering.

Statistical anomaly detection remains subject to sufficient historical data and defensible calibration.

## 3. Dataset condition requirements

| Input condition | Required behaviour | Acceptance criteria |
|---|---|---|
| Empty dataset | Return empty analysis | No fabricated company history |
| Invalid JSON | Report parsing failure | No misleading partial output |
| Invalid root structure | Report structural errors | Identify missing or invalid root fields |
| Empty filings array | Return valid empty result | No crash |
| Missing filing ID | Mark untraceable | No unsupported attributed findings |
| Missing financial year | Preserve null | Never infer from filing date |
| Missing revenue or profit | Exclude affected calculation | Never substitute zero |
| Invalid units | Exclude affected financial normalization | Preserve original values |
| Malformed dates | Exclude from chronology | No guessing or automatic correction |
| Duplicate records | Identify and preserve | No double counting |
| Conflicting duplicate IDs | Flag identifier collision | Never silently overwrite |
| Revised filings | Preserve all versions | Apply explicit revision selection |
| Missing financial years | Identify expected and represented coverage | Missing is not zero |
| Negative profit | Calculate valid negative margin when revenue is positive | Preserve loss |
| Zero revenue | Mark margin undefined | No division by zero |
| Negative revenue | Flag for review | Suppress conventional growth and margin |
| Unknown filing form | Preserve record | Do not invent event semantics |
| Partially invalid records | Retain valid information | Exclude only affected analysis |
| Unusually large dataset | Enforce documented operational limits | No silent truncation or false completion |

## 4. Large dataset capacity requirements

These are proposed benchmark targets, not verified performance claims.

| Measure | Proposed target |
|---|---|
| Maximum JSON file size | 10 MB |
| Maximum filing records | 50,000 |
| Processing time | Within 10 seconds for 50,000 valid records |
| Source record preservation | 100% |
| Silent truncation | 0 records |
| Unreported processing failures | 0 |

Processing time must be measured on the documented test environment before the target is considered achieved.

Acceptance criteria:
- Test empty, small, incomplete, invalid and maximum target size datasets.
- Test inputs exceeding each configured limit.
- Reject oversized inputs explicitly.
- Report processing status and accepted, partially usable, excluded and untraceable record counts.
- Never present partial results as complete.
- Preserve deterministic duplicate detection, revision handling and financial calculations at the target record count.
- Document measured performance and environment.

## 5. Global application acceptance criteria

1. Every financial figure is traceable to its original filing and normalization calculation.
2. Duplicate records are not counted twice.
3. Revised filings follow the frozen version selection rules.
4. Missing financial years are distinguished from zero activity.
5. Percentage changes follow the defined baseline and sign transition rules.
6. Unusual movements are not automatically classified as errors.
7. Loan filing chronology is not misrepresented as transaction chronology.
8. Same day corporate events are not given invented ordering.
9. Every finding contains evidence, classification, confidence and limitations.
10. Invalid records receive explicit processing outcomes.
11. Empty, incomplete, malformed and unusually large inputs are handled explicitly.
12. Narrative claims match the underlying analysis.
13. Pareto prioritisation is reproducible and contains no arbitrary weighted scores.
14. The application works on mobile and laptop viewports.
15. A first time reviewer can follow the complete input to result journey without external instructions.

## 6. Submission obligations

These are separate from application features and are mandatory assignment deliverables.

| Obligation | Required deliverable | Acceptance criteria |
|---|---|---|
| Public deployment | Live application | Publicly accessible and usable without private account access |
| Public repository | GitHub repository | Public access, source code, README and licence |
| AI conversation evidence | `ai-chats/` directory | Complete, unedited AI conversations saved as Markdown |
| Conversation sharing | Share links | Corresponding links are accessible to reviewers |
| Walkthrough video | 5 to 10 minute recording | Demonstrates the working product and key decisions |
| AI steering demonstration | Included in walkthrough | Shows actual AI collaboration, a real mistake or limitation and how it was corrected |
| Submission readiness | Final submission package | All required links and deliverables are accessible |

The walkthrough must demonstrate raw JSON input, dataset validation, financial normalization and analysis, corporate event history, detection and explanation of unusual patterns, evidence and limitations, reasoning behind important product decisions, and actual AI steering and correction.

The README must explain product purpose and capabilities, supported input format, analytical methodology, setup and usage instructions, known limitations and public deployment link.

## 7. Final acceptance conditions

**Application acceptance**
- All mandatory application features satisfy their acceptance criteria.
- Financial and corporate claims comply with Methodology v1.1.
- Invalid input and large dataset behaviour is explicit and measurable.
- Findings and prioritisation are evidence backed and reproducible.

**Submission acceptance**
- Public deployment works.
- Public GitHub repository is accessible.
- Complete AI conversation archive and share links are available.
- Walkthrough video meets the required duration and demonstrates AI steering.

**Status:** Product Requirements v1.1 is the agreed requirements baseline. Methodology v1.1 remains the frozen analytical contract. No architecture or implementation decisions are included.
