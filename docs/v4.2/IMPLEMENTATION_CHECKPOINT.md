# Astras AI V4.2 implementation checkpoint

## Baseline

- `staging` and the local `origin/staging` reference both point to `15e62d8`. The local `origin/main` reference points to `fd839f1`. [Baseline CI](https://github.com/varadaraju17/astrasai-website/actions/runs/52368648639) passed all three jobs. That CI result predates the V4.2 working-tree changes.
- The tracked inventory has 43 Next.js pages, 61 API route files and seven FastAPI endpoints across five routers. The FastAPI business endpoints use the internal shared-secret guard. The AI gateway lists seven models across four providers. Demo generation and several studio adapters have separate outbound paths and are part of the provider policy review.
- The concept registry has 160 unique IDs. Its recorded status is 90 verified, 24 unverified, 11 lab, 3 simulated, 29 planned and 3 blocked. This batch reconciled the counts and did not promote any concepts.

## Batch 1 · Workspace navigation and chat

- The shared navigation keeps the existing twelve destinations. Knowledge sits alongside chat and agents, while Playground, Evals, Model Lab, Security and Observability sit under a single Advanced tools disclosure. The active advanced route opens its group. Existing link destinations and active IDs carry forward.
- Conversation controls start collapsed below the desktop breakpoint so chat is reachable without scrolling through project, thread and memory settings. The mobile workspace menu supports Escape and focus return. The chat composer respects IME composition on Enter.
- TypeScript, scoped ESLint and both targeted Vitest suites passed. Eight tests passed. Validation uses the working tree and makes no live inference calls.
- Isolated Chromium checks verified the desktop menu, active advanced link, mobile Escape and focus return, chat control expansion, and lack of page overflow at 320, 390 and 768 pixels. The preview contained no project credentials and external browser requests were blocked.

## Remaining evidence and ownership

| Area | Current evidence | Next review |
| --- | --- | --- |
| Workspace and chat | Source review of shared navigation and chat layout, targeted local checks | Signed-in project and conversation flows, partial output, cancel/retry, and theme and accessibility coverage |
| Auth, roles, and persistence | Backend route inventory and prior CI | Trace tenant scope from browser through route, datastore, and export. Review revocation, concurrent writes, and workspace membership transitions |
| Brain, tools, agents, workflows, and MCP | Brain route read-through and baseline inventory | Trace one authorized chat-to-knowledge flow and one approval flow, then expand the review to the complete capability registry |
| Knowledge, document and media tools | FastAPI and proxy inventory | Review retrieval ACLs, source provenance, bounded parsing and export. Establish held-out quality and abstention baselines |
| Inference, Redis, webhooks, and usage | Gateway and separate provider entry points identified | Trace model eligibility, quota settlement and fallback. Verify Redis isolation and the widget and WhatsApp paths with synthetic fixtures |
| Release and runtime | Prior exact-commit CI only | Integrated build, regression and performance checks, then approved signed-in staging and bounded free-tier verification |

## Batch 2 · Chat, access control, workflows, and inference

- Audited the chat submission, history, and persistence path. A pending history request now gates sending; the conversation cannot switch during generation; failed persistence has visible feedback. Scoped chat carries the workspace to the gateway. Brain errors and pending results stay distinct from completed answers.
- Conversation and memory APIs now check the linked project's workspace and visibility. Personal lists exclude workspace records, and generic workspace memory excludes private, project, and agent context that was not requested. The chat memory payload stays inside the gateway limit.
- Workspace gateway execution now checks editor access and enforces confidential mode from server settings. Stream completion, usage-only frames, and scoped cache entries have regression coverage. Actual billed cost remains unknown when only routing policy is available. The agent's persisted approval budget survives resume.
- Workflow approval checkpoints retain skipped edges and nodes so resuming cannot re-enable the excluded branch. A legacy approval with unrecoverable branch state requires a restart. FastAPI rejects unauthorized multipart uploads before parsing and bounds active parser threads even after a client timeout.
- RAG fixture scoring uses distinct whole terms and citation checks distinguish currency, sign, units, percentages, and numeric values. These are deterministic checks against source text. Tool trajectory scoring accounts for repeats and order. Savings need valid usage counts and quality evidence to pass the optimization gate.
- [Capability inventory](CAPABILITY_INVENTORY.md) maps page, handler, router, and agent template names. The [concept backlog](CONCEPT_BACKLOG.md) records the exact 70 non-verified IDs from baseline.

### Local verification

| Check | Result |
| --- | --- |
| Vitest | 269 passed. Seven service-gated tests ran separately |
| Local Redis | 2 passed using a disposable network-isolated Redis container |
| Firestore rules emulator | 5 passed using JDK 25 and the demo project |
| Python | Ruff passed and 41 pytest tests passed |
| TypeScript and production build | Passed in an isolated copy, 114/114 static pages |
| Chromium | 24 passed, including the chat history race fixture |
| Local backup integrity | 160 concept records verified. This checks a synthetic snapshot and does not prove a deployed Firestore restore |
| npm production advisory scan | 0 reported vulnerabilities |
| Python requirements advisory scan | Pillow 13.0.0 CVE-2026-137940 remains, with no fix version listed by the scanner. Current CI has an explicit exception |

### Open release gates

- Complete the remaining source review and compare each enabled capability with its actual route, UI, authorization rules, and test evidence. Integration gaps include the split between saved workflow status and actual execution, and the separate TS/Python inference entry points.
- Finish the workspace redesign beyond navigation and chat controls. Verify actual result artifacts, access states, both themes, responsive behavior and keyboard use across the remaining studios.
- Run held-out AI quality and token comparisons on eligible staging models. Local tests validate scoring and policy behavior. They do not measure live inference quality, usage, or billing.
- Verify staging deployment and Firebase, backend and Redis isolation with dedicated test sessions for each required role. These sessions were unavailable in this pass. No external provider calls, live data writes, commits, pushes or deployments were performed.

The comprehensive source audit and V4.2 release are in progress. Production stays gated.

## Batch 3 · Brain planning checkpoint

- Brain routing now uses registered template IDs and filters recommendations through the selected template's tool list. The route uses the deterministic decomposition for clarification, passes fetched HTML through the existing bounded SEO fetcher, and stops before inference when the requested source cannot be inspected.
- Two targeted Vitest files passed with 19 tests. Five additional Brain API tests passed with mocked dependencies, covering compound planning, source evidence, source failure, a paused skill, and viewer denial. TypeScript and scoped ESLint passed. The next integrated build remains pending. The RAG route review identified follow-up items but produced no changes.
- At the usage checkpoint, the reported remaining weekly meter was 86% and the 5-hour meter was 23%, down from 94% and 72% in the earlier screenshot. The broad pass was paused. Use one agent and small targeted reads for the next batch.

## Batch 4 · Vector search and embedding safeguards

- Enterprise-linked vector search now checks current access for all callers, including the original KB owner, and passes server-resolved confidentiality requirements to the embedding policy. Existing personal KB ownership rules are preserved.
- Vector search and standalone, consent-based embedding stop if the user quota store is unavailable. Both outbound calls use the caller's cancellation signal alongside the existing provider timeout.
- Seven targeted tests passed, including revoked access, confidential provider denial, and both quota-outage paths. TypeScript, scoped ESLint, and diff checks passed. No live provider calls were made. The integrated build and signed-in staging verification remain open.

## Batch 5 · Integrated checks and offline behavior

- Isolated Next.js production build passed with 114 static pages after the Brain and RAG changes. ESLint and formatting passed. Vitest passed 278 tests with seven service-gated skips. The 24-test Chromium suite passed against that build.
- The PWA service worker now removes only obsolete Astras PWA caches. A separate Chromium check against the same build with the updated worker verified registration, preservation of an unrelated origin cache, cleanup of the old PWA cache, and the offline fallback. Total browser coverage for this batch was 25 passing tests.
- These are local results. Authenticated staging, live provider evaluation and broader V4.2 feature work remain open.

## Batch 6 · Workspace entry, public knowledge policy, and local release checks

- Workspace overview now leads with Chat, Knowledge, and Workflows. Readiness and the complete module directory are available in an expandable section. Chromium verified the main tasks and keyboard access at 320, 768, and 1280 pixels.
- Public widget and WhatsApp retrieval now verify that their source knowledge base still exists and is cleared for public use. Enterprise-linked knowledge bases fail closed when the linked workspace is confidential, missing, or lacks an explicit confidentiality setting.
- The isolated build passed with 114 static pages. ESLint, formatting, and 282 Vitest tests passed with seven service-gated skips. Chromium passed 26 regression tests and nine additional mobile studio smokes at 390 pixels. This completes the local regression checkpoint for the current working tree.
- The new synthetic quality set recorded six of six retrieval hits at top three, MRR 1.0, nDCG@3 1.0, context precision 0.7778, and three of three evidence-abstention fixture checks. It used zero provider calls. Reproduce with `ASTRAS_REPORT_OFFLINE_EVAL=1 npx vitest run tests/v4.2-offline-quality.test.ts --reporter=verbose` and the required Node 22 PATH prefix.
- The nine studio smokes check rendering, the main landmark and horizontal overflow. They do not verify authenticated actions, generated artifacts, or production UI behavior. The broader source audit and studio redesign, live AI comparison, and signed-in staging gate remain open.

## Batch 7 · Knowledge-base sync integrity

- Firestore now commits new vectors, the active version pointer, and document version metadata together. Subsequent syncs report the stored document revision and identify repeated content. Cleanup targets only the version actually replaced and returns a successful publish receipt if cleanup fails.
- A configured active version excludes stale and unversioned chunks. Legacy knowledge bases without an active version remain readable. Cloud sync stops when its quota store is unavailable.
- Eight targeted Vitest tests passed, along with TypeScript and scoped ESLint. The new tests use transaction fixtures. The next integrated build and deployed sync check remain open.

## Batch 8 · Sync integration and current workspace access

- The default knowledge-base list now excludes enterprise entries if the caller lost access. Accessible legacy personal and enterprise entries remain visible. The linked publish transaction rechecks the current editor role before committing, even when route-level checks succeeded earlier.
- Seven Firestore emulator tests passed. They cover concurrent publication, consistent version metadata, denial of direct client reads and writes to that metadata, and rejection if an earlier editor loses membership before publish.
- After the initial sync changes, the isolated production build passed with 114 static pages, 285 Vitest tests passed, and 35 Chromium tests passed. After the final membership changes, the build passed again and eight targeted tests passed. No frontend source changed between those builds.
- The existing deployed staging health endpoint returned HTTP 200. It exposes no commit SHA, and the working-tree changes were never deployed. Signed-in staging and live inference checks remain open.

## Batch 9 · Phase 0 account lifecycle review

- Added the [Phase 0 source audit](PHASE_0_SOURCE_AUDIT.md), with explicit review coverage and remaining evidence by domain.
- Recorded four source findings involving V4 data cleanup, last-owner protection, audit-log redaction, and deletion of nested knowledge-base metadata. This pass changed documentation only.

## Batch 10 · Four account and data lifecycle findings

- Implemented the ownership guard, scoped personal/private cleanup, immutable audit redaction, and nested KB cleanup described in the [Phase 0 audit](PHASE_0_SOURCE_AUDIT.md#remediation-and-verification).
- Nine Firestore emulator tests passed, including shared-record preservation, original audit-chain verification, nested metadata cleanup, and the ownership conflict. Targeted route tests passed for current authentication, interrupted-cleanup retry, and the owner-conflict response.
- The Phase 0 source audit remains open for the domains beyond the reviewed lifecycle paths. No deployment or live account deletion occurred.

## Batch 11 · Source boundary review and first Phase 1 fixes

- Added a [source boundary matrix](SOURCE_BOUNDARY_MATRIX.md) for 437 inventoried files, 61 API handlers, and 17 direct provider files. Expanded the [Phase 0 audit](PHASE_0_SOURCE_AUDIT.md#repository-wide-boundary-review) with targeted review and carry-forward findings. The complete manual source review remains open.
- Public widget and WhatsApp retrieval reserve one embedding unit. Answer synthesis independently reserves eligible model capacity only after finding usable evidence. Controlled fixtures verify that no synthesis request is sent when evidence or quota is unavailable.
- FastAPI document exports authenticate before body parsing. Exports and file parsing share a bounded worker implementation. A timed-out export keeps its slot until the worker exits. The Next.js proxy forwards the retry response and respects cancellation.
- Isolated checks passed with 293 Vitest tests, 43 pytest tests, 114 generated pages, and 35 Chromium tests. Eleven service-gated Vitest tests were skipped in this run. No live inference or deployment occurred.

## Batch 12 · Manual source review and Phase 1 remediation

- Completed the manual call-path review of studio UI, workflows, and legacy providers. Added coverage and carry-forward findings to [the Phase 0 source audit](PHASE_0_SOURCE_AUDIT.md).
- Corrected workflow receipts after peer approvals and rejections. The originating user's idempotency scope and identity carry through approval gates.
- Hardened microphone cleanup around delayed permissions and recorder setup failures, and matched recording extensions to the browser's audio container.
- Routed each Brand Snapshot request through shared capacity limits for its free model, with fail-closed user quota checks and a common 15-second deadline.
- Isolated lint, format, production build and TypeScript checks passed with 114/114 generated pages. Vitest reported 297 passed and 11 service-gated skips. All 36 Chromium tests passed, including microphone cleanup on setup failure. Shared demo prompts remain byte-identical.
- The repository-wide line-by-line audit, workflow recovery and durability, uniform legacy provider accounting, and authenticated staging acceptance remain open. No staging deployment or live inference was performed for this batch.

## Batch 13 · Workflow recovery and legacy provider budgets

- Locked workflow starts before receipt lookup. Approval retries with an explicit matching gate can reconcile a saved terminal outcome. Interrupted approval execution retains its checkpoint. Later gates require their own identifier and legacy terminal replays still return 409. Execution before an outcome is persisted can repeat read-only work or inference on retry.
- Applied model-level budgets to legacy Document, Marketing, invoice OCR, RAG chat, Voice and intent-routing calls. These paths preserve existing free model selections. Provider-reported token counts are validated where updated. Media estimates and absent provider metadata remain incomplete, as do the separate legacy chat and FastAPI accounting paths.
- Local Vitest reached 298 passed with 11 service-gated skips. The final isolated production build and TypeScript passed with 114 pages. Public staging routes and the service worker returned HTTP 200. Account activity and workflow list returned HTTP 401 for guests.
- The candidate is local. Signed-in staging role checks, PWA offline behavior on the deployment, live free-model usage and remaining hosted integrations still need acceptance.
