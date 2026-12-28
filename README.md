# ProofDesk

**An agentic workspace for investigating corporate financial records.**

ProofDesk turns structured company filings into a traceable investigation workspace. Its goal is to let an analyst move from a question to the relevant finding, calculation and source filing through a conversational, on-screen workflow.

The project combines a deterministic financial analysis pipeline with an agent interaction layer designed for Voqalize. The Voqalize live voice connection is scaffolded but remains inactive until credentials and the final provider configuration are supplied.

## The investigation workflow

An analyst can ask questions such as:

- “Show me the most concerning financial finding.”
- “Why was this finding flagged?”
- “Open the original filing behind this claim.”
- “Show unusual financial movements.”
- “Explain the company's financial timeline.”
- “Find records with unresolved data issues.”

ProofDesk is designed to do more than return a chat response: the interaction layer can guide the user to relevant investigation, timeline and evidence views. Current local commands operate on the analysis report already loaded in the application.

## What it does

- Ingests company filing data in JSON format.
- Validates and normalizes supported filing records.
- Reconciles duplicate records and filing revisions.
- Calculates financial metrics using Python `Decimal`.
- Identifies missing financial years and unusual financial patterns.
- Builds a chronological corporate event timeline.
- Prioritises investigation candidates using the documented four-dimension Pareto method.
- Maintains links between findings, calculations and source filing records.
- Provides a conversational investigation interface and a Voqalize integration scaffold.

The analytical pipeline is deterministic. The conversational layer must not invent financial values, source records or explanations that are not supported by the loaded analysis.

## Agent architecture

```text
User request
    |
    v
ProofDesk conversational interface
    |
    +---- Local report-grounded commands
    |
    +---- Voqalize integration (credentials pending)
                |
                v
       Application navigation and actions
                |
                v
       Investigation / Timeline / Evidence UI

Company filing JSON
    |
    v
FastAPI analysis API
    |
    v
Validation -> Normalization -> Reconciliation
    |
    v
Financial analysis -> Findings -> Evidence registry
    |
    v
Analysis report
```

The Voqalize integration is isolated from the core analysis pipeline. The backend exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/voice/status` | Reports non-secret integration readiness |
| POST | `/api/voice/session` | Requests a provider session using server-side credentials |

The live Voqalize session endpoint remains unavailable until the required backend environment variables are configured. The UI must not represent the provider connection as active before that happens.

## Technology

- **Frontend:** React 19, TypeScript, Vite
- **Backend:** Python 3.12, FastAPI, Pydantic
- **Financial calculations:** Python `Decimal`
- **Voice agent integration:** Voqalize integration scaffold and Stage specification

## Run locally

### Backend

```bash
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Configuration

### Backend

Copy `backend/.env.example` to `backend/.env` for local configuration.

| Variable | Purpose |
|---|---|
| `APP_NAME` | Application name |
| `CORS_ORIGINS` | Comma-separated frontend origins |
| `VOQALIZE_AGENT_ID` | Voqalize agent identifier |
| `VOQALIZE_AGENT_SECRET` | Server-side Voqalize secret; never expose to the browser |
| `VOQALIZE_CORTEX_URL` | Voqalize Cortex endpoint, if using Cortex mode |
| `VOQALIZE_CONNECT_URL` | Voqalize session connection endpoint |
| `VOQALIZE_BRAIN_MODE` | Voice brain mode |

### Frontend

Copy `frontend/.env.example` to `frontend/.env.local`.

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Deployed FastAPI base URL |
| `VITE_VOQALIZE_PUBLISHABLE_KEY` | Optional browser-safe publishable key, if required by the final client integration |
| `VITE_VOQALIZE_AGENT_ID` | Public agent identifier, if required by the final client integration |

Never put a Voqalize secret key (`sk_...`) in a `VITE_*` variable or frontend source file.

## Deployment

- **Backend:** Render Blueprint configuration is in [`render.yaml`](render.yaml).
- **Frontend:** Vercel configuration is in [`frontend/vercel.json`](frontend/vercel.json). Set the Vercel project root directory to `frontend` and configure `VITE_API_BASE_URL` with the deployed backend URL.
- Set backend `CORS_ORIGINS` to the exact deployed frontend origin.

**Frontend:** https://proofdesk-x2ankits-projects.vercel.app  
**Backend:** https://proofdesk-api-x6x0.onrender.com  
**API health endpoint:** https://proofdesk-api-x6x0.onrender.com/api/health

## Project status

- Core filing analysis and investigation UI are present in this repository.
- Local report-grounded conversational commands are implemented.
- Voqalize integration is prepared but live voice is **not yet configured**.
- Automated tests and browser checks have not been run as part of this deployment preparation. Manual verification remains outstanding.

## Data and limitations

The bundled example filing data is synthetic. Do not treat it as real company information.

Analysis is limited to the supported filing forms and the rules implemented in the project. A filing date is not necessarily a transaction date. Missing financial years are not interpreted as zero. An unusual movement is an investigation signal, not proof of misconduct or a causal explanation.

## License

See the repository's license file when available.
