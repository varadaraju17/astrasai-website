from __future__ import annotations

import asyncio
from threading import BoundedSemaphore
from typing import Awaitable, Callable

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.routing import APIRoute
from starlette.responses import Response
from starlette.types import Message

from app.core.blocking_work import WorkerBusyError, run_bounded_work
from app.core.security import verify_internal_secret
from app.services.file_parser import (
    MAX_FILE_BYTES,
    parse_docx_bytes,
    parse_pdf_bytes,
    parse_xlsx_bytes,
)

MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 256 * 1024
PARSE_TIMEOUT_SECONDS = 20.0
_PARSE_SLOTS = BoundedSemaphore(2)
_UPLOAD_FILE = File(...)


class BoundedUploadRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handle = super().get_route_handler()

        async def bounded(request: Request) -> Response:
            # FastAPI parses multipart fields before running endpoint dependencies.
            verify_internal_secret(request.headers.get("X-Internal-Secret"))
            declared = request.headers.get("content-length", "").lstrip("0")
            if (
                declared.isascii()
                and declared.isdecimal()
                and (
                    len(declared) > len(str(MAX_MULTIPART_BYTES))
                    or int(declared) > MAX_MULTIPART_BYTES
                )
            ):
                raise HTTPException(status_code=413, detail="File exceeds the 3.5 MB limit.")

            received = 0

            async def limited_receive() -> Message:
                nonlocal received
                message = await request.receive()
                received += len(message.get("body", b""))
                if received > MAX_MULTIPART_BYTES:
                    raise HTTPException(status_code=413, detail="File exceeds the 3.5 MB limit.")
                return message

            return await handle(Request(request.scope, limited_receive))

        return bounded


router = APIRouter(tags=["files"], route_class=BoundedUploadRoute)


@router.post("/parse-file")
async def parse_uploaded_file(file: UploadFile = _UPLOAD_FILE) -> dict:
    filename = (file.filename or "").strip()
    lower = filename.lower()
    raw = await file.read(MAX_FILE_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 3.5 MB limit.")

    if lower.endswith(".xlsx"):
        parser = parse_xlsx_bytes
    elif lower.endswith(".docx"):
        parser = parse_docx_bytes
    elif lower.endswith(".pdf"):
        parser = parse_pdf_bytes
    else:
        raise HTTPException(
            status_code=400,
            detail="Supported server formats: .xlsx, .docx, and .pdf.",
        )

    try:
        result = await run_bounded_work(
            lambda: parser(raw), slots=_PARSE_SLOTS, timeout=PARSE_TIMEOUT_SECONDS
        )
    except WorkerBusyError as exc:
        raise HTTPException(
            status_code=503,
            detail="File parsing is busy. Try again shortly.",
            headers={"Retry-After": "2"},
        ) from exc
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="File parsing timed out.") from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail="Could not read that file. Make sure it is not password-protected or corrupted.",
        ) from exc

    if not result.get("text"):
        raise HTTPException(
            status_code=422,
            detail="No selectable text was found in that file (if it is a scanned PDF, upload it as an image instead).",
        )

    return {"filename": filename[:120], **result}
