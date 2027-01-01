import crypto from 'node:crypto';
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { WORKFLOW_RUNS_COLLECTION, type WorkflowRunStatus } from '@/lib/v4/workflowStore';
import { isCronDueSince, type ScheduleRule } from '@/lib/v51/automations';
import { authorizeScheduleWorkflow } from '@/lib/v51/scheduleDispatch';
import { executeWorkflow } from '@/lib/workflows/engine';

export const runtime = 'nodejs';

const SCHEDULES_COLLECTION = 'workspace_schedules';
const PAGE_SIZE = 50;
const MAX_PAGES = 20; // up to 1,000 enabled schedules per tick without unbounded loops
const DEFAULT_LOOKBACK_MINUTES = 5;

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildCronRunId(scheduleId: string, matchedBucket: string): string {
  const safeSchedule = scheduleId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeBucket = matchedBucket.replace(/[^0-9]/g, '');
  return `cron_${safeSchedule}_${safeBucket}`;
}

/**
 * Zero-cost external cron entrypoint (GitHub Actions / Vercel Cron).
 * - Strictly fail-closed: rejects whenever CRON_SECRET is unset or mismatched.
 * - Paginates all enabled schedules in bounded cursor batches.
 * - Evaluates each schedule's cron expression in its configured IANA time zone (with bounded lookback).
 * - Uses deterministic run IDs for idempotency and NEVER claims `lastTriggeredBucket` before durable run creation & dispatch.
 * - Re-authorizes the target workflow against the tenant boundary before executing.
 * - Executes deterministically with `dryRunNoLlm: true` (₹0 cost policy).
 */
