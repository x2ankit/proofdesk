# Analytical Methodology v1.1
## Frozen analytical contract

**Subject:** Tarangini Packaging Private Limited  
**Source:** `filings.json`, 19 filing records. The source explicitly identifies the company and all figures as fictional.

This specification consolidates the accepted analytical decisions and final date parsing clarification. It defines expected behaviour, not completed test results. No test execution or passing status is claimed.

## 1. Classification principles

Every finding must belong to one of three categories:

| Classification | Meaning |
|---|---|
| Confirmed data issue | Directly verifiable defect, contradiction or integrity problem |
| Unusual financial pattern | An observed movement requiring investigation, not automatically an error |
| Unresolved hypothesis | A possible explanation not established by available evidence |

Confidence, impact and priority are separate attributes:
- Confidence: Strength of evidence supporting the finding.
- Data integrity impact: Effect on source reliability.
- Financial significance: Potential importance to the financial interpretation.
- Investigation priority: Urgency of further examination.

Do not assign numerical scores without a defensible calibration method.

## 2. Rule specification and validation status

Status definitions:
- **Dataset validated:** The current source contains the necessary evidence to check the expected result. This does not mean execution has passed.
- **Synthetic test required:** The rule needs constructed inputs because the current source does not exercise the relevant condition.
- **Currently untestable:** Required evidence is absent or insufficient.

### A. Source integrity and normalization

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| UNIT 001 | Convert rupees to INR lakhs by dividing by 100,000. | Dataset validated |
| UNIT 002 | Preserve lakhs without conversion. | Dataset validated |
| UNIT 003 | Convert crores to INR lakhs by multiplying by 100. | Dataset validated |
| UNIT 004 | Preserve original values and units. Never guess unsupported units or currency. | Synthetic test required |
| UNIT 005 | Reject null, unknown or malformed units for normalization. | Synthetic test required |
| DUP 001 | Identify identical records after safe representation normalization, including supported date formats. | Dataset validated |
| DUP 002 | Repeated ID with identical content is a duplicate representation. | Dataset validated |
| DUP 003 | Repeated ID with different content is an identifier collision. Preserve both records. | Synthetic test required |
| DUP 004 | Same financial year and values with different IDs indicate a possible duplicate, not a confirmed duplicate. | Synthetic test required |

### B. Date validation

Only two explicit formats are supported:
- ISO: `YYYY-MM-DD`
- Day/month/year: `DD/MM/YYYY`

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| DATE 001 | Parse valid dates in either supported format into the same calendar date representation. S1081's two dates both resolve to 29 October 2019. | Dataset validated |
| DATE 002 | Reject impossible calendar dates. Do not roll invalid dates into another month or year. | Synthetic test required |
| DATE 003 | Reject unsupported formats. Do not guess the format of ambiguous or undeclared dates. | Synthetic test required |
| DATE 004 | Treat dates as calendar dates, without timezone assignment or conversion. | Synthetic test required |
| DATE 005 | Events with identical calendar dates are same day events. Do not invent ordering within that date. | Dataset validated |
| DATE 006 | Invalid or ambiguous dates must not be used for chronological calculations. | Synthetic test required |

For example, `03/04/2019` is interpreted as 3 April 2019 only when the declared format is `DD/MM/YYYY`. Without that declaration, it is ambiguous.

No timezone assumptions, time of day assumptions or timezone conversions are permitted.

### C. Financial year coverage and versions

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| FY 001 | Generate consecutive expected financial years from the earliest through latest represented year. | Dataset validated |
| FY 002 | Distinguish expected, represented and missing years. Current result: 9 expected, 8 represented, 1 missing (2020–21). | Dataset validated |
| FY 003 | Missing year is unavailable, never zero or interpolated. | Dataset validated |
| FY 004 | Do not infer financial year from filing date. | Dataset validated |
| VER 001 | Group accounts by company, form and financial year. | Dataset validated |
| VER 002 | Preserve every version. An explicitly revised later filing becomes the latest explicitly revised candidate. | Dataset validated |
| VER 003 | Do not claim formal legal supersession without explicit evidence. | Currently untestable |
| VER 004 | Support multiple revisions and ambiguous revision ordering without arbitrary selection. | Synthetic test required |

For FY 2021–22:
- S1166: original candidate, revenue ₹402.90 lakh, profit ₹31.50 lakh.
- S1171: explicitly revised candidate, revenue ₹412.90 lakh, profit ₹29.80 lakh.
- Revenue difference: +₹10 lakh.
- Profit difference: −₹1.70 lakh.
- Margin changes from approximately 7.82% to 7.22%.

S1166 must remain available in the analytical record.

### D. Financial calculations

All calculations use normalized INR lakhs and decimal arithmetic. Preserve source precision and round only for presentation.

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| FIN 001 | Calculate margin as profit divided by revenue multiplied by 100, only when revenue is positive. | Dataset validated |
| FIN 002 | Zero revenue produces undefined margin. | Synthetic test required |
| FIN 003 | Negative profit is valid input and produces a negative margin when revenue is positive. | Dataset validated |
| FIN 004 | Negative revenue is flagged for review; do not calculate conventional margin or growth. | Synthetic test required |
| FIN 005 | Calculate percentage change only when the previous value is positive and the comparison is meaningful. | Dataset validated |
| FIN 006 | Handle zero, negative and sign changing values according to the transition rules below. | Synthetic test required |
| FIN 007 | Non consecutive financial years must disclose the gap. Never label the comparison ordinary year on year growth. | Dataset validated |
| FIN 008 | Missing values remain unavailable and are never silently replaced with zero. | Synthetic test required |

Percentage change:

\[
\%\Delta=\frac{Current-Previous}{Previous}\times100
\]

