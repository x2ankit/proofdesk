import type { AnalysisReport, HealthResponse } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = `${errBody.error.code ? `[${errBody.error.code}] ` : ""}${errBody.error.message}`;
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`);
  return handleResponse<HealthResponse>(res);
}

export async function fetchSampleAnalysis(): Promise<AnalysisReport> {
  const res = await fetch(`${API_BASE}/api/sample`);
  return handleResponse<AnalysisReport>(res);
}

export async function analyzeRawJsonText(rawText: string): Promise<AnalysisReport> {
  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawText,
  });
  return handleResponse<AnalysisReport>(res);
}

export async function analyzeFile(file: File): Promise<AnalysisReport> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/analyze-file`, {
    method: "POST",
    body: form,
  });
  return handleResponse<AnalysisReport>(res);
}
