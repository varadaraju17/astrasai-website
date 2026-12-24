from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.html_sanitizer import sanitize_generated_html
from app.services.prompt import extract_html_document, normalize_hex
from app.services.scraper import extract_reference_summary
from app.services.url_safety import assert_public_host_sync, is_public_ip, normalize_url

client = TestClient(app)
TEST_SECRET = "test-internal-secret-value-1234"


def test_health_endpoint() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "astras-ai-fastapi"
    assert "gemini" in body["providers"]
    assert "X-Request-Id" in res.headers


def test_ssrf_blocks_private_and_metadata_ips() -> None:
    assert is_public_ip("127.0.0.1") is False
    assert is_public_ip("10.0.0.1") is False
    assert is_public_ip("172.16.5.1") is False
    assert is_public_ip("192.168.1.1") is False
    assert is_public_ip("169.254.169.254") is False
    assert is_public_ip("::1") is False
    assert is_public_ip("::ffff:127.0.0.1") is False
    assert is_public_ip("::ffff:7f00:1") is False
    assert is_public_ip("fc00::1") is False
    assert is_public_ip("8.8.8.8") is True
    assert assert_public_host_sync("localhost") is False
    assert assert_public_host_sync("internal.local") is False
    assert assert_public_host_sync("metadata.google.internal") is False


def test_normalize_url_validation() -> None:
    assert normalize_url("") == (None, False)
    assert normalize_url("javascript:alert(1)") == (None, True)
    assert normalize_url("https://user:pass@example.com") == (None, True)
    assert normalize_url("https://example.com:8443/") == (None, True)
    url, invalid = normalize_url("example.com")
    assert invalid is False
    assert url == "https://example.com"


def test_extract_reference_summary_strips_scripts_and_collects_metadata() -> None:
    sample = """
    <html><head>
      <title>Acme Studio</title>
      <meta name="description" content="Modern web design studio">
      <style>body { color: #059669; background: #10b981; }</style>
    </head><body>
      <script>alert('xss')</script>
      <nav><a href="#services">Services</a><a href="#about">About</a></nav>
      <h1>Build Faster</h1>
      <h2>Our Offerings</h2>
      <p>We design fast responsive websites and AI workflows for ambitious teams.</p>
    </body></html>
    """
    summary = extract_reference_summary(sample, "https://acme.example")
    assert summary is not None
    assert summary.title == "Acme Studio"
    assert summary.metaDescription == "Modern web design studio"
    assert "Services" in summary.navItems
    assert "Build Faster" in summary.headings
    assert "#059669" in summary.colorHints
    assert "alert('xss')" not in summary.bodyExcerpt


def test_extract_html_document_strips_fences_and_injects_interceptor() -> None:
    raw = (
        "```html\n<!DOCTYPE html><html><head><title>Demo</title></head><body>"
        + ("<section id='services'><h1>Hello World</h1></section>" * 15)
        + "</body></html>\n```"
    )
    html = extract_html_document(raw)
    assert html is not None
    assert html.startswith("<!DOCTYPE html>")
    assert html.endswith("</html>")
    assert "```" not in html
    assert "__preview_toast__" in html


def test_html_sanitizer_strips_malicious_markup() -> None:
    dirty = """<!DOCTYPE html><html><head>
      <script src="https://cdn.tailwindcss.com"></script>
      <script src="https://evil.example/payload.js"></script>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
      <base href="https://phish.example/">
      <meta http-equiv="refresh" content="0;url=https://phish.example">
    </head><body>
      <iframe src="https://evil.example/frame"></iframe>
      <img src="https://tracker.example/p.gif">
      <form action="https://phish.example/steal"></form>
      <a href="javascript:alert(1)">Bad</a>
    </body></html>"""
    clean = sanitize_generated_html(dirty)
    assert "https://cdn.tailwindcss.com" in clean
    assert "https://fonts.googleapis.com" in clean
    assert "evil.example" not in clean
    assert "tracker.example" not in clean
    assert "phish.example" not in clean
    assert "javascript:" not in clean
    assert "<iframe" not in clean


def test_normalize_hex() -> None:
    assert normalize_hex("#ABCDEF", "#2563eb") == "#abcdef"
    assert normalize_hex("invalid", "#2563eb") == "#2563eb"


def test_internal_secret_fails_closed_when_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("FASTAPI_SHARED_SECRET", raising=False)
    monkeypatch.setenv("ENV", "production")
    res = client.post("/api/v1/extract-site", json={"url": "https://example.com"})
    assert res.status_code == 503


def test_internal_secret_rejects_wrong_header(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", TEST_SECRET)
    res = client.post(
        "/api/v1/extract-site",
        headers={"X-Internal-Secret": "wrong-secret"},
        json={"url": "https://example.com"},
    )
    assert res.status_code == 401


def test_extract_site_rejects_bad_scheme(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", TEST_SECRET)
    res = client.post(
        "/api/v1/extract-site",
        headers={"X-Internal-Secret": TEST_SECRET},
        json={"url": "javascript:alert(1)"},
    )
    assert res.status_code == 400


def test_extract_site_blocks_localhost(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", TEST_SECRET)
    res = client.post(
        "/api/v1/extract-site",
        headers={"X-Internal-Secret": TEST_SECRET},
        json={"url": "http://127.0.0.1:8000/health"},
    )
    assert res.status_code == 400
    assert "valid http(s)" in res.json()["detail"]


def test_extract_site_blocks_metadata_ip(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("FASTAPI_SHARED_SECRET", TEST_SECRET)
    res = client.post(
        "/api/v1/extract-site",
        headers={"X-Internal-Secret": TEST_SECRET},
        json={"url": "http://169.254.169.254/latest/meta-data/"},
    )
    assert res.status_code == 422
    assert res.json()["status"] == "unavailable"


def test_docs_disabled_by_default_in_production() -> None:
    res = client.get("/docs")
    assert res.status_code == 404
