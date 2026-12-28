import React, { useState } from "react";
import type { AnalysisReport, Finding } from "../types";

interface Props {
  report: AnalysisReport;
  onInspectFiling: (filingId: string) => void;
  activeFilter?: string;
  onFilterChange?: (classification: string) => void;
  highlightedFindingId?: string | null;
}

function classBadge(c: Finding["classification"]): string {
  if (c === "Confirmed data issue") return "badge badge-red";
  if (c === "Unusual financial pattern") return "badge badge-amber";
  return "badge badge-indigo";
}

function priorityBadge(p: Finding["investigation_priority"]): string {
  if (p === "High") return "badge badge-red";
  if (p === "Medium") return "badge badge-amber";
  return "badge badge-neutral";
}

export const InvestigationsTab: React.FC<Props> = ({
  report,
  onInspectFiling,
  activeFilter,
  onFilterChange,
  highlightedFindingId,
}) => {
  const [localFilter, setLocalFilter] = useState<string>("All");
  const filter = activeFilter ?? localFilter;
  const setFilter = (val: string) => {
    setLocalFilter(val);
    onFilterChange?.(val);
  };
  const { findings } = report;

  const filtered =
    filter === "All" ? findings : findings.filter((f) => f.classification === filter);

  const filterBtnProps = (cat: string) => ({
    type: "button" as const,
    className: `btn ${filter === cat ? "btn-primary" : ""}`,
    style: { padding: "5px 10px", fontSize: "12.5px" },
    onClick: () => setFilter(cat),
  });

  return (
    <div data-stage-thing="investigations-view" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            <button data-stage-part="Filter:All" {...filterBtnProps("All")}>All</button>
            <button data-stage-part="Filter:Confirmed data issue" {...filterBtnProps("Confirmed data issue")}>Confirmed data issue</button>
            <button data-stage-part="Filter:Unusual financial pattern" {...filterBtnProps("Unusual financial pattern")}>Unusual financial pattern</button>
            <button data-stage-part="Filter:Unresolved hypothesis" {...filterBtnProps("Unresolved hypothesis")}>Unresolved hypothesis</button>
          </div>
          <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
            Ordered by reproducible Pareto Tier (no arbitrary weighted scores)
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            No findings match the selected classification filter.
          </p>
        </div>
      ) : (
        filtered.map((f) => {
          const isHighlighted = highlightedFindingId === f.finding_id;
          return (
          <div
            key={f.finding_id}
            data-stage-thing={`finding:${f.finding_id}`}
            className={`card ${isHighlighted ? "finding-highlighted" : ""}`}
          >
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                <span className="mono" style={{ fontWeight: 700, color: "var(--ink-muted)", fontSize: "12px" }}>
                  {f.finding_id}
                </span>
                <span className={classBadge(f.classification)}>{f.classification}</span>
                <span className="badge badge-neutral mono">{f.rule_ref}</span>
                {f.pareto_tier != null && (
                  <span className="badge badge-neutral">Pareto Tier {f.pareto_tier}</span>
                )}
              </div>
              <span className={priorityBadge(f.investigation_priority)}>
                Priority: {f.investigation_priority}
              </span>
            </div>

            <h3 style={{ margin: "0 0 6px 0", fontSize: "15px", fontWeight: 650 }}>{f.title}</h3>
            <p style={{ margin: "0 0 12px 0", color: "var(--ink-secondary)", fontSize: "13.5px" }}>
              {f.summary}
            </p>

            {/* Independent Attributes & 4 Pareto Dimensions */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: "8px",
                padding: "10px 12px",
                background: "var(--bg)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                marginBottom: "12px",
                fontSize: "12px",
              }}
            >
              <div>
                <strong>Confidence:</strong> {f.confidence}
              </div>
              <div>
                <strong>Data Integrity Impact:</strong> {f.data_integrity_impact}
              </div>
              <div>
                <strong>Financial Significance:</strong> {f.financial_significance}
              </div>
              <div>
                <strong>Movement Magnitude:</strong> {f.pareto_dimensions.movement_magnitude}
              </div>
              <div>
                <strong>Cross-Metric Consistency:</strong> {f.pareto_dimensions.cross_metric_consistency}
              </div>
              <div>
                <strong>Data Quality Signal:</strong> {f.pareto_dimensions.data_quality_evidence}
              </div>
              <div>
                <strong>Interpretive Impact:</strong> {f.pareto_dimensions.interpretive_impact}
              </div>
            </div>

            {f.calculations.length > 0 && (
              <div style={{ marginBottom: "8px", fontSize: "12.5px" }}>
                <strong>Reproducible Calculations:</strong>
                <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px", color: "var(--ink-secondary)" }}>
                  {f.calculations.map((c, idx) => (
                    <li key={idx} className="mono" style={{ fontSize: "12px" }}>
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {f.limitations.length > 0 && (
              <div style={{ marginBottom: "8px", fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                <strong>Limitations:</strong> {f.limitations.join(" ")}
              </div>
            )}

            <div style={{ fontSize: "12px", color: "var(--ink-muted)", display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <span>
                <strong>Source Filings:</strong>{" "}
                {f.source_filing_ids.length === 0
                  ? "None (untraceable)"
                  : f.source_filing_ids.map((fid, idx) => (
                      <React.Fragment key={fid}>
                        {idx > 0 && ", "}
                        <button
                          type="button"
                          className="filing-link mono"
                          onClick={() => onInspectFiling(fid)}
                        >
                          {fid}
                        </button>
                      </React.Fragment>
                    ))}
              </span>
              {f.dominated_by.length > 0 && (
                <span>· Dominated by: {f.dominated_by.join(", ")}</span>
              )}
            </div>
          </div>
          );
        })
      )}
    </div>
  );
};
