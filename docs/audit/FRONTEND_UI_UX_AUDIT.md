# Astras AI — Frontend UI/UX Audit (`staging` @ `06c1927`)

---

## 1. Design System Coherence & Global Issues

| Severity | Area & Exact Location | Finding | Recommended Fix |
| --- | --- | --- | --- |
| **P1** | `AskAIWidget.tsx:16-23` | Floating `AskAI` + WhatsApp launchers hide on `/tools/*`, `/agent`, `/demo-preview`, `/admin`, `/dashboard`, `/widget/*` — **but NOT `/workspace/*`**, overlapping `Run Prompt`, `Run Workflow`, `Run Bounded Agent`, and `Run Evaluation Suite` buttons. | Add `pathname.startsWith('/workspace')` to the hide list. |
| **P1** | `DemoPreviewBuilder.tsx:318,393` | Error banner renders only inside `mobileView === 'brief'`; tapping Regenerate/Save/Download on mobile `Live Preview` tab hides failures completely. | Render error banner outside the tab switch (or above `PreviewStage`). |
| **P1** | `WorkflowStudioView.tsx:125-199` | Nodes and edges can be added/deleted/connected, **but cannot be configured** (no inspector UI for `label`, `prompt`, `template`, `conditionContains`, `toolId`, `retries`, or `true`/`false` edge labels); `flowEdges` omits `label: e.label`; `statusColor` omits `skipped`; `409` conflict message hidden when `nodeLogs` empty. | Add compact right-side node/edge config drawer, render `label`, color `skipped`, and always display `finalOutput` on failed/conflict runs. |
| **P2** | `AskAI.tsx`, `ChatMessageItem.tsx`, `ChatWelcome.tsx`, `MarkdownRenderer.tsx` | Legacy blue palette (`#3B82F6`, `#60A5FA`, `#1D4ED8`, `#2563EB`, `sky-*`) clashes with Aurora Porcelain teal (`#0C7C92`, `#18C4D8`, `#07212B`, `#EFF5F7`). | Migrate chat chrome, bubbles, links, and focus rings to Aurora Porcelain teal tokens. |
| **P2** | `AskAI.tsx:188` | Textarea uses `text-[13.5px] sm:text-[14px]` (`< 16px` triggers forced iOS Safari viewport zoom on focus). | Change to `text-base sm:text-[14.5px]`. |
| **P2** | `RagSandboxView.tsx` | No mobile tab toggle between tall Source Library and Chat panel; errors live inside Chat tab form (hidden when viewing `Eval & Trust` / `Deploy`). | Add `Sources \| Chat \| Eval` mobile toggle and lift error banner above tabs. |
| **P2** | `src/styles/globals.css` / `WorkspaceShell.tsx` | Dark mode overrides improved in `06c1927` (`.bg-[#F7FAFB]`, `.bg-[#EDF4F6]`, `.bg-[#EFF5F7]`, `#0C7C92`, `text-rose-700`, `#9A5B10`), **but** `dark_mode` feature flag is still ignored and global `Navbar`/`Footer` stay light; verify rendered computed contrast in automated Playwright axe check. | Gate toggle on flag or document as always-available opt-in; add automated Playwright color-contrast check. |
| **P2** | `next.config.mjs` / Bundle & Component Size | Only **1 `next/dynamic`** import in repo (`AskAIWidget.tsx:8`); `@xyflow/react` + CSS statically bundled. 9 client components exceed 470–1,065 LOC (`RagSandboxView` 1,065, `AgentWorkspace` 878, `VoiceStudioView` 684, `DocStudioView` 636, `InvoiceAuditorStudio` 607, `AgentStudioView` 563, `EnterpriseUI` 503, `WorkflowStudioView` 492, `MarketingStudioView` 473). | Split large studio views into sub-panels; lazy-load `@xyflow/react` and heavy tab panels. |

## 2. Unnecessary UI Elements, Decorative Clutter & Content Issues

