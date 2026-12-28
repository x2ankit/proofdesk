# ProofDesk

**An agentic workspace for investigating corporate financial records.**

ProofDesk turns structured company filings into a traceable investigation workspace. Its goal is to let an analyst move from a question to the relevant finding, calculation and source filing through a conversational, on-screen workflow.

The project combines a deterministic financial analysis pipeline with a hosted Voqalize agent for public product guidance. The hosted agent is separate from the private report analysis API.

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
- Provides a report-grounded deterministic analysis workspace.
- Uses a hosted Voqalize agent for public product guidance; it does not receive private uploaded reports.

The analytical pipeline is deterministic. The conversational layer must not invent financial values, source records or explanations that are not supported by the loaded analysis.

## Hosted agent boundary

Voqalize Hosted runs the conversational agent on Voqalize infrastructure. It can explain publicly accessible ProofDesk pages and guide visitors through the interface. It cannot read a user's uploaded financial report, call the ProofDesk API, access private records, or call MCP tools. Report-specific findings remain in the deterministic ProofDesk analysis workspace.

No Voqalize secret key or external LLM API key is required in the ProofDesk backend for the hosted agent. The hosted agent's browser installation uses the publishable site snippet supplied by Voqalize after the hosted agent is created. A publishable key is not a secret and must be restricted to the intended website origins.

## Technology

- **Frontend:** React 19, TypeScript, Vite
- **Backend:** Python 3.12, FastAPI, Pydantic
- **Financial calculations:** Python `Decimal`
- **Hosted assistant:** Voqalize Hosted (public website guidance)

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

Copy `backend/.env.example` to `backend/.env`. The backend requires only application configuration and the allowed frontend origin. It does not require Gemini or Voqalize secret keys.

### Frontend

Copy `frontend/.env.example` to `frontend/.env.local`. Set `VITE_API_BASE_URL` to the deployed FastAPI base URL. This is an endpoint URL, not an API key.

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
- Hosted Voqalize agent installation is pending creation of the Hosted agent and its site snippet.
- Automated tests and browser checks have not been run as part of this deployment preparation. Manual verification remains outstanding.

## Data and limitations

The bundled example filing data is synthetic. Do not treat it as real company information.

Analysis is limited to the supported filing forms and the rules implemented in the project. A filing date is not necessarily a transaction date. Missing financial years are not interpreted as zero. An unusual movement is an investigation signal, not proof of misconduct or a causal explanation.

## License

See the repository's license file when available.
