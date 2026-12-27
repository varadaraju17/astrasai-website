from __future__ import annotations

import asyncio

from app.core.config import is_approved_free_model
from app.services.llm_providers import call_gemini, call_openrouter


def test_paid_models_blocked_by_default(monkeypatch) -> None:
    monkeypatch.delenv("ALLOW_PAID_INFERENCE", raising=False)
    assert is_approved_free_model("gemini", "gemini-3.5-flash-lite") is True
    assert is_approved_free_model("gemini", "gemini-1.5-pro-paid") is False
    assert is_approved_free_model("openrouter", "openrouter/free") is True
    assert is_approved_free_model("openrouter", "openai/gpt-4o") is False

    gem = asyncio.run(call_gemini("dummy-key", "gemini-1.5-pro-paid", "hi"))
    assert gem is not None and gem.failure == "paid_model_blocked"

    orr = asyncio.run(call_openrouter("dummy-key", "hi", model="openai/gpt-4o"))
    assert orr is not None and orr.failure == "paid_model_blocked"
