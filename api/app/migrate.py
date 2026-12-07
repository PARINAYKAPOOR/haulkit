"""Bring the database schema up to date.

    python -m app.migrate        # what the deploy runs before starting the new version

Databases made before migrations existed (local dev DBs built with create_all) are stamped
at the first revision, then upgraded like any other.
"""

import logging

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .config import BASE_DIR
from .db import engine

log = logging.getLogger("haulkit.migrate")
FIRST_REVISION = "0001"


def _config() -> Config:
    cfg = Config(str(BASE_DIR / "alembic.ini"))
    cfg.attributes["skip_logging"] = True
    return cfg


def upgrade() -> None:
    cfg = _config()
    tables = set(inspect(engine).get_table_names())
    if "alembic_version" not in tables and "companies" in tables:
        log.info("existing database without migration history: stamping %s", FIRST_REVISION)
        command.stamp(cfg, FIRST_REVISION)
    command.upgrade(cfg, "head")
    log.info("database schema is up to date")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
    upgrade()
