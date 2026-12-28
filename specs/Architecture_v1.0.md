# FileSure: A Company's Story
## Architecture proposal v1.0

**Recommended:** Modular monolith.  
**Assignment scale**

## 1. Architecture recommendation

Use a single frontend, a single backend and a deterministic analysis pipeline.

Avoid microservices, message queues, databases and distributed processing for the initial assignment. The input is a JSON file, the benchmark is 10 MB and 50,000 records, and the output is an analysis of one company.

A modular monolith provides enough separation to keep validation, calculations, findings and narrative generation independently testable without adding deployment complexity.

| Layer | Recommendation | Reason |
|---|---|---|
| Frontend | React with TypeScript | Suitable for interactive company analysis and responsive presentation |
| Backend | Python with FastAPI | Strong JSON processing, validation and analytical ecosystem |
| Data validation | Pydantic | Structured input validation and clear error reporting |
| Financial calculations | Python `Decimal` | Reproducible financial arithmetic |
| Data processing | Python standard library initially | Sufficient for 50,000 JSON records |
| Narrative generation | LLM API behind a separate service | Converts verified findings into readable explanations |
| Deployment | One frontend and one backend deployment | Simple public deployment and manageable operational requirements |
| Persistence | In memory for the initial analysis session | Avoids database complexity for a single upload and analysis workflow |

**Key architectural rule:** The LLM must never calculate, normalize, select financial versions or independently decide whether a record is erroneous. It receives verified analytical results and produces explanations constrained by those results.

## 2. End to end data flow

1. JSON upload: file size and format checks.
2. Parsing and validation: dataset checks and four record outcomes.
3. Normalization and reconciliation: units, duplicates, dates and revisions.
4. Deterministic analysis: financial calculations, events, findings.
5A. Evidence report: verified facts and calculations.
5B. Narrative generation: LLM explains verified results.
6. Final company story: financial history, timeline, findings and limitations.

### Data flow details

**Stage 1: Upload**
Receive one JSON file. Check file size before parsing. Reject files exceeding 10 MB.

**Stage 2: Parsing and validation**
- Parse JSON.
- Validate root structure and filing array.
- Validate individual records against their filing type.
- Assign each record one of the four processing outcomes.
- Retain validation messages and source positions.

Malformed JSON or an invalid root structure stops analysis. Individual invalid records should not stop valid records from being analysed.

**Stage 3: Normalization and reconciliation**
- Parse only the two supported date formats.
- Normalize supported financial units to INR lakhs.
- Identify duplicate records and ID collisions.
- Group financial records by financial year.
- Preserve all filing versions and select the latest explicitly revised candidate for the primary view.
- Retain raw and normalized values together.

**Stage 4: Deterministic analysis**
Run independent analytical operations:
- Financial year coverage.
- Revenue, profit and margin calculations.
- Percentage and absolute changes.
- Corporate event extraction and chronology.
- Loan filing chronology checks.
- Unusual movement detection.
- Evidence classification and Pareto prioritisation.

Each result retains its source filing IDs and calculation inputs.

**Stage 5: Narrative generation**
Pass a compact, structured analytical result to the LLM. It explains the findings in plain language without changing their values or classifications.

**Stage 6: Final assembly**
Combine deterministic results and generated explanations into one company story. Verify that narrative figures and events match the analytical result before presenting the report.

## 3. Main components and responsibilities

| Component | Responsibility | Communication |
|---|---|---|
| Upload handler | Accept file and enforce limits | Sends parsed input to validator |
| JSON parser | Parse and check root structure | Sends records to validator |
| Record validator | Validate fields, dates, units and record types | Returns outcomes and errors |
| Normalizer | Convert supported values and dates | Produces normalized records |
| Reconciliation | Detect duplicates and manage revisions | Produces analytical record set |
| Financial engine | Calculate metrics and changes | Returns financial observations |
| Event engine | Extract and order corporate events | Returns event timeline |
| Findings engine | Detect unusual patterns and classify evidence | Returns findings and priorities |
| Evidence registry | Retain source IDs, inputs, calculations and limitations | Supplies evidence to all outputs |
| Narrative service | Explain verified findings | Returns narrative text |
| Report assembler | Combine outputs and check consistency | Returns final report |

These are logical modules, not separate deployed services. They should communicate through clearly defined data structures and direct function calls within the backend.

## 4. Deterministic analysis versus narrative generation

This separation is the most important architectural decision.

**Deterministic analytical layer — Source of truth**
- Financial normalization
- Duplicate detection
- Revision selection
- Financial calculations
- Date parsing and chronology
- Anomaly detection
- Confidence and priority classification
- Evidence references

