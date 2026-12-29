from __future__ import annotations

import asyncio
import logging
import re
from threading import BoundedSemaphore
from typing import Awaitable, Callable, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.routing import APIRoute
from pydantic import BaseModel
from starlette.types import Message

from app.core.blocking_work import WorkerBusyError, run_bounded_work
from app.core.security import verify_internal_secret
from app.services.doc_builders import (
    DocDocument,
    build_csv_bytes,
    build_docx_bytes,
    build_pdf_bytes,
    build_pptx_bytes,
    build_xlsx_bytes,
)

MAX_DOC_REQUEST_BYTES = 2 * 1024 * 1024
DOC_BUILD_TIMEOUT_SECONDS = 20.0
_EXPORT_SLOTS = BoundedSemaphore(2)
logger = logging.getLogger("uvicorn.error")


class BoundedDocRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            verify_internal_secret(request.headers.get("X-Internal-Secret"))
            declared = request.headers.get("content-length", "").lstrip("0")
            if (
                declared.isascii()
                and declared.isdecimal()
                and (
                    len(declared) > len(str(MAX_DOC_REQUEST_BYTES))
                    or int(declared) > MAX_DOC_REQUEST_BYTES
                )
            ):
                raise HTTPException(status_code=413, detail="Document payload is too large.")

            received = 0

            async def limited_receive() -> Message:
                nonlocal received
                message = await request.receive()
                received += len(message.get("body", b""))
                if received > MAX_DOC_REQUEST_BYTES:
                    raise HTTPException(status_code=413, detail="Document payload is too large.")
                return message

            return await handle(Request(request.scope, limited_receive))

        return bounded


router = APIRouter(tags=["doc-studio"], route_class=BoundedDocRoute)


class ExportDocRequest(BaseModel):
    format: Literal["pdf", "xlsx", "docx", "pptx", "csv"]
    document: DocDocument


def _safe_slug(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48]
    return slug or "astras-document"


MIME_TYPES = {
    "pdf": "application/pdf",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "csv": "text/csv; charset=utf-8",
}

_BUILDERS = {
    "pdf": build_pdf_bytes,
    "xlsx": build_xlsx_bytes,
    "docx": build_docx_bytes,
    "pptx": build_pptx_bytes,
    "csv": build_csv_bytes,
}


@router.post("/export-doc")
async def export_doc(payload: ExportDocRequest) -> Response:
    fmt = payload.format
    builder = _BUILDERS[fmt]
    try:
        content = await run_bounded_work(
            lambda: builder(payload.document),
            slots=_EXPORT_SLOTS,
            timeout=DOC_BUILD_TIMEOUT_SECONDS,
        )
    except WorkerBusyError as exc:
        raise HTTPException(
            status_code=503,
            detail="Document exports are busy. Try again shortly.",
            headers={"Retry-After": "2"},
        ) from exc
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Document generation timed out.") from exc
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        logger.warning("Document export failed for format=%s", fmt)
        raise HTTPException(status_code=500, detail="Failed to build document export.") from exc

    filename = f"{_safe_slug(payload.document.title)}.{fmt}"
    return Response(
        content=content,
        media_type=MIME_TYPES[fmt],
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
