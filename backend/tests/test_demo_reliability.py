from __future__ import annotations

import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core import security
from app.main import app
from app.routers import demo
from app.schemas.demo import ReferenceSummary
from app.services import cache, llm_providers

client = TestClient(app)
HEADERS = {"X-Internal-Secret": "fixture-shared-secret-value"}
BRIEF = {"businessName": "Acme", "industry": "Design"}
HTML = (
    "<!DOCTYPE html><html><head><title>Acme</title></head><body><section>"
    + "A useful example website. " * 20
    + "</section></body></html>"
)


@pytest.fixture(autouse=True)
def demo_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", HEADERS["X-Internal-Secret"])
    monkeypatch.setenv("GEMINI_API_KEY", "fixture-gemini")
    monkeypatch.setenv("OPENROUTER_API_KEY", "fixture-openrouter")
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    security.reset_cooldowns()
    cache.reset_memory_cache()


@pytest.mark.parametrize(
    ("reference_mode", "prompt_instruction"),
    [("preserve", "KEEP ORIGINAL COPY"), ("rewrite", "REWRITE & MODERNIZE")],
)
def test_demo_falls_back_in_order_and_returns_private_usage(
    monkeypatch: pytest.MonkeyPatch, reference_mode: str, prompt_instruction: str
) -> None:
    attempted: list[str] = []

    async def fetch_reference(url: str) -> tuple[ReferenceSummary, None]:
        return ReferenceSummary(url=url, title="Original Company"), None

    async def post(url: str, _headers: dict, payload: dict) -> httpx.Response:
        attempted.append(url)
        if "generativelanguage" in url:
            return httpx.Response(429)
        assert payload["model"] == "openrouter/free"
        prompt = payload["messages"][1]["content"]
        assert prompt_instruction in prompt
        assert "Original Company" in prompt
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": HTML}}],
                "usage": {"prompt_tokens": 15, "completion_tokens": 40, "total_tokens": 55},
            },
        )

    monkeypatch.setattr(demo, "fetch_reference_summary", fetch_reference)
    monkeypatch.setattr(llm_providers, "_post", post)
    response = client.post(
        "/api/v1/generate-demo",
        headers=HEADERS,
        json={**BRIEF, "referenceUrl": "example.com", "referenceMode": reference_mode},
    )
    assert response.status_code == 200
    assert response.json()["referenceStatus"] == "used"
    assert response.json()["usage"] == {
        "promptTokens": 15,
        "completionTokens": 40,
        "totalTokens": 55,
    }
    assert [url.split("/")[-1] for url in attempted] == [
        "gemini-3.5-flash-lite:generateContent",
        "gemini-3.1-flash-lite:generateContent",
        "completions",
    ]


def test_delegated_attempt_returns_control_before_next_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    models: list[str] = []

    async def respond(url: str, _headers: dict, _payload: dict) -> httpx.Response:
        models.append(url.split("/")[-1])
        return httpx.Response(429)

    monkeypatch.setattr(llm_providers, "_post", respond)
    first = client.post(
        "/api/v1/generate-demo", headers={**HEADERS, "X-Generation-Attempt": "0"}, json=BRIEF
    )
    assert first.status_code == 502
    assert first.headers["X-Generation-Next-Attempt"] == "1"
    assert models == ["gemini-3.5-flash-lite:generateContent"]
    second = client.post(
        "/api/v1/generate-demo", headers={**HEADERS, "X-Generation-Attempt": "1"}, json=BRIEF
    )
    assert second.status_code == 502
    assert second.headers["X-Generation-Next-Attempt"] == "2"
    assert len(models) == 2


def test_demo_caps_body_and_rejects_invalid_mode_before_cooldown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def forbidden_cooldown(_client_ip: str, _seconds: float) -> None:
        pytest.fail("invalid request spent cooldown")

    monkeypatch.setattr(demo, "acquire_demo_cooldown", forbidden_cooldown)
    oversized = client.post(
        "/api/v1/generate-demo",
        headers=HEADERS,
        json={**BRIEF, "unused": "x" * 16384},
    )
    assert oversized.status_code == 413
    chunked = client.post(
        "/api/v1/generate-demo",
        headers={**HEADERS, "Content-Type": "application/json"},
        content=iter([b'{"unused":"', b"x" * 16384, b'"}']),
    )
    assert chunked.status_code == 413
    invalid = client.post(
        "/api/v1/generate-demo",
        headers=HEADERS,
        json={**BRIEF, "referenceMode": "unsupported"},
    )
    assert invalid.status_code == 422


def test_demo_deadline_cancels_provider_before_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    cancelled: list[bool] = []

    async def stalled(_key: str, _model: str, _prompt: str) -> None:
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.append(True)

    monkeypatch.setattr(demo, "REQUEST_TIMEOUT_SECONDS", 0.1)
    monkeypatch.setattr(demo, "call_gemini", stalled)
    response = client.post("/api/v1/generate-demo", headers=HEADERS, json=BRIEF)
    assert response.status_code == 504
    assert cancelled == [True]


def test_cooldown_and_cache_fall_back_on_http_200_command_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://redis.example")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "fixture-token")
    real_client = httpx.AsyncClient

    def respond(request: httpx.Request) -> httpx.Response:
        error = {"error": "ERR command denied"}
        payload = [error] if request.url.path == "/pipeline" else error
        return httpx.Response(200, json=payload)

    def mocked_client(**kwargs: object) -> httpx.AsyncClient:
        return real_client(transport=httpx.MockTransport(respond), **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", mocked_client)

    async def exercise() -> None:
        assert await security.acquire_demo_cooldown("192.0.2.1", 30) is None
        assert await security.acquire_demo_cooldown("192.0.2.1", 30) == 30
        await cache.cache_set_json("example", {"title": "Demo"}, 60)
        assert await cache.cache_get_json("example") == {"title": "Demo"}

    asyncio.run(exercise())
