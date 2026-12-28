import React, { useEffect, useRef, useState } from "react";
import { PipecatClient } from "@pipecat-ai/client-js";
import { createVoqalizeTransport } from "@voqalize/client-transport";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  ChevronDown,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  SlidersHorizontal,
} from "lucide-react";
import type { AnalysisReport } from "../types";
import {
  executeDeterministicCommand,
  type InvestigationCallbacks,
} from "../voice/actions";
import {
  loadSoundPreference,
  playActivateSound,
  playCompleteSound,
  playConfirmSound,
  saveSoundPreference,
} from "../voice/sounds";
import {
  fetchVoqalizeStatus,
  requestVoqalizeSession,
} from "../voice/voqalizeClient";
import type {
  ConversationEntry,
  VoiceAgentState,
  VoqalizeStatus,
} from "../voice/types";

interface VoiceDockProps {
  report: AnalysisReport | null;
  focusedFindingId: string | null;
  onFocusedFindingChange: (findingId: string | null) => void;
  callbacks: InvestigationCallbacks;
}

const SUGGESTED_PROMPTS = [
  "Show me the most concerning financial finding.",
  "Why was this finding flagged?",
  "Open its original filing evidence.",
  "Show me unusual financial movements.",
  "Explain the company's financial timeline.",
  "Find records that have unresolved data issues.",
];

