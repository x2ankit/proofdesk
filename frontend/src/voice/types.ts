export type TabId = "overview" | "financials" | "timeline" | "investigations" | "evidence";

export type VoiceAgentState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "pending";

export interface VoqalizeStatus {
  provider: string;
  configured: boolean;
  status: "ready" | "pending_configuration";
  brain_mode: string;
  missing_session_env_vars: string[];
  missing_brain_env_vars: string[];
  cortex_configured: boolean;
  mcp_server_url: string;
  stage_spec: string;
  message: string;
}

export interface AgentActionEvent {
  id: string;
  label: string;
  status: "applied" | "failed" | "unavailable";
  tab?: TabId;
  filingId?: string;
  findingId?: string;
  claimId?: string;
}

export interface ConversationEntry {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  timestamp: string;
  actions?: AgentActionEvent[];
  sourceFilingIds?: string[];
  details?: string[];
  mode?: "deterministic_local" | "voqalize_live";
}
