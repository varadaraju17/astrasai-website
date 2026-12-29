from __future__ import annotations

import io

from fastapi.testclient import TestClient

from app.main import app


def _build_xlsx_bytes() -> bytes:
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.append(["Date", "Vendor", "Amount"])
    ws.append(["2026-12-01", "CloudHost", 2500])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _build_docx_bytes() -> bytes:
    from docx import Document

    doc = Document()
    doc.add_paragraph("Refund policy applies within 14 days of purchase.")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Item"
    table.cell(0, 1).text = "Price"
    table.cell(1, 0).text = "Starter Plan"
    table.cell(1, 1).text = "15000"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _build_pdf_bytes() -> bytes:
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(72, 720, "Astras AI Enterprise Policy Document")
    c.save()
    return buf.getvalue()


def test_parse_file_requires_internal_secret(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    client = TestClient(app)
    res = client.post(
        "/parse-file",
        files={"file": ("expenses.xlsx", _build_xlsx_bytes(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert res.status_code == 401


def test_unauthenticated_upload_is_rejected_before_body_is_read(monkeypatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")

    def unread_body():
        raise AssertionError("The unauthenticated upload body must not be read.")
        yield b""

    with TestClient(app) as client:
        response = client.post(
            "/parse-file",
            content=unread_body(),
            headers={"Content-Type": "multipart/form-data; boundary=fixture"},
        )
    assert response.status_code == 401


def test_parse_xlsx_docx_and_pdf(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-secret-xyz"}

    xlsx_res = client.post(
        "/parse-file",
        headers=headers,
        files={"file": ("expenses.xlsx", _build_xlsx_bytes(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert xlsx_res.status_code == 200, xlsx_res.text
    xlsx_data = xlsx_res.json()
    assert xlsx_data["format"] == "xlsx"
    assert xlsx_data["rowCount"] == 2
    assert "CloudHost" in xlsx_data["csvText"]

    docx_res = client.post(
        "/parse-file",
        headers=headers,
        files={"file": ("policy.docx", _build_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert docx_res.status_code == 200, docx_res.text
    docx_data = docx_res.json()
    assert docx_data["format"] == "docx"
    assert "14 days" in docx_data["text"]
    assert "Starter Plan,15000" in docx_data["csvText"]
    assert docx_data["rowCount"] == 2

    pdf_res = client.post(
        "/parse-file",
        headers=headers,
        files={"file": ("policy.pdf", _build_pdf_bytes(), "application/pdf")},
    )
    assert pdf_res.status_code == 200, pdf_res.text
    pdf_data = pdf_res.json()
    assert pdf_data["format"] == "pdf"
    assert pdf_data["pageCount"] == 1
    assert "Astras AI Enterprise Policy Document" in pdf_data["text"]


def test_validate_zip_archive_checks_streamed_bytes() -> None:
    import zipfile

    import pytest

    from app.services.file_parser import _validate_zip_archive

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        # Highly compressible payload exceeds MAX_ZIP_COMPRESSION_RATIO (50x)
        zf.writestr("bomb.xml", "A" * 200_000)
    with pytest.raises(ValueError, match="compression ratio"):
        _validate_zip_archive(buf.getvalue())


def test_parse_file_rejects_unsupported_and_empty(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-secret-xyz"}

    bad_res = client.post(
        "/parse-file",
        headers=headers,
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_res.status_code == 400

    empty_res = client.post(
        "/parse-file",
        headers=headers,
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_res.status_code == 400


def test_timed_out_parser_holds_its_slot_until_worker_exits(monkeypatch) -> None:
    from threading import BoundedSemaphore, Event

    from app.routers import file_parser

    release_worker = Event()
    started = Event()

    def slow_parser(_raw: bytes) -> dict:
        started.set()
        release_worker.wait(timeout=5)
        return {"text": "parsed"}

    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    monkeypatch.setattr(file_parser, "_PARSE_SLOTS", BoundedSemaphore(1))
    monkeypatch.setattr(file_parser, "PARSE_TIMEOUT_SECONDS", 0.1)
    monkeypatch.setattr(file_parser, "parse_pdf_bytes", slow_parser)
    headers = {"X-Internal-Secret": "test-secret-xyz"}
    files = {"file": ("fixture.pdf", b"fixture", "application/pdf")}

    with TestClient(app) as client:
        try:
            first = client.post("/parse-file", headers=headers, files=files)
            assert started.is_set()
            assert first.status_code == 504
            second = client.post("/parse-file", headers=headers, files=files)
            assert second.status_code == 503
            assert second.headers["retry-after"] == "2"
        finally:
            release_worker.set()

    with TestClient(app) as client:
        assert client.post("/parse-file", headers=headers, files=files).status_code == 200
