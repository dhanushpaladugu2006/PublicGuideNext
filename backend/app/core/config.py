"""
Centralized Configuration for PublicGuide Next.

All application configuration is managed through Pydantic BaseSettings.
Secrets and environment variables are strictly loaded on the backend and
are never leaked or served to the frontend.
"""

from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Project identity
    PROJECT_NAME: str = "PublicGuide Next"
    PROJECT_VERSION: str = "1.0.0"
    TAGLINE: str = "Know Your Rights. Discover Your Benefits."
    PUBLICGUIDE_ENV: str = "development"

    # Primary LLM Configuration (Google Gemini)
    PUBLICGUIDE_GEMINI_API_KEY: str = ""
    PUBLICGUIDE_GEMINI_MODEL: str = "gemini-3.8-flash"
    GEMINI_TIMEOUT_SECONDS: float = 25.0
    CIRCUIT_BREAKER_COOLDOWN_SECONDS: int = 60
    CIRCUIT_BREAKER_FAILURE_THRESHOLD: int = 3

    # Secondary Backup LLM Configuration (Groq / OpenRouter / OpenAI-compatible)
    PUBLICGUIDE_BACKUP_LLM_API_KEY: str = ""
    PUBLICGUIDE_BACKUP_LLM_PROVIDER: str = "Groq (Llama 3.3)"
    PUBLICGUIDE_BACKUP_LLM_MODEL: str = "llama-3.3-70b-versatile"
    PUBLICGUIDE_BACKUP_LLM_BASE_URL: str = "https://api.groq.com/openai/v1"
    BACKUP_LLM_TIMEOUT_SECONDS: float = 20.0

    # Storage and Retrieval
    PUBLICGUIDE_DATA_DIR: str = "app/data"
    RELEVANCE_THRESHOLD: float = 0.15
    MAX_RETRIEVAL_PASSAGES: int = 4
    PUBLICGUIDE_OFFLINE_MODE: bool = False

    # Security & Uploads
    MAX_UPLOAD_SIZE_MB: int = 10
    ALLOWED_EXTENSIONS: list[str] = [".pdf", ".docx"]

    # Server settings
    BACKEND_PORT: int = 8000
    FRONTEND_URL: str = "http://localhost:5173"
    ALLOWED_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    @property
    def data_path(self) -> Path:
        """Resolve the data directory relative to the backend root or absolute."""
        p = Path(self.PUBLICGUIDE_DATA_DIR)
        if not p.is_absolute():
            # If relative to backend root:
            backend_root = Path(__file__).resolve().parent.parent.parent
            resolved = backend_root / p
            if resolved.exists():
                return resolved
            # Fallback to app/data inside app
            app_data = Path(__file__).resolve().parent.parent / "data"
            return app_data
        return p


@lru_cache()
def get_settings() -> Settings:
    """Return a cached instance of application settings."""
    return Settings()
