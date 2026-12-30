import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { appendPrivacyAuditEvent } from '@/lib/shield/governance/auditChain';
import {
  listActivePurposes,
  listProcessors,
  listPublishedPolicies,
  listSubjectConsents,
  recordConsentDecision,
} from '@/lib/shield/governance/consentStore';
import {
  readBoundedJson,
  resolveShieldAccess,
  shieldErrorResponse,
} from '@/lib/shield/governance/httpAuth';

export const runtime = 'nodejs';

const consentSchema = z.object({
  workspaceId: z.string().max(80).optional(),
  purposeKey: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_]+$/),
  noticeVersion: z.string().min(2).max(40),
  granted: z.boolean(),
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
    const [policies, purposes, consents, processors] = await Promise.all([
      listPublishedPolicies(db),
      listActivePurposes(db, access.ctx.workspaceId),
      listSubjectConsents(db, access.ctx.workspaceId, access.ctx.uid),
      listProcessors(db),
    ]);
    return NextResponse.json(
      { workspaceId: access.ctx.workspaceId, policies, purposes, consents, processors },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to load privacy consent registry.');
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const bodyRes = await readBoundedJson(req);
  if ('response' in bodyRes) return bodyRes.response;
  const parsed = consentSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid consent payload.' }, { status: 400 });
  }

  const access = await resolveShieldAccess(req, parsed.data.workspaceId);
  if ('response' in access) return access.response;
  const limit = await checkRateLimit('shield-consent', access.ctx.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many consent updates. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const result = await recordConsentDecision(db, {
      workspaceId: access.ctx.workspaceId,
      subjectUid: access.ctx.uid,
      actorUid: access.ctx.uid,
      purposeKey: parsed.data.purposeKey,
      noticeVersion: parsed.data.noticeVersion,
      granted: parsed.data.granted,
      channel: 'web',
    });
    await appendPrivacyAuditEvent(db, {
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      action: parsed.data.granted ? 'consent.grant' : 'consent.withdraw',
      target: parsed.data.purposeKey,
      details: `revision=${result.consent.revision} notice=${result.consent.noticeVersion}`,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to record consent decision.');
  }
}
