from __future__ import annotations

import asyncio
from typing import Any, Awaitable, Callable, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.responses import Response
from starlette.types import Message

from app.core.config import COOLDOWN_SECONDS, GEMINI_FREE_MODELS, get_env, has_real_key
from app.core.security import acquire_demo_cooldown, verify_internal_secret
from app.schemas.demo import ExtractSiteRequest, GenerateDemoRequest, ReferenceSummary
from app.services.llm_providers import GeneratedDemo, call_gemini, call_openrouter
from app.services.prompt import build_user_prompt, normalize_hex
from app.services.scraper import fetch_reference_summary
from app.services.url_safety import normalize_url

MAX_REQUEST_BYTES = 16 * 1024
REQUEST_TIMEOUT_SECONDS = 50.0
REFERENCE_TIMEOUT_SECONDS = 8.0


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
    summary, note = await fetch_reference_summary(normalized)
    if not summary:
        return JSONResponse(status_code=422, content={"status": "unavailable", "note": note})
    return {"status": "used", "summary": summary.model_dump()}


@router.post("/generate-demo", dependencies=[Depends(verify_internal_secret)])
async def generate_demo(payload: GenerateDemoRequest, request: Request):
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
        )

    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = forwarded.split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )
    retry_after = await acquire_demo_cooldown(client_ip, COOLDOWN_SECONDS)
    if retry_after is not None:
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after)},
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

    generated: Optional[GeneratedDemo] = None
    if has_gemini:
        gemini_key = get_env("GEMINI_API_KEY")
        for model in GEMINI_FREE_MODELS:
            generated = await call_gemini(gemini_key, model, user_prompt)
            if generated:
                break

    if not generated and has_openrouter:
        generated = await call_openrouter(get_env("OPENROUTER_API_KEY"), user_prompt)

    if generated:
        body: Dict[str, Any] = {"html": generated.html}
        if reference_status:
            body["referenceStatus"] = reference_status
            body["referenceNote"] = reference_note or ""
        if generated.usage is not None:
            body["usage"] = generated.usage
        return JSONResponse(content=body, headers={"Cache-Control": "no-store"})

    return JSONResponse(
        status_code=502,
        content={
            "error": "We could not generate a preview right now (the AI model may be busy or rate-limited). Please try again in a moment."
        },
    )
