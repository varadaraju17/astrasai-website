# Phase 2 Plan — Subdomain Split (`astrasai.in` vs `app.astrasai.in`)

Phase 1 already separates the **Agency Marketing Website** from the **AI Workspace OS** inside the same repository using route-scoped app chrome (`Navbar`, `Footer`, and `AskAIWidget` are hidden on `/workspace/*`, replaced by the full-screen `WorkspaceShell` App Shell).

When ready to expose the AI Ecosystem on its own dedicated subdomain (`https://app.astrasai.in`) at **₹0** on the same Vercel project:

1. **DNS (Hostinger):** add `CNAME app` → `cname.vercel-dns.com`.
2. **Vercel Domains:** attach `app.astrasai.in` to the existing `astrasai-website` project (Production).
3. **Host Rewrite (`next.config.mjs` / `src/proxy.ts`):**
   - Requests to `app.astrasai.in/` rewrite internally to `/workspace`.
   - Keep `astrasai.in/workspace/*` working (or redirect to `app.astrasai.in/*` once cookies & OAuth are verified).
4. **Firebase Auth & Cookies:**
   - Add `app.astrasai.in` to Firebase Authentication → Authorized domains (`astras-ai-main`).
   - Add `https://app.astrasai.in` to `PROD_ALLOWED_ORIGINS` in `src/lib/security/http.ts`.
   - Set `__astras_session` & `astras_mfa` cookie `domain: '.astrasai.in'` **only** when `VERCEL_ENV === 'production'` (never on localhost/Preview).
5. **Rollback:** remove the host redirect and cookie `domain` attribute — both paths remain intact in the same deployment.
