from __future__ import annotations

import hmac
import logging
import math
import time
from typing import Dict, Optional

import httpx
from fastapi import Header, HTTPException

from app.core.config import get_env, get_redis_key_prefix

_cooldowns: Dict[str, float] = {}
_logger = logging.getLogger(__name__)
_last_redis_warning = float("-inf")


def _warn_redis_fallback() -> None:
    global _last_redis_warning
    now = time.monotonic()
    if now - _last_redis_warning >= 60:
        _last_redis_warning = now
        _logger.warning("FastAPI cooldown is using per-instance counters because Redis failed.")


def _is_dev_mode() -> bool:
    return get_env("ENV").lower() in ("dev", "development", "local")


def verify_internal_secret(
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> None:
    expected = get_env("FASTAPI_SHARED_SECRET")
    if not expected:
        if _is_dev_mode():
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
    if len(_cooldowns) < 500:
        return
    expired = [ip for ip, next_allowed in _cooldowns.items() if now >= next_allowed]
    for ip in expired:
        _cooldowns.pop(ip, None)


def check_cooldown(client_ip: str) -> Optional[int]:
    now = time.monotonic()
    _prune_cooldowns(now)
    next_allowed = _cooldowns.get(client_ip, 0.0)
    if now < next_allowed:
        return max(1, math.ceil(next_allowed - now))
    return None


def set_cooldown(client_ip: str, seconds: float) -> None:
    _cooldowns[client_ip] = time.monotonic() + seconds


async def acquire_demo_cooldown(client_ip: str, seconds: float) -> Optional[int]:
    """
    Shared Upstash Redis cooldown across Cloud Run instances when configured;
    falls back cleanly to per-instance monotonic map otherwise.
    """
    redis_url = get_env("UPSTASH_REDIS_REST_URL").rstrip("/")
    redis_token = get_env("UPSTASH_REDIS_REST_TOKEN")
    window = max(1, int(math.ceil(seconds)))

    if redis_url and redis_token and "your_" not in redis_url:
        redis_key = f"{get_redis_key_prefix()}rl:fastapi-demo:{client_ip}"
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                res = await client.post(
                    f"{redis_url}/pipeline",
                    headers={
                        "Authorization": f"Bearer {redis_token}",
                        "Content-Type": "application/json",
                    },
                    json=[
                        ["INCR", redis_key],
                        ["EXPIRE", redis_key, window, "NX"],
                        ["TTL", redis_key],
                    ],
                )
                if res.status_code == 200:
                    data = res.json()
                    if (
                        isinstance(data, list)
                        and len(data) == 3
                        and all(isinstance(item, dict) and not item.get("error") for item in data)
                    ):
                        count, expiry, ttl = (item.get("result") for item in data)
                        if (
                            type(count) is int
                            and count >= 1
                            and type(expiry) is int
                            and expiry in (0, 1)
                            and type(ttl) is int
                            and ttl >= 0
                        ):
                            return max(1, ttl) if count > 1 else None
        except (httpx.HTTPError, ValueError, TypeError):
            pass
        _warn_redis_fallback()

    retry = check_cooldown(client_ip)
    if retry is not None:
        return retry
    set_cooldown(client_ip, seconds)
    return None


def reset_cooldowns() -> None:
    """Helper used by automated tests."""
    global _last_redis_warning
    _cooldowns.clear()
    _last_redis_warning = float("-inf")
