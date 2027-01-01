import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  isValidTimeZone,
  scheduleRuleSchema,
  validateCronExpression,
  type ScheduleRule,
} from '@/lib/v51/automations';
import { authorizeScheduleWorkflow } from '@/lib/v51/scheduleDispatch';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const COLLECTION = 'workspace_schedules';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

interface PersistedSchedule extends ScheduleRule {
  ownerUid: string;
  workspaceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-sched-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many schedule requests.', limit.retryAfter);

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ schedules: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const workspaceId = new URL(req.url).searchParams.get('workspaceId')?.trim() || undefined;
  if (workspaceId) {
    if (!SAFE_ID_RE.test(workspaceId)) {
      return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!member) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  try {
    const query = workspaceId
      ? db.collection(COLLECTION).where('workspaceId', '==', workspaceId).limit(50)
      : db.collection(COLLECTION).where('ownerUid', '==', auth.user.uid).limit(50);

    const snap = await query.get();
    const schedules = snap.docs
      .map((doc) => doc.data() as PersistedSchedule)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return NextResponse.json({ schedules }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load schedules.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-sched-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many schedule updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 8_192);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const raw = (body.data ?? {}) as Record<string, unknown>;
  const workspaceId =
    typeof raw.workspaceId === 'string' && raw.workspaceId.trim()
      ? raw.workspaceId.trim()
      : undefined;

  if (workspaceId && !SAFE_ID_RE.test(workspaceId)) {
    return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
  }

  // Always mint schedule ID server-side to prevent cross-tenant overwrite (IDOR).
  const serverId = crypto.randomUUID();
  const parsed = scheduleRuleSchema.safeParse({
    ...raw,
    id: serverId,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid schedule rule.' }, { status: 400 });
  }

  const cronCheck = validateCronExpression(parsed.data.cron);
  if (!cronCheck.valid) {
    return NextResponse.json({ error: cronCheck.reason ?? 'Invalid cron.' }, { status: 400 });
  }
  if (!isValidTimeZone(parsed.data.timezone)) {
    return NextResponse.json({ error: 'Invalid IANA time zone.' }, { status: 400 });
  }
  if (parsed.data.executionMode === 'live' && process.env.ALLOW_LIVE_SCHEDULED_AI !== 'true') {
    return NextResponse.json(
      {
        error:
          'Live scheduled AI execution is disabled on this environment. Use executionMode "simulation" (zero provider calls).',
      },
      { status: 403 }
    );
  }

  const wfAuth = await authorizeScheduleWorkflow({
    workflowId: parsed.data.workflowId,
    workspaceId: workspaceId ?? null,
    actorUid: auth.user.uid,
    isPlatformAdmin: auth.user.role === 'admin',
  });
  if (!wfAuth.ok) {
    return NextResponse.json({ error: wfAuth.error }, { status: wfAuth.status });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const nowIso = new Date().toISOString();
  const record: PersistedSchedule = {
    ...parsed.data,
    id: serverId,
    ownerUid: auth.user.uid,
    workspaceId: workspaceId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await db.collection(COLLECTION).doc(record.id).set(record);
    return NextResponse.json(
      { schedule: record },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to save schedule.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-sched-delete', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many schedule deletions.', limit.retryAfter);

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!SAFE_ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid schedule id.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: 'Schedule not found.' }, { status: 404 });

    const existing = snap.data() as PersistedSchedule;
    if (existing.ownerUid !== auth.user.uid && auth.user.role !== 'admin') {
      if (!existing.workspaceId) {
        return NextResponse.json({ error: 'Schedule not found.' }, { status: 404 });
      }
      const member = await getWorkspaceForMember(existing.workspaceId, auth.user.uid, false);
      if (!member || !isRoleAtLeast(member.role, 'admin')) {
        return NextResponse.json(
          { error: 'Insufficient role to delete schedule.' },
          { status: 403 }
        );
      }
    }

    await ref.delete();
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to delete schedule.' }, { status: 503 });
  }
}
