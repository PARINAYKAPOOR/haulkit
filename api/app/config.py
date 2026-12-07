from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    env: str = "dev"
    # Postgres in production (Supabase / RDS ca-central-1); SQLite for local dev.
    database_url: str = f"sqlite:///{BASE_DIR / 'haulkit.db'}"
    # Leave empty to run jobs in-process (no Redis needed locally).
    redis_url: str = ""
    upload_dir: Path = BASE_DIR / "uploads"
    max_upload_mb: int = 15

    jwt_secret: str = "dev-secret-change-me"
    jwt_ttl_days: int = 30
    # In dev, OTP codes are printed to the console and "000000" always works.
    dev_otp_bypass: bool = True

    anthropic_model: str = "claude-opus-5-5"
    # true = canned AI answers (no API calls, no cost). Set false once Anthropic credentials are set up.
    mock_ai: bool = False
    openai_api_key: str = ""  # Whisper transcription

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    web_origin: str = "http://localhost:3000"

    # Review rules from the plan
    auto_confirm_min_confidence: float = 0.85
    review_amount_threshold: float = 1000.0


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
