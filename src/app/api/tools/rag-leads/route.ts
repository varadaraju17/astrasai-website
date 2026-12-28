import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getClientIp,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, reserveIdempotencyKey } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const SELF_ORIGINS = new Set([
  'https://astrasai.in',
  'https://www.astrasai.in',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

const leadSchema = z.object({
  widgetId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(140).optional().or(z.literal('')),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
  summary: z.string().trim().max(600).default('Requested human follow-up'),
  website: z.string().max(200).optional(),
  hp: z.string().max(200).optional(),
});

function parseExactOrigin(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const isAdmin = auth.user.role === 'admin';

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const url = new URL(req.url);
  const scope = url.searchParams.get('scope');
  const enterpriseWorkspaceId = url.searchParams.get('enterpriseWorkspaceId')?.trim() || '';
  let docs: FirebaseFirestore.QueryDocumentSnapshot[];

  if (enterpriseWorkspaceId) {
    if (enterpriseWorkspaceId.length > 80) {
      return NextResponse.json({ error: 'Invalid enterprise workspace id.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(enterpriseWorkspaceId, auth.user.uid, isAdmin);
    if (!member) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    const wsSnap = await db
      .collection('rag_workspaces')
      .where('enterpriseWorkspaceId', '==', enterpriseWorkspaceId)
      .select()
      .limit(30)
      .get();
    const wsIds = wsSnap.docs.map((d) => d.id);
    if (wsIds.length === 0) {
      return NextResponse.json({ leads: [] }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const snap = await db
      .collection('rag_leads')
      .where('workspaceId', 'in', wsIds.slice(0, 30))
      .limit(100)
      .get();
    docs = [...snap.docs].sort((a, b) => {
      const ta = a.data().createdAt?.toMillis?.() ?? 0;
      const tb = b.data().createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  } else {
    const query =
      isAdmin && scope === 'all'
        ? db.collection('rag_leads').orderBy('createdAt', 'desc').limit(100)
        : db
            .collection('rag_leads')
            .where('userId', '==', auth.user.uid)
            .orderBy('createdAt', 'desc')
            .limit(50);

    const snap = await query.get();
    docs = snap.docs;
  }

  const leads = docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      widgetId: String(d.widgetId || ''),
      name: String(d.name || ''),
      email: String(d.email || ''),
      phone: String(d.phone || ''),
      summary: String(d.summary || ''),
      source: String(d.source || (d.widgetId === 'whatsapp-cloud' ? 'whatsapp' : 'widget')),
      createdAt:
        d.createdAt && typeof d.createdAt.toDate === 'function'
          ? d.createdAt.toDate().toISOString()
          : '',
    };
  });

  return NextResponse.json({ leads }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const limit = await checkRateLimit('rag-lead', getClientIp(req), 8, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many submissions. Please wait a minute.', limit.retryAfter);
  }

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox')) {
      return NextResponse.json({ error: 'Lead capture is temporarily paused.' }, { status: 503 });
    }
  } catch {
    return NextResponse.json({ error: 'Service unavailable.' }, { status: 503 });
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide your name and valid email or phone.' },
      { status: 400 }
    );
  }

  // Honeypot trap: silently accept bot submissions without writing to Firestore
  if (parsed.data.website?.trim() || parsed.data.hp?.trim()) {
    return NextResponse.json({ saved: true }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (!parsed.data.email && !parsed.data.phone) {
    return NextResponse.json(
      { error: 'Provide either an email address or WhatsApp number.' },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Service unavailable.' }, { status: 503 });

  const widgetDoc = await db.collection('rag_widgets').doc(parsed.data.widgetId).get();
  if (!widgetDoc.exists || widgetDoc.data()?.active === false) {
    return NextResponse.json({ error: 'Widget not found or inactive.' }, { status: 404 });
  }

  const widget = widgetDoc.data() || {};
  const allowedOrigins: string[] = Array.isArray(widget.allowedOrigins)
    ? widget.allowedOrigins.map(String)
    : [];
  const origin = parseExactOrigin(req.headers.get('origin'));
  if (allowedOrigins.length > 0) {
    const allowed =
      origin !== null &&
      (SELF_ORIGINS.has(origin) ||
        allowedOrigins.some((entry) => parseExactOrigin(entry) === origin));
    if (!allowed) {
      return forbiddenOriginResponse('Origin not permitted for this widget.');
    }
  } else if (!isAllowedOrigin(req) && origin && !SELF_ORIGINS.has(origin)) {
    return forbiddenOriginResponse();
  }

  // Deduplicate repeated submissions per (widgetId, contactHash) for 1 hour
  const contactKey = `${(parsed.data.email || '').toLowerCase()}|${(parsed.data.phone || '').replace(/\D/g, '')}`;
  const contactHash = crypto.createHash('sha256').update(contactKey).digest('hex').slice(0, 20);
  const dedup = await reserveIdempotencyKey(
    'rag-lead-dedup',
    `${parsed.data.widgetId}:${contactHash}`,
    3600,
    req.signal
  );
  if (dedup === 'duplicate') {
    return NextResponse.json(
      { saved: true, deduplicated: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (dedup === 'unavailable') {
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again shortly.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ownerUid = String(widget.userId || '');
  const workspaceId = String(widget.workspaceId || '');

  await db.collection('rag_leads').add({
    userId: ownerUid,
    workspaceId,
    widgetId: parsed.data.widgetId,
    name: parsed.data.name,
    email: parsed.data.email || '',
    phone: parsed.data.phone || '',
    summary: parsed.data.summary,
    source: 'widget',
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ saved: true }, { headers: { 'Cache-Control': 'no-store' } });
}
