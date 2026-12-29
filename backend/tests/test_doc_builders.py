from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.doc_builders import DocDocument, DocSection, DocTable, build_csv_bytes


def _sample_doc() -> dict:
    return {
        "title": "Quarterly Report",
        "subtitle": "Executive Summary",
        "sections": [
            {
                "heading": "Overview",
                "paragraphs": ["Revenue grew consistently across all regions."],
                "bullets": ["Retention reached 94%", "Zero critical incidents"],
                "table": {
                    "headers": ["Name", "Value"],
                    "rows": [["Alice", "=cmd|'/c calc'!A0"], ["Bob", "100"]],
                },
            }
        ],
    }


def test_build_csv_bytes_neutralizes_formula_injection() -> None:
    doc = DocDocument(
        title="Quarterly Report",
        sections=[
            DocSection(
                heading="Table",
                table=DocTable(
                    headers=["Name", "Value"],
                    rows=[["Alice", "=cmd|'/c calc'!A0"], ["Bob", "100"]],
                ),
            )
        ],
    )
    output = build_csv_bytes(doc).decode("utf-8")
    assert "'=cmd" in output
    assert "Bob,100" in output


def test_export_doc_requires_internal_secret(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    client = TestClient(app)
    res = client.post("/export-doc", json={"format": "pdf", "document": _sample_doc()})
    assert res.status_code == 401


def test_export_doc_generates_all_binary_formats(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-secret-xyz"}
    for fmt, prefix in [
        ("pdf", b"%PDF"),
        ("xlsx", b"PK"),
        ("docx", b"PK"),
        ("pptx", b"PK"),
        ("csv", b"Name,Value"),
    ]:
        res = client.post("/export-doc", headers=headers, json={"format": fmt, "document": _sample_doc()})
        assert res.status_code == 200, f"{fmt} failed with {res.status_code}: {res.text}"
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.content.startswith(prefix), f"{fmt} unexpected magic bytes"


def test_export_rejects_unauthenticated_requests_before_reading_body(monkeypatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")

    def unread_body():
        raise AssertionError("Unauthenticated export body must not be read.")
        yield b""

    with TestClient(app) as client:
        response = client.post(
            "/export-doc", content=unread_body(), headers={"Content-Type": "application/json"}
        )
    assert response.status_code == 401


def test_export_timeout_does_not_release_running_worker_slot(monkeypatch) -> None:
    from threading import BoundedSemaphore, Event

    from app.routers import doc_studio

    started = Event()
    release = Event()

    def slow_builder(_doc: DocDocument) -> bytes:
        started.set()
        release.wait(timeout=5)
        return b"Name,Value\n"

    monkeypatch.setenv("FASTAPI_SHARED_SECRET", "test-secret-xyz")
    monkeypatch.setattr(doc_studio, "_EXPORT_SLOTS", BoundedSemaphore(1))
    monkeypatch.setattr(doc_studio, "DOC_BUILD_TIMEOUT_SECONDS", 0.1)
    monkeypatch.setitem(doc_studio._BUILDERS, "csv", slow_builder)
    payload = {"format": "csv", "document": _sample_doc()}
    headers = {"X-Internal-Secret": "test-secret-xyz"}

    with TestClient(app) as client:
        try:
            assert client.post("/export-doc", headers=headers, json=payload).status_code == 504
            assert started.is_set()
            busy = client.post("/export-doc", headers=headers, json=payload)
            assert busy.status_code == 503
            assert busy.headers["retry-after"] == "2"
        finally:
            release.set()
    with TestClient(app) as client:
        assert client.post("/export-doc", headers=headers, json=payload).status_code == 200