**Narrative layer — Explanation only**
- Summarize company history
- Explain financial trends
- Describe detected issues
- Explain why findings need investigation
- Communicate limitations in plain language

### Rules for the LLM

The narrative service receives company identity from validated input, selected financial observations, corporate event records, finding classifications and priorities, supporting filing IDs, calculated values and comparison periods, and explicit limitations.

It must not:
- Recalculate financial figures.
- Change units or financial values.
- Select a different filing version.
- Invent missing events or financial years.
- Upgrade an unresolved hypothesis to a confirmed issue.
- Change confidence or priority.
- Invent explanations for financial movements.

**Consistency check:** Extract financial figures, dates, classifications and filing references from the generated narrative and compare them against the analytical result. If the narrative introduces unsupported claims or conflicting values, reject it and use a deterministic fallback explanation.

If the LLM is unavailable, the application must still return the complete deterministic financial analysis and findings. Narrative generation is not allowed to become a dependency for analytical correctness.

## 5. Technology choices

| Requirement | Option A | Option B | Recommendation |
|---|---|---|---|
| Frontend | React + TypeScript | Next.js | React + TypeScript |
| Backend | FastAPI | Next.js API routes | FastAPI |
| Validation | Pydantic | JSON Schema | Pydantic |
| Financial processing | Python standard library | Pandas | Standard library initially |
| Financial arithmetic | `Decimal` | Float | `Decimal` |
| Narrative generation | LLM API | Template based | LLM with deterministic fallback |
| Persistence | In memory | PostgreSQL | In memory initially |
| Deployment | Separate frontend and backend | Single full stack deployment | Separate frontend and backend |

### Why these choices?

**React + TypeScript:** Provides a straightforward frontend for presenting timelines, financial tables and evidence findings. Next.js is viable, but its additional framework capabilities are not necessary for this assignment.

**FastAPI:** Fits the Python based analytical pipeline and provides request validation and API documentation.

**Pydantic:** Useful for defining structured filing models and validating different filing types.

**Python standard library:** JSON parsing, collections, sorting and financial calculations do not require a large dataframe dependency for 50,000 records. Pandas can be introduced only if measured processing needs justify it.

**Decimal:** Avoids binary floating point inaccuracies in financial calculations.

**In memory processing:** The assignment's single upload and analysis workflow does not justify a database initially. Persisting user uploads or historical analysis can be considered later if required.

## 6. Deployment and operational constraints

### Enforced limits

| Limit | Target | Behaviour |
|---|---|---|
| JSON file size | 10 MB | Reject larger uploads |
| Filing records | 50,000 | Reject larger record counts |
| Processing time | 10 seconds | Benchmark target, not guaranteed |
| Source preservation | 100% | No silent record loss |
| Silent truncation | Zero | Never return incomplete results as complete |

The time target applies to deterministic analysis and should be measured separately from LLM response time.

### Invalid input behaviour

| Failure | System response |
|---|---|
| Invalid JSON syntax | Return parsing error |
| Invalid root structure | Return structural validation error |
| Empty filings | Return empty analysis |
| Invalid individual record | Preserve and classify record |
| Invalid date | Exclude from chronological calculations |
| Unsupported unit | Exclude from affected financial calculations |
| Missing revenue or profit | Mark affected calculation unavailable |
| Duplicate ID collision | Preserve both records and flag conflict |
| Exceeded file size | Reject upload explicitly |
| Exceeded record count | Reject upload explicitly |
| LLM unavailable | Return deterministic analysis without generated narrative |

### Performance considerations

For the proposed limits:
- Parse the JSON once.
- Avoid repeatedly scanning all records where a single grouping operation will suffice.
- Use dictionaries for ID lookup and grouping.
- Avoid sending the entire raw dataset to the LLM.
- Send only compact, validated analytical results.
- Avoid retaining unnecessary copies of large raw objects.
- Measure peak memory, processing time and output size during benchmarking.

Do not add Redis, Celery, Kafka or a database unless measured requirements demonstrate a need.

### Privacy consideration

Company filings may contain commercially sensitive information. Do not log complete uploaded records. Send only the minimum necessary verified information to the LLM provider, and clearly disclose that narrative generation uses an external AI service.

## 7. Deployment recommendation

**Frontend:** React application deployed on Vercel.  
**Backend:** FastAPI application deployed on a Python compatible hosting service.  
**Analysis:** Synchronous deterministic processing, followed by a separate narrative generation request.  
**Storage:** In memory processing for the initial assignment. No database required.

The frontend communicates with the backend through HTTP APIs. Keep the frontend and backend deployment origins configurable so local development and public deployment can use different URLs.

## 8. Architecture decisions to freeze

