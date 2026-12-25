from __future__ import annotations

import hashlib
import json
import logging
import time
from typing import Any, Dict, Optional, Tuple
from urllib.parse import quote

import httpx

from app.core.config import get_env

CACHE_PREFIX = "astras:cache:v1:"
MAX_MEMORY_ENTRIES = 200
_memory_store: Dict[str, Tuple[str, float]] = {}
_logger = logging.getLogger(__name__)
_last_redis_warning = float("-inf")


def _warn_redis_fallback() -> None:
    global _last_redis_warning
    now = time.monotonic()
    if now - _last_redis_warning >= 60:
        _last_redis_warning = now
        _logger.warning("FastAPI cache is using in-memory fallback because Redis failed.")


def _get_redis_config() -> Optional[Tuple[str, str]]:
    url = get_env("UPSTASH_REDIS_REST_URL").rstrip("/")
    token = get_env("UPSTASH_REDIS_REST_TOKEN")
    if not url or not token or "your_" in url:
        return None
    return url, token


def _prune_memory(now: float) -> None:
    expired = [k for k, (_, exp) in _memory_store.items() if now >= exp]
    for k in expired:
        _memory_store.pop(k, None)
    while len(_memory_store) >= MAX_MEMORY_ENTRIES:
        oldest = next(iter(_memory_store), None)
        if oldest is None:
            break
        _memory_store.pop(oldest, None)


def hash_cache_key(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def _get_env_prefix() -> str:
    custom = get_env("REDIS_KEY_PREFIX")
    if custom:
        return custom if custom.endswith(":") else f"{custom}:"
    return "staging:" if get_env("VERCEL_ENV") == "preview" else ""


def build_cache_key(namespace: str, identifier: str) -> str:
    return f"{_get_env_prefix()}{CACHE_PREFIX}{namespace}:{identifier}"


async def cache_get_json(key: str) -> Optional[Any]:
    redis_cfg = _get_redis_config()
    if redis_cfg:
        url, token = redis_cfg
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                res = await client.get(
                    f"{url}/get/{quote(key, safe='')}",
                    headers={"Authorization": f"Bearer {token}"},
                )
                if res.status_code == 200:
                    payload = res.json()
                    if (
                        isinstance(payload, dict)
                        and not payload.get("error")
                        and "result" in payload
                    ):
                        raw = payload["result"]
                        if isinstance(raw, str):
                            return json.loads(raw)
                        if raw is None:
                            return None
        except (httpx.HTTPError, ValueError, TypeError):
            pass
        _warn_redis_fallback()

    entry = _memory_store.get(key)
    if not entry:
        return None
    raw, expires_at = entry
    if time.monotonic() >= expires_at:
        _memory_store.pop(key, None)
        return None
    try:
        return json.loads(raw)
    except ValueError:
        _memory_store.pop(key, None)
        return None


async def cache_set_json(key: str, value: Any, ttl_seconds: int) -> None:
    if ttl_seconds <= 0:
        return
    try:
        serialized = json.dumps(value)
    except (TypeError, ValueError):
        return

    redis_cfg = _get_redis_config()
    if redis_cfg:
        url, token = redis_cfg
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                res = await client.post(
                    f"{url}/pipeline",
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                    },
                    json=[["SET", key, serialized, "EX", int(ttl_seconds)]],
                )
                if res.status_code == 200:
                    data = res.json()
                    if (
                        isinstance(data, list)
                        and len(data) == 1
                        and isinstance(data[0], dict)
                        and not data[0].get("error")
                        and data[0].get("result") == "OK"
                    ):
                        return
        except (httpx.HTTPError, ValueError, TypeError):
            pass
        _warn_redis_fallback()

    now = time.monotonic()
    _prune_memory(now)
    _memory_store[key] = (serialized, now + float(ttl_seconds))


def reset_memory_cache() -> None:
    """Helper used by automated tests."""
    global _last_redis_warning
    _memory_store.clear()
    _last_redis_warning = float("-inf")
