from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Dict, Optional

import httpx

from app.services.prompt import SYSTEM_PROMPT, extract_html_document

PROVIDER_TIMEOUT_SECONDS = 18.0


@dataclass(frozen=True)
class GeneratedDemo:
    html: str
    usage: Optional[Dict[str, int]]


def _token_usage(
    metadata: object, prompt_key: str, completion_key: str, total_key: str
) -> Optional[Dict[str, int]]:
    if not isinstance(metadata, dict):
        return None
    counts = {
        "promptTokens": metadata.get(prompt_key, 0),
        "completionTokens": metadata.get(completion_key, 0),
        "totalTokens": metadata.get(total_key),
    }
    if any(type(count) is not int or count < 0 or count > 2**53 - 1 for count in counts.values()):
        return None
    return counts


async def _post(url: str, headers: dict, payload: dict) -> httpx.Response:
    async with httpx.AsyncClient(timeout=PROVIDER_TIMEOUT_SECONDS) as client:
        return await asyncio.wait_for(
            client.post(url, headers=headers, json=payload), PROVIDER_TIMEOUT_SECONDS
        )


async def call_gemini(api_key: str, model: str, user_prompt: str) -> Optional[GeneratedDemo]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"maxOutputTokens": 8192},
    }
    try:
        res = await _post(
            url, {"Content-Type": "application/json", "x-goog-api-key": api_key}, payload
        )
        if res.status_code != 200:
            return None
        data = res.json()
        parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        text = "".join(
            p["text"]
            for p in parts
            if isinstance(p, dict) and isinstance(p.get("text"), str) and not p.get("thought")
        )
        html = extract_html_document(text)
        usage = _token_usage(
            data.get("usageMetadata"), "promptTokenCount", "candidatesTokenCount", "totalTokenCount"
        )
        return GeneratedDemo(html, usage) if html else None
    except (
        asyncio.TimeoutError,
        httpx.HTTPError,
        ValueError,
        IndexError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return None


async def call_openrouter(api_key: str, user_prompt: str) -> Optional[GeneratedDemo]:
    url = "https://openrouter.ai/api/v1/chat/completions"
    payload = {
        "model": "openrouter/free",
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        "max_tokens": 8192,
    }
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
        if res.status_code != 200:
            return None
        data = res.json()
        text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
        html = extract_html_document(text) if isinstance(text, str) else None
        usage = _token_usage(
            data.get("usage"), "prompt_tokens", "completion_tokens", "total_tokens"
        )
        return GeneratedDemo(html, usage) if html else None
    except (
        asyncio.TimeoutError,
        httpx.HTTPError,
        ValueError,
        IndexError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return None
