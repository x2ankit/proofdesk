"""FastAPI application entrypoint."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .models import AnalysisReport
from .parser import IngestionError
from .pipeline import run_analysis_pipeline
from .voice_routes import router as voice_router

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "ProofDesk: Investigate financial records through conversation. "
        "Deterministic corporate filing analysis, normalization, and evidence-backed storytelling."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(voice_router)


@app.exception_handler(IngestionError)
async def ingestion_error_handler(_request: Request, exc: IngestionError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )


@app.get("/api/health")
def health_check() -> dict[str, str | int]:
    """Return service health and configured operational limits."""
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "methodology_version": settings.methodology_version,
        "max_file_size_bytes": settings.max_file_size_bytes,
        "max_records": settings.max_records,
    }


@app.post("/api/analyze", response_model=AnalysisReport)
async def analyze_raw_json(request: Request) -> AnalysisReport:
    """Analyze a raw JSON payload posted in the request body."""
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > settings.max_file_size_bytes:
                raise IngestionError(
                    code="FILE_TOO_LARGE",
                    message=(
                        f"Request payload exceeds the maximum allowed limit "
                        f"of {settings.max_file_size_bytes} bytes (10 MB)."
                    ),
                    status_code=413,
                )
        except ValueError:
            pass

    raw_bytes = await request.body()
    return run_analysis_pipeline(raw_bytes)


@app.post("/api/analyze-file", response_model=AnalysisReport)
async def analyze_uploaded_file(file: UploadFile = File(...)) -> AnalysisReport:
    """Analyze an uploaded JSON file."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 1024 * 1024
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > settings.max_file_size_bytes:
            raise IngestionError(
                code="FILE_TOO_LARGE",
                message=(
                    f"Uploaded file exceeds the maximum allowed limit "
                    f"of {settings.max_file_size_bytes} bytes (10 MB)."
                ),
                status_code=413,
            )
        chunks.append(chunk)
    return run_analysis_pipeline(b"".join(chunks))


@app.get("/api/sample", response_model=AnalysisReport)
def analyze_sample_dataset() -> AnalysisReport:
    """Analyze the bundled sample filings.json dataset."""
    sample_path = Path(settings.sample_dataset_path)
    if not sample_path.exists():
        raise IngestionError(
            code="SAMPLE_NOT_FOUND",
            message="Bundled sample dataset was not found on the server.",
            status_code=404,
        )
    return run_analysis_pipeline(sample_path.read_bytes())
