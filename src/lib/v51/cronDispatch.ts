import crypto from 'node:crypto';
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { WORKFLOW_RUNS_COLLECTION, type WorkflowRunStatus } from '@/lib/v4/workflowStore';
import type { ScheduleRule } from '@/lib/v51/automations';
import { authorizeScheduleWorkflow } from '@/lib/v51/scheduleDispatch';
import { executeWorkflow } from '@/lib/workflows/engine';

export const SCHEDULES_COLLECTION = 'workspace_schedules';
export const CURSOR_COLLECTION = 'system_meta';
export const CURSOR_DOC_ID = 'cron_schedule_cursor';

export const CRON_PAGE_SIZE = 50;
export const CRON_MAX_PAGES = 20;
export const CRON_RECOVERY_LIMIT = 50;
export const CRON_LEASE_DURATION_MS = 120_000;
export const CRON_RETRY_BACKOFF_BASE_MS = 30_000;
export const CRON_MAX_RETRY_AGE_MS = 24 * 60 * 60 * 1_000;

export type CronScheduleDoc = Omit<ScheduleRule, 'executionMode'> & {
  executionMode?: ScheduleRule['executionMode'];
  ownerUid?: string;
  workspaceId?: string | null;
  lastTriggeredBucket?: string;
};

export interface CronRunCheckpoint {
  kind: 'workflow';
  workflowName: string;
  triggeredBy: 'cron';
  scheduleId: string;
  matchedBucket: string;
  executionMode: 'simulation' | 'live';
  simulated: boolean;
  attempts: number;
  maxAttempts: number;
  retryable: boolean;
  leaseToken: string | null;
  leaseExpiresAt: string | null;
  leaseExpiresAtMs: number | null;
  nextRetryAfterMs: number | null;
  engineRunId?: string | null;
  checkpointNodeId?: string | null;
  failureReason?: string | null;
  error?: string | null;
  totalTokensUsed?: number;
  actualCostUsd: number;
}

export interface ClaimResult {
  claimed: boolean;
  attempt: number;
  maxAttempts: number;
  leaseToken: string | null;
  reason?: 'already_handled' | 'lease_active' | 'backoff_active' | 'exhausted';
}

export interface DispatchOutcome {
  scheduleId: string;
  runId: string;
  outcome: 'triggered' | 'skipped' | 'denied' | 'error';
  status?: WorkflowRunStatus;
  executionMode?: 'simulation' | 'live';
  simulated?: boolean;
  reason?: string;
}

/**
 * Generates a deterministic RFC-4122-valid UUIDv4-formatted ID for a `(scheduleId, matchedBucket)` pair.
 * Shared across Firestore `workflow_runs/{runId}`, the workflow engine checkpoint, and
 * `POST /api/approvals/[runId]/decision` (which requires a UUID).
 */
