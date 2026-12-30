# Astras AI Shield — Detection Specification (`v1.0.0`)

Pure zero-LLM TypeScript engine in `src/lib/shield/` with pure-Python parity in `backend/app/core/shield_policy.py`.

## Normalization (`normalization/unicode.ts`)
- Maps **Devanagari** (`०-९`), **Kannada** (`೦-೯`), **Telugu** (`౦-౯`), **Tamil** (`௦-௯`), Gurmukhi, Gujarati, Odia, Malayalam, Bengali digits → ASCII `0–9`.
- Maps **full-width ASCII** (`０-９`, `Ａ-Ｚ`, `ａ-ｚ`, symbols) → standard ASCII.
- Strips zero-width/bidi/tag invisible characters (`U+200B..U+200F`, `U+202A..U+202E`, `U+2060..U+206F`, `U+034F`, `U+180E`, `U+00AD`, `U+FEFF`, `U+E0000..U+E007F`).
- Maintains exact UTF-16 `origStarts[]` and `origEnds[]` mapping every span back to the original unmodified string.

## Entity Detectors & Overlap Priority
| Priority | Entity | Rule / Validation |
|---:|---|---|
| 100 | `private_key` | PEM private key blocks |
| 98 | `jwt` | 3-segment base64url JWT (`eyJ...`) |
| 96 | `api_key` | `sk-`, `AIza`, `gsk_`, `AKIA`, `ghp_`, `cfat_`, `xoxb`, `rk_live_` |
| 92 | `gstin` | 15-char state + PAN + entity + `Z` + **Base-36 Mod-36 checksum** (wins over embedded PAN) |
| 90 | `aadhaar` | 12-digit `[2-9]` grouped/contiguous: Verhoeff checksum OR multilingual context label (`aadhaar`/`aadhar`/`आधार`/`ಆಧಾರ್`/`UIDAI`) |
| 86 | `pan` | `[A-Z]{5}\d{4}[A-Z]` with entity-type 4th char OR multilingual label |
| 85 | `card_number` | 13–19 digits passing Luhn checksum |
| 84 | `upi` | Maintained NPCI PSP handles (no TLD dot) OR UPI context cue (`upi`, `vpa`, `gpay`, `phonepe`, `paytm`, `ಭೀಮ್`, `यूपीआई`) |
| 82 | `otp_pin`, `password` | Explicit multilingual label + value |
| 78 | `bank_account` | Context-gated 9–18 digits (`a/c`, `account`, `खाता`, `ಖಾತೆ`) |
| 76 | `ssn` | `DDD-DD-DDDD` |
| 72 | `passport`, `voter_id` | Context-gated formats |
| 70 | `email` | RFC-lite email (enabled by default in `india-strict`) |
| 65 | `phone` | Indian mobile (`+91`/`0`/bare `[6-9]`) + explicit E.164/delimited international; skips `Order #`, `Invoice #`, `Build #` |
| 60 | `ifsc` | Opt-in or labelled in `india-strict` |
| 50 | `ipv4` | Opt-in via `redactIpv4` |

## Known Honest Limitations
- Synthetic template benchmark (`660` cases) is **not** a real-world human-annotated corpus.
- Free-text person names, street addresses, and dates of birth are **not** detected in v1.0.0 (no Presidio/spaCy/PyTorch NER installed under ₹0 limits).
- Masking (`XXXX XXXX 2341`) is for authorised local display only — never claim it is anonymisation.
- Reversible tokenisation remains disabled until reviewed key lifecycle fits budget.
