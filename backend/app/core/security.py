from __future__ import annotations

import asyncio
import hmac
import logging
import math
import time
from collections import OrderedDict
from contextvars import ContextVar
from typing import Optional

import httpx
from fastapi import Header, HTTPException

from app.core.config import get_env, get_redis_key_prefix, is_dev_env

MAX_COOLDOWNS = 2000
_PRUNE_THRESHOLD = 500
_REDIS_TIMEOUT = 2.5

_COOLDOWN_LUA_SCRIPT = (
    "local c = redis.call('GET', KEYS[1]) "
    "if c then "
    "  local t = redis.call('TTL', KEYS[1]) "
    "  if t < 1 then "
    "    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) "
    "    t = tonumber(ARGV[1]) "
    "  end "
    "  return {tonumber(c) + 1, t} "
    "end "
    "redis.call('SET', KEYS[1], '1', 'EX', tonumber(ARGV[1])) "
    "return {1, tonumber(ARGV[1])}"
)

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

_cooldowns: OrderedDict[str, float] = OrderedDict()
_logger = logging.getLogger(__name__)
_last_redis_warning = float("-inf")

_shared_client: Optional[httpx.AsyncClient] = None
_shared_client_loop: Optional[asyncio.AbstractEventLoop] = None


class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


def get_http_client() -> httpx.AsyncClient:
    """Return a shared pooled AsyncClient bound to the current running event loop."""
    global _shared_client, _shared_client_loop
    try:
        loop: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
    except RuntimeError:
        loop = None

    if (
        _shared_client is None
        or _shared_client.is_closed
        or _shared_client_loop is not loop
    ):
        _shared_client = httpx.AsyncClient(
            timeout=httpx.Timeout(18.0, connect=5.0),
            limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
        )
        _shared_client_loop = loop
    return _shared_client


async def close_http_client() -> None:
    """Close the shared AsyncClient cleanly on app shutdown."""
    global _shared_client, _shared_client_loop
    client = _shared_client
    _shared_client = None
    _shared_client_loop = None
    if client is not None and not client.is_closed:
        await client.aclose()


def _reset_shared_client_sync() -> None:
    global _shared_client, _shared_client_loop
    _shared_client = None
    _shared_client_loop = None


def _warn_redis_fallback() -> None:
    global _last_redis_warning
    now = time.monotonic()
    if now - _last_redis_warning >= 60:
        _last_redis_warning = now
        _logger.warning("FastAPI cooldown is using per-instance counters because Redis failed.")


def verify_internal_secret(
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> None:
    expected = get_env("FASTAPI_SHARED_SECRET")
    if not expected:
        if is_dev_env():
            return
        raise HTTPException(
            status_code=503,
            detail="Internal authentication secret is not configured.",
        )
    if not x_internal_secret or not hmac.compare_digest(
        x_internal_secret.encode(), expected.encode()
    ):
        raise HTTPException(status_code=401, detail="Unauthorized internal request.")


def _prune_cooldowns(now: float) -> None:
    if len(_cooldowns) < _PRUNE_THRESHOLD:
        return
    expired = [key for key, next_allowed in _cooldowns.items() if now >= next_allowed]
    for key in expired:
        _cooldowns.pop(key, None)
    while len(_cooldowns) >= MAX_COOLDOWNS:
        _cooldowns.popitem(last=False)


def check_cooldown(client_id: str) -> Optional[int]:
    now = time.monotonic()
    _prune_cooldowns(now)
    next_allowed = _cooldowns.get(client_id)
    if next_allowed is None:
        return None
    if now < next_allowed:
        return max(1, math.ceil(next_allowed - now))
    _cooldowns.pop(client_id, None)
    return None


def set_cooldown(client_id: str, seconds: float) -> None:
    now = time.monotonic()
    _prune_cooldowns(now)
    _cooldowns[client_id] = now + seconds
    _cooldowns.move_to_end(client_id)


async def acquire_demo_cooldown(client_id: str, seconds: float) -> Optional[int]:
    """
    Shared Upstash Redis cooldown across Cloud Run instances using an atomic Lua script
    (repairs missing TTLs and avoids incrementing past the limit); falls back cleanly to a
    bounded per-instance monotonic map when Redis is unavailable.
    """
    redis_url = get_env("UPSTASH_REDIS_REST_URL").rstrip("/")
    redis_token = get_env("UPSTASH_REDIS_REST_TOKEN")
    window = max(1, int(math.ceil(seconds)))

    if redis_url and redis_token and "your_" not in redis_url:
        redis_key = f"{get_redis_key_prefix()}rl:fastapi-demo:{client_id}"
        try:
            client = get_http_client()
            res = await client.post(
                f"{redis_url}/pipeline",
                headers={
                    "Authorization": f"Bearer {redis_token}",
                    "Content-Type": "application/json",
                },
                json=[["EVAL", _COOLDOWN_LUA_SCRIPT, "1", redis_key, str(window)]],
                timeout=_REDIS_TIMEOUT,
            )
            if res.status_code == 200:
                data = res.json()
                if (
                    isinstance(data, list)
                    and len(data) == 1
                    and isinstance(data[0], dict)
                    and not data[0].get("error")
                ):
                    result = data[0].get("result")
                    if (
                        isinstance(result, list)
                        and len(result) == 2
                        and type(result[0]) is int
                        and result[0] >= 1
                        and type(result[1]) is int
                        and result[1] >= 1
                    ):
                        count, ttl = result
                        return max(1, ttl) if count > 1 else None
        except (httpx.HTTPError, ValueError, TypeError):
            pass
        _warn_redis_fallback()

    retry = check_cooldown(client_id)
    if retry is not None:
        return retry
    set_cooldown(client_id, seconds)
    return None


def reset_cooldowns() -> None:
    """Helper used by automated tests."""
    global _last_redis_warning
    _cooldowns.clear()
    _last_redis_warning = float("-inf")
    _reset_shared_client_sync()
    try:
        from app.services.llm_providers import reset_provider_cooldowns

        reset_provider_cooldowns()
    except Exception:
        pass
