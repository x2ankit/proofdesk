import React, { useState } from "react";
import type { AnalysisReport, SelectedFinancialRecord } from "../types";

interface Props {
  report: AnalysisReport;
  onInspectFiling: (filingId: string) => void;
}

function fmtNum(val: string | null | undefined, digits = 2): string {
  if (val == null) return "—";
  const num = Number(val);
  if (Number.isNaN(num)) return val;
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export const FinancialsTab: React.FC<Props> = ({ report, onInspectFiling }) => {
  const { fy_coverage, selected_financials, financial_comparisons } = report;
  const [expandedFy, setExpandedFy] = useState<string | null>(null);

  const byFy = new Map<string, SelectedFinancialRecord>();
  for (const s of selected_financials) {
    byFy.set(s.financial_year, s);
  }

  const maxRev = Math.max(
    1,
    ...selected_financials.map((s) => Math.max(0, Number(s.revenue_lakhs ?? 0)))
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Visual Revenue & Profit Trajectory with Explicit Missing-Year Slot */}
      {fy_coverage.expected_years.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>Normalized Revenue Trajectory (INR Lakhs)</span>
            <span className="badge badge-neutral">
              {fy_coverage.represented_count} Represented · {fy_coverage.missing_count} Missing
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${fy_coverage.expected_years.length}, minmax(56px, 1fr))`,
              gap: "8px",
              alignItems: "end",
              paddingTop: "12px",
              overflowX: "auto",
            }}
          >
            {fy_coverage.expected_years.map((fy) => {
              const rec = byFy.get(fy);
              if (!rec) {
                return (
                  <div
                    key={fy}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <div
                      style={{
                        height: "120px",
                        width: "100%",
                        border: "1px dashed var(--amber-border)",
                        background: "var(--amber-bg)",
                        borderRadius: "4px",
                        display: "grid",
                        placeItems: "center",
                        fontSize: "10px",
                        color: "var(--amber-ink)",
                        textAlign: "center",
                        padding: "4px",
                      }}
                    >
                      Missing
                    </div>
                    <span className="mono" style={{ fontSize: "11px", color: "var(--amber-ink)", fontWeight: 600 }}>
                      {fy}
                    </span>
                  </div>
                );
              }
              const revVal = Number(rec.revenue_lakhs ?? 0);
              const pct = Math.max(4, Math.round((Math.max(0, revVal) / maxRev) * 116));
              return (
                <div
                  key={fy}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span className="mono num" style={{ fontSize: "11px", color: "var(--ink-secondary)" }}>
                    {fmtNum(rec.revenue_lakhs, 1)}
                  </span>
                  <div
                    style={{
                      height: "120px",
                      width: "100%",
                      display: "flex",
                      alignItems: "flex-end",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      style={{
                        width: "70%",
                        height: `${pct}px`,
                        background: revVal < 0 ? "var(--red-ink)" : "var(--accent)",
                        borderRadius: "3px 3px 0 0",
                      }}
                      title={`FY ${fy}: ₹${fmtNum(rec.revenue_lakhs)} lakh (${rec.selected_filing_id})`}
                    />
                  </div>
                  <span className="mono" style={{ fontSize: "11px", color: "var(--ink)" }}>
                    {fy}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Year-by-Year Normalized Financial Table */}
      <div className="card">
        <div className="card-title">
          <span>Year-by-Year Normalized Financials (INR Lakhs)</span>
          <span className="badge badge-neutral">Decimal Arithmetic · Raw Units Preserved</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Financial Year</th>
                <th>Selected Filing</th>
                <th>Original Reported</th>
                <th className="text-right">Revenue (₹ Lakh)</th>
                <th className="text-right">Profit (₹ Lakh)</th>
                <th className="text-right">Margin (%)</th>
                <th>Versions / Notes</th>
              </tr>
            </thead>
            <tbody>
              {fy_coverage.expected_years.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                    No valid financial year records available.
                  </td>
                </tr>
              ) : (
                fy_coverage.expected_years.map((fy) => {
                  const rec = byFy.get(fy);
                  if (!rec) {
                    return (
                      <tr key={fy} className="missing-row">
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {fy}
                        </td>
                        <td colSpan={5} style={{ color: "var(--amber-ink)", fontWeight: 550 }}>
                          Unavailable — Missing financial year (never treated as zero or interpolated)
                        </td>
                        <td>
                          <span className="badge badge-amber">Missing FY</span>
                        </td>
                      </tr>
                    );
                  }
                  const hasRevisions = rec.version_count > 1;
                  const isExpanded = expandedFy === fy;
                  return (
                    <React.Fragment key={fy}>
                      <tr>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {fy}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="filing-link mono"
                            onClick={() => onInspectFiling(rec.selected_filing_id)}
                          >
                            {rec.selected_filing_id}
                          </button>
                          {rec.filed_date && (
                            <div className="mono" style={{ fontSize: "11px", color: "var(--ink-muted)" }}>
                              {rec.filed_date}
                            </div>
                          )}
                        </td>
                        <td className="mono num" style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
                          Rev: {String(rec.revenue_raw ?? "—")} · Prof: {String(rec.profit_raw ?? "—")} ({String(rec.unit_raw ?? "—")})
                        </td>
                        <td className="text-right mono num" style={{ fontWeight: 600 }}>
                          {fmtNum(rec.revenue_lakhs)}
                        </td>
                        <td
                          className="text-right mono num"
                          style={{
                            fontWeight: 600,
                            color:
                              rec.profit_lakhs != null && Number(rec.profit_lakhs) < 0
                                ? "var(--red-ink)"
                                : "var(--ink)",
                          }}
                        >
                          {fmtNum(rec.profit_lakhs)}
                        </td>
                        <td className="text-right mono num">
                          {rec.margin_pct != null ? (
                            `${fmtNum(rec.margin_pct)}%`
                          ) : (
                            <span className="badge badge-amber">
                              {rec.margin_status.replace(/_/g, " ")}
                            </span>
                          )}
                        </td>
                        <td>
                          {hasRevisions ? (
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: "3px 8px", fontSize: "12px" }}
                              onClick={() => setExpandedFy(isExpanded ? null : fy)}
                            >
                              {isExpanded ? "Hide" : `View ${rec.version_count} versions`}
                            </button>
                          ) : (
                            <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                              Single filing
                            </span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} style={{ background: "var(--bg)" }}>
                            <div style={{ fontSize: "12.5px", marginBottom: "6px" }}>
                              <strong>Version Reconciliation:</strong> {rec.selection_reason}
                            </div>
                            <div className="table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Filing ID</th>
                                    <th>Filed Date</th>
                                    <th>Note</th>
                                    <th className="text-right">Revenue (₹ Lakh)</th>
                                    <th className="text-right">Profit (₹ Lakh)</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rec.all_versions.map((v) => (
                                    <tr key={v.filing_id}>
                                      <td className="mono">{v.filing_id}</td>
                                      <td className="mono">{v.filed_date ?? String(v.filed_raw)}</td>
                                      <td>{v.note ?? "—"}</td>
                                      <td className="text-right mono num">{fmtNum(v.revenue_lakhs)}</td>
                                      <td className="text-right mono num">{fmtNum(v.profit_lakhs)}</td>
                                      <td>
                                        {v.is_selected ? (
                                          <span className="badge badge-green">Selected</span>
                                        ) : (
                                          <span className="badge badge-neutral">Retained (Prior)</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Period-to-Period Comparisons */}
      <div className="card">
        <div className="card-title">
          <span>Period-to-Period Comparisons (Methodology v1.1 Rules)</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Comparison</th>
                <th>Continuity</th>
                <th className="text-right">Revenue Δ (₹ L)</th>
                <th className="text-right">Revenue Δ (%)</th>
                <th className="text-right">Profit Δ (₹ L)</th>
                <th className="text-right">Profit Δ (%)</th>
                <th>Rule Disclosure</th>
              </tr>
            </thead>
            <tbody>
              {financial_comparisons.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                    At least two represented financial years are required for period comparisons.
                  </td>
                </tr>
              ) : (
                financial_comparisons.map((c) => (
                  <tr key={`${c.from_year}-${c.to_year}`}>
                    <td className="mono" style={{ whiteSpace: "nowrap" }}>
                      {c.from_year} → {c.to_year}
                      <div style={{ fontSize: "11px", color: "var(--ink-muted)" }}>
                        {c.from_filing_id} → {c.to_filing_id}
                      </div>
                    </td>
                    <td>
                      {c.is_consecutive ? (
                        <span className="badge badge-green">Consecutive</span>
                      ) : (
                        <span className="badge badge-amber">
                          Gap: {c.intervening_missing_years.join(", ")}
                        </span>
                      )}
                    </td>
                    <td className="text-right mono num">{fmtNum(c.revenue_abs_change)}</td>
                    <td className="text-right mono num">
                      {c.revenue_pct_change != null ? `${fmtNum(c.revenue_pct_change)}%` : "Suppressed"}
                    </td>
                    <td className="text-right mono num">{fmtNum(c.profit_abs_change)}</td>
                    <td className="text-right mono num">
                      {c.profit_pct_change != null ? `${fmtNum(c.profit_pct_change)}%` : "Suppressed"}
                    </td>
                    <td style={{ fontSize: "12px", color: "var(--ink-secondary)", maxWidth: "340px" }}>
                      <div><strong>Rev:</strong> {c.revenue_rule_note}</div>
                      {c.profit_rule_note !== c.revenue_rule_note && (
                        <div style={{ marginTop: "4px" }}><strong>Prof:</strong> {c.profit_rule_note}</div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
