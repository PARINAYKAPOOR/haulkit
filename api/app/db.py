from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


def engine_url(url: str) -> str:
    """Hosts hand out postgres:// or postgresql:// URLs; we use the psycopg 3 driver."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DB_URL = engine_url(settings.database_url)
IS_SQLITE = DB_URL.startswith("sqlite")

if IS_SQLITE:
    engine = create_engine(DB_URL, connect_args={"check_same_thread": False}, pool_pre_ping=True)
else:
    # All timestamps are stored as UTC (the app and the web client assume it), whatever the server's zone.
    engine = create_engine(DB_URL, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=1800,
                           connect_args={"options": "-c timezone=UTC"})
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