export function buildDeterministicCronRunId(scheduleId: string, matchedBucket: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`astras:cron:${scheduleId}:${matchedBucket}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/**
 * Atomically claims a new, retryable failed, or expired-lease `running` cron run with a fenced lease.
 * Also marks exhausted expired-lease `running` runs as terminal `failed` so they never stay stranded.
 */
export async function claimCronRun(params: {
  db: FirebaseFirestore.Firestore;
  runId: string;
  scheduleId: string;
  schedule: CronScheduleDoc;
  matchedBucket: string;
  nowMs: number;
  leaseDurationMs?: number;
}): Promise<ClaimResult> {
  const { db, runId, scheduleId, schedule, matchedBucket, nowMs } = params;
  const leaseMs = params.leaseDurationMs ?? CRON_LEASE_DURATION_MS;
  const maxAttempts = Math.max(1, (schedule.maxRetries ?? 2) + 1);
  const runRef = db.collection(WORKFLOW_RUNS_COLLECTION).doc(runId);
  const nowIso = new Date(nowMs).toISOString();
  const leaseToken = crypto.randomUUID();
  const leaseExpiresAtMs = nowMs + leaseMs;
  const leaseExpiresAt = new Date(leaseExpiresAtMs).toISOString();
  const executionMode = schedule.executionMode === 'live' ? 'live' : 'simulation';
  const simulated = executionMode === 'simulation';

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(runRef);
    if (existing.exists) {
      const exData = existing.data() as {
        status?: WorkflowRunStatus;
        createdAt?: string;
        checkpointState?: Partial<CronRunCheckpoint>;
      };
      const exCkpt = exData.checkpointState ?? {};
      const attempts = exCkpt.attempts ?? 1;
      const effectiveMax = exCkpt.maxAttempts ?? maxAttempts;
      const createdMs = exData.createdAt ? new Date(exData.createdAt).getTime() : nowMs;
      const tooOld = Number.isFinite(createdMs) && nowMs - createdMs > CRON_MAX_RETRY_AGE_MS;

      if (exData.status === 'running') {
        const expMs = exCkpt.leaseExpiresAtMs;
        const leaseExpired = typeof expMs !== 'number' || !Number.isFinite(expMs) || nowMs >= expMs;
        if (!leaseExpired) {
          return {
            claimed: false,
            attempt: attempts,
            maxAttempts: effectiveMax,
            leaseToken: null,
            reason: 'lease_active' as const,
          };
        }
        if (attempts >= effectiveMax || tooOld) {
          tx.update(runRef, {
            status: 'failed' as WorkflowRunStatus,
            cronRecoverable: false,
            updatedAt: nowIso,
            updatedAtServer: FieldValue.serverTimestamp(),
            checkpointState: {
              ...exCkpt,
              attempts,
              maxAttempts: effectiveMax,
              retryable: false,
              leaseToken: null,
              leaseExpiresAt: null,
              leaseExpiresAtMs: null,
              nextRetryAfterMs: null,
              failureReason: tooOld ? 'retry_window_expired' : 'lease_exhausted',
            },
          });
          return {
            claimed: false,
            attempt: attempts,
            maxAttempts: effectiveMax,
            leaseToken: null,
            reason: 'exhausted' as const,
          };
        }
      } else if (exData.status === 'failed') {
        if (!exCkpt.retryable) {
          return {
            claimed: false,
            attempt: attempts,
            maxAttempts: effectiveMax,
            leaseToken: null,
            reason: 'already_handled' as const,
          };
        }
        if (attempts >= effectiveMax || tooOld) {
          tx.update(runRef, {
            cronRecoverable: false,
            updatedAt: nowIso,
            updatedAtServer: FieldValue.serverTimestamp(),
            checkpointState: {
              ...exCkpt,
              retryable: false,
              leaseToken: null,
              leaseExpiresAt: null,
              leaseExpiresAtMs: null,
              nextRetryAfterMs: null,
              failureReason: tooOld
                ? 'retry_window_expired'
                : (exCkpt.failureReason ?? 'retries_exhausted'),
            },
          });
          return {
            claimed: false,
            attempt: attempts,
            maxAttempts: effectiveMax,
            leaseToken: null,
            reason: 'exhausted' as const,
          };
        }
        if (typeof exCkpt.nextRetryAfterMs === 'number' && nowMs < exCkpt.nextRetryAfterMs) {
          return {
            claimed: false,
            attempt: attempts,
            maxAttempts: effectiveMax,
            leaseToken: null,
            reason: 'backoff_active' as const,
          };
        }
      } else {
        return {
          claimed: false,
          attempt: attempts,
          maxAttempts: effectiveMax,
          leaseToken: null,
          reason: 'already_handled' as const,
        };
      }

      const nextAttempt = attempts + 1;
      tx.update(runRef, {
        status: 'running' as WorkflowRunStatus,
        cronRecoverable: true,
        updatedAt: nowIso,
        updatedAtServer: FieldValue.serverTimestamp(),
        checkpointState: {
          ...exCkpt,
          kind: 'workflow',
          workflowName: schedule.name,
          triggeredBy: 'cron',
          scheduleId,
          matchedBucket,
          executionMode,
          simulated,
          attempts: nextAttempt,
          maxAttempts: effectiveMax,
          retryable: false,
          leaseToken,
          leaseExpiresAt,
          leaseExpiresAtMs,
          nextRetryAfterMs: null,
          actualCostUsd: 0,
        },
      });
      return { claimed: true, attempt: nextAttempt, maxAttempts: effectiveMax, leaseToken };
    }

    tx.set(runRef, {
      id: runId,
      workflowId: schedule.workflowId,
      workspaceId: schedule.workspaceId ?? null,
      ownerUid: schedule.ownerUid,
      status: 'running' as WorkflowRunStatus,
      cronRecoverable: true,
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {
        kind: 'workflow',
        workflowName: schedule.name,
        triggeredBy: 'cron',
        scheduleId,
        matchedBucket,
        executionMode,
        simulated,
        attempts: 1,
        maxAttempts,
        retryable: false,
        leaseToken,
        leaseExpiresAt,
        leaseExpiresAtMs,
        nextRetryAfterMs: null,
        engineRunId: runId,
        checkpointNodeId: null,
        actualCostUsd: 0,
      } satisfies CronRunCheckpoint,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdAtServer: FieldValue.serverTimestamp(),
      updatedAtServer: FieldValue.serverTimestamp(),
    });
    return { claimed: true, attempt: 1, maxAttempts, leaseToken };
  });
}

/**
 * Fenced write: commits execution outcome ONLY if the caller still owns the active lease token.
 */
export async function finalizeCronRun(params: {
  db: FirebaseFirestore.Firestore;
  runId: string;
  claim: ClaimResult;
  status: WorkflowRunStatus;
  completedNodeIds?: string[];
  currentStep?: number;
  cronRecoverable: boolean;
  checkpointPatch: Partial<CronRunCheckpoint>;
  nowMs: number;
}): Promise<boolean> {
  if (!params.claim.leaseToken) return false;
  const runRef = params.db.collection(WORKFLOW_RUNS_COLLECTION).doc(params.runId);
  const nowIso = new Date(params.nowMs).toISOString();

  return params.db.runTransaction(async (tx) => {
    const snap = await tx.get(runRef);
    if (!snap.exists) return false;
    const current = snap.data() as {
      status?: WorkflowRunStatus;
      checkpointState?: Partial<CronRunCheckpoint>;
    };
    if (current.status === 'cancelled') {
      return false; // Cancellation is strictly terminal — never overwrite
    }
    if (current.checkpointState?.leaseToken !== params.claim.leaseToken) {
      return false; // Lost lease to a newer worker — refuse stale overwrite
    }
    tx.update(runRef, {
      status: params.status,
      cronRecoverable: params.cronRecoverable,
      ...(params.completedNodeIds ? { completedNodeIds: params.completedNodeIds } : {}),
      ...(typeof params.currentStep === 'number' ? { currentStep: params.currentStep } : {}),
      updatedAt: nowIso,
      updatedAtServer: FieldValue.serverTimestamp(),
      checkpointState: {
        ...(current.checkpointState ?? {}),
        ...params.checkpointPatch,
        leaseToken: null,
        leaseExpiresAt: null,
        leaseExpiresAtMs: null,
      },
    });
    return true;
  });
}

/**
 * Dispatches one cron occurrence (either newly due or recovered independently of lookback).
 * Shares `runId` between Firestore `workflow_runs/{runId}`, the workflow engine checkpoint,
 * and `POST /api/approvals/[runId]/decision`.
 */
export async function dispatchSingleCronRun(params: {
  db: FirebaseFirestore.Firestore;
  scheduleRef: FirebaseFirestore.DocumentReference;
  scheduleId: string;
  schedule: CronScheduleDoc;
  matchedBucket: string;
  nowMs: number;
  signal?: AbortSignal;
  runIdOverride?: string;
}): Promise<DispatchOutcome> {
  const { db, scheduleRef, scheduleId, schedule, matchedBucket, nowMs } = params;
  const runId = params.runIdOverride ?? buildDeterministicCronRunId(scheduleId, matchedBucket);
  const executionMode = schedule.executionMode === 'live' ? 'live' : 'simulation';
  const simulated = executionMode === 'simulation';

  const claim = await claimCronRun({
    db,
    runId,
    scheduleId,
    schedule,
    matchedBucket,
    nowMs,
  });

  if (!claim.claimed) {
    return {
      scheduleId,
      runId,
      outcome: 'skipped',
      executionMode,
      simulated,
      reason: claim.reason,
    };
  }

  if (
    executionMode === 'live' &&
    (process.env.ALLOW_LIVE_SCHEDULED_AI !== 'true' || process.env.ALLOW_PAID_INFERENCE === 'true')
  ) {
    await finalizeCronRun({
      db,
      runId,
      claim,
      status: 'failed',
      cronRecoverable: false,
      nowMs,
      checkpointPatch: {
        executionMode,
        simulated: false,
        retryable: false,
        nextRetryAfterMs: null,
        failureReason: 'live_scheduling_disabled',
        error:
          'Live scheduled AI execution is disabled on this environment (₹0 / simulation-only policy).',
      },
    });
    return {
      scheduleId,
      runId,
      outcome: 'denied',
      executionMode,
      simulated: false,
      reason: 'live_scheduling_disabled',
    };
  }

  const wfAuth = await authorizeScheduleWorkflow({
    workflowId: schedule.workflowId,
    workspaceId: schedule.workspaceId ?? null,
    actorUid: schedule.ownerUid ?? '',
    isPlatformAdmin: false,
  });

  if (!wfAuth.ok) {
    await finalizeCronRun({
      db,
      runId,
      claim,
      status: 'failed',
      cronRecoverable: false,
      nowMs,
      checkpointPatch: {
        executionMode,
        simulated,
        retryable: false,
        nextRetryAfterMs: null,
        failureReason: wfAuth.reason,
        error: wfAuth.error,
      },
    });
    return {
      scheduleId,
      runId,
      outcome: 'denied',
      executionMode,
      simulated,
      reason: wfAuth.reason,
    };
  }

  try {
    const result = await executeWorkflow({
      workflow: wfAuth.workflow,
      inputText: `Scheduled execution for "${schedule.name}" (${matchedBucket})`,
      workspaceId: wfAuth.workspaceId ?? undefined,
      userId: schedule.ownerUid,
      dryRunNoLlm: simulated,
      preferredRunId: runId,
      idempotencyKey: runId,
      requestId: runId,
      signal: params.signal,
    });

    const finalStatus: WorkflowRunStatus =
      result.status === 'awaiting_approval'
        ? 'awaiting_approval'
        : result.status === 'completed'
          ? 'completed'
          : 'failed';
    const isTransientFailure = finalStatus === 'failed' && result.failureReason === 'unavailable';
    const canRetry = isTransientFailure && claim.attempt < claim.maxAttempts;
    const nextRetryAfterMs = canRetry
      ? nowMs + CRON_RETRY_BACKOFF_BASE_MS * 2 ** (claim.attempt - 1)
      : null;

    const completedNodeIds = result.nodeLogs.filter((n) => n.status === 'ok').map((n) => n.nodeId);

    const committed = await finalizeCronRun({
      db,
      runId,
      claim,
      status: finalStatus,
      completedNodeIds,
      currentStep: completedNodeIds.length,
      cronRecoverable: canRetry,
      nowMs,
      checkpointPatch: {
        executionMode,
        simulated,
        retryable: canRetry,
        nextRetryAfterMs,
        engineRunId: result.runId,
        checkpointNodeId: result.checkpointNodeId ?? null,
        failureReason: result.failureReason ?? null,
        totalTokensUsed: result.totalTokensUsed ?? 0,
      },
    });

    if (committed && (finalStatus !== 'failed' || !canRetry)) {
      const prevBucket = schedule.lastTriggeredBucket ?? '';
      if (!prevBucket || matchedBucket >= prevBucket) {
        await scheduleRef
          .update({
            lastTriggeredBucket: matchedBucket,
            lastTriggeredAt: new Date(nowMs).toISOString(),
            lastRunId: result.runId,
            lastRunStatus: finalStatus,
            lastExecutionMode: executionMode,
          })
          .catch(() => {});
      }
    }

    return {
      scheduleId,
      runId: result.runId,
      outcome: committed ? 'triggered' : 'skipped',
      status: finalStatus,
      executionMode,
      simulated,
    };
  } catch {
    const canRetry = claim.attempt < claim.maxAttempts;
    const nextRetryAfterMs = canRetry
      ? nowMs + CRON_RETRY_BACKOFF_BASE_MS * 2 ** (claim.attempt - 1)
      : null;
    await finalizeCronRun({
      db,
      runId,
      claim,
      status: 'failed',
      cronRecoverable: canRetry,
      nowMs,
      checkpointPatch: {
        executionMode,
        simulated,
        retryable: canRetry,
        nextRetryAfterMs,
        failureReason: 'dispatch_error',
      },
    }).catch(() => {});
    return {
      scheduleId,
      runId,
      outcome: 'error',
      executionMode,
      simulated,
      reason: 'dispatch_error',
    };
  }
}

/**
 * Loads up to `maxPages * pageSize` enabled schedules starting AFTER the persisted rotating cursor.
 * Resets cursor to `null` when reaching the end of the collection, and persists `tailId` when
 * hitting `maxPages` so schedules beyond 1,000 are never starved or double-scanned within a cycle.
 */
export async function scanEnabledSchedulesWithCursor(params: {
  db: FirebaseFirestore.Firestore;
  pageSize?: number;
  maxPages?: number;
  nowMs: number;
  deferCommit?: boolean;
}): Promise<{
  docs: FirebaseFirestore.QueryDocumentSnapshot[];
  pagesScanned: number;
  startCursor: string | null;
  nextCursor: string | null;
  commitCursor: () => Promise<void>;
}> {
  const { db, nowMs } = params;
  const pageSize = params.pageSize ?? CRON_PAGE_SIZE;
  const maxPages = params.maxPages ?? CRON_MAX_PAGES;
  const cursorRef = db.collection(CURSOR_COLLECTION).doc(CURSOR_DOC_ID);
  const cursorSnap = await cursorRef.get();
  const startCursor =
    cursorSnap.exists && typeof cursorSnap.data()?.lastScheduleId === 'string'
      ? (cursorSnap.data()?.lastScheduleId as string)
      : null;

  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let pagesScanned = 0;
  let lastId: string | null = startCursor;
  let nextCursor: string | null = null;

  while (pagesScanned < maxPages) {
    let query = db
      .collection(SCHEDULES_COLLECTION)
      .where('enabled', '==', true)
      .orderBy(FieldPath.documentId())
      .limit(pageSize);
    if (lastId) query = query.startAfter(lastId);

    const snap = await query.get();
    pagesScanned += 1;

    if (snap.empty) {
      nextCursor = null;
      break;
    }

    docs.push(...snap.docs);
    const tailId = snap.docs[snap.docs.length - 1].id;
    lastId = tailId;

    if (snap.docs.length < pageSize) {
      nextCursor = null;
      break;
    }

    if (pagesScanned >= maxPages) {
      nextCursor = tailId;
    }
  }

  const commitCursor = async () => {
    await cursorRef.set(
      {
        lastScheduleId: nextCursor,
        updatedAt: new Date(nowMs).toISOString(),
      },
      { merge: true }
    );
  };

  if (!params.deferCommit) {
    await commitCursor();
  }

  return { docs, pagesScanned, startCursor, nextCursor, commitCursor };
}
