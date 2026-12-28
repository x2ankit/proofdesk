import React, { useEffect, useRef, useState } from "react";
import { PipecatClient } from "@pipecat-ai/client-js";
import { createVoqalizeTransport } from "@voqalize/client-transport";
import { Avatar } from "@voqalize/avatar/react";
import { Mic, MicOff, Send, ChevronDown, Volume2, VolumeX, AlertCircle } from "lucide-react";
import type { AnalysisReport } from "../types";
import { executeDeterministicCommand, type InvestigationCallbacks } from "../voice/actions";
import { loadSoundPreference, playActivateSound, playCompleteSound, playConfirmSound, saveSoundPreference } from "../voice/sounds";
import { fetchVoqalizeStatus, requestVoqalizeSession } from "../voice/voqalizeClient";
import type { ConversationEntry, VoiceAgentState, VoqalizeStatus } from "../voice/types";

interface VoiceDockProps {
  report: AnalysisReport | null;
  focusedFindingId: string | null;
  onFocusedFindingChange: (findingId: string | null) => void;
  callbacks: InvestigationCallbacks;
}

const CHARACTER_IMAGE = "https://app.voqalize.com/assets/characters/ananya-cb7bac2a00-f40.webp";

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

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
  };
}

export const VoiceDock: React.FC<VoiceDockProps> = ({ report, focusedFindingId, onFocusedFindingChange, callbacks }) => {
  const [expanded, setExpanded] = useState(false);
  const [agentState, setAgentState] = useState<VoiceAgentState>("pending");
  const [voqalizeStatus, setVoqalizeStatus] = useState<VoqalizeStatus | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(loadSoundPreference);
  const [input, setInput] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [messages, setMessages] = useState<ConversationEntry[]>([]);
  const [connectedClient, setConnectedClient] = useState<PipecatClient | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const clientRef = useRef<PipecatClient | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetchVoqalizeStatus().then((status) => {
      if (!active) return;
      setVoqalizeStatus(status);
      setAgentState(status.configured ? "idle" : "pending");
    });
    return () => {
      active = false;
      const client = clientRef.current;
      clientRef.current = null;
      if (client) {
        client.disconnectBot();
        void client.disconnect();
      }
    };
  }, []);

  useEffect(() => {
    if (expanded && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, expanded]);

  const isConfigured = Boolean(voqalizeStatus?.configured);
  const isConnected = connectedClient !== null;

  function addMessage(role: ConversationEntry["role"], text: string, extra: Partial<ConversationEntry> = {}) {
    setMessages((prev) => [...prev, { id: `msg-${Date.now()}-${prev.length}`, role, text, timestamp: nowTime(), ...extra }]);
  }

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundPreference(next);
    if (next) playConfirmSound(true);
  }

  async function handleMicClick() {
    setExpanded(true);
    if (busyRef.current) return;
    if (clientRef.current) {
      const client = clientRef.current;
      clientRef.current = null;
      setConnectedClient(null);
      try {
        client.disconnectBot();
        await client.disconnect();
      } finally {
        setAgentState("idle");
        addMessage("system", "Voice session ended.");
      }
      return;
    }
    if (!isConfigured) {
      setConnectionError("Voice service is not configured on the backend.");
      setShowDetails(true);
      return;
    }
    if (!report) {
      setConnectionError("Load a dataset before starting an investigation.");
      return;
    }

    busyRef.current = true;
    setConnectionError(null);
    setAgentState("processing");
    playActivateSound(soundEnabled);
    let client: PipecatClient | null = null;
    try {
      const outcome = await requestVoqalizeSession({
        company_name: report.company_profile.company_name ?? null,
        dataset_hash: report.dataset_hash,
        findings_count: report.findings.length,
        proofdesk_report: buildVoiceReportContext(report),
      });
      if (!outcome.ok || !outcome.connectParams) throw new Error(outcome.message || "Could not create a voice session.");

      client = new PipecatClient({ transport: createVoqalizeTransport(), enableMic: true });
      const params = outcome.connectParams as Record<string, unknown>;
      const rawWebrtc = params.webrtc_request_params;
      if (!rawWebrtc || typeof rawWebrtc !== "object") throw new Error("Voqalize did not return WebRTC connection parameters.");
      const webrtc = rawWebrtc as Record<string, unknown>;
      if (!webrtc.headers || typeof webrtc.headers !== "object") throw new Error("Voqalize did not return WebRTC authorization headers.");

      await client.connect({
        ...params,
        webrtc_request_params: { ...webrtc, headers: new Headers(webrtc.headers as HeadersInit) },
      });
      clientRef.current = client;
      setConnectedClient(client);
      setAgentState("listening");
      playCompleteSound(soundEnabled);
      addMessage("system", "Connected. Ask a question or speak to the investigator.");
    } catch (err) {
      if (client) {
        try { client.disconnectBot(); await client.disconnect(); } catch { /* best effort cleanup */ }
      }
      const message = err instanceof Error ? err.message : "Unknown WebRTC connection error.";
      setConnectionError(message);
      setAgentState("idle");
      addMessage("system", `Connection failed: ${message}`);
    } finally {
      busyRef.current = false;
    }
  }

  function submitQuestion(text: string) {
    const question = text.trim();
    if (!question) return;
    setInput("");
    addMessage("user", question);

    const liveClient = clientRef.current;
    if (liveClient) {
      try {
        liveClient.sendText(question);
        setAgentState("processing");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not send the message.";
        setConnectionError(message);
        addMessage("system", message);
      }
      return;
    }

    const result = executeDeterministicCommand(question, report, focusedFindingId, callbacks);
    if (result.focusedFindingId !== undefined) onFocusedFindingChange(result.focusedFindingId);
    const applied = result.actions.some((action) => action.status === "applied");
    if (applied) playConfirmSound(soundEnabled);
    addMessage("assistant", result.replyText, {
      actions: result.actions,
      sourceFilingIds: result.sourceFilingIds,
      details: result.details,
      mode: "deterministic_local",
    });
    setAgentState("speaking");
    window.setTimeout(() => setAgentState(isConfigured ? "idle" : "pending"), 1100);
  }

  const stateLabel = isConnected ? (agentState === "processing" ? "Thinking" : "Connected") : agentState === "processing" ? "Connecting" : isConfigured ? "Disconnected" : "Setup required";

  return (
    <aside className={`voice-dock-root ${expanded ? "is-expanded" : ""}`} role="region" aria-label="ProofDesk Investigator">
      <section className={`voice-panel ${expanded ? "is-open" : ""}`} aria-hidden={!expanded}>
        <header className="voice-panel-header">
          <div className="voice-panel-title-group">
            <span className="voice-status-dot" aria-hidden="true" />
            <div>
              <div className="voice-panel-title">ProofDesk Investigator</div>
              <div className="voice-panel-sub">{stateLabel}</div>
            </div>
          </div>
          <div className="voice-panel-header-actions">
            <button type="button" className="dock-icon-btn" onClick={toggleSound} aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}>{soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
            <button type="button" className="dock-icon-btn" onClick={() => setExpanded(false)} aria-label="Minimize assistant"><ChevronDown size={17} /></button>
          </div>
        </header>

        <div className={`voice-avatar-stage ${isConnected ? "is-live" : ""} ${agentState === "processing" ? "is-thinking" : ""}`}>
          {connectedClient ? (
            <div className="voice-avatar-live-wrap">
              <Avatar client={connectedClient} character="meera" className="voice-avatar-live" />
              <span className="voice-avatar-caption">Connected · speak naturally</span>
            </div>
          ) : (
            <div className="voice-avatar-fallback">
              <img src={CHARACTER_IMAGE} alt="ProofDesk Investigator" />
              <span className="voice-avatar-caption">{connectionError ? "Connection needs attention" : "Your financial investigation assistant"}</span>
            </div>
          )}
        </div>

        {connectionError && <div className="voice-error" role="alert"><AlertCircle size={14} />{connectionError}</div>}

        <div className="voice-messages" ref={scrollRef} aria-live="polite">
          {messages.slice(-6).map((msg) => (
            <div key={msg.id} className={`voice-msg voice-msg-${msg.role}`}>
              <div>{msg.text}</div>
              {msg.actions?.filter((a) => a.status === "applied").map((act) => (
                <button key={act.id} type="button" className="voice-action-chip is-applied" onClick={() => {
                  if (act.filingId) callbacks.onInspectFiling(act.filingId);
                  else if (act.findingId) { callbacks.onSwitchTab("investigations"); callbacks.onHighlightFinding(act.findingId); }
                  else if (act.tab) callbacks.onSwitchTab(act.tab);
                }}>{act.label}</button>
              ))}
              {msg.sourceFilingIds?.length ? <details className="voice-evidence"><summary>View evidence ({msg.sourceFilingIds.length})</summary>{msg.sourceFilingIds.slice(0, 8).map((id) => <button key={id} type="button" onClick={() => callbacks.onInspectFiling(id)}>{id}</button>)}</details> : null}
              {msg.details?.length ? <details className="voice-evidence"><summary>Details</summary>{msg.details.join(" · ")}</details> : null}
            </div>
          ))}
        </div>

        <form className="voice-input-row" onSubmit={(event) => { event.preventDefault(); submitQuestion(input); }}>
          <input ref={inputRef} className="voice-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder={isConnected ? "Ask the investigator…" : "Ask a local investigation command…"} aria-label="Ask ProofDesk Investigator" />
          <button type="submit" className="dock-icon-btn voice-send-btn" disabled={!input.trim()} aria-label="Send question"><Send size={16} /></button>
        </form>
        <div className="voice-panel-footer">
          <button type="button" className="voice-connect-btn" onClick={handleMicClick} disabled={agentState === "processing"}>
            {isConnected ? <><MicOff size={15} /> End conversation</> : <><Mic size={15} /> Start voice conversation</>}
          </button>
          <button type="button" className="voice-details-toggle" onClick={() => setShowDetails((v) => !v)}>Connection details</button>
          {showDetails && <p className="voice-details-text">{voqalizeStatus?.message ?? "Checking backend configuration…"} {voqalizeStatus?.missing_session_env_vars?.length ? `Missing: ${voqalizeStatus.missing_session_env_vars.join(", ")}` : ""}</p>}
        </div>
      </section>

      <div className="voice-dock-pill">
        <button type="button" className={`voice-mic-btn state-${agentState}`} onClick={handleMicClick} aria-label={isConnected ? "End voice conversation" : "Start voice conversation"} disabled={agentState === "processing"}>
          <span className="voice-mic-ring" aria-hidden="true" />
          {isConnected ? <MicOff size={19} /> : isConfigured ? <Mic size={19} /> : <MicOff size={18} />}
        </button>
        <button type="button" className="voice-dock-label-btn" onClick={() => { setExpanded((v) => !v); window.setTimeout(() => inputRef.current?.focus(), 120); }} aria-expanded={expanded}>
          <span className="voice-dock-name">ProofDesk Voice</span>
          <span className="voice-dock-status">{stateLabel}</span>
        </button>
      </div>
    </aside>
  );
};
