from __future__ import annotations

import html as html_lib
import re

ALLOWED_SCRIPT_SRC_RE = re.compile(r"^https://cdn\.tailwindcss\.com(?:[/?#].*)?$", re.IGNORECASE)
ALLOWED_LINK_HREF_RE = re.compile(
    r"^https://(?:fonts\.googleapis\.com|fonts\.gstatic\.com)(?:[/?#].*)?$", re.IGNORECASE
)
UNSAFE_URI_RE = re.compile(r"^(?:javascript|vbscript):|^data:text/html", re.IGNORECASE)
_URI_STRIP_RE = re.compile(r"[\x00-\x20\s]+")

_ATTRS_PATTERN = r"""(?:[^>"']|"[^"]*"|'[^']*')*"""

DANGEROUS_CONTAINER_PAIRED_RE = re.compile(
    rf"<(iframe|frame|frameset|object|embed|applet)\b{_ATTRS_PATTERN}>[\s\S]*?</\1\s*>",
    re.IGNORECASE,
)
DANGEROUS_CONTAINER_TAG_RE = re.compile(
    rf"</?(?:iframe|frame|frameset|object|embed|applet)\b{_ATTRS_PATTERN}/?>",
    re.IGNORECASE,
)
BASE_TAG_RE = re.compile(rf"<base\b{_ATTRS_PATTERN}/?>", re.IGNORECASE)
META_REFRESH_RE = re.compile(
    rf"""<meta\b{_ATTRS_PATTERN}http-equiv\s*=\s*["']?refresh["']?{_ATTRS_PATTERN}/?>""",
    re.IGNORECASE,
)
SCRIPT_TAG_RE = re.compile(
    rf"<script\b({_ATTRS_PATTERN})>([\s\S]*?)</script\s*>",
    re.IGNORECASE,
)
DANGEROUS_INLINE_SCRIPT_RE = re.compile(
    r"\bdocument\s*\.\s*cookie\b"
    r"|\bdocument\s*\.\s*write\s*\("
    r"|\bfetch\s*\("
    r"|\bXMLHttpRequest\b"
    r"|\beval\s*\("
    r"|\bFunction\s*\("
    r"|\bwindow\s*\.\s*top\b"
    r"|\bwindow\s*\.\s*open\s*\("
    r"|\bwindow\s*\[\s*['\"]"
    r"|\b(?:window\s*\.\s*|parent\s*\.\s*|top\s*\.\s*)?location\s*(?:=|\.\s*(?:href\s*=|replace\s*\(|assign\s*\())"
    r"|\bsendBeacon\b"
    r"|\bWebSocket\b"
    r"|\bEventSource\b"
    r"|\blocalStorage\b"
    r"|\bsessionStorage\b"
    r"|\bindexedDB\b"
    r"|\bimport\s*\(",
    re.IGNORECASE,
)
LINK_TAG_RE = re.compile(rf"<link\b({_ATTRS_PATTERN})/?>", re.IGNORECASE)
IMG_TAG_RE = re.compile(rf"<img\b({_ATTRS_PATTERN})/?>", re.IGNORECASE)
ATTR_SRC_RE = re.compile(r"""\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>/]+))""", re.IGNORECASE)
ATTR_HREF_RE = re.compile(r"""\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>/]+))""", re.IGNORECASE)
ACTION_ATTR_RE = re.compile(
    r"""(?:(?<=\s)|(?<=/))(action|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>/]+)""",
    re.IGNORECASE,
)
EVENT_HANDLER_ATTR_RE = re.compile(
    r"""(?:(?<=\s)|(?<=/))on[a-zA-Z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>/]+)""",
    re.IGNORECASE,
)
URI_ATTR_RE = re.compile(
    r"""(?:(?<=\s)|(?<=/))(href|src|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>/]+))""",
    re.IGNORECASE,
)
STYLE_ATTR_RE = re.compile(
    r"""((?:(?<=\s)|(?<=/) )style\s*=\s*)(?:"([^"]*)"|'([^']*)')""".replace(" ", ""),
    re.IGNORECASE,
)
ALLOWED_DATA_IMG_RE = re.compile(r"^data:image/(?:png|jpeg|webp);", re.IGNORECASE)

