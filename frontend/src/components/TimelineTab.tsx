import React from "react";
import type { AnalysisReport } from "../types";

interface Props {
  report: AnalysisReport;
  onInspectFiling: (filingId: string) => void;
}

export const TimelineTab: React.FC<Props> = ({ report, onInspectFiling }) => {
  const { corporate_events, loan_chronology_checks } = report;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Loan Chronology Checks */}
      {loan_chronology_checks.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>Loan Filing Chronology Checks</span>
            <span className="badge badge-indigo">Unresolved Hypothesis</span>
          </div>
          {loan_chronology_checks.map((lc, i) => (
            <div
              key={i}
              style={{
                padding: "12px",
                border: "1px solid var(--indigo-border)",
                background: "var(--indigo-bg)",
                borderRadius: "6px",
                fontSize: "13px",
              }}
            >
              <div style={{ fontWeight: 650, color: "var(--indigo-ink)", marginBottom: "4px" }}>
                Repayment filing{" "}
                <button
                  type="button"
                  className="filing-link mono"
                  onClick={() => onInspectFiling(lc.repayment_filing_id)}
                >
                  {lc.repayment_filing_id}
                </button>{" "}
                ({lc.repayment_date}) precedes Registration filing{" "}
                <button
                  type="button"
                  className="filing-link mono"
                  onClick={() => onInspectFiling(lc.registration_filing_id)}
                >
                  {lc.registration_filing_id}
                </button>{" "}
                ({lc.registration_date}) by {lc.days_difference} calendar days
              </div>
              <div style={{ color: "var(--ink-secondary)" }}>{lc.note}</div>
              <div style={{ marginTop: "6px", fontSize: "12px", color: "var(--ink-muted)" }}>
                Lender: {lc.lender} · Amount: ₹{Number(lc.amount_inr).toLocaleString("en-IN")} · Same facility verified:{" "}
                <strong>{lc.same_facility_verified ? "Yes" : "No"}</strong>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Chronological Event Ledger */}
      <div className="card">
        <div className="card-title">
          <span>Chronological Corporate Event Ledger</span>
          <span className="badge badge-neutral">{corporate_events.length} Dated Events</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Filing Date</th>
                <th>Filing ID</th>
                <th>Form</th>
                <th>Summary & Evidence Notes</th>
              </tr>
            </thead>
            <tbody>
              {corporate_events.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", color: "var(--ink-muted)" }}>
                    No filings with valid calendar dates are available for chronological ordering.
                  </td>
                </tr>
              ) : (
                corporate_events.map((ev) => (
                  <tr key={ev.event_id}>
                    <td className="mono" style={{ whiteSpace: "nowrap" }}>
                      {ev.filed_date}
                      {ev.filed_raw !== ev.filed_date && (
                        <div style={{ fontSize: "11px", color: "var(--ink-muted)" }}>
                          raw: {ev.filed_raw}
                        </div>
                      )}
                      {ev.same_day_group_id && (
                        <div style={{ marginTop: "4px" }}>
                          <span className="badge badge-neutral" style={{ fontSize: "10.5px" }}>
                            Same-day event
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="filing-link mono"
                        onClick={() => onInspectFiling(ev.filing_id)}
                      >
                        {ev.filing_id}
                      </button>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <span className="badge badge-neutral">{ev.form}</span>
                    </td>
                    <td style={{ fontSize: "13px", color: "var(--ink-secondary)" }}>{ev.summary}</td>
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