| Previous | Current | Required treatment |
|---|---|---|
| Positive | Positive | Calculate percentage |
| Positive | Zero | −100% |
| Positive | Negative | Calculate percentage and flag sign transition |
| Negative | Positive | Suppress percentage; show absolute change and sign transition |
| Negative | Zero | Suppress percentage; show absolute change |
| Negative | Negative | Suppress percentage; show absolute change and direction |
| Zero | Nonzero | Undefined percentage |
| Zero | Zero | Undefined percentage, zero absolute change |
| Missing | Any | Comparison unavailable |

For negative revenue, suppress conventional percentage growth unless the accounting definition explicitly supports its interpretation.

For non consecutive periods, show absolute and cumulative percentage changes where meaningful, disclose the number of missing intervening years and never describe the result as annual growth.

### E. Financial anomaly detection

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| ANM 001 | Compare adjacent represented financial years using normalized values. | Dataset validated |
| ANM 002 | Examine revenue, profit and margin together. | Dataset validated |
| ANM 003 | Prioritize unusual movements using magnitude, cross metric consistency, data quality signals and interpretive impact. | Dataset validated |
| ANM 004 | Do not apply arbitrary fixed percentage thresholds. | Synthetic test required |
| ANM 005 | Statistical anomaly detection requires sufficient historical observations and defensible calibration. | Currently untestable |
| ANM 006 | A large movement is not automatically a confirmed data error. | Dataset validated |

Known observations:
- S1204 to S1239: revenue falls from ₹638 lakh to ₹8.91 lakh, approximately −98.60%.
- S1239 to S1266: revenue rises from ₹8.91 lakh to ₹1,124.60 lakh, approximately +12,521.77%.

These are unusual financial patterns. S1239's unit must remain lakhs unless corroborating evidence establishes otherwise.

### F. Loan and corporate events

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| LOAN 001 | Compare filing dates, not inferred transaction dates. | Dataset validated |
| LOAN 002 | Match loan facilities using explicit facility identifiers first. | Currently untestable |
| LOAN 003 | Without facility identifiers, lender and amount provide only a possible association. | Dataset validated |
| LOAN 004 | Classify repayment filing preceding registration filing as an unresolved chronology concern, not a confirmed transaction error. | Dataset validated |
| CORP 001 | Maintain a chronological corporate event ledger. | Dataset validated |
| CORP 002 | Same day director changes are associated events, not proof of replacement. | Dataset validated |
| CORP 003 | Share allotment arithmetic may be reported, but does not establish valuation or issue price. | Dataset validated |
| CORP 004 | Compare observed shareholder counts without inferring intermediate changes or causality. | Dataset validated |
| CORP 005 | Do not infer causal relationships from temporal proximity. | Synthetic test required |

Loan observation:
- S1190: repayment filing on 30 June 2019.
- S1102: registration filing on 20 January 2020.
- Difference: 204 calendar days.
- Classification: unresolved chronology concern.
- Same facility: unverified.

Corporate observations:
- S1001: Meera Joshi and Arvind Rao initially listed as directors.
- S1130: Arvind Rao left on 2 December 2020.
- S1131: Farah Khan joined on 2 December 2020.
- S1077: 15,000 shares and ₹45 lakh raised. The quotient is ₹300 per reported share, not a verified issue price.
- S1015, S1043 and S1205: observed shareholder counts of 2, 2 and 5.

### G. Evidence and reproducibility

| Rule | Contract and expected behaviour | Status |
|---|---|---|
| EVD 001 | Every finding references source filing IDs. | Dataset validated |
| EVD 002 | Store raw values, normalized values and calculations separately. | Synthetic test required |
| EVD 003 | Record methodology version, dataset hash, selected versions and excluded duplicate observations. | Synthetic test required |
| EVD 004 | Confidence, integrity impact, financial significance and priority remain independent. | Synthetic test required |
| EVD 005 | Unsupported claims must be identified as hypotheses or limitations. | Dataset validated |

## 3. Fixed interpretation rules

1. The source record is immutable. Analytical normalization never changes source data.
2. Duplicate detection does not mean source deletion.
3. Revised filings do not erase earlier versions.
4. Missing financial years are not zero value years.
5. Reported revenue and profit retain their source terminology. Do not assume a specific accounting definition.
6. INR is the working currency based on the source context and field names. Do not generalize this assumption to other datasets.
7. Filing dates do not establish transaction dates.
8. Temporal association does not establish causality.
9. Anomaly priority does not increase finding confidence.
10. Statistical detection and formal financial materiality claims require additional evidence.

## 4. Known validation limitations

The following cannot be established reliably from the supplied 19 records:
- Whether S1190 and S1102 concern the same loan facility.
- Whether S1239 contains a unit error.
- Whether the share allotment caused subsequent revenue changes.
- Whether the FY 2020–21 filing is absent from the complete official filing history.
- Whether S1171 formally supersedes S1166 under the applicable filing process.
- Statistically calibrated anomaly thresholds.
- Formal financial materiality without full financial statements.
- Precise accounting definitions of revenue and profit.

These remain limitations, not failed rules or established defects.

## 5. Frozen acceptance conditions

- Every rule has a defined input, output and failure condition.
- Actual dataset findings and synthetic edge cases remain separate.
- All calculations are reproducible from source filing IDs.
- Date parsing follows only the two declared formats.
- No timezone assumptions are introduced.
- The eight represented, nine expected and one missing financial year counts remain distinct.
- Unresolved hypotheses are never promoted to confirmed issues without evidence.
- No test is described as passed until it has actually been executed and its result recorded.

**Contract status:** Frozen for next stage. Methodology v1.1 is the agreed analytical specification. Its validation statuses describe evidence availability and test requirements, not execution results. Any future change to these rules requires an explicit methodology revision.
