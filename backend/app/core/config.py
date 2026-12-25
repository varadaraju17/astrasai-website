from __future__ import annotations

import os
from pathlib import Path
from typing import List, Tuple

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env", override=False)
load_dotenv(BACKEND_DIR.parent / ".env.local", override=False)

GEMINI_FREE_MODELS: Tuple[str, ...] = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
MAX_REF_HTML_BYTES = 512 * 1024
MAX_REF_REDIRECTS = 2
COOLDOWN_SECONDS = 30.0

DEFAULT_ORIGINS = (
    "https://astrasai.in,https://www.astrasai.in,http://localhost:3000,http://127.0.0.1:3000"
)


def get_allowed_origins() -> List[str]:
    raw = os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGINS)
    return [o.strip() for o in raw.split(",") if o.strip()]


def get_env(name: str) -> str:
    return os.getenv(name, "").strip()


def has_real_key(env_name: str, placeholder: str) -> bool:
    val = get_env(env_name)
    return bool(val and val != placeholder)


def get_redis_key_prefix() -> str:
    custom = get_env("REDIS_KEY_PREFIX")
    if custom:
        return custom if custom.endswith(":") else f"{custom}:"
    return "staging:" if get_env("VERCEL_ENV") == "preview" else ""
