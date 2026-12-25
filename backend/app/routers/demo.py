from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import json
import logging
import time
from functools import partial
from typing import Any, Awaitable, Callable, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.responses import Response
from starlette.types import Message

from app.core.config import (
    COOLDOWN_SECONDS,
    get_env,
    get_gemini_demo_models,
    get_openrouter_demo_model,
    has_real_key,
)
from app.core.security import acquire_demo_cooldown, verify_internal_secret
from app.schemas.demo import ExtractSiteRequest, GenerateDemoRequest, ReferenceSummary
from app.services.llm_providers import (
    PROVIDER_TIMEOUT_SECONDS,
    GeneratedDemo,
    ProviderOutcomeUnknown,
    call_gemini,
    call_openrouter,
    is_provider_in_cooldown,
)
from app.services.prompt import build_user_prompt, normalize_hex
from app.services.scraper import fetch_reference_summary
from app.services.url_safety import normalize_url

MAX_REQUEST_BYTES = 16 * 1024
REQUEST_TIMEOUT_SECONDS = 50.0
REFERENCE_TIMEOUT_SECONDS = 8.0
MIN_FAILOVER_REMAINING_SECONDS = 2.0
logger = logging.getLogger("uvicorn.error")


def _extract_hashed_client_id(request: Request) -> str:
    """Validate candidate client IP before hashing for cooldown keys."""
    forwarded = request.headers.get("x-forwarded-for", "")
    candidates = [part.strip() for part in forwarded.split(",") if part.strip()]
    if request.client and request.client.host:
        candidates.append(request.client.host.strip())

    canonical_ip = "unknown"
    for candidate in candidates:
        try:
            canonical_ip = str(ipaddress.ip_address(candidate))
            break
        except ValueError:
            continue
    return hashlib.sha256(canonical_ip.encode("utf-8")).hexdigest()[:24]


def _merge_usage(acc: Dict[str, int], usage: Optional[Dict[str, int]]) -> None:
    if not usage:
        return
    for key in ("promptTokens", "completionTokens", "totalTokens"):
        val = usage.get(key)
        if type(val) is int and val >= 0:
            acc[key] = acc.get(key, 0) + val


class BoundedDemoRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            received = 0
            declared = request.headers.get("content-length", "").lstrip("0")
            if (
                declared.isascii()
                and declared.isdecimal()
                and (
                    len(declared) > len(str(MAX_REQUEST_BYTES)) or int(declared) > MAX_REQUEST_BYTES
                )
            ):
                raise HTTPException(status_code=413, detail="Request payload is too large.")

            async def limited_receive() -> Message:
                nonlocal received
                message = await request.receive()
                received += len(message.get("body", b""))
                if received > MAX_REQUEST_BYTES:
                    raise HTTPException(status_code=413, detail="Request payload is too large.")
                return message

            requested_timeout = request.headers.get("x-generation-timeout-ms", "")
            timeout = REQUEST_TIMEOUT_SECONDS
            if (
                len(requested_timeout) <= 5
                and requested_timeout.isascii()
                and requested_timeout.isdecimal()
            ):
                timeout = min(timeout, max(1.0, int(requested_timeout) / 1000))

            try:
                request.state.generation_deadline = time.monotonic() + timeout
                return await asyncio.wait_for(
                    handle(Request(request.scope, limited_receive)), timeout
                )
            except asyncio.TimeoutError as exc:
                raise HTTPException(
                    status_code=504, detail="The request took too long. Please try again."
                ) from exc

        return bounded


router = APIRouter(prefix="/api/v1", tags=["demo"], route_class=BoundedDemoRoute)


