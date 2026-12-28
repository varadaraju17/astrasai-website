from __future__ import annotations

import csv
import io
import zipfile
from typing import Any, Dict

MAX_FILE_BYTES = 3_500_000
MAX_EXTRACTED_CHARS = 80_000
MAX_XLSX_ROWS = 1_000
MAX_XLSX_COLS = 50
MAX_XLSX_SHEETS = 5
MAX_PDF_PAGES = 25

MAX_ZIP_ENTRIES = 250
MAX_ZIP_UNCOMPRESSED_BYTES = 25 * 1024 * 1024
MAX_ZIP_COMPRESSION_RATIO = 50.0

_PDF_MAGIC = b"%PDF"
_ZIP_MAGIC = b"PK\x03\x04"


def _safe_csv_line(values: list[str]) -> str:
    buf = io.StringIO()
    csv.writer(buf).writerow(values)
    return buf.getvalue().rstrip("\r\n")


def _validate_zip_archive(data: bytes) -> None:
    if not data.startswith(_ZIP_MAGIC):
        raise ValueError("Invalid Office archive signature.")
    try:
        with zipfile.ZipFile(io.BytesIO(data), mode="r") as zf:
            infos = zf.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise ValueError("Archive contains too many entries.")
            total_uncompressed = 0
            total_compressed = 0
            for info in infos:
                if info.file_size < 0 or info.compress_size < 0:
                    raise ValueError("Invalid archive entry metadata.")
                if info.file_size > 0 and info.compress_size == 0:
                    raise ValueError("Archive compression ratio exceeds safe limit.")
                if info.compress_size > 0 and (
                    info.file_size / info.compress_size > MAX_ZIP_COMPRESSION_RATIO
                ):
                    raise ValueError("Archive compression ratio exceeds safe limit.")
                total_uncompressed += info.file_size
                total_compressed += info.compress_size
                if total_uncompressed > MAX_ZIP_UNCOMPRESSED_BYTES:
                    raise ValueError("Archive uncompressed size exceeds safe limit.")
            if total_compressed > 0 and (
                total_uncompressed / total_compressed > MAX_ZIP_COMPRESSION_RATIO
            ):
                raise ValueError("Archive total compression ratio exceeds safe limit.")
            # Verify actual streamed decompressed bytes (cannot trust spoofed ZipInfo headers)
            actual_total = 0
            for info in infos:
                entry_actual = 0
                with zf.open(info, mode="r") as entry_fh:
                    while True:
                        chunk = entry_fh.read(65536)
                        if not chunk:
                            break
                        entry_actual += len(chunk)
                        actual_total += len(chunk)
                        if actual_total > MAX_ZIP_UNCOMPRESSED_BYTES:
                            raise ValueError("Archive uncompressed size exceeds safe limit.")
                if info.compress_size > 0 and (
                    entry_actual / info.compress_size > MAX_ZIP_COMPRESSION_RATIO
                ):
                    raise ValueError("Archive compression ratio exceeds safe limit.")
                if entry_actual > 0 and info.compress_size == 0:
                    raise ValueError("Archive compression ratio exceeds safe limit.")
    except zipfile.BadZipFile as exc:
        raise ValueError("Corrupted Office archive.") from exc


def parse_xlsx_bytes(data: bytes) -> Dict[str, Any]:
    _validate_zip_archive(data)
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    lines: list[str] = []
    row_count = 0
    truncated = False
    try:
        sheet_names = list(wb.sheetnames or [])
        if not sheet_names and wb.active is not None:
            sheet_names = [wb.active.title]
        if len(sheet_names) > MAX_XLSX_SHEETS:
            truncated = True
            sheet_names = sheet_names[:MAX_XLSX_SHEETS]

        for name in sheet_names:
            if row_count >= MAX_XLSX_ROWS:
                truncated = True
                break
            ws = wb[name] if name in wb.sheetnames else wb.active
            if ws is None:
                continue
            sheet_lines: list[str] = []
            for row in ws.iter_rows(max_col=MAX_XLSX_COLS + 1, values_only=True):
                if row_count >= MAX_XLSX_ROWS:
                    truncated = True
                    break
                if len(row) > MAX_XLSX_COLS:
                    truncated = True
                    row = row[:MAX_XLSX_COLS]
                cells = ["" if v is None else str(v).strip() for v in row]
                if any(cells):
                    sheet_lines.append(_safe_csv_line(cells))
                    row_count += 1
            if sheet_lines:
                lines.append(f"[Sheet: {name}]")
                lines.extend(sheet_lines)
    finally:
        wb.close()

    full_text = "\n".join(lines)
    if len(full_text) > MAX_EXTRACTED_CHARS:
        truncated = True
    text = full_text[:MAX_EXTRACTED_CHARS]
    return {
        "format": "xlsx",
        "text": text,
        "csvText": text,
        "rowCount": row_count,
        "truncated": truncated,
    }


def parse_docx_bytes(data: bytes) -> Dict[str, Any]:
    _validate_zip_archive(data)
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
    csv_full = "\n".join(csv_lines) if csv_lines else ""
    truncated = len(text) > MAX_EXTRACTED_CHARS or len(csv_full) > MAX_EXTRACTED_CHARS
    return {
        "format": "docx",
        "text": text[:MAX_EXTRACTED_CHARS],
        "csvText": csv_full[:MAX_EXTRACTED_CHARS],
        "rowCount": len(csv_lines),
        "truncated": truncated,
    }


def parse_pdf_bytes(data: bytes) -> Dict[str, Any]:
    if not data.startswith(_PDF_MAGIC):
        raise ValueError("Invalid PDF signature.")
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
