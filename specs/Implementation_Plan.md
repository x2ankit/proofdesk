# FileSure Implementation Plan
## Milestone based execution plan

**Basis:** The agreed Product Requirements v1.1, Analytical Methodology v1.1 and Architecture v1.0. This is the implementation sequence discussed for the assignment, not a new product specification. Milestone completion must be established by actual tests and verification, not assumed.

## Working rules

- Inspect the actual repository, Git state and development environment before changing files.
- Explain proposed changes, affected files, dependencies and risks before each milestone. Wait for explicit approval.
- Implement one milestone at a time.
- Run relevant automated tests and verification after each milestone.
- Report changed files, commands run, actual results, unresolved issues and evidence.
- Do not claim tests, benchmarks or deployment checks passed unless actually executed.
- Do not commit, push, publish, deploy or create pull requests without explicit permission.
- Do not delete, overwrite, rename or replace existing files without explicit approval.
- Preserve source filing records and all user work.

## Milestone 1: Repository and environment foundation

- Inspect repository structure, existing files, Git status and branches.
- Inspect runtimes, package managers, dependencies and available development tools.
- Confirm the approved specification documents and `filings.json` are available.
- Propose the smallest initial setup for React + TypeScript and FastAPI.
- Establish a local frontend/backend connection and a backend health endpoint only after approval.

**Verification:** Confirm the actual development commands, backend health response and frontend to backend connectivity. Record environment versions.

## Milestone 2: JSON ingestion and validation

- Implement JSON parsing and root structure validation.
- Validate filing fields and types by filing form.
- Implement the four processing outcomes: accepted, partially usable, excluded from specific analysis and untraceable.
- Preserve raw records and field level validation details.
- Ensure invalid individual records do not block valid records from analysis.

**Tests:** Valid input, malformed JSON, invalid root, empty filings, missing filing ID, missing fields, invalid field types and partially valid records.

## Milestone 3: Date and unit normalization, duplicate reconciliation

- Support only `YYYY-MM-DD` and declared `DD/MM/YYYY` date formats.
- Normalize rupees to INR lakhs by dividing by 100,000, preserve lakhs, and convert crores by multiplying by 100.
- Preserve original values and units.
- Detect duplicate representations and identifier collisions without deleting source records.
- Group accounts by financial year and preserve all versions.

**Tests:** Source dataset including duplicate S1081 and unit examples, plus synthetic invalid dates, unsupported formats, unsupported units, collisions and ambiguous revision cases.

## Milestone 4: Financial analysis

- Generate expected, represented and missing financial year coverage.
- Select S1171 as the latest explicitly revised candidate for FY 2021–22 while retaining S1166.
- Calculate revenue, profit and margins using Decimal.
- Implement absolute and percentage changes under the frozen positive, zero, negative and sign transition rules.
- Disclose nonconsecutive comparisons and suppress unsupported conventional growth calculations.

**Verification:** Reconcile outputs against the frozen methodology and the supplied 19 record dataset. Keep missing FY 2020–21 unavailable, not zero.

## Milestone 5: Findings, corporate events and evidence

- Extract corporate events and chronology.
- Detect unusual financial movements without arbitrary thresholds.
- Implement independent classification, confidence, data integrity impact, financial significance and investigation priority.
- Implement the four dimension Pareto comparison rules.
- Build filing level evidence references and reproducible calculations.

**Tests:** Same day director events, share allotment arithmetic, shareholder counts, loan filing chronology, unusual revenue movements, incomparable Pareto candidates and unknown evidence.

## Milestone 6: Deterministic company story

- Assemble company history, financial development, corporate events, unusual patterns, data integrity findings and limitations.
- Generate deterministic narrative from verified analytical claims.
- If an LLM is added, keep it optional and constrain it to approved claim IDs.
- Validate figures, units, dates, filing IDs, classifications and uncertainty.
- Fall back to deterministic templates for unsupported or conflicting narrative.

**Verification:** Compare every material narrative claim with the deterministic evidence registry. Confirm the application produces complete analysis with the LLM disabled.

## Milestone 7: User interface

Build the reviewer journey around:
- Overview.
- Financials.
- Timeline.
- Investigations.
- Evidence.

Make validation status, missing data, uncertainty and limitations visible. Ensure responsive laptop and mobile layouts and a clear raw JSON to company story workflow.

**Verification:** Test empty, invalid, incomplete and successful analysis states; verify displayed figures against backend results and test responsive viewports.

## Milestone 8: Operational limits, deployment and documentation

- Benchmark the proposed 10 MB, 50,000 record and 10 second targets on a documented environment.
- Measure processing time and memory; do not present targets as achieved without measurements.
- Check hosting request size, timeout, memory, CPU, cold starts, execution limits, concurrency, temporary storage, CORS, HTTPS, environment variables, availability, logs and quotas.
- Deploy frontend and backend separately only after approval and suitability checks.
- Complete README with purpose, input format, methodology, setup, limitations and deployment URL.

**Verification:** Test actual deployed upload and analysis flow, error handling and configured operational limits.

## Milestone 9: Submission package

- Confirm public repository and deployment are accessible.
- Keep `ai-chats/` for complete, unedited Markdown exports created using a chat export browser extension.
- Keep a separate share links file with actual conversation URLs, one per line.
- Do not fabricate, reconstruct or summarise transcripts or invent links.
- Record a 5–10 minute walkthrough demonstrating the product workflow, decisions, actual AI steering, a real limitation or mistake and its correction.
- Verify all submission links and deliverables.

**Verification:** Review the complete submission checklist against the assignment requirements. No commit, push, publication or deployment without explicit permission.
