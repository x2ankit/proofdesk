"""Application configuration and operational limits."""

from pathlib import Path
from pydantic_settings import BaseSettings


def _default_sample_path() -> str:
    """Resolve specs/filings.json across local repo, Render rootDir, and Docker /app layouts."""
    here = Path(__file__).resolve()
    for parent_idx in (1, 2):
        if len(here.parents) > parent_idx:
            candidate = here.parents[parent_idx] / "specs" / "filings.json"
            if candidate.exists():
                return str(candidate)
    return str(here.parents[2] / "specs" / "filings.json")


class Settings(BaseSettings):
    """Runtime settings for the ProofDesk backend."""

    app_name: str = "ProofDesk"
    app_tagline: str = "Investigate financial records through conversation."
    app_version: str = "1.0.0"
    methodology_version: str = "v1.1"
    max_file_size_bytes: int = 10 * 1024 * 1024  # 10 MB benchmark limit
    max_records: int = 50_000  # 50,000 records benchmark limit
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    sample_dataset_path: str = _default_sample_path()


    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()

