# ProofDesk

**Investigate financial records through conversation.**

![Python](docs/badges/python.svg)
![FastAPI](docs/badges/fastapi.svg)
![React](docs/badges/react.svg)
![TypeScript](docs/badges/typescript.svg)
![Methodology](docs/badges/methodology.svg)

ProofDesk is a conversational corporate filing investigation workspace built as a separate Developers Assemble Hackathon project on top of the deterministic FileSure analytical pipeline.

The underlying calculations, unit normalization, duplicate reconciliation, revision selection, Pareto prioritisation, and evidence registry remain **100% deterministic** (Python `Decimal`, zero floating-point drift, zero fabricated values). ProofDesk adds a polished light-first workspace, a macOS Dock-inspired floating voice control, optional muted-by-default Web Audio cues, and an isolated **Voqalize** integration layer prepared for credentials.

> **Important:** This repository is a separate ProofDesk copy. The original FileSure repository (`x2ankit/filing-insights`) was left completely untouched.

---

## Key Capabilities

1. **Deterministic Filing Engine (Preserved)**
   - Field-level partial validation (`accepted`, `partially_usable`, `excluded_from_specific_analysis`, `untraceable`).
   - Strict `Decimal` unit normalization (`rupees`, `lakhs`, `crores` → INR Lakhs) and explicit calendar-date parsing (`YYYY-MM-DD`, `DD/MM/YYYY`).
   - Duplicate representation reconciliation (`DUP 001–004`) and revision selection (`VER 001–004`).
   - Missing financial-year disclosure (never treated as zero or interpolated).
   - 4-dimension Pareto prioritisation without arbitrary weighted scores.
   - 3-layer separation (`RawRecord`, `NormalizedRecord`, `SelectedFinancialRecord`) and verified `evidence_registry`.

2. **Conversational Investigation Workspace**
   - Floating macOS Dock-inspired **ProofDesk Voice** control with smooth spring expansion, idle / listening / processing / speaking / setup-pending states, animated activity indicator, keyboard accessibility (`Escape` to minimize), and `prefers-reduced-motion` support.
   - Optional restrained Web Audio API interaction sounds (soft activation, confirmation, completion) — **muted by default**.
   - Local deterministic command execution grounded strictly in the loaded `AnalysisReport`:
     - *"Show me the most concerning financial finding."*
     - *"Why was this finding flagged?"*
     - *"Open its original filing evidence."*
     - *"Show me unusual financial movements."*
     - *"Explain the company's financial timeline."*
     - *"Find records that have unresolved data issues."*

3. **Voqalize Integration (Prepared — Credentials Pending)**
   - Isolated backend endpoints in `backend/app/voice_routes.py`:
     - `GET /api/voice/status` — non-secret integration readiness check.
     - `POST /api/voice/session` — server-side `sessions.connect` proxy (returns `503 pending_configuration` until credentials are configured; never exposes `sk_` keys or fakes live voice).
   - Isolated self-hosted brain scaffold in `backend/voice/brain.py` using `voqalize-agent-sdk==0.18.0` and official Cortex mode (`serve(...)`).
   - Official Stage v1 specification in `backend/voice/scene.json` (`proofdesk.navigate`, `proofdesk.show_finding`, `proofdesk.open_evidence`, `proofdesk.open_claim`, `proofdesk.filter_investigations`).
   - Isolated frontend adapter in `frontend/src/voice/voqalizeClient.ts` ready for `@voqalize/client-transport@0.4.1` and `@pipecat-ai/client-js`.
   - Detailed setup steps: [`backend/voice/README.md`](backend/voice/README.md).

---

## Architecture

- **Backend:** Python 3.12, FastAPI, Pydantic v2, `Decimal`, `httpx` (for optional server-side `sessions.connect` proxy).
- **Frontend:** React 19, TypeScript 5.7, Vite 6, `lucide-react`, custom CSS tokens (light theme primary, dark theme supported).
- **Voice Integration (Isolated):** Voqalize self-hosted `Brain` + Stage v1 spec + `@voqalize/client-transport` adapter.

See `specs/Architecture_v1.0.md`, `specs/Methodology_v1.1.md`, and `specs/PRD_v1.1.md` for the preserved analytical methodology.

---

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service status, methodology version, and operational limits |
| `GET` | `/api/sample` | Runs deterministic pipeline on bundled `specs/filings.json` |
| `POST` | `/api/analyze` | Analyzes raw JSON payload in request body |
| `POST` | `/api/analyze-file` | Analyzes uploaded `.json` file (`multipart/form-data`, field `file`) |
| `GET` | `/api/voice/status` | Non-secret Voqalize readiness status |
| `POST` | `/api/voice/session` | Server-side Voqalize `sessions.connect` route (`503` while credentials are pending) |

---

## Environment Variables

### Backend (`backend/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `APP_NAME` | No | Defaults to `ProofDesk` |
| `CORS_ORIGINS` | Yes (prod) | Comma-separated allowed frontend origins (e.g. Vercel URL) |
| `VOQALIZE_AGENT_ID` | For live voice | Voqalize agent record ID |
| `VOQALIZE_AGENT_SECRET` | For live voice | Secret key (`sk_...`) — **server-side only** |
| `VOQALIZE_CORTEX_URL` | For Cortex brain | Exact `cortex_url` from Voqalize Console / MCP `create_agent_credentials` |
| `VOQALIZE_CONNECT_URL` | For live voice | Official `sessions.connect` HTTP endpoint URL from Voqalize docs/Console |
| `VOQALIZE_BRAIN_MODE` | No | `cortex` (default) or `inbound` |

### Frontend (`frontend/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes (prod) | Deployed FastAPI backend base URL (no trailing slash) |
| `VITE_VOQALIZE_PUBLISHABLE_KEY` | Optional | Origin-locked publishable key (`pk_...`) only — **never put `sk_` here** |
| `VITE_VOQALIZE_AGENT_ID` | Optional | Public agent identifier |

---

## Local Development

### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

### Optional Voqalize Voice Brain (After Adding Credentials)
```bash
pip install -r backend/voice/requirements-voice.txt
export VOQALIZE_AGENT_SECRET=sk_...
export VOQALIZE_CORTEX_URL=...
python backend/voice/brain.py
```

---

## Deployment Configuration

- **Backend (Render / Docker):** Configured via [`render.yaml`](render.yaml) (service `proofdesk-api`) and [`backend/Dockerfile`](backend/Dockerfile). Set `CORS_ORIGINS` to your deployed frontend origin. Voqalize env vars are listed as `sync: false` so you can add them later without code changes.
- **Frontend (Vercel):** Configured via [`frontend/vercel.json`](frontend/vercel.json) with SPA rewrites. Set `VITE_API_BASE_URL` to your deployed backend URL.
- **Security:** Never expose `VOQALIZE_AGENT_SECRET` (`sk_...`) in frontend code, git commits, or deployment logs. Uploaded filing payloads remain processed in memory and are not logged or persisted.

---

## Verification & Testing Notice

Per hackathon build constraints, automated tests (`pytest`), browser automation, and performance benchmarks were **not** executed in this ProofDesk copy. Manual testing should be performed after deployment or local startup.

---

## Limitations

- Live Voqalize voice/WebRTC conversation is **pending credentials** and will display a clear setup-pending state until configured.
- Local deterministic prompt actions inspect only the currently loaded `AnalysisReport` and do not call an external LLM.
- Preserved analytical limitations from Methodology v1.1 apply (e.g., filing dates do not prove transaction dates; missing FYs are never interpolated; facility IDs are absent for loan matching).
