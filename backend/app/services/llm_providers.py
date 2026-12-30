from __future__ import annotations

import asyncio
import json
import logging
import time
from dataclasses import dataclass
from typing import Dict, Optional
from urllib.parse import quote

import httpx

from app.core.config import (
    OPENROUTER_DEFAULT_MODEL,
    is_approved_free_model,
    is_provider_disabled,
)
from app.core.security import get_http_client
from app.core.shield_policy import protect_outbound_prompt
from app.services.prompt import SYSTEM_PROMPT, extract_html_document

PROVIDER_TIMEOUT_SECONDS = 18.0
PROVIDER_429_COOLDOWN_SECONDS = 45.0
PROVIDER_503_COOLDOWN_SECONDS = 20.0
MAX_PROVIDER_COOLDOWNS = 64

_logger = logging.getLogger("uvicorn.error")
_provider_cooldowns: Dict[str, float] = {}


@dataclass(frozen=True)
class GeneratedDemo:
    html: Optional[str]
    usage: Optional[Dict[str, int]]
    failure: Optional[str] = None


class ProviderOutcomeUnknown(Exception):
    pass


def is_provider_in_cooldown(model: str) -> bool:
    expires_at = _provider_cooldowns.get(model)
    if expires_at is None:
        return False
    if time.monotonic() >= expires_at:
        _provider_cooldowns.pop(model, None)
        return False
    return True


def record_provider_status(model: str, failure: Optional[str]) -> None:
    if failure == "http_429":
        seconds = PROVIDER_429_COOLDOWN_SECONDS
    elif failure == "http_503":
        seconds = PROVIDER_503_COOLDOWN_SECONDS
    else:
        return
    if len(_provider_cooldowns) >= MAX_PROVIDER_COOLDOWNS:
        now = time.monotonic()
        expired = [k for k, exp in _provider_cooldowns.items() if now >= exp]
        for k in expired:
            _provider_cooldowns.pop(k, None)
        if len(_provider_cooldowns) >= MAX_PROVIDER_COOLDOWNS:
            oldest = next(iter(_provider_cooldowns), None)
            if oldest is not None:
                _provider_cooldowns.pop(oldest, None)
    _provider_cooldowns[model] = time.monotonic() + seconds


def reset_provider_cooldowns() -> None:
    """Helper used by automated tests."""
    _provider_cooldowns.clear()


def _safe_error_summary(value: object) -> Optional[str]:
    if not value:
        return None
    if isinstance(value, dict):
        code = value.get("code")
        msg = value.get("message")
        parts = []
        if isinstance(code, (int, str)):
            parts.append(str(code)[:32])
        if isinstance(msg, str):
            parts.append(msg.replace("\n", " ")[:120])
        return ": ".join(parts) if parts else "error_object"
    return str(value).replace("\n", " ")[:120]


def _token_usage(
    metadata: object, prompt_key: str, completion_key: str, total_key: str
) -> Optional[Dict[str, int]]:
    if not isinstance(metadata, dict):
        return None
    counts = {
        "promptTokens": metadata.get(prompt_key),
        "completionTokens": metadata.get(completion_key),
        "totalTokens": metadata.get(total_key),
    }
    known = {
        key: count
        for key, count in counts.items()
        if type(count) is int and 0 <= count <= 2**53 - 1
    }
    return known or None


async def _post(url: str, headers: dict, payload: dict) -> httpx.Response:
    client = get_http_client()
    return await asyncio.wait_for(
        client.post(url, headers=headers, json=payload, timeout=PROVIDER_TIMEOUT_SECONDS),
        PROVIDER_TIMEOUT_SECONDS,
    )


def _read_json(response: httpx.Response) -> dict:
    if response.status_code in (408, 504):
        raise ProviderOutcomeUnknown()
    try:
        content = response.json()
    except ValueError as exc:
        raise ProviderOutcomeUnknown() from exc
    if not isinstance(content, dict):
        raise ProviderOutcomeUnknown()
    return content


