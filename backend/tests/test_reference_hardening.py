import asyncio

import httpx
import pytest

from app.services import scraper
from app.services.url_safety import is_public_ip


def test_reference_connects_to_the_vetted_ip_and_preserves_host_and_sni(monkeypatch) -> None:
    real_client = httpx.AsyncClient
    resolved = []

    def resolve(host: str) -> str:
        resolved.append(host)
        return "2001:4860::8888" if host == "first.example" else "8.8.8.8"

    async def no_cache(*_args):
        return None

    def respond(request: httpx.Request) -> httpx.Response:
        hostname = request.extensions["sni_hostname"]
        assert request.headers["host"] == hostname
        if hostname == "first.example":
            assert request.url.host == "2001:4860::8888"
            return httpx.Response(302, headers={"Location": "https://second.example/"})
        assert request.url.host == "8.8.8.8"
        html = b"<html><head><title>Reference</title></head><body>" + b"Example " * 20 + b"</body></html>"
        return httpx.Response(200, headers={"Content-Type": "text/html"}, stream=httpx.ByteStream(html))

    def client(**options):
        assert options["trust_env"] is False
        assert options["follow_redirects"] is False
        return real_client(transport=httpx.MockTransport(respond), **options)

    monkeypatch.setattr(scraper, "cache_get_json", no_cache)
    monkeypatch.setattr(scraper, "cache_set_json", no_cache)
    monkeypatch.setattr(scraper, "resolve_public_host_sync", resolve)
    monkeypatch.setattr(httpx, "AsyncClient", client)

    summary, note = asyncio.run(scraper.fetch_reference_summary("https://first.example/"))
    assert note is None
    assert summary and summary.title == "Reference"
    assert summary.url == "https://second.example/"
    assert resolved == ["first.example", "second.example"]


@pytest.mark.parametrize("address", ["127.0.0.1", "169.254.169.254", "::1", "2002::1", "fec0::1", "192.88.99.1"])
def test_special_use_addresses_are_not_admitted(address: str) -> None:
    assert not is_public_ip(address)