function nowTime(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/**
 * Send a compact snapshot of deterministic results to the private brain.
 * Raw filing records and normalized row dumps are deliberately excluded.
 */
function buildVoiceReportContext(report: AnalysisReport | null) {
  if (!report) return null;
  return {
    context_version: "1",
    company_profile: report.company_profile,
    dataset_hash: report.dataset_hash,
    methodology_version: report.methodology_version,
    validation_summary: report.validation_summary,
    fy_coverage: report.fy_coverage,
    selected_financials: report.selected_financials.slice(-30),
    financial_comparisons: report.financial_comparisons.slice(-30),
    findings: report.findings.slice(0, 20),
    evidence_registry: report.evidence_registry.slice(0, 60),
    corporate_events: report.corporate_events.slice(-30),
    loan_chronology_checks: report.loan_chronology_checks.slice(0, 20),
    narrative_sections: report.narrative_sections.slice(0, 12),
    limitations: report.limitations,
    warnings: report.warnings,
    truncation: {
      findings_included: Math.min(report.findings.length, 20),
      findings_total: report.findings.length,
      evidence_claims_included: Math.min(report.evidence_registry.length, 60),
      evidence_claims_total: report.evidence_registry.length,
    },
  };
}

export const VoiceDock: React.FC<VoiceDockProps> = ({
  report,
  focusedFindingId,
  onFocusedFindingChange,
  callbacks,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [agentState, setAgentState] = useState<VoiceAgentState>("pending");
  const [voqalizeStatus, setVoqalizeStatus] = useState<VoqalizeStatus | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundPreference());
  const [input, setInput] = useState("");
  const [showSetupDetails, setShowSetupDetails] = useState(false);
  const [messages, setMessages] = useState<ConversationEntry[]>([
    {
      id: "welcome",
      role: "system",
      text: "ProofDesk Investigator can answer questions using the loaded deterministic report. Live voice is available when Voqalize is configured.",
      timestamp: nowTime(),
      mode: "deterministic_local",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stateTimerRef = useRef<number | null>(null);
  const voiceClientRef = useRef<PipecatClient | null>(null);

  useEffect(() => {
    let active = true;
    fetchVoqalizeStatus().then((status) => {
      if (!active) return;
      setVoqalizeStatus(status);
      setAgentState(status.configured ? "idle" : "pending");
    });
    return () => {
      active = false;
      if (stateTimerRef.current != null) window.clearTimeout(stateTimerRef.current);
      const client = voiceClientRef.current;
      if (client) {
        client.disconnectBot();
        void client.disconnect();
        voiceClientRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (expanded && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const isConfigured = Boolean(voqalizeStatus?.configured);

  function setTransientState(next: VoiceAgentState, resetAfterMs?: number) {
    if (stateTimerRef.current != null) window.clearTimeout(stateTimerRef.current);
    setAgentState(next);
    if (resetAfterMs != null) {
      stateTimerRef.current = window.setTimeout(() => {
        setAgentState(isConfigured ? "idle" : "pending");
      }, resetAfterMs);
    }
  }

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundPreference(next);
    if (next) playConfirmSound(true);
  }

  function handleToggleExpand() {
    const next = !expanded;
    setExpanded(next);
    if (next) {
      playActivateSound(soundEnabled);
      window.setTimeout(() => inputRef.current?.focus(), 140);
    }
  }

  async function handleMicClick() {
    if (!expanded) setExpanded(true);
    if (voiceClientRef.current) {
      const activeClient = voiceClientRef.current;
      voiceClientRef.current = null;
      activeClient.disconnectBot();
      await activeClient.disconnect();
      setTransientState("idle");
      setMessages((prev) => [...prev, {
        id: `voq-end-${Date.now()}`,
        role: "assistant",
        text: "Voice session ended.",
        timestamp: nowTime(),
        mode: "voqalize_live",
      }]);
      return;
    }
    playActivateSound(soundEnabled);

    if (!isConfigured) {
      setShowSetupDetails(true);
      setTransientState("pending");
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: "assistant",
          text:
            "Live voice via Voqalize is pending configuration. You can still use the prompt chips or text box for deterministic investigation actions.",
          timestamp: nowTime(),
          details:
            voqalizeStatus?.missing_session_env_vars?.length
              ? [`Missing backend env vars: ${voqalizeStatus.missing_session_env_vars.join(", ")}`]
              : undefined,
          mode: "deterministic_local",
        },
      ]);
      return;
    }

    if (!report) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: "assistant",
          text: "Load or analyze a company filing dataset before starting an investigation session.",
          timestamp: nowTime(),
          mode: "deterministic_local",
        },
      ]);
      return;
    }

    setTransientState("processing");
    const outcome = await requestVoqalizeSession({
      company_name: report.company_profile.company_name ?? null,
      dataset_hash: report.dataset_hash,
      findings_count: report.findings.length,
      proofdesk_report: buildVoiceReportContext(report),
    });

    if (outcome.ok && outcome.connectParams) {
      try {
        const client = new PipecatClient({
          transport: createVoqalizeTransport(),
          enableMic: true,
        });
        const params = outcome.connectParams as Record<string, unknown>;
        const rawWebrtc = params.webrtc_request_params;
        if (!rawWebrtc || typeof rawWebrtc !== "object") {
          throw new Error("Voqalize returned incomplete WebRTC connection parameters.");
        }
        const webrtc = rawWebrtc as Record<string, unknown>;
        const rawHeaders = webrtc.headers;
        if (!rawHeaders || typeof rawHeaders !== "object") {
          throw new Error("Voqalize returned missing WebRTC authorization headers.");
        }
        const connectParams = {
          ...params,
          webrtc_request_params: {
            ...webrtc,
            headers: new Headers(rawHeaders as HeadersInit),
          },
        };
        await client.connect(connectParams);
        voiceClientRef.current = client;
        setTransientState("listening");
        playCompleteSound(soundEnabled);
        setMessages((prev) => [
          ...prev,
          {
            id: `voq-${Date.now()}`,
            role: "assistant",
            text: "Connected to ProofDesk Investigator. You can speak now.",
            timestamp: nowTime(),
            mode: "voqalize_live",
          },
        ]);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown WebRTC connection error.";
        setTransientState("idle");
        setMessages((prev) => [
          ...prev,
          {
            id: `voq-connect-err-${Date.now()}`,
            role: "assistant",
            text: `Voqalize session was created, but the browser could not establish audio: ${message}`,
            timestamp: nowTime(),
            mode: "deterministic_local",
          },
        ]);
      }
    } else if (outcome.ok) {
      setTransientState("idle");
      setMessages((prev) => [
        ...prev,
        {
          id: `voq-connect-err-${Date.now()}`,
          role: "assistant",
          text: "Voqalize did not return WebRTC connection parameters.",
          timestamp: nowTime(),
          mode: "deterministic_local",
        },
      ]);
    } else {
      setTransientState(outcome.status === "pending_configuration" ? "pending" : "idle");
      setMessages((prev) => [
        ...prev,
        {
          id: `voq-err-${Date.now()}`,
          role: "assistant",
          text: outcome.message,
          timestamp: nowTime(),
          details: outcome.missingEnvVars?.length
            ? [`Missing env vars: ${outcome.missingEnvVars.join(", ")}`]
            : undefined,
          mode: "deterministic_local",
        },
      ]);
    }
  }

  function runCommand(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!expanded) setExpanded(true);

    const userMsg: ConversationEntry = {
      id: `usr-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setAgentState("processing");

    window.setTimeout(() => {
      const result = executeDeterministicCommand(
        trimmed,
        report,
        focusedFindingId,
        callbacks
      );
      if (result.focusedFindingId !== undefined) {
        onFocusedFindingChange(result.focusedFindingId);
      }

      const appliedAny = result.actions.some((a) => a.status === "applied");
      if (appliedAny) playConfirmSound(soundEnabled);

      const replyMsg: ConversationEntry = {
        id: `ast-${Date.now()}`,
        role: "assistant",
        text: result.replyText,
        timestamp: nowTime(),
        actions: result.actions,
        sourceFilingIds: result.sourceFilingIds,
        details: result.details,
        mode: "deterministic_local",
      };
      setMessages((prev) => [...prev, replyMsg]);
      setTransientState("speaking", 1400);
      if (appliedAny) window.setTimeout(() => playCompleteSound(soundEnabled), 180);
    }, 180);
  }

  const stateLabel =
    agentState === "listening"
      ? "Listening"
      : agentState === "processing"
        ? "Analyzing"
        : agentState === "speaking"
          ? "Updating view"
          : agentState === "pending"
            ? "Setup pending"
            : "Ready";

  const stateDotClass =
    agentState === "listening"
      ? "dot-listening"
      : agentState === "processing"
        ? "dot-processing"
        : agentState === "speaking"
          ? "dot-speaking"
          : agentState === "pending"
            ? "dot-pending"
            : "dot-idle";

  return (
    <aside className="voice-dock-root" role="region" aria-label="ProofDesk conversational investigator">
      <div className={`voice-panel ${expanded ? "is-open" : ""}`} aria-hidden={!expanded}>
        <div className="voice-panel-header">
          <div className="voice-panel-title-group">
            <div className="voice-panel-avatar" aria-hidden="true"><Sparkles size={14} /></div>
            <div>
              <div className="voice-panel-title">ProofDesk Investigator</div>
              <div className="voice-panel-sub">
                <span className={`voice-status-dot ${stateDotClass}`} aria-hidden="true" />
                {isConfigured ? `Voqalize ready · ${stateLabel}` : `Voqalize pending · ${stateLabel}`}
              </div>
            </div>
          </div>
          <div className="voice-panel-header-actions">
            <button type="button" className="dock-icon-btn" onClick={() => setShowSetupDetails((v) => !v)} title="Voqalize integration status" aria-label="Toggle Voqalize integration status" aria-pressed={showSetupDetails}><SlidersHorizontal size={14} /></button>
            <button type="button" className="dock-icon-btn" onClick={handleToggleSound} title={soundEnabled ? "Mute interaction sounds" : "Enable subtle interaction sounds (muted by default)"} aria-label={soundEnabled ? "Mute interaction sounds" : "Enable interaction sounds"} aria-pressed={soundEnabled}>{soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}</button>
            <button type="button" className="dock-icon-btn" onClick={() => setExpanded(false)} title="Minimize assistant (Esc)" aria-label="Minimize assistant"><ChevronDown size={16} /></button>
          </div>
        </div>

        {(!isConfigured || showSetupDetails) && (
          <div className="voice-setup-banner">
            <div className="voice-setup-banner-row">
              <AlertCircle size={13} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong>{isConfigured ? "Voqalize backend configured" : "Voice agent configuration pending"}</strong>
                <span>{isConfigured ? " Gemini-backed investigation is configured on the server. Live voice uses the loaded report snapshot." : " Add Voqalize API credentials to enable live voice. Local prompt actions remain available."}</span>
              </div>
            </div>
            {showSetupDetails && voqalizeStatus && (
              <div className="voice-setup-env mono">
                <div>Mode: {voqalizeStatus.brain_mode} · Stage: {voqalizeStatus.stage_spec}</div>
                {voqalizeStatus.missing_session_env_vars.length > 0 && <div>Session env: {voqalizeStatus.missing_session_env_vars.join(", ")}</div>}
                {voqalizeStatus.missing_brain_env_vars.length > 0 && <div>Brain env: {voqalizeStatus.missing_brain_env_vars.join(", ")}</div>}
              </div>
            )}
          </div>
        )}

        <div className="voice-messages" ref={scrollRef} aria-live="polite">
          {messages.map((msg) => (
            <div key={msg.id} className={`voice-msg voice-msg-${msg.role}`}>
              <div className="voice-msg-body">{msg.text}</div>
              {msg.details && msg.details.length > 0 && <ul className="voice-msg-details mono">{msg.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
              {msg.actions && msg.actions.length > 0 && (
                <div className="voice-action-row">
                  {msg.actions.map((act) => (
                    <button key={act.id} type="button" className={`voice-action-chip ${act.status === "applied" ? "is-applied" : "is-warn"}`} onClick={() => {
                      if (act.filingId) callbacks.onInspectFiling(act.filingId);
                      else if (act.findingId) { callbacks.onSwitchTab("investigations"); callbacks.onHighlightFinding(act.findingId); }
                      else if (act.tab) callbacks.onSwitchTab(act.tab);
                    }} disabled={act.status !== "applied"}>
                      {act.status === "applied" ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                      <span>{act.label}</span>
                      {act.status === "applied" && <ArrowUpRight size={11} />}
                    </button>
                  ))}
                </div>
              )}
              {msg.sourceFilingIds && msg.sourceFilingIds.length > 0 && (
                <div className="voice-source-row"><span>Evidence:</span>{msg.sourceFilingIds.slice(0, 6).map((fid) => <button key={fid} type="button" className="voice-source-link mono" onClick={() => callbacks.onInspectFiling(fid)}>{fid}</button>)}</div>
              )}
            </div>
          ))}
        </div>

        <div className="voice-prompts" aria-label="Suggested investigation prompts">
          {SUGGESTED_PROMPTS.map((prompt) => <button key={prompt} type="button" className="voice-prompt-chip" onClick={() => runCommand(prompt)}>{prompt}</button>)}
        </div>
        <form className="voice-input-row" onSubmit={(e) => { e.preventDefault(); runCommand(input); }}>
          <input ref={inputRef} type="text" className="voice-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about findings, timeline, or open a filing ID…" aria-label="Ask ProofDesk about the loaded financial records" />
          <button type="submit" className="dock-icon-btn voice-send-btn" disabled={!input.trim()} title="Run investigation query" aria-label="Send query"><Send size={14} /></button>
        </form>
      </div>

      <div className={`voice-dock-pill state-${agentState}`}>
        <button type="button" className={`voice-mic-btn state-${agentState}`} onClick={handleMicClick} title={voiceClientRef.current ? "End Voqalize voice session" : isConfigured ? "Start Voqalize voice session" : "Voqalize voice setup pending — click to view setup & use local actions"} aria-label={voiceClientRef.current ? "End voice conversation" : isConfigured ? "Start voice conversation" : "Voice setup pending"}>
          <span className="voice-mic-ring" aria-hidden="true" />
          {agentState === "speaking" ? <span className="voice-eq" aria-hidden="true"><i /><i /><i /><i /></span> : isConfigured ? <Mic size={18} /> : <MicOff size={17} />}
        </button>
        <button type="button" className="voice-dock-label-btn" onClick={handleToggleExpand} aria-expanded={expanded} title="Open ProofDesk conversational investigator">
          <span className="voice-dock-name">ProofDesk Voice</span>
          <span className="voice-dock-status"><span className={`voice-status-dot ${stateDotClass}`} aria-hidden="true" />{stateLabel}</span>
        </button>
        <button type="button" className="dock-icon-btn voice-dock-sound-btn" onClick={handleToggleSound} title={soundEnabled ? "Sound cues on (click to mute)" : "Sound cues muted by default (click to enable)"} aria-label={soundEnabled ? "Mute interaction sounds" : "Enable interaction sounds"} aria-pressed={soundEnabled}>{soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}</button>
      </div>
    </aside>
  );
};
