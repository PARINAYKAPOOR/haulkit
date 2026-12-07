"""Job queue. Redis + RQ when REDIS_URL is set (prod); a local thread pool otherwise (dev)."""

from concurrent.futures import ThreadPoolExecutor

from .config import settings

_pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="haulkit-job")
_queue = None

if settings.redis_url:
    from redis import Redis
    from rq import Queue

    _queue = Queue("haulkit", connection=Redis.from_url(settings.redis_url))


def enqueue_message(message_id: str) -> None:
    if _queue is not None:
        _queue.enqueue("app.agents.router.process_message", message_id, job_timeout=180)
    else:
        from .agents.router import process_message

        _pool.submit(process_message, message_id)
