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
