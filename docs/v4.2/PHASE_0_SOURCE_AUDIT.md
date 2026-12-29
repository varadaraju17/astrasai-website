# V4.2 Phase 0 source audit

Baseline `15e62d8` on `staging`, plus the local V4.2 working tree. The [capability inventory](CAPABILITY_INVENTORY.md) lists 43 page files, 61 Next.js API handlers, seven FastAPI endpoints, and ten orchestrator templates. The [concept backlog](CONCEPT_BACKLOG.md) records the 70 entries that still require evidence or have a deferred disposition. Inventory counts identify the review scope.

## Findings from the account lifecycle pass

| Priority | Finding | Evidence and follow-up |
| --- | --- | --- |
| High | Account deletion leaves newer V4 user data outside its cleanup list. | `src/lib/account/deletion.ts` deletes the listed legacy collections by `userId`. Conversations and messages have no cleanup entries, and memories, saved agents and workflow records use ownership fields such as `ownerUid`. Define separate behavior for personal records and shared workspace records, then verify the cleanup with synthetic data. |
| High | Account deletion can bypass the workspace's last-owner rules. | The account cleanup deletes `workspace_members` directly by `userId`. Workspace member administration runs role checks in `src/lib/workspace/store.ts`. Verify the owner-transfer or shared-workspace deletion policy before mutating records. |
| High | Pseudonymizing an email in a stored audit entry makes it fail existing chain verification. | `pseudonymizeAuditEmails` changes `actorEmail` in `src/lib/account/deletion.ts`. `computeAuditEntryHash` includes that field and `verifyAuditChain` recomputes it in `src/lib/workspace/auditLog.ts`. Handle redaction without altering existing evidence, and cover it with a regression test. |
| Medium | Knowledge-base revision metadata can outlive deletion of the parent document. | V4.2 creates `rag_workspaces/{id}/document_versions/{docKeyHash}`. Firestore does not cascade document deletion into subcollections. Review both ordinary KB deletion and account cleanup for nested metadata. |

These are source findings. No account or cloud records were deleted during this review.

## Review coverage

| Area | Evidence available | Remaining scope |
| --- | --- | --- |
| Account and authentication | Reviewed the session authorization boundary, account deletion route, deletion implementation, audit hashing, and account test coverage. | Account lifecycle fixes and retention decisions, plus signed-in Firebase acceptance. |
| Workspace, chat, and approvals | Prior targeted reviews and regressions for project access, conversation state, workflow branch restoration, and editor revocation before KB publish. | Remaining routes, stored workflow lifecycle, and role-based integration coverage. |
| Knowledge and AI gateway | Prior targeted reviews and tests for vector publication, public KB policy, gateway completion, quota failure, and RAG scoring. | Remaining provider call sites, source-specific access, all studio flows, and live AI quality and quota evidence. |
| Frontend | Workspace navigation and chat changes, overview checks, nine public studio mobile smokes, and local PWA verification. | Complete source review and interaction coverage for authenticated and generated-result states across studios. |
| FastAPI and operations | File parser admission checks, prior Python suite and dependency audit, release runbook inspection. | Remaining FastAPI services, targeted remediation for the Pillow exception, and release-candidate CI and deployment verification. |

The next Phase 0 pass should review the remaining lifecycle and provider paths and fill the evidence gaps above. Phase 0 stays open until the source domains and findings have been reconciled with the capability inventory.

## Remediation and verification

| Finding | Local result |
| --- | --- |
| Newer account records left behind | Deletion clears personal records and private projects with their dependent conversations, messages and memories. Shared workspace artifacts stay with their workspace. The emulator fixture covers both categories. |
| Workspace ownership bypass | Account deletion checks organization ownership, workspace ownership, and owner memberships before marking the account. Workspace creation checks the same deletion marker transactionally. Owners get an actionable conflict until ownership is resolved. |
| Audit integrity after redaction | The API verifies the original records before projecting a redacted view using account deletion markers. Existing audit rows stay immutable, so legacy emails remain in the server-only evidence. This change does not repair chains that were already altered before it shipped. |
| Nested KB metadata left by parent deletion | Knowledge-base deletion marks the parent pending, blocks vector publication, cleans nested revision metadata and related records, then deletes the parent. Account deletion applies the same cleanup to personal KBs. |

