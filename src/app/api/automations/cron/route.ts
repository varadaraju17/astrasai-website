import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { WORKFLOW_RUNS_COLLECTION, type WorkflowRunStatus } from '@/lib/v4/workflowStore';
import { findDueCronBucketsSince } from '@/lib/v51/automations';
import {
  CRON_RECOVERY_LIMIT,
  dispatchSingleCronRun,
  scanEnabledSchedulesWithCursor,
  SCHEDULES_COLLECTION,
  type CronRunCheckpoint,
  type CronScheduleDoc,
} from '@/lib/v51/cronDispatch';

export const runtime = 'nodejs';

export const DEFAULT_LOOKBACK_MINUTES = 5;

/**
 * Distinguishes omitted/blank `lookbackMinutes` (defaults to 5) from explicit `0` (0),
 * and rejects malformed or negative values.
 */
export function parseLookbackMinutes(
  raw: string | null
): { ok: true; value: number } | { ok: false } {
  if (raw === null || raw.trim() === '') {
    return { ok: true, value: DEFAULT_LOOKBACK_MINUTES };
  }
  if (!/^\d+$/.test(raw.trim())) {
    return { ok: false };
  }
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n) || n < 0) {
    return { ok: false };
  }
  return { ok: true, value: Math.min(15, n) };
}

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Zero-cost external cron entrypoint (GitHub Actions / Vercel Cron).
 * - Strictly fail-closed: rejects whenever CRON_SECRET is unset or mismatched.
 * - Phase 1: Recovers retryable failed runs & expired-lease `running` runs independently of the lookback window.
 * - Phase 2: Scans enabled schedules using a persisted rotating cursor (no starvation beyond 1,000 schedules).
 * - Evaluates cron expressions in each schedule's IANA time zone using standard DOM/DOW OR semantics,
 *   and dispatches ALL matching occurrences inside the bounded lookback window.
 * - Uses deterministic RFC-4122 UUIDs shared across Firestore, engine checkpoints, and `/api/approvals/[runId]/decision`.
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
  const nowMs = now.getTime();
  const url = new URL(req.url);
  const parsedLookback = parseLookbackMinutes(url.searchParams.get('lookbackMinutes'));
  if (!parsedLookback.ok) {
    return NextResponse.json(
      { error: 'lookbackMinutes must be a non-negative integer (0–15).' },
      { status: 400 }
    );
  }
  const lookbackMinutes = parsedLookback.value;

  const triggered: Array<{
    scheduleId: string;
    runId: string;
    status: WorkflowRunStatus;
    executionMode: 'simulation' | 'live';
    simulated: boolean;
  }> = [];
  const recovered: Array<{
    scheduleId: string;
    runId: string;
    status: WorkflowRunStatus;
    executionMode: 'simulation' | 'live';
    simulated: boolean;
  }> = [];
  const skippedNotDue: string[] = [];
  const skippedAlreadyHandled: string[] = [];
  const denied: Array<{ scheduleId: string; reason: string }> = [];
  const errors: Array<{ scheduleId: string; error: string }> = [];

  try {
    // Phase 1: Recover durable cron jobs independently of the cron lookback window.
    const recoverableSnap = await db
      .collection(WORKFLOW_RUNS_COLLECTION)
      .where('cronRecoverable', '==', true)
      .limit(CRON_RECOVERY_LIMIT)
      .get();

    const recoveredKeys = new Set<string>();
    for (const runDoc of recoverableSnap.docs) {
      const runData = runDoc.data() as {
        workflowId?: string;
        ownerUid?: string;
        workspaceId?: string | null;
        checkpointState?: Partial<CronRunCheckpoint>;
      };
      const ckpt = runData.checkpointState;
      const scheduleId = ckpt?.scheduleId;
      const matchedBucket = ckpt?.matchedBucket;
      if (!scheduleId || !matchedBucket) continue;

      const scheduleRef = db.collection(SCHEDULES_COLLECTION).doc(scheduleId);
      const scheduleSnap = await scheduleRef.get();
      if (!scheduleSnap.exists) continue;
      const schedule = scheduleSnap.data() as CronScheduleDoc;
      if (!schedule.enabled || !schedule.workflowId || !schedule.ownerUid) continue;

      recoveredKeys.add(`${scheduleId}:${matchedBucket}`);
      const out = await dispatchSingleCronRun({
        db,
        scheduleRef,
        scheduleId,
        schedule,
        matchedBucket,
        nowMs,
        signal: req.signal,
        runIdOverride: runDoc.id,
      });

      if (out.outcome === 'triggered' && out.status) {
        recovered.push({
          scheduleId,
          runId: out.runId,
          status: out.status,
          executionMode: out.executionMode ?? 'simulation',
          simulated: out.simulated ?? true,
        });
      } else if (out.outcome === 'denied') {
        denied.push({ scheduleId, reason: out.reason ?? 'denied' });
      } else if (out.outcome === 'error') {
        errors.push({ scheduleId, error: 'Recovery dispatch failed; eligible for retry.' });
      }
    }

    // Phase 2: Rotating cursor scan (commit cursor ONLY after batch dispatches cleanly without errors).
    const scan = await scanEnabledSchedulesWithCursor({ db, nowMs, deferCommit: true });

    for (const doc of scan.docs) {
      const data = doc.data() as CronScheduleDoc;
      if (!data.workflowId || !data.ownerUid || !data.cron || !data.timezone) {
        denied.push({ scheduleId: doc.id, reason: 'malformed_schedule' });
        continue;
      }

      const dueBuckets = findDueCronBucketsSince(data.cron, data.timezone, now, lookbackMinutes);
      if (dueBuckets.length === 0) {
        skippedNotDue.push(doc.id);
        continue;
      }

      for (const matchedBucket of dueBuckets) {
        if (recoveredKeys.has(`${doc.id}:${matchedBucket}`)) {
          skippedAlreadyHandled.push(doc.id);
          continue;
        }
        const out = await dispatchSingleCronRun({
          db,
          scheduleRef: doc.ref,
          scheduleId: doc.id,
          schedule: data,
          matchedBucket,
          nowMs,
          signal: req.signal,
        });

        if (out.outcome === 'triggered' && out.status) {
          triggered.push({
            scheduleId: doc.id,
            runId: out.runId,
            status: out.status,
            executionMode: out.executionMode ?? 'simulation',
            simulated: out.simulated ?? true,
          });
        } else if (out.outcome === 'skipped') {
          skippedAlreadyHandled.push(doc.id);
        } else if (out.outcome === 'denied') {
          denied.push({ scheduleId: doc.id, reason: out.reason ?? 'denied' });
        } else if (out.outcome === 'error') {
          errors.push({ scheduleId: doc.id, error: 'Dispatch failed; eligible for retry.' });
        }
      }
    }

    const cursorCommitted = errors.length === 0;
    if (cursorCommitted) {
      await scan.commitCursor();
    }

    return NextResponse.json(
      {
        ok: errors.length === 0,
        evaluatedAt: now.toISOString(),
        lookbackMinutes,
        pagesScanned: scan.pagesScanned,
        startCursor: scan.startCursor,
        nextCursor: cursorCommitted ? scan.nextCursor : scan.startCursor,
        cursorCommitted,
        recoveredCount: recovered.length,
        recovered,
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
