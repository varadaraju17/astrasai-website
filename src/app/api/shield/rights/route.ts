import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { appendPrivacyAuditEvent } from '@/lib/shield/governance/auditChain';
import {
  createRightsRequest,
  executeErasureRequest,
  listRightsRequests,
} from '@/lib/shield/governance/erasureCoordinator';
import {
  readBoundedJson,
  resolveShieldAccess,
  shieldErrorResponse,
} from '@/lib/shield/governance/httpAuth';

export const runtime = 'nodejs';

const createSchema = z.object({
  workspaceId: z.string().max(80).optional(),
  type: z.enum(['access', 'correction', 'erasure', 'grievance', 'withdraw_consent']),
  reason: z.string().min(4).max(500),
  idempotencyKey: z.string().max(80).optional(),
});

const patchSchema = z.object({
  workspaceId: z.string().max(80).optional(),
  requestId: z.string().min(4).max(80),
  action: z.enum(['execute_erasure']),
  legalHold: z.boolean().optional(),
  legalHoldReason: z.string().max(240).optional(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const access = await resolveShieldAccess(req, url.searchParams.get('workspaceId'));
  if ('response' in access) return access.response;
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const requests = await listRightsRequests(
      db,
      access.ctx.workspaceId,
      access.ctx.isWorkspaceAdmin ? undefined : access.ctx.uid
    );
    return NextResponse.json(
      { workspaceId: access.ctx.workspaceId, requests },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to load rights requests.');
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const bodyRes = await readBoundedJson(req);
  if ('response' in bodyRes) return bodyRes.response;
  const parsed = createSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid rights request payload.' }, { status: 400 });
  }

  const access = await resolveShieldAccess(req, parsed.data.workspaceId);
  if ('response' in access) return access.response;
  const limit = await checkRateLimit('shield-rights', access.ctx.uid, 10, 300);
  if (!limit.ok) {
    return rateLimitedResponse('Too many rights requests. Please wait.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const request = await createRightsRequest(db, {
      workspaceId: access.ctx.workspaceId,
      subjectUid: access.ctx.uid,
      type: parsed.data.type,
      reason: parsed.data.reason,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    await appendPrivacyAuditEvent(db, {
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      action: `rights.${parsed.data.type}.submitted`,
      target: request.id,
      details: `status=${request.status}`,
    });
    return NextResponse.json(
      { request },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to submit rights request.');
  }
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const bodyRes = await readBoundedJson(req);
  if ('response' in bodyRes) return bodyRes.response;
  const parsed = patchSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid rights action payload.' }, { status: 400 });
  }

  const access = await resolveShieldAccess(req, parsed.data.workspaceId, { requireAdmin: true });
  if ('response' in access) return access.response;
  const limit = await checkRateLimit('shield-rights-exec', access.ctx.uid, 10, 300);
  if (!limit.ok) {
    return rateLimitedResponse('Too many erasure executions. Please wait.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const request = await executeErasureRequest(db, {
      requestId: parsed.data.requestId,
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      legalHold: parsed.data.legalHold,
      legalHoldReason: parsed.data.legalHoldReason,
    });
    await appendPrivacyAuditEvent(db, {
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      action: 'rights.erasure.executed',
      target: request.id,
      details: `status=${request.status} legalHold=${request.legalHold} targets=${request.receipts.length}`,
    });
    return NextResponse.json({ request }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to execute erasure request.');
  }
}