| Decision | Recommendation |
|---|---|
| Architecture style | Modular monolith |
| Frontend | React + TypeScript |
| Backend | FastAPI |
| Validation | Pydantic |
| Financial arithmetic | Decimal |
| Initial data processing | Python standard library |
| Persistence | In memory |
| Analysis | Deterministic |
| Narrative | Separate LLM service |
| Communication | Direct module calls and HTTP APIs |
| File limit | 10 MB benchmark target |
| Record limit | 50,000 benchmark target |
| Processing target | 10 seconds, to be measured |
| Background jobs | Not required initially |

**Final recommendation:** Keep the backend as one application with clearly separated analytical modules. The deterministic pipeline should be independently testable and capable of producing the complete report without an LLM. This is sufficient for the assignment while leaving room to improve performance or add persistence later.

Architecture planning is complete at the proposal level. No code or implementation has been started.

---

# Architecture Decision Record v1.0

The four points can be resolved without changing the proposed stack. Retain React, FastAPI, Pydantic, Python `Decimal`, in memory processing and optional LLM integration.

Two important refinements:
1. Partial validation must operate at the field and analysis level, not simply accept or reject an entire filing.
2. Narrative validation must compare claims against structured evidence, not rely on an LLM reviewing another LLM's output.

## A. Partial validation without losing usable information

**Decision: Preserve the complete raw filing and validate individual fields independently.**

A filing must not be treated as one indivisible valid or invalid object.

For a hypothetical accounts filing with valid filing ID, financial year, unit and revenue, but an invalid date and missing profit:
- Preserve the entire original record.
- Allow financial year and revenue to remain usable.
- Normalize revenue to INR lakhs.
- Mark profit and margin calculations unavailable.
- Exclude the record from date based chronology.
- Report both field level errors and affected analytical operations.

Record outcomes:

| Outcome | Meaning |
|---|---|
| Accepted | Required information is valid for applicable operations |
| Partially usable | Some fields are usable and others have validation issues |
| Excluded from specific analysis | Required information for that operation is unavailable |
| Untraceable | Filing identity is missing or unusable for source attribution |

A record can be partially usable and excluded from one particular analysis simultaneously. These outcomes should not be treated as mutually exclusive states at every processing level.

Acceptance decisions:
- Never overwrite or discard raw fields.
- Never replace null or invalid values with zero.
- Never infer unsupported dates, units or financial values.
- Invalid dates must not invalidate otherwise valid financial calculations.
- Invalid units must not prevent valid corporate event extraction.
- Every exclusion must explain which calculation or output was affected.

## B. Separation of raw, normalized and selected analytical records

**Decision: Maintain three distinct data layers.**

**Layer 1: Raw records — Immutable source of truth**
- Exact original JSON values.
- Original date strings and units.
- Original filing IDs and field presence.
- Source record position and dataset reference.
- No corrections, conversions or overwrites.

**Layer 2: Normalized records — Validated representation**
- Parsed dates in supported formats.
- Financial values normalized to INR lakhs.
- Field validation results.
- Duplicate group references.
- Preserved original values alongside normalized values.
- No financial version selection or source deletion.

**Layer 3: Selected analytical records — Calculation input**
- Duplicate representations counted once.
- Financial records grouped by company, form and financial year.
- Latest explicitly revised candidate selected for the primary financial view.
- Original and other revision versions retained as evidence.
- Records excluded only from analyses for which they lack valid inputs.

Analytical results include financial observations, events, findings, calculations and evidence references.

Important rules:

| Concern | Required behaviour |
|---|---|
| Duplicate S1081 | Preserve both raw and normalized records; count one analytical observation |
| Revision S1166 and S1171 | Retain both; select S1171 as the latest explicitly revised candidate |
| Invalid unit | Preserve raw record; do not create a normalized financial value |
| Invalid date | Preserve raw string; parsed date unavailable |
| Missing profit | Preserve revenue as usable; profit and margin unavailable |
| Missing financial year | Preserve record; do not infer year |

Each normalized or analytical record must retain a reference to its originating raw record. Dataset identity, methodology version, selection decisions and exclusions must accompany the analysis so that the same input and rules can reproduce the same output.

## C. Reliable narrative claim validation

**Decision: Use structured claims and deterministic verification.**

Do not ask an LLM whether its own narrative is correct. The analytical engine should produce a structured set of facts before narrative generation.

Example claim registry:

| Claim ID | Claim type | Verified evidence |
|---|---|---|
| C001 | Financial | FY 2022–23 revenue: ₹638 lakh |
| C002 | Financial movement | FY 2023–24 revenue change: −98.60% |
| C003 | Filing event | S1190 repayment filing precedes S1102 registration filing |
| C004 | Data issue | S1081 duplicate representation |
| C005 | Limitation | Same loan facility not established |

