# ProofDesk × Voqalize Voice Agent Setup

This folder isolates the optional **Voqalize** self-hosted brain and Stage specification from the core deterministic ProofDesk API.

## Official References
- Developers overview: https://voqalize.com/developers/
- Quickstart (Cortex mode): https://docs.voqalize.com/build/quickstart/
- Stage actions & cues: https://docs.voqalize.com/build/stage/
- Client libraries: https://docs.voqalize.com/build/client/
- Hosted MCP server: `https://app.voqalize.com/mcp/`

## Connect via Voqalize MCP (Recommended)
```bash
claude mcp add --transport http voqalize https://app.voqalize.com/mcp/
```
Then create an agent and its Cortex credentials in the Voqalize Console (`app.voqalize.com`) or via MCP tools:
- `whoami()`
- `list_organizations()`
- `create_agent(organization, name="ProofDesk Investigator")`
- `create_agent_credentials(organization, agent_id)`

## Generate Stage Bindings (Optional)
```bash
uv run voqalize stage gen backend/voice/scene.json \
  --py backend/voice/stage_gen.py \
  --ts frontend/src/voice/scene.gen.ts
uv run voqalize stage check backend/voice/scene.json
```

## Run the Self-Hosted Brain
```bash
pip install -r backend/voice/requirements-voice.txt
export VOQALIZE_AGENT_SECRET=sk_...
export VOQALIZE_CORTEX_URL=...
python backend/voice/brain.py
```

## Frontend Packages (Add When Enabling Live Voice)
```bash
npm install @pipecat-ai/client-js @pipecat-ai/small-webrtc-transport @voqalize/client-transport@0.4.1
# Optional Stage runtime:
npm install @voqalize/stage@0.2.0
```

Never place `VOQALIZE_AGENT_SECRET` (`sk_...`) in frontend code or `VITE_*` variables.