async def call_gemini(api_key: str, model: str, user_prompt: str) -> Optional[GeneratedDemo]:
    if is_provider_disabled("gemini"):
        return GeneratedDemo(None, None, "maintenance")
    if not is_approved_free_model("gemini", model):
        return GeneratedDemo(None, None, "paid_model_blocked")
    shield = protect_outbound_prompt(user_prompt)
    if not shield.allowed:
        return GeneratedDemo(None, None, shield.blocked_reason or "shield_guard_error")
    safe_prompt = shield.protected_text
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{quote(model, safe='')}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": safe_prompt}]}],
        "generationConfig": {"maxOutputTokens": 8192, "temperature": 0.72},
    }
    usage = None
    try:
        res = await _post(
            url, {"Content-Type": "application/json", "x-goog-api-key": api_key}, payload
        )
        if res.status_code not in (200, 408, 504):
            failure = f"http_{res.status_code}"
            record_provider_status(model, failure)
            return GeneratedDemo(None, None, failure)
        data = _read_json(res)
        usage = _token_usage(
            data.get("usageMetadata"), "promptTokenCount", "candidatesTokenCount", "totalTokenCount"
        )
        prompt_feedback = data.get("promptFeedback")
        block_reason = (
            prompt_feedback.get("blockReason") if isinstance(prompt_feedback, dict) else None
        )
        candidates = data.get("candidates")
        first_candidate = (
            candidates[0] if isinstance(candidates, list) and candidates and isinstance(candidates[0], dict) else {}
        )
        finish_reason = first_candidate.get("finishReason")
        if block_reason or (finish_reason and finish_reason != "STOP"):
            _logger.info(
                json.dumps(
                    {
                        "type": "gemini_diagnostic",
                        "model": model,
                        "finishReason": str(finish_reason)[:64] if finish_reason else None,
                        "blockReason": str(block_reason)[:64] if block_reason else None,
                    }
                )
            )
        parts = first_candidate.get("content", {}).get("parts", []) if isinstance(first_candidate.get("content"), dict) else []
        text = "".join(
            p["text"]
            for p in parts
            if isinstance(p, dict) and isinstance(p.get("text"), str) and not p.get("thought")
        )
        html = extract_html_document(text)
        return GeneratedDemo(html, usage, None if html else "empty_or_invalid")
    except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
        return GeneratedDemo(None, None, "pre_dispatch")
    except (httpx.HTTPError, asyncio.TimeoutError) as exc:
        raise ProviderOutcomeUnknown() from exc
    except (
        ValueError,
        IndexError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return GeneratedDemo(None, usage, "invalid_output")


async def call_openrouter(
    api_key: str, user_prompt: str, model: str = OPENROUTER_DEFAULT_MODEL
) -> Optional[GeneratedDemo]:
    if is_provider_disabled("openrouter"):
        return GeneratedDemo(None, None, "maintenance")
    if not is_approved_free_model("openrouter", model):
        return GeneratedDemo(None, None, "paid_model_blocked")
    shield = protect_outbound_prompt(user_prompt)
    if not shield.allowed:
        return GeneratedDemo(None, None, shield.blocked_reason or "shield_guard_error")
    safe_prompt = shield.protected_text
    url = "https://openrouter.ai/api/v1/chat/completions"
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": safe_prompt},
        ],
        "max_tokens": 8192,
        "provider": {"data_collection": "deny"},
    }
    usage = None
    try:
        res = await _post(
            url,
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "HTTP-Referer": "https://astrasai.in",
                "X-Title": "Astras AI Live Demo Preview",
            },
            payload,
        )
        if res.status_code not in (200, 408, 504):
            failure = f"http_{res.status_code}"
            record_provider_status(model, failure)
            return GeneratedDemo(None, None, failure)
        data = _read_json(res)
        if "error" in data and data["error"]:
            _logger.info(
                json.dumps(
                    {
                        "type": "openrouter_error_payload",
                        "model": model,
                        "error": _safe_error_summary(data["error"]),
                    }
                )
            )
            return GeneratedDemo(None, usage, "provider_error_payload")
        usage = _token_usage(data.get("usage"), "prompt_tokens", "completion_tokens", "total_tokens")
        choices = data.get("choices")
        first_choice = (
            choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
        )
        msg = first_choice.get("message")
        text = msg.get("content", "") if isinstance(msg, dict) else ""
        html = extract_html_document(text) if isinstance(text, str) else None
        return GeneratedDemo(html, usage, None if html else "empty_or_invalid")
    except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
        return GeneratedDemo(None, None, "pre_dispatch")
    except (httpx.HTTPError, asyncio.TimeoutError) as exc:
        raise ProviderOutcomeUnknown() from exc
    except (
        ValueError,
        IndexError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return GeneratedDemo(None, usage, "invalid_output")
