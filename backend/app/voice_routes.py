"""Isolated Voqalize integration endpoints for ProofDesk.

Keeps voice-session setup decoupled from the deterministic filing analysis
pipeline so credentials can be added later without restructuring the app.
Never exposes secret keys (`sk_...`) to the frontend.
"""

from __future__ import annotations

from typing import Any

import httpx
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .config import settings

router = APIRouter(prefix="/api/voice", tags=["voqalize"])

VOQALIZE_MCP_URL = "https://app.voqalize.com/mcp/"


class VoiceSessionRequest(BaseModel):
    """Client payload to request a Voqalize session via backend `sessions.connect`."""

    init: dict[str, Any] = Field(default_factory=dict)
    config: dict[str, Any] = Field(default_factory=dict)


@router.get("/status")
def voice_status() -> dict[str, Any]:
    """Return non-secret Voqalize integration readiness metadata."""
    session_missing = settings.voqalize_missing_session_vars
    brain_missing = settings.voqalize_missing_brain_vars
    return {
        "provider": "voqalize",
        "configured": settings.voqalize_configured,
        "status": "ready" if settings.voqalize_configured else "pending_configuration",
        "brain_mode": settings.voqalize_brain_mode,
        "missing_session_env_vars": session_missing,
        "missing_brain_env_vars": brain_missing,
        "cortex_configured": bool(settings.voqalize_cortex_url),
        "mcp_server_url": VOQALIZE_MCP_URL,
        "stage_spec": "backend/voice/scene.json",
        "message": (
            "Voqalize voice session credentials are configured."
            if settings.voqalize_configured
            else (
                "Voice agent configuration is pending. Add the required Voqalize "
                "environment variables on the backend to enable live voice sessions."
            )
        ),
    }


@router.post("/session")
async def create_voice_session(payload: VoiceSessionRequest) -> JSONResponse:
    """Start a Voqalize voice session using server-side `sk_` credentials.

    Returns 503 with `pending_configuration` when credentials are absent so the
    UI never pretends live voice is active.
    """
    missing = settings.voqalize_missing_session_vars
    if missing:
        return JSONResponse(
            status_code=503,
            content={
                "status": "pending_configuration",
                "message": (
                    "Voqalize voice integration is pending configuration. "
                    "Set the missing backend environment variables to activate live voice."
                ),
                "missing_env_vars": missing,
            },
        )

    body: dict[str, Any] = {
        "agent_id": settings.voqalize_agent_id,
        "init": payload.init,
    }
    if payload.config:
        body["config"] = payload.config

    headers = {
        "Authorization": f"Bearer {settings.voqalize_agent_secret}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            upstream = await client.post(
                settings.voqalize_connect_url,
                json=body,
                headers=headers,
            )
    except httpx.HTTPError as exc:
        return JSONResponse(
            status_code=502,
            content={
                "status": "upstream_error",
                "message": f"Failed to reach configured Voqalize connect endpoint: {exc.__class__.__name__}",
            },
        )

    if upstream.status_code >= 400:
        return JSONResponse(
            status_code=upstream.status_code,
            content={
                "status": "upstream_rejected",
                "message": "Voqalize connect endpoint rejected the session request.",
            },
        )

    return JSONResponse(status_code=200, content=upstream.json())
