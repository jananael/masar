from datetime import timedelta
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

SESSION_LIFETIME = timedelta(days=7)
RESET_LIFETIME = timedelta(minutes=30)
UPCOMING_DAYS = 14


class Settings(BaseSettings):
    """Values that differ per environment. The app refuses to start if one is missing."""

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    database_url: str
    secret_key: str = Field(min_length=32)
    # Secure by default: only a local .env should turn this off.
    cookie_secure: bool = True
    # Optional. Adds Google for Jobs results to the job search, through JSearch.
    jsearch_api_key: str = ""
    # Where the site is served. Password reset links point here.
    app_url: str = "http://localhost:5173"
    # Both are needed to send email. The sender must be verified in Brevo.
    brevo_api_key: str = ""
    email_from: str = ""

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, url: str) -> str:
        """Hosts give a plain postgresql:// address; SQLAlchemy needs the driver's name too."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url


settings = Settings()
