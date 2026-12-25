from __future__ import annotations

import logging
import re
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_allowed_origins, is_dev_env
from app.core.security import RequestIdFilter, close_http_client, request_id_var
from app.routers import demo, doc_studio, file_parser, health, voice

_REQUEST_ID_RE = re.compile(r"^[a-zA-Z0-9._-]{8,64}$")
_logger = logging.getLogger("uvicorn.error")


def _install_request_id_log_filter() -> None:
    root_logger = logging.getLogger()
    if not any(isinstance(f, RequestIdFilter) for f in root_logger.filters):
        root_logger.addFilter(RequestIdFilter())
    if not any(isinstance(f, RequestIdFilter) for f in _logger.filters):
        _logger.addFilter(RequestIdFilter())


@asynccontextmanager
async def _lifespan(_application: FastAPI) -> AsyncIterator[None]:
    _install_request_id_log_filter()
    try:
        yield
    finally:
        await close_http_client()


def create_app() -> FastAPI:
    is_dev = is_dev_env()
    application = FastAPI(
        title="Astras AI Microservice",
        version="1.0.0",
        description="Layered FastAPI service for SSRF-safe extraction, AI preview generation, document exports, file parsing, and TTS.",
        docs_url="/docs" if is_dev else None,
        redoc_url="/redoc" if is_dev else None,
        openapi_url="/openapi.json" if is_dev else None,
        lifespan=_lifespan,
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
        request.state.request_id = request_id
        token = request_id_var.set(request_id)
        try:
            response = await call_next(request)
        finally:
            request_id_var.reset(token)
        response.headers["X-Request-Id"] = request_id
        return response

    @application.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        state_id = getattr(request.state, "request_id", None)
        req_id = state_id if isinstance(state_id, str) and state_id else request_id_var.get()
        if req_id == "-":
            incoming = (request.headers.get("x-request-id") or "").strip()
            req_id = incoming if _REQUEST_ID_RE.match(incoming) else str(uuid.uuid4())
        _logger.error(
            "Unhandled server error request_id=%s path=%s exc_type=%s",
            req_id,
            request.url.path,
            type(exc).__name__,
        )
        return JSONResponse(
            status_code=500,
            headers={"X-Request-Id": req_id},
            content={"detail": "Internal server error.", "requestId": req_id},
        )

    application.include_router(health.router)
    application.include_router(demo.router)
    application.include_router(doc_studio.router)
    application.include_router(voice.router)
    application.include_router(file_parser.router)
    return application


app = create_app()
