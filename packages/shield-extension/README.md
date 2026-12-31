# Astras AI Shield — Chrome / Edge Paste Guard (Manifest V3)

100% browser-local extension that intercepts pastes on **ChatGPT (`chatgpt.com`)**, **Claude (`claude.ai`)**, and **Gemini (`gemini.google.com`)** and redacts Aadhaar (incl. Indic digits), PAN, GSTIN, UPI handles, phones, emails, JWTs, API keys, and private keys **before text enters the prompt box**.

## Privacy Guarantees
- **Zero network calls** — no `fetch`, no `XMLHttpRequest`, no analytics, no remote scripts.
- **Minimal permissions** — `storage` only (mode + aggregate count, **never** clipboard text) and host access restricted strictly to the 3 AI chat domains (no `<all_urls>`).
- **Modes:** `Auto-Redact` (default), `Warn Only`, or `Off`.

## Load Unpacked Locally (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `packages/shield-extension/`.
4. Open ChatGPT, Claude, or Gemini and paste a synthetic sample (e.g., `Aadhaar 2341 2341 2341, UPI demo@okaxis`).

> Note: Not published to the Chrome Web Store. Always test with synthetic data first.
