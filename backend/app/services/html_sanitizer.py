from __future__ import annotations

import re

ALLOWED_SCRIPT_SRC_RE = re.compile(r"^https://cdn\.tailwindcss\.com(?:[/?#].*)?$", re.IGNORECASE)
ALLOWED_LINK_HREF_RE = re.compile(
    r"^https://(?:fonts\.googleapis\.com|fonts\.gstatic\.com)(?:[/?#].*)?$", re.IGNORECASE
)
UNSAFE_URI_RE = re.compile(r"^(?:javascript|vbscript):|^data:\s*text/html", re.IGNORECASE)
DANGEROUS_CONTAINER_RE = re.compile(
    r"<(iframe|frame|frameset|object|embed|applet)\b[\s\S]*?(?:</\1\s*>|/>|>)",
    re.IGNORECASE,
)
BASE_TAG_RE = re.compile(r"<base\b[^>]*>", re.IGNORECASE)
META_REFRESH_RE = re.compile(
    r"<meta\b[^>]*http-equiv\s*=\s*[\"']?refresh[\"']?[^>]*>", re.IGNORECASE
)
SCRIPT_TAG_RE = re.compile(r"<script\b([^>]*)>([\s\S]*?)</script>", re.IGNORECASE)
LINK_TAG_RE = re.compile(r"<link\b([^>]*)>", re.IGNORECASE)
IMG_TAG_RE = re.compile(r"<img\b([^>]*)>", re.IGNORECASE)
ATTR_SRC_RE = re.compile(r"\bsrc\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))", re.IGNORECASE)
ATTR_HREF_RE = re.compile(r"\bhref\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))", re.IGNORECASE)
ACTION_ATTR_RE = re.compile(
    r"\b(action|formaction)\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE
)
URI_ATTR_RE = re.compile(r"\b(href|src)\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", re.IGNORECASE)
ALLOWED_DATA_IMG_RE = re.compile(r"^data:image/(?:svg\+xml|png|jpeg|webp);", re.IGNORECASE)


def _extract_attr(match: re.Match[str]) -> str:
    return (match.group(1) or match.group(2) or match.group(3) or "").strip()


def sanitize_generated_html(raw_html: str) -> str:
    html = DANGEROUS_CONTAINER_RE.sub("", raw_html)
    html = BASE_TAG_RE.sub("", html)
    html = META_REFRESH_RE.sub("", html)

    def _filter_script(m: re.Match[str]) -> str:
        src_match = ATTR_SRC_RE.search(m.group(1))
        if not src_match:
            return m.group(0)
        return m.group(0) if ALLOWED_SCRIPT_SRC_RE.match(_extract_attr(src_match)) else ""

    def _filter_link(m: re.Match[str]) -> str:
        href_match = ATTR_HREF_RE.search(m.group(1))
        if not href_match:
            return ""
        return m.group(0) if ALLOWED_LINK_HREF_RE.match(_extract_attr(href_match)) else ""

    def _filter_img(m: re.Match[str]) -> str:
        src_match = ATTR_SRC_RE.search(m.group(1))
        if not src_match:
            return ""
        return m.group(0) if ALLOWED_DATA_IMG_RE.match(_extract_attr(src_match)) else ""

    def _filter_uri(m: re.Match[str]) -> str:
        val = (m.group(2) or m.group(3) or "").strip()
        if UNSAFE_URI_RE.match(val):
            return f'{m.group(1)}="#"'
        return m.group(0)

    html = SCRIPT_TAG_RE.sub(_filter_script, html)
    html = LINK_TAG_RE.sub(_filter_link, html)
    html = IMG_TAG_RE.sub(_filter_img, html)
    html = ACTION_ATTR_RE.sub(r'\1="#"', html)
    html = URI_ATTR_RE.sub(_filter_uri, html)
    return html


STYLE_TAG_RE = re.compile(r"<style\b[\s\S]*?</style>", re.IGNORECASE)
JSX_LEAK_RE = re.compile(
    r"\{\s*\[[\s\S]{0,2000}?\.map\s*\(|\bclassName\s*=|\bkey\s*=\s*\{[^}]+\}|>\s*\{[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*\}\s*<"
)


def has_jsx_leak(html: str) -> bool:
    markup_only = SCRIPT_TAG_RE.sub(" ", html)
    markup_only = STYLE_TAG_RE.sub(" ", markup_only)
    return bool(JSX_LEAK_RE.search(markup_only))


def validate_preview_html_structure(html: str) -> bool:
    if not re.search(r"<!doctype\s+html", html, re.IGNORECASE):
        return False
    if not re.search(r"</html>", html, re.IGNORECASE):
        return False
    if len(html) < 400:
        return False
    if has_jsx_leak(html):
        return False
    section_hits = sum(
        1
        for section_id in ("services", "about", "contact")
        if re.search(rf"\bid\s*=\s*[\"']{section_id}[\"']", html, re.IGNORECASE)
    )
    if section_hits < 1 and not re.search(r"<section\b", html, re.IGNORECASE):
        return False
    return True