Validation procedure:
1. Generate an approved claim registry from deterministic results.
2. Require every material narrative claim to reference a claim ID.
3. Check each reference exists in the registry.
4. Verify numeric values, units, dates, financial years and filing IDs against the registry.
5. Check that the wording preserves the classification and uncertainty.
6. Reject unsupported or conflicting claims.
7. Replace rejected passages with deterministic template based explanations.

An approved claim may state that revenue declined from ₹638 lakh in FY 2022–23 to ₹8.91 lakh in FY 2023–24, a decrease of approximately 98.60%. An unsupported claim that an operational crisis caused the decline must be rejected because the filings establish a revenue movement, not its cause.

Check numerical agreement, units and rounding tolerance, financial year and comparison period, filing identifiers, reported facts versus derived calculations, finding classification, uncertainty and causal claims.

A deterministic fallback narrative must always be available.

**Acceptance condition:** Disabling the LLM must not change any financial value, event, classification, confidence, priority or evidence reference.

## D. Deployment constraints before choosing a free host

**Decision: Select hosting only after verifying the actual deployment limits.**

The 10 MB file size, 50,000 records and 10 second processing figures are benchmark targets, not established capabilities.

Evaluate prospective hosts against:
- Request body size.
- Request timeout.
- Memory.
- CPU.
- Cold starts.
- Execution limits.
- Temporary storage.
- Concurrency.
- Outbound networking.
- Environment variables.
- CORS and HTTPS.
- Availability and inactivity restrictions.
- Logs without exposing uploaded financial data.
- Bandwidth, request quotas and monthly restrictions.

Keep the frontend and backend independently deployable, using only two application deployments:
- Frontend: Vercel or an equivalent suitable free tier.
- Backend: A Python compatible host that supports FastAPI and the measured workload.
- No database, Redis, workers or paid AI service required.

A free host is acceptable only if it can handle the tested workload. Do not sacrifice correctness or live evaluation reliability merely to stay on a particular provider's free tier.

## Final architecture decision

### Decisions

| Area | Final decision |
|---|---|
| Architecture | Modular monolith |
| Frontend | React + TypeScript |
| Backend | Python + FastAPI |
| Validation | Pydantic with field level validation |
| Financial arithmetic | Python `Decimal` |
| Data processing | Python standard library initially |
| Source data | Immutable raw records |
| Normalized data | Separate validated representation |
| Analytical data | Separate duplicate reconciled and revision selected records |
| Analysis | Fully deterministic |
| Narrative | Deterministic templates by default |
| LLM | Optional, never required |
| Claim verification | Structured claim registry and deterministic checks |
| Persistence | In memory initially |
| Deployment | Separate frontend and backend |
| Infrastructure | Free hosting where measured constraints permit |

### Component responsibilities

| Component | Responsibility |
|---|---|
| Upload handler | File limits and input reception |
| Parser | JSON syntax and root structure |
| Validator | Field validation and record outcomes |
| Normalizer | Date and financial unit normalization |
| Reconciliation | Duplicate grouping and revision selection |
| Financial engine | Financial metrics and comparisons |
| Event engine | Corporate events and chronology |
| Findings engine | Classification, confidence and Pareto prioritisation |
| Evidence registry | Source references and reproducibility |
| Narrative service | Explain verified findings |
| Claim validator | Check narrative against approved claims |
| Report assembler | Produce the final company story |

These are logical modules within one backend, not independent services.

### Final data flow

JSON upload → parsing and field level validation → immutable raw records → normalized records → duplicate and revision reconciliation → selected analytical records → deterministic financial and event analysis → findings and evidence registry → approved claim registry → optional LLM or deterministic narrative → narrative claim verification → final company story.

### Deferred features

Intentionally excluded from the first working version:
- Database persistence and user accounts.
- Redis and background workers.
- Microservices and distributed processing.
- Agent frameworks and multi agent workflows.
- Mandatory LLM generated narratives.
- Statistical anomaly detection.
- External filing verification.
- Multi company comparison.
- Advanced exports and report formats.
- Kubernetes and complex infrastructure.

### Architecture acceptance conditions

1. Raw, normalized and selected analytical records remain distinguishable.
2. Partial validation preserves usable information.
3. Every calculation and finding retains source filing references.
4. Narrative claims can be checked against deterministic evidence.
5. The application works completely without an LLM.
6. Invalid records cannot silently contaminate financial calculations.
7. Deployment limits are measured before performance claims are made.
8. The complete workflow can be explained during a live evaluation.

**Final decision:** Freeze this as Architecture v1.0. It is deliberately small: one frontend, one Python backend, one deterministic analytical pipeline and an optional narrative enhancement. Data correctness and evidence traceability take priority over AI features and infrastructure complexity.
