import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { createWorkflowRun } from '@/lib/v4/workflowStore';
import type { ScheduleRule } from '@/lib/v51/automations';

export const runtime = 'nodejs';

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Zero-cost external cron entrypoint (GitHub Actions / Vercel Cron).
 * Strictly fail-closed: rejects requests whenever CRON_SECRET is unset or mismatched.
 * Uses a UTC minute bucket (`lastTriggeredBucket`) to prevent duplicate triggers within the same minute.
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

  const minuteBucket = new Date().toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm

  try {
    const snap = await db
      .collection('workspace_schedules')
      .where('enabled', '==', true)
      .limit(20)
      .get();
    const triggered: string[] = [];
    const skipped: string[] = [];

    for (const doc of snap.docs) {
      const ref = doc.ref;
      const claimed = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(ref);
        if (!fresh.exists) return null;
        const data = fresh.data() as ScheduleRule & {
          ownerUid?: string;
          workspaceId?: string | null;
          lastTriggeredBucket?: string;
        };
        if (!data.enabled || !data.workflowId || !data.ownerUid) return null;
        if (data.lastTriggeredBucket === minuteBucket) return null;
        tx.update(ref, {
          lastTriggeredBucket: minuteBucket,
          lastTriggeredAt: new Date().toISOString(),
        });
        return data;
      });

      if (!claimed || !claimed.ownerUid) {
        skipped.push(doc.id);
        continue;
      }

      await createWorkflowRun({
        workflowId: claimed.workflowId,
        ownerUid: claimed.ownerUid,
        workspaceId: claimed.workspaceId ?? undefined,
        status: 'running',
        currentStep: 0,
        completedNodeIds: [],
        checkpointState: {
          kind: 'workflow',
          workflowName: claimed.name,
          triggeredBy: 'cron',
          scheduleId: doc.id,
          minuteBucket,
          actualCostUsd: 0,
        },
      });
      triggered.push(doc.id);
    }

    return NextResponse.json(
      { ok: true, minuteBucket, triggeredCount: triggered.length, triggered, skipped },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to execute cron triggers.' }, { status: 503 });
  }
}
