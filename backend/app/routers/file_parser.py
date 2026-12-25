from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.security import verify_internal_secret
from app.services.file_parser import (
    MAX_FILE_BYTES,
    parse_docx_bytes,
    parse_pdf_bytes,
    parse_xlsx_bytes,
)

router = APIRouter(tags=["files"])
_UPLOAD_FILE = File(...)


@router.post("/parse-file", dependencies=[Depends(verify_internal_secret)])
async def parse_uploaded_file(file: UploadFile = _UPLOAD_FILE) -> dict:
    filename = (file.filename or "").strip()
    lower = filename.lower()
    raw = await file.read(MAX_FILE_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 3.5 MB limit.")

    try:
        if lower.endswith(".xlsx"):
            result = parse_xlsx_bytes(raw)
        elif lower.endswith(".docx"):
            result = parse_docx_bytes(raw)
        elif lower.endswith(".pdf"):
            result = parse_pdf_bytes(raw)
        else:
            raise HTTPException(
                status_code=400,
                detail="Supported server formats: .xlsx, .docx, and .pdf.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Could not read that file. Make sure it is not password-protected or corrupted.") from exc

    if not result.get("text"):
        raise HTTPException(
            status_code=422,
            detail="No selectable text was found in that file (if it is a scanned PDF, upload it as an image instead).",
        )

    return {"filename": filename[:120], **result}