@router.post("/extract-site", dependencies=[Depends(verify_internal_secret)])
async def extract_site(payload: ExtractSiteRequest):
    normalized, invalid = normalize_url(payload.url)
    if invalid or not normalized:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid http(s) website URL (e.g., https://example.com).",
        )
    try:
        summary, note = await asyncio.wait_for(
            fetch_reference_summary(normalized), REFERENCE_TIMEOUT_SECONDS
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Reference request timed out.") from exc
    if not summary:
        return JSONResponse(status_code=422, content={"status": "unavailable", "note": note})
    return {"status": "used", "summary": summary.model_dump()}


@router.post("/generate-demo", dependencies=[Depends(verify_internal_secret)])
async def generate_demo(payload: GenerateDemoRequest, request: Request):
    attempt_header = request.headers.get("x-generation-attempt")
    if attempt_header is not None and attempt_header not in {"0", "1", "2"}:
        raise HTTPException(status_code=400, detail="Invalid generation attempt.")
    delegated_attempt = int(attempt_header) if attempt_header is not None else None
    business_name = payload.businessName.replace("\x00", "").strip()
    industry = payload.industry.replace("\x00", "").strip()
    if not business_name or not industry:
        raise HTTPException(status_code=400, detail="Business Name and Industry are required.")

    ref_url, ref_invalid = normalize_url(payload.referenceUrl)
    if ref_invalid:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid http(s) reference website URL (e.g., https://example.com).",
        )

    has_gemini = has_real_key("GEMINI_API_KEY", "your_gemini_api_key_here")
    has_openrouter = has_real_key("OPENROUTER_API_KEY", "your_openrouter_api_key_here")
    if not has_gemini and not has_openrouter:
        raise HTTPException(
            status_code=503,
            detail="The live demo generator is not configured yet. Please add GEMINI_API_KEY (or OPENROUTER_API_KEY) on the server.",
            headers={"X-Generation-Execution": "not-started"},
        )

    client_id = _extract_hashed_client_id(request)
    retry_after = (
        await acquire_demo_cooldown(client_id, COOLDOWN_SECONDS)
        if delegated_attempt in (None, 0)
        else None
    )
    if retry_after is not None:
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after), "X-Generation-Execution": "not-started"},
            content={
                "error": f"Please wait {retry_after} second{'s' if retry_after != 1 else ''} before generating another preview.",
                "retryAfter": retry_after,
            },
        )

    primary = normalize_hex(payload.primaryColor, "#2563eb")
    accent = normalize_hex(payload.accentColor, "#06b6d4")

    reference_summary: Optional[ReferenceSummary] = None
    reference_status: Optional[str] = None
    reference_note: Optional[str] = None

    if ref_url:
        try:
            summary, note = await asyncio.wait_for(
                fetch_reference_summary(ref_url), REFERENCE_TIMEOUT_SECONDS
            )
        except asyncio.TimeoutError:
            summary = None
            note = (
                "Could not reach the reference website in time. Generated from your brief instead."
            )
        if summary:
            reference_summary = summary
            reference_status = "used"
            reference_note = f"Referenced public content from {summary.url}"
        else:
            reference_status = "unavailable"
            reference_note = note

    user_prompt = build_user_prompt(payload, primary, accent, reference_summary)

    attempts: list[tuple[str, Callable[[], Awaitable[Optional[GeneratedDemo]]]]] = []
    if has_gemini:
        gemini_key = get_env("GEMINI_API_KEY")
        gemini_models = get_gemini_demo_models()
        attempts.extend(
            (model, partial(call_gemini, gemini_key, model, user_prompt))
            for model in gemini_models
        )
    if has_openrouter:
        openrouter_model = get_openrouter_demo_model()
        attempts.append(
            (
                openrouter_model,
                partial(
                    call_openrouter,
                    get_env("OPENROUTER_API_KEY"),
                    user_prompt,
                    openrouter_model,
                ),
            )
        )

    next_attempt: Optional[int] = None
    if delegated_attempt is not None:
        if delegated_attempt >= len(attempts):
            raise HTTPException(status_code=400, detail="Invalid generation attempt.")
        if delegated_attempt + 1 < len(attempts):
            next_attempt = delegated_attempt + 1
        attempts = [attempts[delegated_attempt]]

    generated: Optional[GeneratedDemo] = None
    total_usage: Dict[str, int] = {}
    saw_unconfirmed = False
    last_was_unconfirmed = False

    for index, (model, call) in enumerate(attempts):
        has_more = index + 1 < len(attempts)
        if delegated_attempt is None and has_more and is_provider_in_cooldown(model):
            logger.info(
                json.dumps(
                    {
                        "type": "ai_attempt",
                        "model": model,
                        "ok": False,
                        "latencyMs": 0,
                        "failure": "cooldown_skipped",
                    }
                )
            )
            continue

        started = time.monotonic()
        remaining = request.state.generation_deadline - started
        if remaining <= 0:
            break
        budget = min(PROVIDER_TIMEOUT_SECONDS, max(0.5, remaining * 0.95))
        try:
            generated = await asyncio.wait_for(call(), budget)
            last_was_unconfirmed = False
        except (ProviderOutcomeUnknown, asyncio.TimeoutError):
            saw_unconfirmed = True
            last_was_unconfirmed = True
            logger.info(
                json.dumps(
                    {
                        "type": "ai_attempt",
                        "model": model,
                        "ok": False,
                        "latencyMs": int((time.monotonic() - started) * 1000),
                        "failure": "unconfirmed",
                    }
                )
            )
            remaining_after = request.state.generation_deadline - time.monotonic()
            if has_more and remaining_after > MIN_FAILOVER_REMAINING_SECONDS:
                continue
            break

        if generated:
            _merge_usage(total_usage, generated.usage)
        logger.info(
            json.dumps(
                {
                    "type": "ai_attempt",
                    "model": model,
                    "ok": bool(generated and generated.html),
                    "latencyMs": int((time.monotonic() - started) * 1000),
                    "failure": generated.failure if generated else "empty_or_invalid",
                    "usage": generated.usage if generated else None,
                }
            )
        )
        if generated and generated.html:
            break

    if generated and generated.html:
        body: Dict[str, Any] = {"html": generated.html}
        if reference_status:
            body["referenceStatus"] = reference_status
            body["referenceNote"] = reference_note or ""
        if total_usage:
            body["usage"] = total_usage
        return JSONResponse(content=body, headers={"Cache-Control": "no-store"})

    if last_was_unconfirmed or (saw_unconfirmed and generated is None):
        return JSONResponse(
            status_code=504,
            content={"error": "Provider outcome is unconfirmed."},
        )

    return JSONResponse(
        status_code=502,
        headers={
            "X-Generation-Execution": "finished",
            **({"X-Generation-Next-Attempt": str(next_attempt)} if next_attempt is not None else {}),
        },
        content={
            "error": "We could not generate a preview right now (the AI model may be busy or rate-limited). Please try again in a moment."
        },
    )
