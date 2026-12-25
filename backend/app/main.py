from __future__ import annotations

import re
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_allowed_origins, get_env
from app.routers import demo, doc_studio, file_parser, health, voice

_REQUEST_ID_RE = re.compile(r"^[a-zA-Z0-9._-]{8,64}$")


def create_app() -> FastAPI:
    is_dev = get_env("ENV").lower() in ("dev", "development", "local")
    application = FastAPI(
        title="Astras AI Microservice",
        version="1.0.0",
        description="Layered FastAPI service for SSRF-safe extraction and AI website preview generation.",
        docs_url="/docs" if is_dev else None,
        redoc_url="/redoc" if is_dev else None,
        openapi_url="/openapi.json" if is_dev else None,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=get_allowed_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Internal-Secret", "X-Request-Id"],
    )

    @application.middleware("http")
    async def attach_request_id(request: Request, call_next):  # type: ignore[no-untyped-def]
        incoming = (request.headers.get("x-request-id") or "").strip()
        request_id = incoming if _REQUEST_ID_RE.match(incoming) else str(uuid.uuid4())
        response = await call_next(request)
        response.headers["X-Request-Id"] = request_id
        return response

    application.include_router(health.router)
    application.include_router(demo.router)
    application.include_router(doc_studio.router)
    application.include_router(voice.router)
    application.include_router(file_parser.router)
    return application


app = create_app()
