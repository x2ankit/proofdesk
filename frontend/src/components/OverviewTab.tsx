import React from "react";
import type { AnalysisReport, Finding } from "../types";

interface Props {
  report: AnalysisReport;
  onInspectFiling: (filingId: string) => void;
  onInspectClaim: (claimId: string) => void;
  onSwitchTab: (tab: "overview" | "financials" | "timeline" | "investigations" | "evidence") => void;
}

function fmtNum(val: string | null | undefined, digits = 2): string {
  if (val == null) return "N/A";
  const num = Number(val);
  if (Number.isNaN(num)) return val;
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function classificationBadge(c: Finding["classification"]): string {
  if (c === "Confirmed data issue") return "badge badge-red";
  if (c === "Unusual financial pattern") return "badge badge-amber";
  return "badge badge-indigo";
}

export const OverviewTab: React.FC<Props> = ({
  report,
  onInspectFiling,
  onInspectClaim,
  onSwitchTab,
}) => {
  const {
    company_profile,
    validation_summary,
    fy_coverage,
    selected_financials,
    findings,
    narrative_sections,
    limitations,
  } = report;

  const latestFin = selected_financials.length
    ? selected_financials[selected_financials.length - 1]
    : null;
  const tier1Findings = findings.filter((f) => f.pareto_tier === 1);
  const confirmedIssues = findings.filter((f) => f.classification === "Confirmed data issue").length;
  const unusualPatterns = findings.filter((f) => f.classification === "Unusual financial pattern").length;
  const unresolvedCount = findings.filter((f) => f.classification === "Unresolved hypothesis").length;

  return (
    <div>
      {/* Executive KPI Grid */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Financial Year Coverage</div>
          <div className="kpi-value num">
            {fy_coverage.represented_count} / {fy_coverage.expected_count} FYs
          </div>
          <div className="kpi-sub">
            {fy_coverage.missing_count > 0
              ? `Missing: ${fy_coverage.missing_years.join(", ")} (unavailable, not zero)`
              : "No missing financial years"}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Latest Revenue {latestFin ? `(FY ${latestFin.financial_year})` : ""}
          </div>
          <div className="kpi-value num">
            {latestFin?.revenue_lakhs != null ? `₹${fmtNum(latestFin.revenue_lakhs)} L` : "Unavailable"}
          </div>
          <div className="kpi-sub">
            {latestFin ? (
              <>
                Filing{" "}
                <button
                  type="button"
                  className="filing-link mono"
                  onClick={() => onInspectFiling(latestFin.selected_filing_id)}
                >
                  {latestFin.selected_filing_id}
                </button>{" "}
                (reported in {String(latestFin.unit_raw)})
              </>
            ) : (
              "No valid Accounts filings"
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Latest Profit & Margin {latestFin ? `(FY ${latestFin.financial_year})` : ""}
          </div>
          <div className="kpi-value num">
            {latestFin?.profit_lakhs != null ? `₹${fmtNum(latestFin.profit_lakhs)} L` : "Unavailable"}
          </div>
          <div className="kpi-sub num">
            {latestFin?.margin_pct != null
              ? `Margin: ${fmtNum(latestFin.margin_pct)}%`
              : latestFin
                ? `Margin: ${latestFin.margin_status.replace(/_/g, " ")}`
                : "No margin data"}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Investigation Findings</div>
          <div className="kpi-value num">{findings.length} Total</div>
          <div className="kpi-sub">
            {confirmedIssues} Data Issues · {unusualPatterns} Unusual · {unresolvedCount} Unresolved
          </div>
        </div>
      </div>

      <div className="two-col">
        {/* Left: Deterministic Company Story */}
        <div className="card">
          <div className="card-title">
            <span>Deterministic Company Story</span>
            <span className="badge badge-green">Evidence-Verified · No LLM Required</span>
          </div>
          {narrative_sections.map((sec) => (
            <div key={sec.section_id} className="story-section">
              <h4>{sec.title}</h4>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx}>
                  {p.text}
                  {p.claim_ids.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      className="claim-chip mono"
                      title={`Inspect verified claim ${cid} in Evidence Registry`}
                      onClick={() => onInspectClaim(cid)}
                    >
                      {cid}
                    </button>
                  ))}
                </p>
              ))}
            </div>
          ))}
        </div>

        {/* Right: Priority Findings + Profile + Limitations */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="card">
            <div className="card-title">
              <span>Top-Priority Findings (Pareto Tier 1)</span>
              <button
                type="button"
                className="filing-link"
                style={{ fontSize: "12px" }}
                onClick={() => onSwitchTab("investigations")}
              >
                View all ({findings.length})
              </button>
            </div>
            {tier1Findings.length === 0 ? (
              <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
                No Pareto Tier 1 findings flagged.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {tier1Findings.map((f) => (
                  <div
                    key={f.finding_id}
                    style={{
                      padding: "10px 12px",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                      background: "var(--bg)",
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "4px" }}>
                      <span className={classificationBadge(f.classification)}>{f.classification}</span>
                      <span className="badge badge-neutral mono">{f.rule_ref}</span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: "13px", marginBottom: "4px" }}>
                      {f.title}
                    </div>
                    <div style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                      {f.summary}
                    </div>
                    {f.source_filing_ids.length > 0 && (
                      <div style={{ marginTop: "6px", fontSize: "12px", color: "var(--ink-muted)" }}>
                        Sources:{" "}
                        {f.source_filing_ids.map((fid, i) => (
                          <React.Fragment key={fid}>
                            {i > 0 && ", "}
                            <button
                              type="button"
                              className="filing-link mono"
                              onClick={() => onInspectFiling(fid)}
                            >
                              {fid}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              <span>Governance & Identity Snapshot</span>
            </div>
            <div style={{ display: "grid", gap: "8px", fontSize: "13px" }}>
              <div>
                <strong>Incorporation:</strong>{" "}
                {company_profile.incorporation_date
                  ? `${company_profile.incorporation_date} (${company_profile.incorporation_filing_id})`
                  : "Not present in dataset"}
              </div>
              <div>
                <strong>Initial Directors:</strong>{" "}
                {company_profile.initial_directors.length > 0
                  ? company_profile.initial_directors.join(", ")
                  : "N/A"}
              </div>
              <div>
                <strong>Initial Capital:</strong>{" "}
                {company_profile.initial_capital_inr != null
                  ? `₹${Number(company_profile.initial_capital_inr).toLocaleString("en-IN")}`
                  : "N/A"}
              </div>
              <div>
                <strong>Latest Shareholders:</strong>{" "}
                {company_profile.latest_shareholders != null
                  ? `${company_profile.latest_shareholders} (${company_profile.latest_shareholders_filing_id})`
                  : "N/A"}
              </div>
              <div>
                <strong>Reconciliation:</strong>{" "}
                {validation_summary.duplicate_representations_count} duplicate representation(s) reconciled,{" "}
                {validation_summary.id_collisions_count} ID collision(s)
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span>Analytical Scope & Limitations</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
              {limitations.map((lim, i) => (
                <li key={i} style={{ marginBottom: "4px" }}>
                  {lim}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