- **Excessive decorative numbering [P2]:** `[01]`–`[05]`, `01 / BUILD`–`05 / SCALE`, corner pills `01`–`09`, `01 · Scope`, `01 · Agent`, `01 · Build`, `01 · Philosophy` across `HomePillarsSection.tsx`, `ObsidianHome.tsx`, `Services.tsx`, `Features.tsx`, `about/page.tsx`, `case-studies/page.tsx`, `services/*`. Keep numbering strictly on sequential `PROCESS_STEPS` (`01`–`04`).
- **Over-used `"AI"` prefixes & inconsistent badges [P2]:** `CONTACT_SERVICES` prepends `AI` to all 12 items (`AI Academic Projects`, `AI Career Mentorship`, `AI Profile Makeover`); `/tools/page.tsx` inconsistently marks 3 live tools `'Live'` and 8 `'Ready'`.
- **Unsupported / fabricated claims [P0/P1]:** See `FRONTEND_UI_UX_AUDIT` & `COMPLETE_FEATURE_VERIFICATION.md` (`50+ Apps`, `4.8★`, `300% organic`, `15+ Startups`, `₹1.2Cr+`, `500+ Students`, `100% ATS pass`, `#1 AI Agency`, `0 Security Breaches`, `99.99% Uptime`, `Bank-Grade Security`, `Military-grade encryption`).
- **Redundant tool surfaces to consolidate [P2]:** Merge `/tools/url-inspector` + `/tools/seo-snapshot` (+ `#brand-snapshot`) into one Web & SEO Intelligence Studio passing `?ref=<url>` to `/demo-preview`; optionally nest Image Studio inside Creative & Marketing Studio; unify `/tools/rag-sandbox` and `/workspace` Knowledge Hub.

## 3. Studio-by-Studio Defect Checklist

- **Doc Studio (`DocStudioView.tsx`):** Dropzone text `"up to 3 MB"` (`:386`) vs `2_200_000` byte check (`:86`); `handleExport` (`:198-230`) has no `catch`; table silently truncates at 30 rows (`:583`).
- **Image Studio (`ImageStudioView.tsx`):** Single-line `<input>` (`:389`), no Abort/Clear/persistence, silent clipboard catch (`:216`).
- **Invoice Auditor (`InvoiceAuditorStudio.tsx`):** `recurringVendors.estimatedAnnual` (`:521`) prints raw number with no currency symbol/code; silent clipboard catch (`:238`).
- **Marketing Studio (`MarketingStudioView.tsx`, `PosterDesignerPanel.tsx`):** Switching tabs preserves stale `result`; success message styled amber (`text-amber-800`); no Copy button on strategy/ad copy; no Undo/Reset.
- **Voice Studio (`VoiceStudioView.tsx`):** No live 3.5 MB warning while recording; Copy/`.TXT` export omit `summary` and `actionItems`.
- **Claim Evidence (`ClaimEvidenceStudio.tsx`):** Missing Copy/Export kit, sample input, Clear button.
- **Playground (`PlaygroundView.tsx`):** Still hardcodes **`Actual Cost: ₹0` (`:207`)** & `'Strict ₹0 Free-Only Lock Active'` (`:226`); compare mode sequential; no Copy confirmation or `try/catch`; `RAG Citation Check` preset supplies zero facts.
- **Agent Studio (`AgentStudioView.tsx`):** Prints `"Verified Output"` even when `verification` is `undefined`/`'warning'`; raw `JSON.stringify` evidence inside trace; silent `/api/mcp` fetch catch.
- **All Studios:** Add consistent `AbortController` + Stop button on long-running AI calls and `try/catch` feedback on clipboard writes.

## 4. Unused Dependencies Identified
- `@tailwindcss/forms` (`package.json:19`) — 0 imports, `plugins: []`.
- `clsx` (`package.json:23`) — 0 imports (only in `next.config.mjs:68`).
- `tailwindcss-animate` (`package.json:31`) — 0 imports, `plugins: []`.
- All 13 Python packages in `backend/requirements.txt` are actively used.
