"""Pure-Python Astras AI Shield parity guard (zero extra dependencies, zero LLM calls).

Redacts Indian PII and secrets (Aadhaar incl. Indic digits, PAN, GSTIN Mod-36,
UPI/VPA handles, bank accounts, OTP/PIN/passwords, Indian phones, emails,
Luhn cards, JWTs, API keys, and PEM private keys) before external LLM egress.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

_INVISIBLE_RE = re.compile(
    r"[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u034F\u180E\u00AD\uFEFF\U000E0000-\U000E007F]"
)

_INDIC_ZERO_BASES = (
    0x0966,  # Devanagari
    0x0CE6,  # Kannada
    0x0C66,  # Telugu
    0x0BE6,  # Tamil
    0x0A66,  # Gurmukhi
    0x0AE6,  # Gujarati
    0x0B66,  # Odia
    0x0D66,  # Malayalam
    0x09E6,  # Bengali
)

_VERHOEFF_D = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 2, 3, 4, 0, 6, 7, 8, 9, 5),
    (2, 3, 4, 0, 1, 7, 8, 9, 5, 6),
    (3, 4, 0, 1, 2, 8, 9, 5, 6, 7),
    (4, 0, 1, 2, 3, 9, 5, 6, 7, 8),
    (5, 9, 8, 7, 6, 0, 4, 3, 2, 1),
    (6, 5, 9, 8, 7, 1, 0, 4, 3, 2),
    (7, 6, 5, 9, 8, 2, 1, 0, 4, 3),
    (8, 7, 6, 5, 9, 3, 2, 1, 0, 4),
    (9, 8, 7, 6, 5, 4, 3, 2, 1, 0),
)
_VERHOEFF_P = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 5, 7, 6, 2, 8, 3, 0, 9, 4),
    (5, 8, 0, 3, 7, 9, 6, 1, 4, 2),
    (8, 9, 1, 6, 0, 4, 3, 5, 2, 7),
    (9, 4, 5, 3, 1, 2, 6, 8, 7, 0),
    (4, 2, 8, 6, 5, 7, 3, 9, 0, 1),
    (2, 7, 9, 3, 8, 0, 6, 4, 1, 5),
    (7, 0, 4, 6, 9, 1, 3, 2, 5, 8),
)

_KNOWN_UPI_HANDLES = frozenset(
    {
        "upi", "okhdfcbank", "okicici", "oksbi", "okaxis", "okpaytm",
        "ybl", "ibl", "axl", "ptaxis", "ptyes", "ptsbi", "pthdfc", "paytm",
        "apl", "yapl", "rapl", "waicici", "waaxis", "wahdfcbank", "wasbi",
        "axisb", "axisbank", "yescred", "yescurie", "yesbank", "tapicici",
        "icici", "hdfcbank", "sbi", "airtel", "airtelpaymentsbank",
        "barodampay", "bob", "kotak", "fbl", "federal", "indus",
        "idfcfirst", "idfcbank", "pnb", "cnrb", "unionbank", "hsbc",
        "sc", "citi", "dbs", "rbl", "jio", "postbank", "freecharge",
        "mobikwik", "slice", "jupiteraxis", "fi", "fam", "fampay",
        "naviaxis", "superyes", "pingpay", "imobile", "payzapp",
    }
)

_HIGH_RISK_TYPES = frozenset({"private_key", "api_key", "jwt", "password", "otp_pin"})

_BASE36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
_AADHAAR_CTX = re.compile(
    r"(?:aadhaar|aadhar|adhaar|adhar|uidai|uid|आधार|ಆಧಾರ್|ಆಧಾರ|ಆಧಾರ್|ఆధార్|ஆதார்|aadhaara)", re.I
)
_UPI_CTX = re.compile(r"(?:\bupi\b|\bvpa\b|gpay|phone\s*pe|paytm|bhim|यूपीआई|ಭೀಮ್|ಯುಪಿಐ)", re.I)
_BANK_CTX = re.compile(r"(?:\ba/?c\b|\bacc(?:ount)?\s*(?:no|num|number)?|खाता|ಖಾತೆ)", re.I)
_ORDER_PREFIX = re.compile(r"(?:order|invoice|inv|txn|ref|build|ticket|po|sku|id)\s*[#:=-]?\s*$", re.I)

_PRIVATE_KEY_RE = re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)")
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")
_API_KEY_RE = re.compile(
    r"\b(?:sk-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}"
    r"|ghp_[A-Za-z0-9]{20,}|cfat_[A-Za-z0-9_-]{20,}|xoxb[-_][A-Za-z0-9_-]{20,}|rk_live_[A-Za-z0-9]{16,})\b"
)
_GSTIN_RE = re.compile(r"(?<![A-Z0-9])(?:0[1-9]|[12]\d|3[0-8]|97|99)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z](?![A-Z0-9])", re.I)
_AADHAAR_RE = re.compile(r"(?<!\d)(?:\d{4}[\s-]\d{4}[\s-]\d{4}|\d{12})(?!\d)")
_PAN_RE = re.compile(r"(?<![A-Z0-9])[A-Z]{5}\d{4}[A-Z](?![A-Z0-9])")
_UPI_RE = re.compile(r"(?<![A-Za-z0-9._%+-])([A-Za-z0-9][A-Za-z0-9._-]{1,63})@([A-Za-z][A-Za-z0-9]{1,31})(?![A-Za-z0-9.])")
_EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
_PHONE_IN_RE = re.compile(r"(?<!\d)(?:(?:\+91|0091|91)[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")
_OTP_RE = re.compile(r"(?i)(?:otp|mpin|tpin|pin|cvv|passcode|ओटीपी|ಒಟಿಪಿ|ఓటీపీ|ஓடிபி)\s*(?:is|:|=|-)?\s*(\d{4,8})\b")
_PWD_RE = re.compile(r"(?i)(?:password|passwd|pwd|passcode|पासवर्ड|ಪಾಸ್ವರ್ಡ್)\s*(?:is|:|=)\s*([^\s,;]{4,64})")
_BANK_RE = re.compile(r"(?<!\d)\d{9,18}(?!\d)")
_CARD_RE = re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)")


@dataclass
class ShieldRedaction:
    text: str
    categories: Dict[str, int] = field(default_factory=dict)


@dataclass(frozen=True)
class ShieldEgressResult:
    allowed: bool
    protected_text: str
    categories: Dict[str, int] = field(default_factory=dict)
    blocked: bool = False
    blocked_reason: str = ""


def normalize_indic_digits(text: str) -> str:
    """Normalize Indic/full-width digits and strip zero-width invisibles."""
    cleaned = _INVISIBLE_RE.sub("", text)
    out: List[str] = []
    for ch in cleaned:
        cp = ord(ch)
        mapped = None
        for base in _INDIC_ZERO_BASES:
            if base <= cp <= base + 9:
                mapped = str(cp - base)
                break
        if mapped is None:
            if 0xFF01 <= cp <= 0xFF5E:
                mapped = chr(cp - 0xFEE0)
            else:
                mapped = ch
        out.append(mapped)
    return "".join(out)


def is_valid_verhoeff(raw: str) -> bool:
    digits = re.sub(r"\D", "", raw)
    if len(digits) != 12 or digits[0] in ("0", "1"):
        return False
    c = 0
    for i, ch in enumerate(reversed(digits)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[i % 8][ord(ch) - 48]]
    return c == 0


def is_valid_luhn(raw: str) -> bool:
    digits = re.sub(r"\D", "", raw)
    if not (13 <= len(digits) <= 19):
        return False
    total = 0
    for i, ch in enumerate(reversed(digits)):
        d = ord(ch) - 48
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def is_valid_gstin(raw: str) -> bool:
    g = raw.strip().upper()
    if not _GSTIN_RE.fullmatch(g):
        return False
    total = 0
    for i, ch in enumerate(g[:14]):
        val = _BASE36.index(ch) * (1 if i % 2 == 0 else 2)
        total += val // 36 + val % 36
    check = (36 - (total % 36)) % 36
    return _BASE36[check] == g[14]


def redact_outbound_text(text: str, *, redact_emails: bool = True) -> ShieldRedaction:
    """Deterministically redact Indian PII and secrets before external LLM egress."""
    if not text:
        return ShieldRedaction(text="")
    norm = normalize_indic_digits(text)
    counts: Dict[str, int] = {}

    def bump(cat: str) -> None:
        counts[cat] = counts.get(cat, 0) + 1

    spans: List[Tuple[int, int, int, str]] = []  # (priority, start, end, category)

    for m in _PRIVATE_KEY_RE.finditer(norm):
        spans.append((100, m.start(), m.end(), "private_key"))
    for m in _JWT_RE.finditer(norm):
        spans.append((98, m.start(), m.end(), "jwt"))
    for m in _API_KEY_RE.finditer(norm):
        spans.append((96, m.start(), m.end(), "api_key"))
    for m in _GSTIN_RE.finditer(norm):
        if is_valid_gstin(m.group(0)):
            spans.append((92, m.start(), m.end(), "gstin"))
    for m in _AADHAAR_RE.finditer(norm):
        prefix = norm[max(0, m.start() - 40):m.start()]
        if is_valid_verhoeff(m.group(0)) or _AADHAAR_CTX.search(prefix):
            spans.append((90, m.start(), m.end(), "aadhaar"))
    for m in _PAN_RE.finditer(norm):
        spans.append((86, m.start(), m.end(), "pan"))
    for m in _CARD_RE.finditer(norm):
        if is_valid_luhn(m.group(0)):
            spans.append((85, m.start(), m.end(), "card_number"))
    for m in _UPI_RE.finditer(norm):
        prefix = norm[max(0, m.start() - 36):m.start()]
        if m.group(2).lower() in _KNOWN_UPI_HANDLES or _UPI_CTX.search(prefix):
            spans.append((84, m.start(), m.end(), "upi"))
    for m in _OTP_RE.finditer(norm):
        spans.append((82, m.start(1), m.end(1), "otp_pin"))
    for m in _PWD_RE.finditer(norm):
        spans.append((82, m.start(1), m.end(1), "password"))
    for m in _BANK_RE.finditer(norm):
        prefix = norm[max(0, m.start() - 40):m.start()]
        if _BANK_CTX.search(prefix):
            spans.append((78, m.start(), m.end(), "bank_account"))
    if redact_emails:
        for m in _EMAIL_RE.finditer(norm):
            spans.append((70, m.start(), m.end(), "email"))
    for m in _PHONE_IN_RE.finditer(norm):
        prefix = norm[max(0, m.start() - 16):m.start()]
        if _ORDER_PREFIX.search(prefix) and "+" not in m.group(0):
            continue
        spans.append((65, m.start(), m.end(), "phone"))

    # Overlap resolution (highest priority, then longest span)
    spans.sort(key=lambda s: (-s[0], -(s[2] - s[1]), s[1]))
    accepted: List[Tuple[int, int, str]] = []
    for _, st, en, cat in spans:
        if any(st < ae and en > ast for ast, ae, _ in accepted):
            continue
        accepted.append((st, en, cat))
    accepted.sort(key=lambda x: x[0])

    parts: List[str] = []
    cursor = 0
    for st, en, cat in accepted:
        parts.append(norm[cursor:st])
        bump(cat)
        parts.append(f"[{cat.upper()}_{counts[cat]}]")
        cursor = en
    parts.append(norm[cursor:])
    return ShieldRedaction(text="".join(parts), categories=counts)


def protect_outbound_prompt(
    text: str,
    *,
    block_high_risk_secrets: bool = False,
    redact_emails: bool = True,
) -> ShieldEgressResult:
    """Fail-closed outbound prompt guard mirroring TypeScript egressGuard.ts."""
    if not text:
        return ShieldEgressResult(allowed=True, protected_text="")
    try:
        redaction = redact_outbound_text(text, redact_emails=redact_emails)
        if block_high_risk_secrets and any(cat in _HIGH_RISK_TYPES for cat in redaction.categories):
            return ShieldEgressResult(
                allowed=False,
                protected_text="",
                categories=redaction.categories,
                blocked=True,
                blocked_reason="high_risk_secret_blocked",
            )
        return ShieldEgressResult(
            allowed=True,
            protected_text=redaction.text,
            categories=redaction.categories,
        )
    except Exception:
        return ShieldEgressResult(
            allowed=False,
            protected_text="",
            blocked=True,
            blocked_reason="shield_guard_error",
        )