STYLE_TAG_RE = re.compile(r"<style\b[\s\S]*?</style\s*>", re.IGNORECASE)
STYLE_OPEN_BODY_CLOSE_RE = re.compile(
    rf"(<style\b{_ATTRS_PATTERN}>)([\s\S]*?)(</style\s*>)",
    re.IGNORECASE,
)
CSS_IMPORT_RE = re.compile(
    r"""@import\b(?:\s*(?:url\([^)]*\)|"[^"]*"|'[^']*'|[^;]+))\s*;?""",
    re.IGNORECASE,
)
CSS_EXTERNAL_URL_RE = re.compile(
    r"""url\(\s*["']?\s*(?:https?:|//|javascript:|vbscript:|data:\s*text/html)[^)]*\)""",
    re.IGNORECASE,
)
HTML_OPEN_TAG_RE = re.compile(rf"<[a-zA-Z][a-zA-Z0-9:-]*\b{_ATTRS_PATTERN}/?>")
_BLOCK_MASK_RE = re.compile(
    rf"<script\b{_ATTRS_PATTERN}>[\s\S]*?</script\s*>|<style\b{_ATTRS_PATTERN}>[\s\S]*?</style\s*>",
    re.IGNORECASE,
)


def _extract_attr(match: re.Match[str]) -> str:
    return (match.group(1) or match.group(2) or match.group(3) or "").strip()


def _is_unsafe_uri(raw_val: str) -> bool:
    decoded = raw_val
    for _ in range(2):
        unescaped = html_lib.unescape(decoded)
        if unescaped == decoded:
            break
        decoded = unescaped
    normalized = _URI_STRIP_RE.sub("", decoded)
    return bool(UNSAFE_URI_RE.match(normalized))


def _sanitize_css(css: str) -> str:
    cleaned = CSS_IMPORT_RE.sub("", css)
    cleaned = CSS_EXTERNAL_URL_RE.sub("none", cleaned)
    return cleaned


def _sanitize_tag_attrs(tag_match: re.Match[str]) -> str:
    tag = tag_match.group(0)
    tag = EVENT_HANDLER_ATTR_RE.sub("", tag)
    tag = ACTION_ATTR_RE.sub(r'\1="#"', tag)

    def _filter_uri(m: re.Match[str]) -> str:
        val = m.group(2) if m.group(2) is not None else (
            m.group(3) if m.group(3) is not None else (m.group(4) or "")
        )
        if _is_unsafe_uri(val):
            return f'{m.group(1)}="#"'
        return m.group(0)

    def _filter_style_attr(m: re.Match[str]) -> str:
        prefix = m.group(1)
        if m.group(2) is not None:
            return f'{prefix}"{_sanitize_css(m.group(2))}"'
        return f"{prefix}'{_sanitize_css(m.group(3) or '')}'"

    tag = URI_ATTR_RE.sub(_filter_uri, tag)
    tag = STYLE_ATTR_RE.sub(_filter_style_attr, tag)
    return tag


def sanitize_generated_html(raw_html: str) -> str:
    html = DANGEROUS_CONTAINER_PAIRED_RE.sub("", raw_html)
    html = DANGEROUS_CONTAINER_TAG_RE.sub("", html)
    html = BASE_TAG_RE.sub("", html)
    html = META_REFRESH_RE.sub("", html)

    def _filter_script(m: re.Match[str]) -> str:
        attrs, body = m.group(1), m.group(2)
        src_match = ATTR_SRC_RE.search(attrs)
        clean_attrs = EVENT_HANDLER_ATTR_RE.sub("", attrs)
        if src_match:
            if not ALLOWED_SCRIPT_SRC_RE.match(_extract_attr(src_match)):
                return ""
            return f"<script{clean_attrs}>{body}</script>"
        if DANGEROUS_INLINE_SCRIPT_RE.search(body):
            return ""
        return f"<script{clean_attrs}>{body}</script>"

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

    def _filter_style_block(m: re.Match[str]) -> str:
        open_tag = EVENT_HANDLER_ATTR_RE.sub("", m.group(1))
        return f"{open_tag}{_sanitize_css(m.group(2))}{m.group(3)}"

    html = SCRIPT_TAG_RE.sub(_filter_script, html)
    html = STYLE_OPEN_BODY_CLOSE_RE.sub(_filter_style_block, html)
    html = LINK_TAG_RE.sub(_filter_link, html)
    html = IMG_TAG_RE.sub(_filter_img, html)

    # Mask <script>/<style> bodies so attribute stripping only touches HTML tags.
    saved_blocks: list[str] = []

    def _mask(m: re.Match[str]) -> str:
        idx = len(saved_blocks)
        saved_blocks.append(m.group(0))
        return f"\x00ASTRAS_BLOCK_{idx}\x00"

    masked = _BLOCK_MASK_RE.sub(_mask, html)
    masked = HTML_OPEN_TAG_RE.sub(_sanitize_tag_attrs, masked)
    for idx, block in enumerate(saved_blocks):
        masked = masked.replace(f"\x00ASTRAS_BLOCK_{idx}\x00", block)
    return masked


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
