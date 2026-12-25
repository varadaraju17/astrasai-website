from __future__ import annotations

import asyncio

from app.services.cache import (
    build_cache_key,
    cache_get_json,
    cache_set_json,
    hash_cache_key,
    reset_memory_cache,
)


def test_cache_key_parity_and_memory_roundtrip(monkeypatch) -> None:
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    reset_memory_cache()

    h1 = hash_cache_key("https://example.com")
    h2 = hash_cache_key("https://example.com")
    assert h1 == h2
    assert len(h1) == 24
    key = build_cache_key("ref", h1)
    assert key == f"astras:cache:v1:ref:{h1}"

    async def _run() -> None:
        assert await cache_get_json(key) is None
        await cache_set_json(key, {"title": "Example"}, ttl_seconds=60)
        assert await cache_get_json(key) == {"title": "Example"}

    asyncio.run(_run())
    reset_memory_cache()


def test_redis_key_prefix_shared_between_cache_and_cooldown(monkeypatch) -> None:
    from unittest.mock import AsyncMock, MagicMock, patch

    from app.core.security import acquire_demo_cooldown

    monkeypatch.setenv("REDIS_KEY_PREFIX", "staging")
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "dummy-token")

    assert build_cache_key("ref", "abc").startswith("staging:astras:cache:v1:ref:")

    captured_keys: list[str] = []

    async def fake_post(url, headers=None, json=None):  # type: ignore[no-untyped-def]
        if json and isinstance(json, list) and json[0]:
            captured_keys.append(json[0][1])
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = [{"result": 1}, {"result": 1}, {"result": 30}]
        return resp

    mock_client = MagicMock()
    mock_client.post = AsyncMock(side_effect=fake_post)
    mock_cm = MagicMock()
    mock_cm.__aenter__ = AsyncMock(return_value=mock_client)
    mock_cm.__aexit__ = AsyncMock(return_value=None)

    with patch("app.core.security.httpx.AsyncClient", return_value=mock_cm):
        res = asyncio.run(acquire_demo_cooldown("203.0.113.10", 30.0))

    assert res is None
    assert captured_keys == ["staging:rl:fastapi-demo:203.0.113.10"]
