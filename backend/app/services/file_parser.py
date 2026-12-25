from __future__ import annotations

import csv
import io
from typing import Any, Dict

MAX_FILE_BYTES = 3_500_000
MAX_EXTRACTED_CHARS = 80_000
MAX_XLSX_ROWS = 1_000
MAX_PDF_PAGES = 25


def _safe_csv_line(values: list[str]) -> str:
    buf = io.StringIO()
    csv.writer(buf).writerow(values)
    return buf.getvalue().rstrip("\r\n")


def parse_xlsx_bytes(data: bytes) -> Dict[str, Any]:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    ws = wb.active
    lines: list[str] = []
    row_count = 0
    for row in ws.iter_rows(values_only=True):
        if row_count >= MAX_XLSX_ROWS:
            break
        cells = ["" if v is None else str(v).strip() for v in row]
        if any(cells):
            lines.append(_safe_csv_line(cells))
            row_count += 1
    wb.close()
    text = "\n".join(lines)[:MAX_EXTRACTED_CHARS]
    return {
        "format": "xlsx",
        "text": text,
        "csvText": text,
        "rowCount": row_count,
        "truncated": row_count >= MAX_XLSX_ROWS,
    }


def parse_docx_bytes(data: bytes) -> Dict[str, Any]:
    from docx import Document

    word = Document(io.BytesIO(data))
    parts: list[str] = []
    for para in word.paragraphs:
        t = para.text.strip()
        if t:
            parts.append(t)
    csv_lines: list[str] = []
    for tbl in word.tables:
        for row in tbl.rows:
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            if any(cells):
                csv_lines.append(_safe_csv_line(cells))
                parts.append(" | ".join(cells))
    text = "\n\n".join(parts)
    truncated = len(text) > MAX_EXTRACTED_CHARS
    return {
        "format": "docx",
        "text": text[:MAX_EXTRACTED_CHARS],
        "csvText": "\n".join(csv_lines)[:MAX_EXTRACTED_CHARS] if csv_lines else "",
        "rowCount": len(csv_lines),
        "truncated": truncated,
    }


def parse_pdf_bytes(data: bytes) -> Dict[str, Any]:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    pages_to_read = min(len(reader.pages), MAX_PDF_PAGES)
    parts: list[str] = []
    for idx in range(pages_to_read):
        extracted = (reader.pages[idx].extract_text() or "").strip()
        if extracted:
            parts.append(extracted)
    text = "\n\n".join(parts)
    truncated = len(reader.pages) > MAX_PDF_PAGES or len(text) > MAX_EXTRACTED_CHARS
    return {
        "format": "pdf",
        "text": text[:MAX_EXTRACTED_CHARS],
        "csvText": "",
        "pageCount": len(reader.pages),
        "truncated": truncated,
    }