The lifecycle checks ran on synthetic records in the local Firestore emulator. Account deletion was not exercised against staging or production data. The source inventory remains complete as an inventory. A line-by-line review of the remaining studios, provider adapters and workflow execution is still open.

## Repository-wide boundary review

The [source boundary matrix](SOURCE_BOUNDARY_MATRIX.md) records 437 inventoried files, all 61 API route files, and 17 direct provider files. Route guards are source signals. For example, contact uses its origin check via `request`, and the WhatsApp webhook and QStash job validate signatures rather than using an end-user session. The matrix is not proof that every handler covers every failure path.

| Area | Reviewed path and result | Carry-forward work |
| --- | --- | --- |
| Identity and data lifecycle | Active-user checks, last-owner and account deletion guards, audit redaction, RAG revision publication, and deny-by-default rules. | Signed-in staging role and account lifecycle acceptance. |
| Workflow execution | `/api/workflows/run` invokes the live engine. Approvals use Redis checkpoints. The `/api/workflows/runs` PATCH path updates stored rows, and `createWorkflowRun` has no production caller. | Define one execution-backed lifecycle before claiming durable cancellation or resume. |
| AI provider boundaries | Reviewed direct admission signals across 17 provider files. Gateway routes reserve model capacity. Widget and WhatsApp synthesis had used the embedding pool before the Phase 1 change. | Trace each attempt through shared admission and accounting in the remaining legacy and FastAPI adapters. |
| FastAPI | Traced demo delegation, worker admission and timeouts, document export, file parsing, HTTP authentication and voice. | Confirm producer and consumer behavior against the deployed staging pair. Track the outstanding Pillow exception. |
| Frontend safety and rendering | Reviewed iframe sandbox entry points, Markdown rendering and studio export call sites. Existing mobile studio and offline browser checks cover rendering and navigation. | Signed-in artifacts and multi-role UI behavior, full accessibility coverage, and broader studio design work. |
| CI and operations | Deployment branch filters, backup simulation, and production release instructions reviewed. | Candidate-SHA CI, live staging services, and a staging backup/restore rehearsal. |

The repository-wide boundary screen is complete. The requested manual review of every maintained source line is incomplete, particularly in studio UI, workflow execution, and legacy provider adapters. Keep Phase 0 open at that scope. Confirmed findings with independent fixes can proceed into Phase 1.

## Manual review of studio UI, workflows, and legacy providers

| Area | Paths and checks | Finding or remaining verification |
| --- | --- | --- |
| Studio UI | Traced submissions and response state in Document, Image, Marketing, URL Inspector, SEO and Brand Snapshot. Reviewed Claim Evidence links, Invoice and RAG import/export, Voice recording and playback, RAG citations and widget controls, and mobile entry points. | Voice recording now releases microphone tracks if setup fails or the user leaves while permission is pending. Signed-in artifacts, rapid replacement of in-flight imports, and keyboard and screen-reader behavior across all result states still need interaction coverage. |
| Workflow execution | Traced Workflow Studio through the run and approval routes, server-side role and confidentiality policy, graph validation, Redis checkpoint consumption, receipt writes and the Firestore run status path. | Approval and rejection now update the initiating user's receipt. Retries after a terminal decision replay that outcome, and subsequent gates keep the initiating identity. The Firestore status path and live engine still have separate lifecycles. Receipt lookup before lock acquisition and failure after checkpoint consumption remain recovery gaps. |
| Legacy AI providers | Traced free-model selection, quota checks, request deadlines, and token metadata in chat and agent adapters, image, demo and its FastAPI delegation, document and marketing tools, RAG, invoice OCR, Voice, Brand Snapshot, and public widget and WhatsApp synthesis. | Brand Snapshot now reserves per-model capacity before starting each request, fails closed when user quotas are unavailable, and shares one request deadline across all samples. Some older adapters still use provider-count admission or fixed timeouts independent of client disconnects. Usage fields remain best effort when models omit metadata. The authenticated legacy FastAPI chain still needs deployed-pair acceptance. |

The manual pass for these three areas is complete at the call-path level. The repository-wide line-by-line review and signed-in staging acceptance remain open. This pass used local fixtures and made no live provider calls.
