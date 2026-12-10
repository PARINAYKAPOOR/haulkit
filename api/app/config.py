from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_JWT = "dev-secret-change-me"


class Settings(BaseSettings):
    # hide_input_in_errors: a config error must never print secrets into the logs
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore", hide_input_in_errors=True)

    env: str = "dev"  # dev / prod
    # Postgres in production (Supabase / RDS ca-central-1); SQLite for local dev.
    database_url: str = f"sqlite:///{BASE_DIR / 'haulkit.db'}"
    # Run Alembic migrations when the API starts. In prod, migrations run once per deploy instead.
    auto_migrate: bool | None = None
    # Leave empty to run jobs in-process (no Redis needed locally).
    redis_url: str = ""
    # Daily reminder cron. Turn off on all but one instance if you run several.
    run_scheduler: bool = True

    # File storage: "local" (dev) or "s3" (any S3-compatible bucket; must be private).
    storage_backend: str = "local"
    upload_dir: Path = BASE_DIR / "uploads"
    s3_bucket: str = ""
    s3_region: str = "ca-central-1"
    s3_endpoint_url: str = ""  # leave empty for AWS; set for Supabase Storage / R2
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    max_upload_mb: int = 15

    jwt_secret: str = DEFAULT_JWT
    jwt_ttl_days: int = 30
    # In dev, OTP codes are printed to the console and "000000" always works. Always off in prod.
    dev_otp_bypass: bool = True
    # Login code limits
    otp_max_per_hour: int = 5
    otp_max_attempts: int = 5

    anthropic_model: str = "claude-opus-5-5"
    # true = canned AI answers (no API calls, no cost). Set false once Anthropic credentials are set up.
    mock_ai: bool = False
    anthropic_api_key: str = ""  # read here only to check prod config; the SDK reads ANTHROPIC_API_KEY itself
    openai_api_key: str = ""  # Whisper transcription

    # Email login codes and reminders. Gmail: smtp.gmail.com, port 587, the Gmail address, and an
    # app password (Google account > Security > App passwords), never the normal password.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = ""  # defaults to smtp_user
    email_from_name: str = "Haulkit"

    # SMS login codes and reminders (optional while email is on)
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # Where the web app lives. Comma-separate several (e.g. "https://haulkit.ca,https://www.haulkit.ca").
    web_origin: str = "http://localhost:3000"

    sentry_dsn: str = ""  # optional error tracking
    log_level: str = "INFO"

    # Review rules from the plan
    auto_confirm_min_confidence: float = 0.85
    review_amount_threshold: float = 1000.0

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"

    @property
    def origins(self) -> list[str]:
        out = [o.strip().rstrip("/") for o in self.web_origin.split(",") if o.strip()]
        if not self.is_prod:
            out.append("http://127.0.0.1:3000")
        return out

    @model_validator(mode="after")
    def _prod_rules(self):
        if self.env not in ("dev", "prod"):
            raise ValueError("ENV must be dev or prod")
        if self.auto_migrate is None:
            self.auto_migrate = not self.is_prod
        if not self.is_prod:
            return self
        # Production must never start with development shortcuts.
        self.dev_otp_bypass = False
        problems = []
        if self.jwt_secret == DEFAULT_JWT or len(self.jwt_secret) < 32:
            problems.append("JWT_SECRET must be a random string of 32+ characters")
        if self.database_url.startswith("sqlite"):
            problems.append("DATABASE_URL must point to Postgres")
        if self.storage_backend != "s3" or not self.s3_bucket:
            problems.append("STORAGE_BACKEND=s3 and S3_BUCKET are required")
        if self.mock_ai:
            problems.append("MOCK_AI must be false")
        if not self.anthropic_api_key:
            problems.append("ANTHROPIC_API_KEY is required (receipt reading)")
        has_sms = bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from_number)
        has_email = bool(self.smtp_host and self.smtp_user and self.smtp_password)
        if not (has_sms or has_email):
            problems.append("Login codes need email (SMTP_HOST, SMTP_USER, SMTP_PASSWORD) or SMS (TWILIO_*)")
        if any(o.startswith("http://") for o in self.origins):
            problems.append("WEB_ORIGIN must use https")
        if problems:
            raise ValueError("Production config is incomplete:\n- " + "\n- ".join(problems))
        return self


settings = Settings()
if settings.storage_backend == "local":
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
