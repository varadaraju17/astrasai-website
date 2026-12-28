# Astras AI — AI Chat Experience & Suggested Prompts Audit (`staging` @ `06c1927`)

Covers `AskAI.tsx`, `AskAIWidget.tsx`, `ChatMessageItem.tsx`, `ChatWelcome.tsx`, `MarkdownRenderer.tsx`, `useAstraChat.ts`, `AgentWorkspace.tsx`, `RagSandboxView.tsx`, and `RagAnswerContent.tsx`.

---

## 1. Core Chat UX Defects

| Severity | File & Line | Defect | Redesign Fix |
| --- | --- | --- | --- |
| **P1** | `AgentWorkspace.tsx:379-448,801-812` | No `AbortController`, no Stop button, no streaming, and **Clear race**: clearing during an in-flight `/api/agent/run` lets the old reply repopulate the empty chat. | Add `AbortController` ref aborted on Stop, Clear, and unmount; show Stop button while pending. |
| **P1** | `AskAI.tsx:24-29`, `AgentWorkspace.tsx:346-348`, `RagSandboxView.tsx:136-138` | Unconditional scroll-to-bottom on every chunk fights users trying to read earlier output while streaming. | Stick to bottom only if `scrollHeight - scrollTop - clientHeight < 96`; show `"Jump to latest ↓"` pill otherwise. |
| **P1** | `useAstraChat.ts:127-143`, `ChatMessageItem.tsx:66`, `AgentWorkspace.tsx:414-435` | Errors appear as plain assistant bubbles with no `role="alert"` or Retry button (and `shouldShowBookingCta()` can even render a sales CTA on error text!). `AgentWorkspace` drops `Retry-After` and `underMaintenance`. | Add dedicated error card (`role="alert"`, hairline amber/rose, Retry countdown, one-click Retry). |
| **P1** | `AgentWorkspace.tsx:465-470,741-752` | Copy button on structured cards copies **raw `JSON.stringify`**. Public UI exposes `provider` + `Trace (N)` jargon (`[ok] Policy guard`); `t.detail` is always stripped server-side (dead UI). | Add `toMarkdown(run)` / `toPlainText(run)` Copy & Export formatters; move trace behind an off-by-default developer toggle. |
| **P1** | `AskAIWidget.tsx:16-23` | Floating launchers overlap `/workspace/*` studio action buttons. | Exclude `/workspace` prefix from floating launchers. |
| **P2** | `AskAI.tsx`, `ChatMessageItem.tsx`, `ChatWelcome.tsx`, `MarkdownRenderer.tsx` | Off-brand blue palette (`#3B82F6`/`#1D4ED8`/`sky-*`) breaks Aurora Porcelain teal identity. | Switch to `#07212B` ink, `#0C7C92` teal accents, `#E6F2F5` calm user bubble tint, `rgba(255,255,255,0.88)` cards. |
| **P2** | `AskAI.tsx:188` | `<textarea>` uses `text-[13.5px]` (`< 16px` forces iOS Safari zoom). | Use `text-base sm:text-[14.5px]`. |
| **P2** | `MarkdownRenderer.tsx` + 3 duplicates | **4 divergent markdown parsers** (`MarkdownRenderer`, `AgentWorkspace:86`, `RagAnswerContent`, `SeoSnapshotStudio:19`); `even:bg-white/[0.015]` invisible on light bg; unclosed ```` ``` ```` fences flicker raw backticks during streaming; H1–H3 identical size, H4–H6 ignored; splits on `<br/>`. | Replace all 4 with one streaming-safe `ChatMarkdown` primitive (`max-w-[68ch]`, proper H1–H4 hierarchy, `#EDF4F6` table headers, `#07212B` code blocks with copy button, teal citation pills). |
| **P2** | `AskAI.tsx:140`, `useAstraChat.ts:95-103` | Index `key={i}` on message items; unthrottled `setMessages` on every stream chunk. | Use stable message IDs and coalesce stream renders with `requestAnimationFrame`. |
| **P2** | Both chat surfaces | No attachments (images/CSV/PDF/audio) even though sidebar promotes those skills; `AskAI` lacks chat export & edit-prompt; `AgentWorkspace` lacks Regenerate/Edit/Export. | Add compact attachment chips routing to matching tools + Copy/Export `.md` controls. |
| **P3** | `AskAI.tsx:41`, `MarkdownRenderer.tsx:117`, `AgentWorkspace.tsx:475` | Silent clipboard catches; `AgentWorkspace` height reset misses paste edge cases. | Add `"Copy failed"` fallback notice & `useEffect`-synced textarea auto-resize (max 160px). |

---

## 2. Suggested Prompts & Follow-Up Recommendations Audit

| File & Line | Issue | Exact Action |
| --- | --- | --- |
| `AgentWorkspace.tsx:39-43` | **P1:** Primary image suggestion card fails with HTTP **`401`** for guests. | Swap primary card to guest-safe `/seo` or `/fetch`; label image card `(Sign in)`. |
| `AgentWorkspace.tsx:51-72,773` | Synthetic `2026` stat in `/verify`; self-promotional Bangalore agency prompt; placeholder promotes `/rag` (handoff-only) and omits `/audit`, `/voice`, `/brand`. | Use timeless sample quote; replace agency promo with concrete `/doc` or `/audit`; update placeholder to match real commands. |
| `ObsidianHero.tsx:21`, `AgentWorkspace.tsx:41`, `imagePresets.ts:106`, `PosterDesignerPanel.tsx:287` | **"Dental clinic"** prompt duplicated across **4 UIs**; `ObsidianHero` `"Try Live"` ignores displayed prompt. | Diversify industries (SaaS, café, architecture, e-commerce) and pass `?prompt=` or simplify preview label. |
| `ChatWelcome.tsx:7-28` & `useAstraChat.ts:7` | All quick cards are promotional agency sales copy using uncontextualized `"Sudarshana Chakra"` jargon; `WELCOME_MESSAGE` is dead (never rendered). | Replace 2 cards with practical tasks (`Scope a SaaS MVP`, `Debug a Next.js API`); delete dead `WELCOME_MESSAGE`. |
| `imagePresets.ts:98-126` | Self-promotional `"Astras AI"` logo + baked `"FLAT 30% OFF"` poster text (contradicts Poster Designer advice). | Use neutral brand (`"Kaveri Roasters"`) and text-free poster backdrop. |
| `RagSandboxView.tsx:830-841,924-936,1005-1022` & `suggestions.ts` | Starter/suggested prompts render in **3 places simultaneously** (empty state, message chips, persistent bar); generic fallback (`Summarize the key points`). | Render `Suggested:` bar only when `messages.length > 0` AND last assistant reply has no `m.suggestions`. |
| `AgentStudioView.tsx:43-79` & `WorkflowStudioView.tsx:66-68,184-192` | `loadTemplate()` never updates sample task/input (all show `"2026 internal pilot... 35%"`). | Add per-template `sampleTask` / `sampleInput` in `templates.ts`. |
| `PlaygroundView.tsx:46-49` | `RAG Citation Check` template demands `"strictly from supplied facts"` with **zero facts** supplied. | Embed a 3-line synthetic fact block inside the template prompt. |
