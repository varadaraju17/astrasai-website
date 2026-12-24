from __future__ import annotations

from typing import Optional

import httpx

from app.services.prompt import SYSTEM_PROMPT, extract_html_document


async def call_gemini(api_key: str, model: str, user_prompt: str) -> Optional[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"maxOutputTokens": 8192},
    }
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            res = await client.post(
                url,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                json=payload,
            )
            if res.status_code != 200:
                return None
            data = res.json()
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
            return extract_html_document(text)
    except (httpx.HTTPError, ValueError, IndexError, KeyError):
        return None


async def call_openrouter(api_key: str, user_prompt: str) -> Optional[str]:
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
        async with httpx.AsyncClient(timeout=25.0) as client:
            res = await client.post(
                url,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                    "HTTP-Referer": "https://astrasai.in",
                    "X-Title": "Astras AI Live Demo Preview",
                },
                json=payload,
            )
            if res.status_code != 200:
                return None
            data = res.json()
            text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
            return extract_html_document(str(text))
    except (httpx.HTTPError, ValueError, IndexError, KeyError):
        return None
