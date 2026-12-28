import React, { useState } from "react";
import type { AnalysisReport, ProcessingOutcome } from "../types";

interface Props {
  report: AnalysisReport;
  initialFilterFilingId?: string | null;
  initialHighlightClaimId?: string | null;
}

function outcomeBadge(o: ProcessingOutcome): string {
  if (o === "accepted") return "badge badge-green";
  if (o === "partially_usable") return "badge badge-amber";
  return "badge badge-red";
}

export const EvidenceTab: React.FC<Props> = ({
  report,
  initialFilterFilingId,
  initialHighlightClaimId,
}) => {
  const [subView, setSubView] = useState<"records" | "claims">(
    initialHighlightClaimId ? "claims" : "records"
  );
  const [search, setSearch] = useState<string>(initialFilterFilingId ?? "");
  const [expandedPos, setExpandedPos] = useState<number | null>(null);
  const [page, setPage] = useState<number>(0);
  const PAGE_SIZE = 50;

  const rawByPos = new Map(report.raw_records.map((r) => [r.position, r]));

  const filteredNorm = report.normalized_records.filter((r) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (r.filing_id ?? "").toLowerCase().includes(q) ||
      (r.form ?? "").toLowerCase().includes(q) ||
      r.outcome.toLowerCase().includes(q) ||
      (r.financial_year ?? "").toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredNorm.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRecords = filteredNorm.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="card" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              data-stage-thing="evidence-records-tab"
              className={`btn ${subView === "records" ? "btn-primary" : ""}`}
              onClick={() => setSubView("records")}
            >
              3-Layer Record Inspector ({report.raw_records.length})
            </button>
            <button
              type="button"
              data-stage-thing="evidence-registry-tab"
              className={`btn ${subView === "claims" ? "btn-primary" : ""}`}
              onClick={() => setSubView("claims")}
            >
              Evidence Claim Registry ({report.evidence_registry.length})
            </button>
          </div>

          {subView === "records" && (
            <input
              type="search"
              className="search-input"
              placeholder="Filter by Filing ID, form, FY, outcome..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          )}
        </div>
      </div>

      {subView === "records" ? (
        <div className="card">
          <div className="card-title">
            <span>Immutable Raw vs. Normalized Records</span>
            <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
              SHA-256: {report.dataset_hash.slice(0, 16)}…
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Filing ID</th>
                  <th>Form</th>
                  <th>Outcome</th>
                  <th>Parsed Date</th>
                  <th>Normalized (₹ Lakh)</th>
                  <th>Issues / Exclusions</th>
                  <th>Raw JSON</th>
                </tr>
              </thead>
              <tbody>
                {pageRecords.map((n) => {
                  const raw = rawByPos.get(n.raw_ref);
                  const isExp = expandedPos === n.position;
                  return (
                    <React.Fragment key={n.position}>
                      <tr>
                        <td className="mono">{n.position + 1}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {n.filing_id ?? <span style={{ color: "var(--red-ink)" }}>MISSING</span>}
                          {n.is_duplicate_representation && (
                            <div style={{ marginTop: "2px" }}>
                              <span className="badge badge-amber" style={{ fontSize: "10.5px" }}>
                                Duplicate
                              </span>
                            </div>
                          )}
                          {n.is_id_collision && (
                            <div style={{ marginTop: "2px" }}>
                              <span className="badge badge-red" style={{ fontSize: "10.5px" }}>
                                ID Collision
                              </span>
                            </div>
                          )}
                        </td>
                        <td>{n.form ?? "—"}</td>
                        <td>
                          <span className={outcomeBadge(n.outcome)}>
                            {n.outcome.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: "12px" }}>
                          {n.filed_date ?? <span style={{ color: "var(--ink-muted)" }}>Unavailable</span>}
                          {n.filed_raw != null && (
                            <div style={{ color: "var(--ink-muted)", fontSize: "11px" }}>
                              raw: {String(n.filed_raw)}
                            </div>
                          )}
                        </td>
                        <td className="mono num" style={{ fontSize: "12px" }}>
                          {n.revenue_lakhs != null || n.profit_lakhs != null ? (
                            <>
                              <div>Rev: {n.revenue_lakhs ?? "—"}</div>
                              <div>Prof: {n.profit_lakhs ?? "—"}</div>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td style={{ fontSize: "12px", maxWidth: "260px" }}>
                          {n.issues.length === 0 ? (
                            <span style={{ color: "var(--ink-muted)" }}>None</span>
                          ) : (
                            n.issues.map((iss, idx) => (
                              <div key={idx} style={{ color: "var(--ink-secondary)" }}>
                                <strong className="mono">{iss.code}:</strong> {iss.message}
                              </div>
                            ))
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: "3px 8px", fontSize: "12px" }}
                            onClick={() => setExpandedPos(isExp ? null : n.position)}
                          >
                            {isExp ? "Hide" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                      {isExp && raw && (
                        <tr>
                          <td colSpan={8} style={{ background: "var(--bg)" }}>
                            <pre className="pre-json mono">
                              {JSON.stringify(raw.raw_data, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px", fontSize: "12.5px" }}>
              <span style={{ color: "var(--ink-secondary)" }}>
                Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filteredNorm.length)} of {filteredNorm.length} records
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-title">
            <span>Verified Evidence Claim Registry</span>
            <span className="badge badge-green">Deterministic Source of Truth</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Claim ID</th>
                  <th>Type</th>
                  <th>Verified Statement</th>
                  <th>Source Filings</th>
                </tr>
              </thead>
              <tbody>
                {report.evidence_registry.map((c) => (
                  <tr
                    key={c.claim_id}
                    style={{
                      background:
                        initialHighlightClaimId === c.claim_id ? "var(--accent-light)" : undefined,
                    }}
                  >
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {c.claim_id}
                    </td>
                    <td>
                      <span className="badge badge-neutral">{c.claim_type}</span>
                    </td>
                    <td style={{ fontSize: "13px" }}>{c.statement}</td>
                    <td className="mono" style={{ fontSize: "12px" }}>
                      {c.source_filing_ids.join(", ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px", fontSize: "12.5px" }}>
              <span style={{ color: "var(--ink-secondary)" }}>
                Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filteredNorm.length)} of {filteredNorm.length} records
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
