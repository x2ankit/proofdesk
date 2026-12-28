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

    # Optional Voqalize integration settings (server-side only for secrets)
    voqalize_agent_id: str = ""
    voqalize_agent_secret: str = ""
    voqalize_cortex_url: str = ""
    voqalize_connect_url: str = ""
    voqalize_brain_mode: str = "cortex"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def voqalize_missing_session_vars(self) -> list[str]:
        missing: list[str] = []
        if not self.voqalize_agent_id:
            missing.append("VOQALIZE_AGENT_ID")
        if not self.voqalize_agent_secret:
            missing.append("VOQALIZE_AGENT_SECRET")
        if not self.voqalize_connect_url:
            missing.append("VOQALIZE_CONNECT_URL")
        return missing

    @property
    def voqalize_missing_brain_vars(self) -> list[str]:
        missing: list[str] = []
        if not self.voqalize_agent_secret:
            missing.append("VOQALIZE_AGENT_SECRET")
        if self.voqalize_brain_mode == "cortex" and not self.voqalize_cortex_url:
            missing.append("VOQALIZE_CORTEX_URL")
        return missing

    @property
    def voqalize_configured(self) -> bool:
        return len(self.voqalize_missing_session_vars) == 0


settings = Settings()

