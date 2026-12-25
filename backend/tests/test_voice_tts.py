from __future__ import annotations

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app


def test_tts_requires_internal_secret(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-123")
    client = TestClient(app)
    res = client.post("/tts", json={"text": "Hello from Astras AI"})
    assert res.status_code == 401


def test_tts_streams_mp3_with_mocked_provider(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-123")
    client = TestClient(app)
    fake_mp3 = b"ID3\x03\x00\x00\x00\x00\x00\x00fake-audio"
    with patch("app.routers.voice.synthesize_mp3", new=AsyncMock(return_value=fake_mp3)):
        res = client.post(
            "/tts",
            headers={"X-Internal-Secret": "test-secret-123"},
            json={"text": "Hello from Astras AI", "voice": "en-IN-NeerjaNeural"},
        )
    assert res.status_code == 200
    assert res.headers["content-type"] == "audio/mpeg"
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.content == fake_mp3


def test_tts_rejects_oversized_text_and_unknown_voice(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-123")
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-secret-123"}

    too_long = client.post("/tts", headers=headers, json={"text": "a" * 1501})
    assert too_long.status_code == 422

    bad_voice = client.post("/tts", headers=headers, json={"text": "hi", "voice": "evil-voice"})
    assert bad_voice.status_code == 422
