from __future__ import annotations

import os
from pathlib import Path
from typing import List, Tuple

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env", override=False)
load_dotenv(BACKEND_DIR.parent / ".env.local", override=False)

GEMINI_FREE_MODELS: Tuple[str, ...] = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
APPROVED_FREE_GEMINI_MODELS: Tuple[str, ...] = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
OPENROUTER_DEFAULT_MODEL = "openrouter/free"
APPROVED_FREE_OPENROUTER_MODELS: Tuple[str, ...] = ("openrouter/free",)
MAX_REF_HTML_BYTES = 512 * 1024
MAX_REF_REDIRECTS = 2
COOLDOWN_SECONDS = 30.0

PROD_DEFAULT_ORIGINS = "https://astrasai.in,https://www.astrasai.in"
DEV_DEFAULT_ORIGINS = (
    "https://astrasai.in,https://www.astrasai.in,http://localhost:3000,http://127.0.0.1:3000"
)
DEFAULT_ORIGINS = PROD_DEFAULT_ORIGINS


def is_dev_env() -> bool:
    return get_env("ENV").lower() in ("dev", "development", "local")


def get_allowed_origins() -> List[str]:
    raw = os.getenv("ALLOWED_ORIGINS")
    if raw is None or not raw.strip():
        raw = DEV_DEFAULT_ORIGINS if is_dev_env() else PROD_DEFAULT_ORIGINS
    return [o.strip() for o in raw.split(",") if o.strip()]


def get_gemini_demo_models() -> Tuple[str, ...]:
    raw = get_env("GEMINI_DEMO_MODELS")
    if not raw:
        return GEMINI_FREE_MODELS
    models = tuple(m.strip() for m in raw.split(",") if m.strip())
    return models or GEMINI_FREE_MODELS


def get_openrouter_demo_model() -> str:
    return get_env("OPENROUTER_DEMO_MODEL") or OPENROUTER_DEFAULT_MODEL


def get_env(name: str) -> str:
    return os.getenv(name, "").strip()


def has_real_key(env_name: str, placeholder: str) -> bool:
    val = get_env(env_name)
    return bool(val and val != placeholder)


def is_free_only_mode() -> bool:
    return get_env("ALLOW_PAID_INFERENCE").lower() != "true"


def is_global_ai_kill_switch_active() -> bool:
    return get_env("AI_GLOBAL_KILL_SWITCH").lower() == "true"


def is_provider_disabled(provider: str) -> bool:
    if is_global_ai_kill_switch_active():
        return True
    raw = get_env("AI_DISABLED_PROVIDERS").lower()
    if not raw:
        return False
    disabled = {item.strip() for item in raw.split(",") if item.strip()}
    return provider.strip().lower() in disabled


def is_approved_free_model(provider: str, model: str) -> bool:
    normalized_model = model.strip()
    if not normalized_model:
        return False
    if not is_free_only_mode():
        return True
    normalized_provider = provider.strip().lower()
    if normalized_provider == "gemini":
        return normalized_model in APPROVED_FREE_GEMINI_MODELS
    if normalized_provider == "openrouter":
        return normalized_model in APPROVED_FREE_OPENROUTER_MODELS
    return False
def get_redis_key_prefix() -> str:
    custom = get_env("REDIS_KEY_PREFIX")
    if custom:
        return custom if custom.endswith(":") else f"{custom}:"
    return "staging:" if get_env("VERCEL_ENV") == "preview" else ""
