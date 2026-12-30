from __future__ import annotations

from app.core.shield_policy import is_valid_gstin, redact_outbound_text


def _build_gstin(first14: str) -> str:
    b36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    total = 0
    for i, ch in enumerate(first14):
        p = b36.index(ch) * (1 if i % 2 == 0 else 2)
        total += p // 36 + p % 36
    return first14 + b36[(36 - (total % 36)) % 36]


def test_python_shield_closes_all_7_baseline_cases() -> None:
    cases = [
        ("Aadhaar: 2341 2341 2341", "aadhaar"),
        ("ಆಧಾರ್: ೨೩೪೧ ೨೩೪೧ ೨೩೪೧", "aadhaar"),
        ("PAN ABCDE1234F", "pan"),
        ("Call +91 9876543210", "phone"),
        ("Pay to demo@okaxis", "upi"),
        ("UPI: user.name@upi", "upi"),
        ("Contact hello@example.invalid", "email"),
    ]
    for raw, expected in cases:
        res = redact_outbound_text(raw)
        assert res.text != raw, f"Expected redaction for {raw}"
        assert expected in res.categories, f"Missing {expected} in {res.categories}"


def test_python_shield_gstin_wins_over_pan_and_skips_order_id() -> None:
    gstin = _build_gstin("29ABCDE1234F1Z")
    assert is_valid_gstin(gstin)
    res = redact_outbound_text(f"GSTIN {gstin} Order #20261231001 total ₹4500")
    assert res.categories.get("gstin") == 1
    assert "pan" not in res.categories
    assert "phone" not in res.categories
    assert "20261231001" in res.text


def test_python_shield_protect_outbound_prompt_and_parity() -> None:
    from app.core.shield_policy import protect_outbound_prompt

    # High-risk secret blocked when requested
    blocked = protect_outbound_prompt(
        "Token cfat_1234567890abcdefghij12345", block_high_risk_secrets=True
    )
    assert blocked.allowed is False
    assert blocked.blocked is True
    assert blocked.protected_text == ""
    assert blocked.categories.get("api_key") == 1

    # Synced PSP handle + Telugu Aadhaar cue + Tamil OTP cue
    telugu_tamil = protect_outbound_prompt(
        "ఆధార్ ౨౩౪౧ ౨౩౪౧ ౨౩౪౧ · pay demo@fampay · ஓடிபி 482910"
    )
    assert telugu_tamil.allowed is True
    assert telugu_tamil.categories.get("aadhaar") == 1
    assert telugu_tamil.categories.get("upi") == 1
    assert telugu_tamil.categories.get("otp_pin") == 1
    assert "demo@fampay" not in telugu_tamil.protected_text
    assert "482910" not in telugu_tamil.protected_text

    # ReDoS safety: long digit-and-space run completes instantaneously
    long_digits = protect_outbound_prompt("1 " * 200)
    assert long_digits.allowed is True
