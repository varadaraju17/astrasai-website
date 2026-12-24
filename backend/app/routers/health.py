from __future__ import annotations

from typing import Dict

from fastapi import APIRouter

from app.core.config import get_env, has_real_key

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> Dict[str, object]:
    return {
        "status": "ok",
        "service": "astras-ai-fastapi",
        "providers": {
            "gemini": has_real_key("GEMINI_API_KEY", "your_gemini_api_key_here"),
            "openrouter": has_real_key("OPENROUTER_API_KEY", "your_openrouter_api_key_here"),
            "groq": has_real_key("GROQ_API_KEY", "your_groq_api_key_here"),
        },
        "authProtected": bool(get_env("FASTAPI_SHARED_SECRET")),
    }
