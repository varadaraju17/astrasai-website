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
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const leadSchema = z.object({
  widgetId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(140).optional().or(z.literal('')),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
  summary: z.string().trim().max(600).default('Requested human follow-up'),
});

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const snap = await db
    .collection('rag_leads')
    .where('userId', '==', auth.user.uid)
    .limit(50)
    .get();

  const leads = snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        widgetId: String(d.widgetId || ''),
        name: String(d.name || ''),
        email: String(d.email || ''),
        phone: String(d.phone || ''),
        summary: String(d.summary || ''),
        createdAt:
          d.createdAt && typeof d.createdAt.toDate === 'function'
            ? d.createdAt.toDate().toISOString()
            : '',
      };
    })
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));

  return NextResponse.json({ leads }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const limit = await checkRateLimit('rag-lead', getClientIp(req), 8, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many submissions. Please wait a minute.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please provide your name and valid email or phone.' }, { status: 400 });
  }
  if (!parsed.data.email && !parsed.data.phone) {
    return NextResponse.json({ error: 'Provide either an email address or WhatsApp number.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Service unavailable.' }, { status: 503 });

  const widgetDoc = await db.collection('rag_widgets').doc(parsed.data.widgetId).get();
  if (!widgetDoc.exists) {
    return NextResponse.json({ error: 'Widget not found.' }, { status: 404 });
  }

  const ownerUid = String(widgetDoc.data()?.userId || '');
  const workspaceId = String(widgetDoc.data()?.workspaceId || '');

  await db.collection('rag_leads').add({
    userId: ownerUid,
    workspaceId,
    widgetId: parsed.data.widgetId,
    name: parsed.data.name,
    email: parsed.data.email || '',
    phone: parsed.data.phone || '',
    summary: parsed.data.summary,
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ saved: true }, { headers: { 'Cache-Control': 'no-store' } });
}
