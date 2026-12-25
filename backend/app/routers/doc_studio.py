from __future__ import annotations

import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from app.core.security import verify_internal_secret
from app.services.doc_builders import (
    DocDocument,
    build_csv_bytes,
    build_docx_bytes,
    build_pdf_bytes,
    build_pptx_bytes,
    build_xlsx_bytes,
)

router = APIRouter(tags=["doc-studio"])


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


@router.post("/export-doc")
async def export_doc(payload: ExportDocRequest, request: Request) -> Response:
    verify_internal_secret(request)
    fmt = payload.format
    try:
        if fmt == "pdf":
            content = build_pdf_bytes(payload.document)
        elif fmt == "xlsx":
            content = build_xlsx_bytes(payload.document)
        elif fmt == "docx":
            content = build_docx_bytes(payload.document)
        elif fmt == "pptx":
            content = build_pptx_bytes(payload.document)
        else:
            content = build_csv_bytes(payload.document)
    except Exception as exc:  # pragma: no cover - defensive runtime guard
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
