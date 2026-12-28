import React, { useEffect, useRef, useState } from "react";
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
      text: "ProofDesk Investigator is ready for deterministic workspace navigation and evidence lookup. Live Voqalize voice will activate once credentials are configured.",
      timestamp: nowTime(),
      mode: "deterministic_local",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stateTimerRef = useRef<number | null>(null);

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
            "Live voice via Voqalize is pending configuration (no API credentials are set on this deployment). You can use the prompt chips or text box below right now to run real deterministic investigation actions on the loaded filing data.",
          timestamp: nowTime(),
          details:
            voqalizeStatus?.missing_session_env_vars?.length
              ? [
                  `Missing backend env vars: ${voqalizeStatus.missing_session_env_vars.join(", ")}`,
                ]
              : undefined,
          mode: "deterministic_local",
        },
      ]);
      return;
    }

    setTransientState("processing");
    const outcome = await requestVoqalizeSession({
      company_name: report?.company_profile.company_name ?? null,
      dataset_hash: report?.dataset_hash ?? null,
      findings_count: report?.findings.length ?? 0,
    });

    if (outcome.ok) {
      setTransientState("idle");
      playCompleteSound(soundEnabled);
      setMessages((prev) => [
        ...prev,
        {
          id: `voq-${Date.now()}`,
          role: "assistant",
          text: outcome.message,
          timestamp: nowTime(),
          mode: "voqalize_live",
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
      if (appliedAny) {
        playConfirmSound(soundEnabled);
      }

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
      if (appliedAny) {
        window.setTimeout(() => playCompleteSound(soundEnabled), 180);
      }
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
    <aside
      className="voice-dock-root"
      role="region"
      aria-label="ProofDesk conversational investigator"
    >
      {/* Smoothly Expanding Interaction Panel */}
      <div
        className={`voice-panel ${expanded ? "is-open" : ""}`}
        aria-hidden={!expanded}
      >
        <div className="voice-panel-header">
          <div className="voice-panel-title-group">
            <div className="voice-panel-avatar" aria-hidden="true">
              <Sparkles size={14} />
            </div>
            <div>
              <div className="voice-panel-title">ProofDesk Investigator</div>
              <div className="voice-panel-sub">
                <span className={`voice-status-dot ${stateDotClass}`} aria-hidden="true" />
                {isConfigured ? `Voqalize ready · ${stateLabel}` : `Voqalize pending · ${stateLabel}`}
              </div>
            </div>
          </div>

          <div className="voice-panel-header-actions">
            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => setShowSetupDetails((v) => !v)}
              title="Voqalize integration status"
              aria-label="Toggle Voqalize integration status"
              aria-pressed={showSetupDetails}
            >
              <SlidersHorizontal size={14} />
            </button>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={handleToggleSound}
              title={soundEnabled ? "Mute interaction sounds" : "Enable subtle interaction sounds (muted by default)"}
              aria-label={soundEnabled ? "Mute interaction sounds" : "Enable interaction sounds"}
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => setExpanded(false)}
              title="Minimize assistant (Esc)"
              aria-label="Minimize assistant"
            >
              <ChevronDown size={16} />
            </button>
          </div>
        </div>

        {/* Honest Setup Pending State Banner */}
        {(!isConfigured || showSetupDetails) && (
          <div className="voice-setup-banner">
            <div className="voice-setup-banner-row">
              <AlertCircle size={13} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong>
                  {isConfigured ? "Voqalize backend configured" : "Voice agent configuration pending"}
                </strong>
                <span>
                  {isConfigured
                    ? " Connect @voqalize/client-transport in the frontend to start live WebRTC calls."
                    : " Add Voqalize API credentials later to enable live voice. Local prompt actions run directly on the verified report now."}
                </span>
              </div>
            </div>
            {showSetupDetails && voqalizeStatus && (
              <div className="voice-setup-env mono">
                <div>Mode: {voqalizeStatus.brain_mode} · Stage: {voqalizeStatus.stage_spec}</div>
                {voqalizeStatus.missing_session_env_vars.length > 0 && (
                  <div>Session env: {voqalizeStatus.missing_session_env_vars.join(", ")}</div>
                )}
                {voqalizeStatus.missing_brain_env_vars.length > 0 && (
                  <div>Brain env: {voqalizeStatus.missing_brain_env_vars.join(", ")}</div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Activity & Conversation Stream */}
        <div className="voice-messages" ref={scrollRef} aria-live="polite">
          {messages.map((msg) => (
            <div key={msg.id} className={`voice-msg voice-msg-${msg.role}`}>
              <div className="voice-msg-body">{msg.text}</div>

              {msg.details && msg.details.length > 0 && (
                <ul className="voice-msg-details mono">
                  {msg.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}

              {msg.actions && msg.actions.length > 0 && (
                <div className="voice-action-row">
                  {msg.actions.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      className={`voice-action-chip ${act.status === "applied" ? "is-applied" : "is-warn"}`}
                      onClick={() => {
                        if (act.filingId) callbacks.onInspectFiling(act.filingId);
                        else if (act.findingId) {
                          callbacks.onSwitchTab("investigations");
                          callbacks.onHighlightFinding(act.findingId);
                        } else if (act.tab) callbacks.onSwitchTab(act.tab);
                      }}
                      disabled={act.status !== "applied"}
                    >
                      {act.status === "applied" ? (
                        <CheckCircle2 size={11} />
                      ) : (
                        <AlertCircle size={11} />
                      )}
                      <span>{act.label}</span>
                      {act.status === "applied" && <ArrowUpRight size={11} />}
                    </button>
                  ))}
                </div>
              )}

              {msg.sourceFilingIds && msg.sourceFilingIds.length > 0 && (
                <div className="voice-source-row">
                  <span>Evidence:</span>
                  {msg.sourceFilingIds.slice(0, 6).map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      className="voice-source-link mono"
                      onClick={() => callbacks.onInspectFiling(fid)}
                    >
                      {fid}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Example Interaction Chips */}
        <div className="voice-prompts" aria-label="Suggested investigation prompts">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="voice-prompt-chip"
              onClick={() => runCommand(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Query Bar */}
        <form
          className="voice-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            runCommand(input);
          }}
        >
          <input
            ref={inputRef}
            type="text"
            className="voice-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about findings, timeline, or open a filing ID…"
            aria-label="Ask ProofDesk about the loaded financial records"
          />
          <button
            type="submit"
            className="dock-icon-btn voice-send-btn"
            disabled={!input.trim()}
            title="Run investigation query"
            aria-label="Send query"
          >
            <Send size={14} />
          </button>
        </form>
      </div>

      {/* macOS Dock-Inspired Floating Control Pill */}
      <div className={`voice-dock-pill state-${agentState}`}>
        <button
          type="button"
          className={`voice-mic-btn state-${agentState}`}
          onClick={handleMicClick}
          title={
            isConfigured
              ? "Start Voqalize voice session"
              : "Voqalize voice setup pending — click to view setup & use local actions"
          }
          aria-label={isConfigured ? "Start voice conversation" : "Voice setup pending"}
        >
          <span className="voice-mic-ring" aria-hidden="true" />
          {agentState === "speaking" ? (
            <span className="voice-eq" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : isConfigured ? (
            <Mic size={18} />
          ) : (
            <MicOff size={17} />
          )}
        </button>

        <button
          type="button"
          className="voice-dock-label-btn"
          onClick={handleToggleExpand}
          aria-expanded={expanded}
          title="Open ProofDesk conversational investigator"
        >
          <span className="voice-dock-name">ProofDesk Voice</span>
          <span className="voice-dock-status">
            <span className={`voice-status-dot ${stateDotClass}`} aria-hidden="true" />
            {stateLabel}
          </span>
        </button>

        <button
          type="button"
          className="dock-icon-btn voice-dock-sound-btn"
          onClick={handleToggleSound}
          title={soundEnabled ? "Sound cues on (click to mute)" : "Sound cues muted by default (click to enable)"}
          aria-label={soundEnabled ? "Mute interaction sounds" : "Enable interaction sounds"}
          aria-pressed={soundEnabled}
        >
          {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>
      </div>
    </aside>
  );
};
