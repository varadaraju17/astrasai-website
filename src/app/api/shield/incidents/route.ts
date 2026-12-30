import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  appendPrivacyAuditEvent,
  listPrivacyAuditEvents,
} from '@/lib/shield/governance/auditChain';
import {
  readBoundedJson,
  resolveShieldAccess,
  shieldErrorResponse,
} from '@/lib/shield/governance/httpAuth';
import {
  createPrivacyIncident,
  getRule7SlaStatus,
  listPrivacyIncidents,
  updatePrivacyIncident,
} from '@/lib/shield/governance/incidentWorkflow';

export const runtime = 'nodejs';

const createIncidentSchema = z.object({
  workspaceId: z.string().max(80).optional(),
  title: z.string().min(4).max(120),
  summary: z.string().min(6).max(600),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  isDrill: z.boolean().optional(),
  affectedCategories: z.array(z.string().max(40)).max(20).optional(),
  estimatedSubjects: z.number().int().min(0).max(10_000_000).optional(),
  containmentActions: z.string().max(500).optional(),
});

const patchIncidentSchema = z.object({
  workspaceId: z.string().max(80).optional(),
  incidentId: z.string().min(4).max(80),
  action: z.enum([
    'update_fields',
    'draft_initial_notice',
    'approve_initial_notice',
    'draft_detail_report',
    'approve_detail_report',
    'close',
  ]),
  containmentActions: z.string().max(500).optional(),
  rootCause: z.string().max(500).optional(),
  remediationPlan: z.string().max(500).optional(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const access = await resolveShieldAccess(req, url.searchParams.get('workspaceId'), {
    requireAdmin: true,
  });
  if ('response' in access) return access.response;
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const [incidents, audit] = await Promise.all([
      listPrivacyIncidents(db, access.ctx.workspaceId),
      listPrivacyAuditEvents(db, access.ctx.workspaceId, 50),
    ]);
    return NextResponse.json(
      {
        workspaceId: access.ctx.workspaceId,
        incidents: incidents.map((inc) => ({ ...inc, sla: getRule7SlaStatus(inc) })),
        auditIntegrity: audit.integrity,
        auditEvents: audit.entries.slice(-20).reverse(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to load privacy incidents.');
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const bodyRes = await readBoundedJson(req);
  if ('response' in bodyRes) return bodyRes.response;
  const parsed = createIncidentSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid incident payload.' }, { status: 400 });
  }

  const access = await resolveShieldAccess(req, parsed.data.workspaceId, { requireAdmin: true });
  if ('response' in access) return access.response;
  const limit = await checkRateLimit('shield-incident', access.ctx.uid, 10, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many incident actions. Please wait.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const incident = await createPrivacyIncident(db, {
      ...parsed.data,
      workspaceId: access.ctx.workspaceId,
      createdBy: access.ctx.uid,
    });
    await appendPrivacyAuditEvent(db, {
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      action: incident.isDrill ? 'incident.drill.created' : 'incident.created',
      target: incident.id,
      details: `severity=${incident.severity} deadline=${incident.detailDeadlineAt}`,
    });
    return NextResponse.json(
      { incident: { ...incident, sla: getRule7SlaStatus(incident) } },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to create incident.');
  }
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const bodyRes = await readBoundedJson(req);
  if ('response' in bodyRes) return bodyRes.response;
  const parsed = patchIncidentSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid incident update payload.' }, { status: 400 });
  }

  const access = await resolveShieldAccess(req, parsed.data.workspaceId, { requireAdmin: true });
  if ('response' in access) return access.response;
  const limit = await checkRateLimit('shield-incident-patch', access.ctx.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many incident updates. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Privacy store unavailable.' }, { status: 503 });
  }

  try {
    const incident = await updatePrivacyIncident(db, {
      ...parsed.data,
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
    });
    await appendPrivacyAuditEvent(db, {
      workspaceId: access.ctx.workspaceId,
      actorUid: access.ctx.uid,
      action: `incident.${parsed.data.action}`,
      target: incident.id,
      details: `status=${incident.status} drill=${incident.isDrill}`,
    });
    return NextResponse.json(
      { incident: { ...incident, sla: getRule7SlaStatus(incident) } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return shieldErrorResponse(error, 'Unable to update incident.');
  }
}
