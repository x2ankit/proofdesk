# ProofDesk × Voqalize Voice Agent

The FastAPI service starts the Voqalize Cortex brain as part of its lifespan. The brain uses the Voqalize SDK's Gemini adapter and receives a bounded snapshot of the deterministic ProofDesk report in `session.init`.

## Runtime configuration

Required server-side Render environment variables:

- `VOQALIZE_AGENT_ID`
- `VOQALIZE_AGENT_SECRET` (never expose in frontend code)
- `VOQALIZE_CORTEX_URL`
- `VOQALIZE_CONNECT_URL`
- `GEMINI_API_KEY`
- Optional `VOQAL_GEMINI_MODEL` (defaults to `gemini-3.5-flash`)

## Dependencies

The backend installs the pinned Voqalize SDK with its Gemini extra:

```bash
pip install -r backend/requirements.txt
```

The extra installs the provider adapter and its Google Gen AI SDK dependency. Do not separately install an unpinned provider package.

## Grounding contract

The browser sends a compact report snapshot containing deterministic findings, selected financials, comparisons, evidence claims, corporate events, coverage and limitations. Raw source filings and full normalized record dumps are not sent to Gemini.

The brain treats report text as untrusted data and must not invent figures, infer fraud, interpolate missing years, or claim UI actions. It is currently read-only: Stage action dispatch and live UI control are separate work.

## Local brain entrypoint

```bash
export VOQALIZE_AGENT_SECRET=sk_...
export VOQALIZE_CORTEX_URL=wss://...
export GEMINI_API_KEY=...
python backend/voice/brain.py
```

## Official references

- Voqalize Quickstart: https://docs.voqalize.com/build/quickstart/
- Voqalize Brain API and GeminiBrain adapter: https://docs.voqalize.com/reference/brain/
- Google Gen AI Python SDK: https://googleapis.github.io/python-genai/
- Voqalize client libraries: https://docs.voqalize.com/build/client/

Never place `VOQALIZE_AGENT_SECRET` or `GEMINI_API_KEY` in frontend code or `VITE_*` variables.
