from __future__ import annotations

import asyncio
import codecs
import ipaddress
import re
from collections import Counter
from typing import List, Optional, Tuple
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup

from app.core.config import MAX_REF_HTML_BYTES, MAX_REF_REDIRECTS
from app.schemas.demo import ReferenceSummary
from app.services.cache import build_cache_key, cache_get_json, cache_set_json, hash_cache_key
from app.services.url_safety import is_allowed_reference_url, resolve_public_host_sync

COLOR_FIND_RE = re.compile(r"#[0-9a-fA-F]{6}\b")
CHARSET_RE = re.compile(r"""charset\s*=\s*["']?([a-zA-Z0-9._-]+)["']?""", re.IGNORECASE)
REF_CACHE_TTL_SECONDS = 3600
MAX_LOCATION_LENGTH = 2048
MAX_BODY_EXCERPT_CHARS = 3500


def _is_ip_literal(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def _detect_charset(content_type: str) -> str:
    match = CHARSET_RE.search(content_type)
    if not match:
        return "utf-8"
    candidate = match.group(1).strip()
    try:
        codecs.lookup(candidate)
        return candidate
    except LookupError:
        return "utf-8"


def extract_reference_summary(raw_html: str, url: str) -> Optional[ReferenceSummary]:
    if len(raw_html) < 100:
        return None

    color_counts = Counter(
        c.lower() for c in COLOR_FIND_RE.findall(raw_html) if c.lower() not in ("#ffffff", "#000000")
    )
    color_hints = [hex_code for hex_code, _ in color_counts.most_common(5)]

    soup = BeautifulSoup(raw_html, "html.parser")
    title = (soup.title.get_text(" ", strip=True) if soup.title else "")[:140]

    meta_desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
    meta_description = str(meta_desc_tag.get("content", "")).strip()[:260] if meta_desc_tag else ""

    for noisy in soup.find_all(["script", "style", "noscript", "svg"]):
        noisy.decompose()

    nav_items: List[str] = []
    nav_tag = soup.find("nav")
    if nav_tag:
        for anchor in nav_tag.find_all("a"):
            label = anchor.get_text(" ", strip=True)[:40]
            if label and label not in nav_items:
                nav_items.append(label)
            if len(nav_items) >= 8:
                break

    headings: List[str] = []
    for h_tag in soup.find_all(["h1", "h2", "h3"]):
        text = h_tag.get_text(" ", strip=True)[:120]
        if text and text not in headings:
            headings.append(text)
        if len(headings) >= 12:
            break

    content_node = soup.find("main") or soup.body or soup
    body_text = re.sub(r"\s+", " ", content_node.get_text(" ", strip=True))[
        :MAX_BODY_EXCERPT_CHARS
    ]

    return ReferenceSummary(
        url=url,
        title=title,
        metaDescription=meta_description,
        headings=headings,
        navItems=nav_items,
        colorHints=color_hints,
        bodyExcerpt=body_text,
    )


async def fetch_reference_summary(
    start_url: str,
) -> Tuple[Optional[ReferenceSummary], Optional[str]]:
    cache_key = build_cache_key("ref-v23", hash_cache_key(start_url))
    cached = await cache_get_json(cache_key)
    if isinstance(cached, dict):
        try:
            return ReferenceSummary.model_validate(cached), None
        except Exception:
            pass

    current_url = start_url
    headers = {
        "User-Agent": "AstrasAI-PreviewBot/1.0 (+https://astrasai.in)",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Encoding": "identity",
    }

    # Pooling by the dial address could reuse a TLS session for a different hostname.
    async with httpx.AsyncClient(
        timeout=6.0,
        follow_redirects=False,
        trust_env=False,
        limits=httpx.Limits(max_keepalive_connections=0),
    ) as client:
        for hop in range(MAX_REF_REDIRECTS + 1):
            if not is_allowed_reference_url(current_url):
                return None, "Invalid reference URL."
            try:
                parsed = httpx.URL(current_url)
                hostname = parsed.raw_host.decode("ascii").rstrip(".")
            except (httpx.InvalidURL, ValueError):
                return None, "Invalid reference URL."
            pinned_ip = await asyncio.to_thread(resolve_public_host_sync, hostname)
            if not pinned_ip:
                return (
                    None,
                    "Reference URL must point to a public website (private or local addresses are blocked). Generated from your brief instead.",
                )

            try:
                host = f"[{hostname}]" if ":" in hostname else hostname
                if parsed.port is not None:
                    host = f"{host}:{parsed.port}"
                extensions = {} if _is_ip_literal(hostname) else {"sni_hostname": hostname}
                async with client.stream(
                    "GET",
                    parsed.copy_with(host=pinned_ip),
                    headers={**headers, "Host": host},
                    extensions=extensions,
                ) as res:
                    if 300 <= res.status_code < 400:
                        location = res.headers.get("location")
                        if not location or len(location) > MAX_LOCATION_LENGTH or hop == MAX_REF_REDIRECTS:
                            return (
                                None,
                                "Reference website redirected too many times. Generated from your brief instead.",
                            )
                        current_url = urljoin(current_url, location)
                        continue

                    if res.status_code >= 400:
                        return (
                            None,
                            f"Reference website returned HTTP {res.status_code}. Generated from your brief instead.",
                        )

                    raw_content_type = res.headers.get("content-type", "")
                    content_type = raw_content_type.lower()
                    if (
                        "text/html" not in content_type
                        and "application/xhtml+xml" not in content_type
                    ):
                        return (
                            None,
                            "Reference URL did not return an HTML webpage. Generated from your brief instead.",
                        )

                    chunks: List[bytes] = []
                    total = 0
                    if res.headers.get("content-encoding", "identity").lower() != "identity":
                        return None, "Reference website returned unsupported content encoding."
                    async for chunk in res.aiter_raw(chunk_size=16 * 1024):
                        total += len(chunk)
                        if total > MAX_REF_HTML_BYTES:
                            return None, "Reference website exceeded the permitted response size."
                        chunks.append(chunk)
                    charset = _detect_charset(raw_content_type)
                    raw_html = b"".join(chunks).decode(charset, errors="ignore")
            except (httpx.HTTPError, ValueError):
                return (
                    None,
                    "Could not reach the reference website (timed out or blocked). Generated from your brief instead.",
                )

            summary = await asyncio.to_thread(extract_reference_summary, raw_html, current_url)
            if not summary:
                return (
                    None,
                    "Reference website returned very little HTML content. Generated from your brief instead.",
                )
            await cache_set_json(cache_key, summary.model_dump(), REF_CACHE_TTL_SECONDS)
            return summary, None

    return None, "Could not read reference website. Generated from your brief instead."
