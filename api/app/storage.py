"""Private file storage for receipts, voice notes and documents.

Local disk in dev. In production, any S3-compatible bucket (AWS S3 ca-central-1, Supabase Storage,
Cloudflare R2), so files survive deploys and restarts. The bucket must be private: files are only
reachable through short-lived signed links handed out by the API.
"""

import logging
from functools import lru_cache
from pathlib import Path

from .config import settings

log = logging.getLogger("haulkit.storage")


class StorageError(RuntimeError):
    pass


def _local_path(key: str) -> Path:
    root = settings.upload_dir.resolve()
    path = (root / key).resolve()
    if root not in path.parents:
        raise StorageError("Bad file path")
    return path


@lru_cache
def _s3():
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        region_name=settings.s3_region or None,
        endpoint_url=settings.s3_endpoint_url or None,
        aws_access_key_id=settings.s3_access_key_id or None,
        aws_secret_access_key=settings.s3_secret_access_key or None,
        # Path-style addresses: Supabase Storage needs them for signed links; AWS accepts them too.
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}, retries={"max_attempts": 3, "mode": "standard"}),
    )


def put(key: str, data: bytes, mime: str) -> None:
    if settings.storage_backend == "s3":
        _s3_put(key, data, mime)
        return
    path = _local_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _s3_put(key: str, data: bytes, mime: str) -> None:
    extra = {"ContentType": mime}
    if not settings.s3_endpoint_url:  # plain AWS: encrypt at rest (other providers encrypt by default)
        extra["ServerSideEncryption"] = "AES256"
    _s3().put_object(Bucket=settings.s3_bucket, Key=key, Body=data, **extra)


def get(key: str) -> bytes:
    if settings.storage_backend == "s3":
        try:
            return _s3().get_object(Bucket=settings.s3_bucket, Key=key)["Body"].read()
        except Exception as e:  # noqa: BLE001
            raise StorageError(f"Could not read {key}") from e
    path = _local_path(key)
    if not path.exists():
        raise StorageError(f"Missing {key}")
    return path.read_bytes()


def local_file(key: str) -> Path | None:
    """Path on disk when using local storage (dev), else None."""
    if settings.storage_backend == "s3":
        return None
    path = _local_path(key)
    return path if path.exists() else None


def presigned_url(key: str, seconds: int = 300) -> str:
    return _s3().generate_presigned_url(
        "get_object", Params={"Bucket": settings.s3_bucket, "Key": key}, ExpiresIn=seconds
    )


def check() -> None:
    """Raise if storage is unreachable (used by the health check)."""
    if settings.storage_backend == "s3":
        _s3().head_bucket(Bucket=settings.s3_bucket)
    elif not settings.upload_dir.exists():
        raise StorageError("Upload folder missing")
