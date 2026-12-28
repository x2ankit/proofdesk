import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FileJson,
  Upload,
  Activity,
  BarChart3,
  Clock,
  AlertTriangle,
  Database,
  Play,
  Sun,
  Moon,
} from "lucide-react";
import {
  analyzeFile,
  analyzeRawJsonText,
  fetchHealth,
  fetchSampleAnalysis,
} from "./api";
import type { AnalysisReport, HealthResponse } from "./types";
import { OverviewTab } from "./components/OverviewTab";
import { FinancialsTab } from "./components/FinancialsTab";
import { TimelineTab } from "./components/TimelineTab";
import { InvestigationsTab } from "./components/InvestigationsTab";
import { EvidenceTab } from "./components/EvidenceTab";
import { VoiceDock } from "./components/VoiceDock";
import type { InvestigationCallbacks } from "./voice/actions";
import type { TabId } from "./voice/types";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [pasteOpen, setPasteOpen] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>("");
  const [inspectFilingId, setInspectFilingId] = useState<string | null>(null);
  const [highlightClaimId, setHighlightClaimId] = useState<string | null>(null);
  const [investigationFilter, setInvestigationFilter] = useState<string>("All");
  const [focusedFindingId, setFocusedFindingId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("proofdesk-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("proofdesk-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
    loadSample();
  }, []);

  async function loadSample() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSampleAnalysis();
      setReport(data);
      setFocusedFindingId(null);
      setInvestigationFilter("All");
      setActiveTab("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample dataset.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const data = await analyzeFile(file);
      setReport(data);
      setFocusedFindingId(null);
      setInvestigationFilter("All");
      setActiveTab("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze uploaded file.");
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  async function handlePasteSubmit() {
    setLoading(true);
    setError(null);
    try {
      const data = await analyzeRawJsonText(pasteText);
      setReport(data);
      setFocusedFindingId(null);
      setInvestigationFilter("All");
      setPasteOpen(false);
      setActiveTab("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze pasted JSON.");
    } finally {
      setLoading(false);
    }
  }

  function handleInspectFiling(filingId: string) {
    setInspectFilingId(filingId);
    setHighlightClaimId(null);
    setActiveTab("evidence");
  }

  function handleInspectClaim(claimId: string) {
    setHighlightClaimId(claimId);
    setInspectFilingId(null);
    setActiveTab("evidence");
  }

  const investigationCallbacks: InvestigationCallbacks = useMemo(
    () => ({
      onSwitchTab: (tab) => setActiveTab(tab),
      onHighlightFinding: (findingId) => setFocusedFindingId(findingId),
      onFilterInvestigations: (classification) => setInvestigationFilter(classification),
      onInspectFiling: (filingId) => {
        setInspectFilingId(filingId);
        setHighlightClaimId(null);
        setActiveTab("evidence");
      },
      onInspectClaim: (claimId) => {
        setHighlightClaimId(claimId);
        setInspectFilingId(null);
        setActiveTab("evidence");
      },
    }),
    []
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">PD</div>
            <div>
              <h1 className="brand-title">ProofDesk</h1>
              <p className="brand-sub">
                Investigate financial records through conversation ·{" "}
                {health ? `Methodology ${health.methodology_version}` : "Connecting..."}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn"
              onClick={loadSample}
              disabled={loading}
            >
              <Play size={14} />
              Sample Dataset
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              style={{ display: "none" }}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
            >
              <Upload size={14} />
              Upload JSON
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => setPasteOpen(true)}
              disabled={loading}
            >
              <FileJson size={14} />
              Paste JSON
            </button>

            <button
              type="button"
              className="btn"
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container main-with-dock">
        {error && (
          <div className="alert alert-error" role="alert">
            <strong>Input / Analysis Error:</strong> {error}
          </div>
        )}

        {loading && (
          <div className="alert alert-info">
            Running deterministic validation, normalization, and reconciliation…
          </div>
        )}

        {!report && !loading && (
          <div className="card" style={{ textAlign: "center", padding: "48px 24px" }}>
            <h2 style={{ margin: "0 0 8px 0" }}>Start a ProofDesk Investigation</h2>
            <p style={{ color: "var(--ink-secondary)", margin: "0 0 18px 0" }}>
              Upload a corporate filing JSON dataset (up to 10 MB / 50,000 records) or load the sample company to investigate findings, timelines, and source evidence.
            </p>
            <button type="button" className="btn btn-primary" onClick={loadSample}>
              Load Sample Dataset
            </button>
          </div>
        )}

        {report && (
          <>
            {/* Company Summary Header */}
            <section className="company-header" data-stage-thing="company-header">
              <div className="company-header-top">
                <div>
                  <h2 className="company-name">
                    {report.company_profile.company_name ?? "Unnamed Company Dataset"}
                  </h2>
                  <div className="meta-row">
                    <span>
                      Dataset Hash:{" "}
                      <span className="mono">{report.dataset_hash.slice(0, 12)}</span>
                    </span>
                    <span>
                      Methodology: <span className="mono">{report.methodology_version}</span>
                    </span>
                    <span>
                      Processed in <span className="mono">{report.processing_time_ms} ms</span>
                    </span>
                    {report.company_profile.source_note && (
                      <span>Note: {report.company_profile.source_note}</span>
                    )}
                  </div>
                </div>
                <span
                  className={`badge ${
                    report.status === "empty" ? "badge-amber" : "badge-green"
                  }`}
                >
                  {report.status === "empty" ? "Empty Filings Array" : "Deterministic Analysis Complete"}
                </span>
              </div>

              {/* Four Mandatory Processing Outcomes Strip */}
              <div className="validation-strip">
                <span className="badge badge-neutral">
                  Total Records: {report.validation_summary.total_records}
                </span>
                <span className="badge badge-green">
                  Accepted: {report.validation_summary.accepted_count}
                </span>
                <span className="badge badge-amber">
                  Partially Usable: {report.validation_summary.partially_usable_count}
                </span>
                <span className="badge badge-red">
                  Excluded: {report.validation_summary.excluded_count}
                </span>
                <span className="badge badge-red">
                  Untraceable: {report.validation_summary.untraceable_count}
                </span>
                {report.validation_summary.duplicate_representations_count > 0 && (
                  <span className="badge badge-amber">
                    Duplicates Reconciled: {report.validation_summary.duplicate_representations_count}
                  </span>
                )}
                {report.validation_summary.id_collisions_count > 0 && (
                  <span className="badge badge-red">
                    ID Collisions: {report.validation_summary.id_collisions_count}
                  </span>
                )}
              </div>
            </section>

            {/* 5-Tab Investigation Workspace */}
            <nav className="tabs-bar" aria-label="ProofDesk analysis views">
              <button
                type="button"
                data-stage-part="Tab:overview"
                className={`tab-btn ${activeTab === "overview" ? "active" : ""}`}
                onClick={() => setActiveTab("overview")}
              >
                <Activity size={15} />
                Overview
              </button>
              <button
                type="button"
                data-stage-part="Tab:financials"
                className={`tab-btn ${activeTab === "financials" ? "active" : ""}`}
                onClick={() => setActiveTab("financials")}
              >
                <BarChart3 size={15} />
                Financials
              </button>
              <button
                type="button"
                data-stage-part="Tab:timeline"
                className={`tab-btn ${activeTab === "timeline" ? "active" : ""}`}
                onClick={() => setActiveTab("timeline")}
              >
                <Clock size={15} />
                Timeline ({report.corporate_events.length})
              </button>
              <button
                type="button"
                data-stage-part="Tab:investigations"
                className={`tab-btn ${activeTab === "investigations" ? "active" : ""}`}
                onClick={() => setActiveTab("investigations")}
              >
                <AlertTriangle size={15} />
                Investigations ({report.findings.length})
              </button>
              <button
                type="button"
                data-stage-part="Tab:evidence"
                className={`tab-btn ${activeTab === "evidence" ? "active" : ""}`}
                onClick={() => {
                  setInspectFilingId(null);
                  setHighlightClaimId(null);
                  setActiveTab("evidence");
                }}
              >
                <Database size={15} />
                Evidence ({report.raw_records.length})
              </button>
            </nav>

            {activeTab === "overview" && (
              <OverviewTab
                report={report}
                onInspectFiling={handleInspectFiling}
                onInspectClaim={handleInspectClaim}
                onSwitchTab={setActiveTab}
              />
            )}
            {activeTab === "financials" && (
              <FinancialsTab report={report} onInspectFiling={handleInspectFiling} />
            )}
            {activeTab === "timeline" && (
              <TimelineTab report={report} onInspectFiling={handleInspectFiling} />
            )}
            {activeTab === "investigations" && (
              <InvestigationsTab
                report={report}
                onInspectFiling={handleInspectFiling}
                activeFilter={investigationFilter}
                onFilterChange={setInvestigationFilter}
                highlightedFindingId={focusedFindingId}
              />
            )}
            {activeTab === "evidence" && (
              <EvidenceTab
                key={`${inspectFilingId ?? ""}-${highlightClaimId ?? ""}`}
                report={report}
                initialFilterFilingId={inspectFilingId}
                initialHighlightClaimId={highlightClaimId}
              />
            )}
          </>
        )}
      </main>

      <VoiceDock
        report={report}
        focusedFindingId={focusedFindingId}
        onFocusedFindingChange={setFocusedFindingId}
        callbacks={investigationCallbacks}
      />

      {pasteOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paste Filing JSON">
          <div className="modal">
            <h3 style={{ margin: "0 0 8px 0" }}>Paste Filing JSON</h3>
            <p style={{ margin: "0 0 12px 0", fontSize: "13px", color: "var(--ink-secondary)" }}>
              Paste a JSON object containing a <code>filings</code> array. Malformed or invalid inputs will be explicitly reported by ProofDesk.
            </p>
            <textarea
              className="json-input"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder='{"company": "Example Ltd", "filings": [...]}'
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
              <button type="button" className="btn" onClick={() => setPasteOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePasteSubmit}
                disabled={loading || !pasteText.trim()}
              >
                Analyze JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
