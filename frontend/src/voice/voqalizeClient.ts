import type { VoqalizeStatus } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

/** Public client-side Voqalize env placeholders (never store sk_ secrets here). */
export const VOQALIZE_PUBLIC_CONFIG = {
  publishableKey: (import.meta.env.VITE_VOQALIZE_PUBLISHABLE_KEY as string | undefined) ?? "",
  agentId: (import.meta.env.VITE_VOQALIZE_AGENT_ID as string | undefined) ?? "",
};

export function hasFrontendVoqalizeKey(): boolean {
  return Boolean(VOQALIZE_PUBLIC_CONFIG.publishableKey.trim());
}

/**
 * Fetch safe, non-secret Voqalize integration status from the ProofDesk backend.
 * Falls back gracefully to a pending_configuration status if the API is unreachable.
 */
export async function fetchVoqalizeStatus(): Promise<VoqalizeStatus> {
  try {
    const res = await fetch(`${API_BASE}/api/voice/status`);
    if (!res.ok) {
      throw new Error(`Status endpoint returned ${res.status}`);
    }
    return (await res.json()) as VoqalizeStatus;
  } catch {
    return {
      provider: "voqalize",
      configured: false,
      status: "pending_configuration",
      brain_mode: "cortex",
      missing_session_env_vars: [
        "VOQALIZE_AGENT_ID",
        "VOQALIZE_AGENT_SECRET",
        "VOQALIZE_CONNECT_URL",
      ],
      missing_brain_env_vars: ["VOQALIZE_AGENT_SECRET", "VOQALIZE_CORTEX_URL"],
      cortex_configured: false,
      mcp_server_url: "https://app.voqalize.com/mcp/",
      stage_spec: "backend/voice/scene.json",
      message:
        "Voice agent configuration is pending. Add Voqalize credentials to enable live voice sessions.",
    };
  }
}

export interface SessionRequestOutcome {
  ok: boolean;
  status: "ready" | "pending_configuration" | "error";
  message: string;
  connectParams?: Record<string, unknown>;
  missingEnvVars?: string[];
}

/**
 * Requests a live Voqalize session from the backend `/api/voice/session` route.
 *
 * When credentials are configured later, pass the returned `connectParams`
 * unchanged to `@voqalize/client-transport` + `@pipecat-ai/client-js`:
 *
 *   const client = new PipecatClient({
 *     transport: createVoqalizeTransport(),
 *     enableMic: true,
 *   });
 *   await client.connect(outcome.connectParams);
 *
 * See: https://docs.voqalize.com/build/client/
 */
export async function requestVoqalizeSession(
  init: Record<string, unknown>
): Promise<SessionRequestOutcome> {
  try {
    const res = await fetch(`${API_BASE}/api/voice/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ init, config: { record: false } }),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (res.status === 503 || body.status === "pending_configuration") {
      return {
        ok: false,
        status: "pending_configuration",
        message:
          typeof body.message === "string"
            ? body.message
            : "Voqalize voice credentials are not yet configured.",
        missingEnvVars: Array.isArray(body.missing_env_vars)
          ? (body.missing_env_vars as string[])
          : undefined,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: "error",
        message:
          typeof body.message === "string"
            ? body.message
            : `Voice session request failed (${res.status}).`,
      };
    }

    return {
      ok: true,
      status: "ready",
      message:
        "Backend returned Voqalize connect parameters. Install @voqalize/client-transport and @pipecat-ai/client-js to connect live WebRTC audio.",
      connectParams: body,
    };
  } catch {
    return {
      ok: false,
      status: "error",
      message: "Could not reach /api/voice/session. Verify backend URL and CORS configuration.",
    };
  }
}
