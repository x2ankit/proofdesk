"""Standalone Voqalize self-hosted Brain scaffold for ProofDesk.

Follows the official Voqalize Agents SDK contract:
https://docs.voqalize.com/build/quickstart/
https://docs.voqalize.com/build/stage/

Run once credentials are configured:
    pip install -r backend/voice/requirements-voice.txt
    export VOQALIZE_AGENT_SECRET=sk_...
    export VOQALIZE_CORTEX_URL=...
    python backend/voice/brain.py

This module is intentionally isolated from the core deterministic analysis API
so ProofDesk deploys and operates cleanly while voice credentials are pending.
"""

from __future__ import annotations

import asyncio
import os
from typing import Any

try:
    from voqalize.sdk import Brain, SpeechChunk, SpeechEnd, SpeechStart, serve
except ImportError as exc:  # pragma: no cover - optional runtime dependency
    Brain = object  # type: ignore[assignment,misc]
    _IMPORT_ERROR: Exception | None = exc
else:
    _IMPORT_ERROR = None


class ProofDeskBrain(Brain):  # type: ignore[misc,valid-type]
    """Conversational financial investigation brain backed by deterministic ProofDesk data.

    Grounding rules:
    - Never fabricate financial figures, filing IDs, or findings.
    - Only cite values supplied through `session.init` or live ProofDesk API responses.
    - Never claim a UI action succeeded until the page acknowledges it via RTVI / Stage.
    """

    def __init__(self) -> None:
        self._last_report_summary: dict[str, Any] = {}

    async def on_session_start(self, session: Any) -> None:
        init = getattr(session, "init", None) or {}
        if isinstance(init, dict):
            self._last_report_summary = init

    async def greet(self, session: Any) -> str:
        company = self._last_report_summary.get("company_name") or "the loaded company dataset"
        return (
            f"Welcome to ProofDesk. I'm ready to investigate {company} with you "
            "using only verified deterministic filing records."
        )

    async def on_user_message(self, session: Any, msg: Any):
        text = (getattr(msg, "text", "") or "").strip()
        yield SpeechStart()
        yield SpeechChunk(
            "ProofDesk voice brain received your question: "
            f"{text}. Connect your LLM provider and generated Stage bindings "
            "to stream grounded explanations and live UI cues."
        )
        yield SpeechEnd()

    async def on_rtvi(self, session: Any, msg: Any) -> None:
        """Handle incoming Stage page events / app events without interrupting speech."""
        # Wire `StagePageEvents.parse(msg)` here after generating stage_gen.py:
        #   uv run voqalize stage gen backend/voice/scene.json \
        #     --py backend/voice/stage_gen.py --ts frontend/src/voice/scene.gen.ts
        _ = (session, msg)


async def main() -> None:
    if _IMPORT_ERROR is not None:
        raise RuntimeError(
            "voqalize-agent-sdk is not installed. "
            "Install it with: pip install -r backend/voice/requirements-voice.txt"
        ) from _IMPORT_ERROR

    cortex_url = os.environ.get("VOQALIZE_CORTEX_URL", "").strip()
    api_key = os.environ.get("VOQALIZE_AGENT_SECRET", "").strip()
    if not cortex_url or not api_key:
        raise RuntimeError(
            "Missing required Voqalize environment variables: "
            "VOQALIZE_CORTEX_URL and VOQALIZE_AGENT_SECRET."
        )

    await serve(
        ProofDeskBrain,
        version="0.1.0",
        cortex_url=cortex_url,
        api_key=api_key,
    )


if __name__ == "__main__":
    asyncio.run(main())
