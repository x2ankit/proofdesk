import type { AnalysisReport, Finding } from "../types";
import type { AgentActionEvent, TabId } from "./types";

export interface InvestigationCallbacks {
  onSwitchTab: (tab: TabId) => void;
  onHighlightFinding: (findingId: string | null) => void;
  onFilterInvestigations: (classification: string) => void;
  onInspectFiling: (filingId: string) => void;
  onInspectClaim: (claimId: string) => void;
}

export interface ActionExecutionResult {
  replyText: string;
  actions: AgentActionEvent[];
  sourceFilingIds: string[];
  details: string[];
  focusedFindingId?: string | null;
}

function makeActionId(): string {
  return `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function priorityRank(p: Finding["investigation_priority"]): number {
  if (p === "High") return 0;
  if (p === "Medium") return 1;
  return 2;
}

function classRank(c: Finding["classification"]): number {
  if (c === "Confirmed data issue") return 0;
  if (c === "Unusual financial pattern") return 1;
  return 2;
}

/** Deterministic selection of the most concerning finding using actual Pareto tier + priority. */
export function selectTopFinding(findings: Finding[]): Finding | null {
  if (findings.length === 0) return null;
  const sorted = [...findings].sort((a, b) => {
    const tierA = a.pareto_tier ?? 99;
    const tierB = b.pareto_tier ?? 99;
    if (tierA !== tierB) return tierA - tierB;
    const pDiff = priorityRank(a.investigation_priority) - priorityRank(b.investigation_priority);
    if (pDiff !== 0) return pDiff;
    return classRank(a.classification) - classRank(b.classification);
  });
  return sorted[0] ?? null;
}

/**
 * Executes a natural-language investigation query deterministically against the
 * actual loaded AnalysisReport. Never fabricates findings, IDs, or calculations,
 * and never reports an action as applied when target data does not exist.
 */
export function executeDeterministicCommand(
  query: string,
  report: AnalysisReport | null,
  focusedFindingId: string | null,
  cb: InvestigationCallbacks
): ActionExecutionResult {
  const q = query.trim().toLowerCase();

  if (!report) {
    return {
      replyText:
        "No filing dataset is currently loaded, so I could not inspect findings or open evidence. Load the sample dataset or upload a JSON filing file first.",
      actions: [
        {
          id: makeActionId(),
          label: "Blocked: no dataset loaded",
          status: "unavailable",
        },
      ],
      sourceFilingIds: [],
      details: [],
    };
  }

  const findings = report.findings;
  const activeFinding =
    (focusedFindingId ? findings.find((f) => f.finding_id === focusedFindingId) : null) ??
    selectTopFinding(findings);

  // Explicit filing ID lookup (e.g. "open S1171")
  const explicitFilingMatch = query.match(/\b([A-Z]\d{3,6})\b/i);
  if (
    explicitFilingMatch &&
    (q.includes("open") || q.includes("evidence") || q.includes("show") || q.includes("inspect"))
  ) {
    const requestedId = explicitFilingMatch[1].toUpperCase();
    const exists = report.raw_records.some(
      (r) => (r.filing_id ?? "").toUpperCase() === requestedId
    );
    if (!exists) {
      return {
        replyText: `Filing ID ${requestedId} was not found in the loaded dataset (${report.raw_records.length} raw records). No evidence view was opened.`,
        actions: [
          {
            id: makeActionId(),
            label: `Filing ${requestedId} not found`,
            status: "failed",
          },
        ],
        sourceFilingIds: [],
        details: [],
      };
    }
    cb.onInspectFiling(requestedId);
    return {
      replyText: `Opened the Evidence Inspector filtered to original filing ${requestedId}.`,
      actions: [
        {
          id: makeActionId(),
          label: `Opened Evidence · ${requestedId}`,
          status: "applied",
          tab: "evidence",
          filingId: requestedId,
        },
      ],
      sourceFilingIds: [requestedId],
      details: [],
    };
  }

  // 1. "Open its original filing evidence."
  if (
    (q.includes("evidence") || q.includes("original") || q.includes("source")) &&
    (q.includes("open") || q.includes("show") || q.includes("its") || q.includes("filing"))
  ) {
    if (!activeFinding || activeFinding.source_filing_ids.length === 0) {
      cb.onSwitchTab("evidence");
      return {
        replyText: activeFinding
          ? `Finding ${activeFinding.finding_id} has no traceable source filing IDs. Opened the full Evidence Inspector instead.`
          : "There is no active finding with a source filing ID. Opened the Evidence Inspector so you can browse all raw records.",
        actions: [
          {
            id: makeActionId(),
            label: "Navigated to Evidence",
            status: "applied",
            tab: "evidence",
          },
        ],
        sourceFilingIds: [],
        details: [],
      };
    }
    const targetFilingId = activeFinding.source_filing_ids[0];
    cb.onInspectFiling(targetFilingId);
    return {
      replyText: `Opened original filing evidence for ${targetFilingId} (linked to ${activeFinding.finding_id}: ${activeFinding.title}).`,
      actions: [
        {
          id: makeActionId(),
          label: `Opened Evidence · ${targetFilingId}`,
          status: "applied",
          tab: "evidence",
          filingId: targetFilingId,
          findingId: activeFinding.finding_id,
        },
      ],
      sourceFilingIds: activeFinding.source_filing_ids,
      details:
        activeFinding.source_filing_ids.length > 1
          ? [`All source filings for ${activeFinding.finding_id}: ${activeFinding.source_filing_ids.join(", ")}`]
          : [],
      focusedFindingId: activeFinding.finding_id,
    };
  }

  // 2. "Why was this finding flagged?"
  if (
    q.includes("why") ||
    q.includes("flagged") ||
    q.includes("calculation") ||
    q.includes("explain finding") ||
    q.includes("reason")
  ) {
    if (!activeFinding) {
      return {
        replyText: "No findings were flagged in this dataset, so there is no flagging rule to explain.",
        actions: [
          {
            id: makeActionId(),
            label: "No flagged findings available",
            status: "unavailable",
          },
        ],
        sourceFilingIds: [],
        details: [],
      };
    }
    cb.onFilterInvestigations("All");
    cb.onSwitchTab("investigations");
    cb.onHighlightFinding(activeFinding.finding_id);

    const calcLines =
      activeFinding.calculations.length > 0
        ? activeFinding.calculations
        : ["No numeric formula attached; flagged directly by validation/reconciliation rule."];
    const limitLine =
      activeFinding.limitations.length > 0
        ? [`Limitations: ${activeFinding.limitations.join(" ")}`]
        : [];

    return {
      replyText: `${activeFinding.finding_id} (${activeFinding.rule_ref}) was classified as "${activeFinding.classification}" with ${activeFinding.confidence} confidence and ${activeFinding.investigation_priority} priority: ${activeFinding.summary}`,
      actions: [
        {
          id: makeActionId(),
          label: `Focused ${activeFinding.finding_id} · ${activeFinding.rule_ref}`,
          status: "applied",
          tab: "investigations",
          findingId: activeFinding.finding_id,
        },
      ],
      sourceFilingIds: activeFinding.source_filing_ids,
      details: [...calcLines, ...limitLine],
      focusedFindingId: activeFinding.finding_id,
    };
  }

  // 3. "Show me unusual financial movements."
  if (q.includes("unusual") || q.includes("movement") || q.includes("anomal") || q.includes("shift")) {
    const unusual = findings.filter((f) => f.classification === "Unusual financial pattern");
    cb.onFilterInvestigations("Unusual financial pattern");
    cb.onSwitchTab("investigations");
    cb.onHighlightFinding(unusual[0]?.finding_id ?? null);

    if (unusual.length === 0) {
      return {
        replyText:
          "Filtered Investigations to Unusual financial pattern, and 0 findings carry that classification in this dataset.",
        actions: [
          {
            id: makeActionId(),
            label: "Filtered · Unusual financial pattern (0)",
            status: "applied",
            tab: "investigations",
          },
        ],
        sourceFilingIds: [],
        details: [],
        focusedFindingId: null,
      };
    }

    return {
      replyText: `Found ${unusual.length} unusual financial pattern finding${unusual.length === 1 ? "" : "s"} in the deterministic report. Showing them in Investigations now.`,
      actions: [
        {
          id: makeActionId(),
          label: `Filtered · Unusual financial pattern (${unusual.length})`,
          status: "applied",
          tab: "investigations",
          findingId: unusual[0]?.finding_id,
        },
      ],
      sourceFilingIds: Array.from(new Set(unusual.flatMap((f) => f.source_filing_ids))),
      details: unusual.map((f) => `${f.finding_id} (${f.rule_ref}): ${f.title}`),
      focusedFindingId: unusual[0]?.finding_id ?? null,
    };
  }

  // 4. "Find records that have unresolved data issues."
  if (
    q.includes("unresolved") ||
    q.includes("data issue") ||
    q.includes("missing") ||
    q.includes("excluded") ||
    q.includes("untraceable") ||
    q.includes("partially")
  ) {
    const unresolved = findings.filter((f) => f.classification === "Unresolved hypothesis");
    const confirmed = findings.filter((f) => f.classification === "Confirmed data issue");
    const vs = report.validation_summary;
    const targetFilter =
      q.includes("unresolved") || unresolved.length > 0
        ? "Unresolved hypothesis"
        : "Confirmed data issue";
    const targetList = targetFilter === "Unresolved hypothesis" ? unresolved : confirmed;

    cb.onFilterInvestigations(targetFilter);
    cb.onSwitchTab("investigations");
    cb.onHighlightFinding(targetList[0]?.finding_id ?? null);

    return {
      replyText: `This dataset has ${vs.partially_usable_count} partially usable, ${vs.excluded_count} excluded, and ${vs.untraceable_count} untraceable record(s), plus ${confirmed.length} confirmed data issue(s) and ${unresolved.length} unresolved hypothesis finding(s). Filtered Investigations to "${targetFilter}".`,
      actions: [
        {
          id: makeActionId(),
          label: `Filtered · ${targetFilter} (${targetList.length})`,
          status: "applied",
          tab: "investigations",
          findingId: targetList[0]?.finding_id,
        },
      ],
      sourceFilingIds: Array.from(new Set(targetList.flatMap((f) => f.source_filing_ids))),
      details: targetList.slice(0, 5).map((f) => `${f.finding_id} (${f.rule_ref}): ${f.title}`),
      focusedFindingId: targetList[0]?.finding_id ?? null,
    };
  }

  // 5. "Explain the company's financial timeline."
  if (q.includes("timeline") || q.includes("chronolog") || q.includes("history") || q.includes("loan")) {
    cb.onSwitchTab("timeline");
    const events = report.corporate_events;
    const loans = report.loan_chronology_checks;
    const first = events[0];
    const last = events[events.length - 1];
    const fyCov = report.fy_coverage;

    const details: string[] = [];
    if (fyCov.missing_count > 0) {
      details.push(`Missing FY(s): ${fyCov.missing_years.join(", ")} (treated as unavailable, never zero).`);
    }
    if (loans.length > 0) {
      for (const lc of loans) {
        details.push(
          `Loan chronology check: repayment ${lc.repayment_filing_id} (${lc.repayment_date}) precedes registration ${lc.registration_filing_id} (${lc.registration_date}) by ${lc.days_difference} days — unresolved hypothesis.`
        );
      }
    }

    return {
      replyText:
        events.length === 0
          ? "Navigated to Timeline. No filings in this dataset have valid calendar dates for chronological ordering."
          : `Navigated to Timeline. There are ${events.length} dated corporate events spanning ${first.filed_date} (${first.filing_id}) to ${last.filed_date} (${last.filing_id}), covering ${fyCov.represented_count} of ${fyCov.expected_count} expected financial years.`,
      actions: [
        {
          id: makeActionId(),
          label: `Navigated to Timeline (${events.length} events)`,
          status: "applied",
          tab: "timeline",
        },
      ],
      sourceFilingIds: [
        ...(first ? [first.filing_id] : []),
        ...(last && last.filing_id !== first?.filing_id ? [last.filing_id] : []),
        ...loans.flatMap((lc) => [lc.repayment_filing_id, lc.registration_filing_id]),
      ],
      details,
    };
  }

  // 6. "Show me the most concerning financial finding."
  if (
    q.includes("concerning") ||
    q.includes("most important") ||
    q.includes("top finding") ||
    q.includes("priority") ||
    q.includes("worst") ||
    q.includes("finding")
  ) {
    const top = selectTopFinding(findings);
    if (!top) {
      return {
        replyText: "No investigation findings were generated for this dataset.",
        actions: [
          {
            id: makeActionId(),
            label: "No findings present",
            status: "unavailable",
          },
        ],
        sourceFilingIds: [],
        details: [],
      };
    }
    cb.onFilterInvestigations("All");
    cb.onSwitchTab("investigations");
    cb.onHighlightFinding(top.finding_id);

    return {
      replyText: `Top-priority finding is ${top.finding_id} — ${top.title} (${top.classification}, Pareto Tier ${top.pareto_tier ?? "N/A"}, Priority: ${top.investigation_priority}). ${top.summary}`,
      actions: [
        {
          id: makeActionId(),
          label: `Highlighted ${top.finding_id} · Pareto Tier ${top.pareto_tier ?? "N/A"}`,
          status: "applied",
          tab: "investigations",
          findingId: top.finding_id,
        },
      ],
      sourceFilingIds: top.source_filing_ids,
      details: top.calculations.slice(0, 3),
      focusedFindingId: top.finding_id,
    };
  }

  // Financials shortcut
  if (q.includes("revenue") || q.includes("profit") || q.includes("margin") || q.includes("financial")) {
    cb.onSwitchTab("financials");
    const latest = report.selected_financials[report.selected_financials.length - 1];
    return {
      replyText: latest
        ? `Opened Financials. Latest represented period is FY ${latest.financial_year} (${latest.selected_filing_id}): revenue ₹${latest.revenue_lakhs ?? "N/A"} lakh, profit ₹${latest.profit_lakhs ?? "N/A"} lakh, margin ${latest.margin_pct != null ? `${latest.margin_pct}%` : latest.margin_status.replace(/_/g, " ")}.`
        : "Opened Financials. No valid Accounts filings are available in this dataset.",
      actions: [
        {
          id: makeActionId(),
          label: "Navigated to Financials",
          status: "applied",
          tab: "financials",
        },
      ],
      sourceFilingIds: latest ? [latest.selected_filing_id] : [],
      details:
        report.fy_coverage.missing_count > 0
          ? [`Missing FY(s): ${report.fy_coverage.missing_years.join(", ")}`]
          : [],
    };
  }

  // Overview shortcut
  if (q.includes("overview") || q.includes("summary") || q.includes("story")) {
    cb.onSwitchTab("overview");
    return {
      replyText: `Returned to Overview for ${report.company_profile.company_name ?? "this dataset"}: ${report.validation_summary.total_records} total records, ${findings.length} investigation finding(s), and ${report.fy_coverage.represented_count}/${report.fy_coverage.expected_count} expected financial years represented.`,
      actions: [
        {
          id: makeActionId(),
          label: "Navigated to Overview",
          status: "applied",
          tab: "overview",
        },
      ],
      sourceFilingIds: [],
      details: [],
    };
  }

  return {
    replyText:
      "I run deterministic investigation commands grounded strictly in the loaded ProofDesk report. Try asking for the most concerning finding, why it was flagged, its original filing evidence, unusual financial movements, the financial timeline, or unresolved data issues. Live conversational reasoning activates once Voqalize credentials are configured.",
    actions: [
      {
        id: makeActionId(),
        label: "No matching local command",
        status: "unavailable",
      },
    ],
    sourceFilingIds: [],
    details: [],
  };
}

/**
 * Dispatcher for future live Voqalize RTVI `ui-command` / Stage moves.
 * Mirrors the moves declared in `backend/voice/scene.json`.
 */
export function handleVoqalizeStageCommand(
  command: string,
  payload: Record<string, unknown>,
  report: AnalysisReport | null,
  cb: InvestigationCallbacks
): { status: "applied" | "refused" | "unknown"; message: string } {
  if (!report) {
    return { status: "refused", message: "No filing dataset is currently loaded." };
  }

  switch (command) {
    case "proofdesk.navigate": {
      const tab = String(payload.tab ?? "") as TabId;
      const valid: TabId[] = ["overview", "financials", "timeline", "investigations", "evidence"];
      if (!valid.includes(tab)) {
        return { status: "refused", message: `Unknown ProofDesk view: ${tab}` };
      }
      cb.onSwitchTab(tab);
      return { status: "applied", message: `Switched to ${tab}` };
    }
    case "proofdesk.show_finding": {
      const fid = String(payload.finding_id ?? "");
      if (!report.findings.some((f) => f.finding_id === fid)) {
        return { status: "refused", message: `Finding ${fid} does not exist in this report.` };
      }
      cb.onFilterInvestigations("All");
      cb.onSwitchTab("investigations");
      cb.onHighlightFinding(fid);
      return { status: "applied", message: `Highlighted finding ${fid}` };
    }
    case "proofdesk.open_evidence": {
      const filingId = String(payload.filing_id ?? "");
      if (!report.raw_records.some((r) => r.filing_id === filingId)) {
        return { status: "refused", message: `Filing ${filingId} not found in raw records.` };
      }
      cb.onInspectFiling(filingId);
      return { status: "applied", message: `Opened evidence for ${filingId}` };
    }
    case "proofdesk.open_claim": {
      const claimId = String(payload.claim_id ?? "");
      if (!report.evidence_registry.some((c) => c.claim_id === claimId)) {
        return { status: "refused", message: `Claim ${claimId} not found in evidence registry.` };
      }
      cb.onInspectClaim(claimId);
      return { status: "applied", message: `Highlighted claim ${claimId}` };
    }
    case "proofdesk.filter_investigations": {
      const cls = String(payload.classification ?? "All");
      const allowed = [
        "All",
        "Confirmed data issue",
        "Unusual financial pattern",
        "Unresolved hypothesis",
      ];
      if (!allowed.includes(cls)) {
        return { status: "refused", message: `Unsupported classification filter: ${cls}` };
      }
      cb.onSwitchTab("investigations");
      cb.onFilterInvestigations(cls);
      return { status: "applied", message: `Filtered investigations to ${cls}` };
    }
    default:
      return { status: "unknown", message: `Unrecognized Stage move: ${command}` };
  }
}