export async function POST(req: Request) {
  const expected = process.env.CRON_SECRET?.trim() ?? '';
  if (!expected) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured on this environment.' },
      { status: 503 }
    );
  }

  const header =
    req.headers
      .get('authorization')
      ?.replace(/^Bearer\s+/i, '')
      .trim() ?? '';
  if (!safeSecretEqual(header, expected)) {
    return NextResponse.json({ error: 'Unauthorized cron trigger.' }, { status: 401 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  }

  const now = new Date();
  const url = new URL(req.url);
  const requestedLookback = Number(url.searchParams.get('lookbackMinutes') ?? '');
  const lookbackMinutes =
    Number.isFinite(requestedLookback) && requestedLookback >= 0
      ? Math.min(15, Math.floor(requestedLookback))
      : DEFAULT_LOOKBACK_MINUTES;

  const triggered: Array<{ scheduleId: string; runId: string; status: WorkflowRunStatus }> = [];
  const skippedNotDue: string[] = [];
  const skippedAlreadyHandled: string[] = [];
  const denied: Array<{ scheduleId: string; reason: string }> = [];
  const errors: Array<{ scheduleId: string; error: string }> = [];

  try {
    let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    let pagesScanned = 0;

    while (pagesScanned < MAX_PAGES) {
      let query = db
        .collection(SCHEDULES_COLLECTION)
        .where('enabled', '==', true)
        .orderBy(FieldPath.documentId())
        .limit(PAGE_SIZE);
      if (lastDoc) query = query.startAfter(lastDoc);

      const snap = await query.get();
      if (snap.empty) break;
      pagesScanned += 1;
      lastDoc = snap.docs[snap.docs.length - 1];

      for (const doc of snap.docs) {
        const data = doc.data() as ScheduleRule & {
          ownerUid?: string;
          workspaceId?: string | null;
          lastTriggeredBucket?: string;
        };
        if (!data.workflowId || !data.ownerUid || !data.cron || !data.timezone) {
          denied.push({ scheduleId: doc.id, reason: 'malformed_schedule' });
          continue;
        }

        const dueCheck = isCronDueSince(data.cron, data.timezone, now, lookbackMinutes);
        if (!dueCheck.due || !dueCheck.matchedBucket) {
          skippedNotDue.push(doc.id);
          continue;
        }

        const matchedBucket = dueCheck.matchedBucket;
        if (data.lastTriggeredBucket === matchedBucket) {
          skippedAlreadyHandled.push(doc.id);
          continue;
        }

        const runId = buildCronRunId(doc.id, matchedBucket);
        const runRef = db.collection(WORKFLOW_RUNS_COLLECTION).doc(runId);
        const maxAttempts = Math.max(1, (data.maxRetries ?? 2) + 1);
        const nowIso = new Date().toISOString();

        // Atomically create or claim the deterministic run doc (idempotent & retry-safe).
        const claim = await db.runTransaction(async (tx) => {
          const existing = await tx.get(runRef);
          if (existing.exists) {
            const exData = existing.data() as {
              status?: WorkflowRunStatus;
              checkpointState?: { attempts?: number; retryable?: boolean };
            };
            const attempts = exData.checkpointState?.attempts ?? 1;
            const retryable = exData.status === 'failed' && exData.checkpointState?.retryable;
            if (!retryable || attempts >= maxAttempts) {
              return { claimed: false, attempt: attempts };
            }
            tx.update(runRef, {
              status: 'running',
              updatedAt: nowIso,
              updatedAtServer: FieldValue.serverTimestamp(),
              checkpointState: {
                ...(exData.checkpointState ?? {}),
                attempts: attempts + 1,
                retryable: false,
              },
            });
            return { claimed: true, attempt: attempts + 1 };
          }

          tx.set(runRef, {
            id: runId,
            workflowId: data.workflowId,
            workspaceId: data.workspaceId ?? null,
            ownerUid: data.ownerUid,
            status: 'running' as WorkflowRunStatus,
            completedNodeIds: [],
            currentStep: 0,
            checkpointState: {
              kind: 'workflow',
              workflowName: data.name,
              triggeredBy: 'cron',
              scheduleId: doc.id,
              matchedBucket,
              attempts: 1,
              retryable: false,
              actualCostUsd: 0,
            },
            createdAt: nowIso,
            updatedAt: nowIso,
            createdAtServer: FieldValue.serverTimestamp(),
            updatedAtServer: FieldValue.serverTimestamp(),
          });
          return { claimed: true, attempt: 1 };
        });

        if (!claim.claimed) {
          skippedAlreadyHandled.push(doc.id);
          continue;
        }

        // Re-authorize target workflow against current workspace membership before execution.
        const wfAuth = await authorizeScheduleWorkflow({
          workflowId: data.workflowId,
          workspaceId: data.workspaceId ?? null,
          actorUid: data.ownerUid,
          isPlatformAdmin: false,
        });

        if (!wfAuth.ok) {
          await runRef.update({
            status: 'failed' as WorkflowRunStatus,
            updatedAt: new Date().toISOString(),
            updatedAtServer: FieldValue.serverTimestamp(),
            checkpointState: {
              kind: 'workflow',
              workflowName: data.name,
              triggeredBy: 'cron',
              scheduleId: doc.id,
              matchedBucket,
              attempts: claim.attempt,
              retryable: false,
              failureReason: wfAuth.reason,
              error: wfAuth.error,
              actualCostUsd: 0,
            },
          });
          denied.push({ scheduleId: doc.id, reason: wfAuth.reason });
          continue;
        }

        // Durable dispatch (₹0 policy: dryRunNoLlm = true by default for unattended cron runs).
        try {
          const result = await executeWorkflow({
            workflow: wfAuth.workflow,
            inputText: `Scheduled execution for "${data.name}" (${matchedBucket})`,
            workspaceId: wfAuth.workspaceId ?? undefined,
            userId: data.ownerUid,
            dryRunNoLlm: true,
            idempotencyKey: runId,
            requestId: runId,
            signal: req.signal,
          });

          const finalStatus: WorkflowRunStatus =
            result.status === 'awaiting_approval'
              ? 'awaiting_approval'
              : result.status === 'completed'
                ? 'completed'
                : 'failed';

          const completedNodeIds = result.nodeLogs
            .filter((n) => n.status === 'ok')
            .map((n) => n.nodeId);

          await runRef.update({
            status: finalStatus,
            completedNodeIds,
            currentStep: completedNodeIds.length,
            updatedAt: new Date().toISOString(),
            updatedAtServer: FieldValue.serverTimestamp(),
            checkpointState: {
              kind: 'workflow',
              workflowName: data.name,
              triggeredBy: 'cron',
              scheduleId: doc.id,
              matchedBucket,
              attempts: claim.attempt,
              retryable: finalStatus === 'failed' && result.failureReason === 'unavailable',
              failureReason: result.failureReason ?? null,
              totalTokensUsed: result.totalTokensUsed ?? 0,
              actualCostUsd: 0,
            },
          });

          // Mark schedule bucket only AFTER durable run reached a persisted terminal/approval state.
          if (finalStatus !== 'failed' || claim.attempt >= maxAttempts) {
            await doc.ref.update({
              lastTriggeredBucket: matchedBucket,
              lastTriggeredAt: new Date().toISOString(),
              lastRunId: runId,
              lastRunStatus: finalStatus,
            });
          }

          triggered.push({ scheduleId: doc.id, runId, status: finalStatus });
        } catch {
          await runRef
            .update({
              status: 'failed' as WorkflowRunStatus,
              updatedAt: new Date().toISOString(),
              updatedAtServer: FieldValue.serverTimestamp(),
              checkpointState: {
                kind: 'workflow',
                workflowName: data.name,
                triggeredBy: 'cron',
                scheduleId: doc.id,
                matchedBucket,
                attempts: claim.attempt,
                retryable: true,
                failureReason: 'dispatch_error',
                actualCostUsd: 0,
              },
            })
            .catch(() => {});
          errors.push({ scheduleId: doc.id, error: 'Dispatch failed; eligible for retry.' });
        }
      }

      if (snap.docs.length < PAGE_SIZE) break;
    }

    return NextResponse.json(
      {
        ok: errors.length === 0,
        evaluatedAt: now.toISOString(),
        pagesScanned,
        triggeredCount: triggered.length,
        triggered,
        skippedNotDueCount: skippedNotDue.length,
        skippedAlreadyHandledCount: skippedAlreadyHandled.length,
        denied,
        errors,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to execute cron triggers.' }, { status: 503 });
  }
}
