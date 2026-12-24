import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { TIER_QUOTAS } from '@/data/quotas';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { sanitizeGeneratedHtml, validatePreviewHtmlStructure } from '@/lib/demo/htmlSanitizer';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, readJsonWithLimit } from '@/lib/security/http';
import { normalizeHex } from '@/lib/security/schemas';

export const runtime = 'nodejs';

const savePreviewSchema = z.object({
  businessName: z.string().trim().min(1).max(80),
  industry: z.string().trim().min(1).max(60),
  theme: z.enum(['light', 'dark']).catch('light'),
  primaryColor: z.string().trim().optional().default('#2563eb'),
  accentColor: z.string().trim().optional().default('#06b6d4'),
  html: z.string().min(400).max(250_000),
});

export async function GET(req: Request) {
  const user = await getOptionalAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  }

  const snap = await db.collection('saved_previews').where('userId', '==', user.uid).limit(50).get();
  const previews = snap.docs
    .map((doc) => {
      const d = doc.data() as {
        businessName?: string;
        industry?: string;
        theme?: 'light' | 'dark';
        primaryColor?: string;
        accentColor?: string;
        version?: number;
        createdAt?: { toDate?: () => Date };
      };
      const dt = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(0);
      return {
        id: doc.id,
        businessName: d.businessName || 'Untitled Preview',
        industry: d.industry || 'General',
        theme: d.theme === 'dark' ? 'dark' : 'light',
        primaryColor: d.primaryColor || '#2563eb',
        accentColor: d.accentColor || '#06b6d4',
        version: typeof d.version === 'number' ? d.version : 1,
        createdAt: dt.toISOString(),
        sortMs: dt.getTime(),
      };
    })
    .sort((a, b) => b.sortMs - a.sortMs)
    .map(({ sortMs: _omit, ...rest }) => rest);

  return NextResponse.json({ previews }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const user = await getOptionalAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to save previews.' }, { status: 401 });
  }

  const bodyResult = await readJsonWithLimit(req, 300 * 1024);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.reason === 'too_large' ? 'Preview is too large to save.' : 'Invalid JSON.' },
      { status: bodyResult.reason === 'too_large' ? 413 : 400 }
    );
  }

  const parsed = savePreviewSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid preview payload.' }, { status: 400 });
  }

  const safeHtml = sanitizeGeneratedHtml(parsed.data.html);
  if (!validatePreviewHtmlStructure(safeHtml).valid) {
    return NextResponse.json({ error: 'Preview HTML failed safety validation.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  }

  const maxSaved = TIER_QUOTAS[user.tier].savedPreviewsMax;
  const countSnap = await db.collection('saved_previews').where('userId', '==', user.uid).count().get();
  const currentCount = countSnap.data().count;
  if (currentCount >= maxSaved) {
    return NextResponse.json(
      {
        error: `Saved preview limit reached (${maxSaved}/${maxSaved}). Delete an older preview or request Pro access.`,
      },
      { status: 429 }
    );
  }

  const docRef = await db.collection('saved_previews').add({
    userId: user.uid,
    businessName: parsed.data.businessName,
    industry: parsed.data.industry,
    theme: parsed.data.theme,
    primaryColor: normalizeHex(parsed.data.primaryColor, '#2563eb'),
    accentColor: normalizeHex(parsed.data.accentColor, '#06b6d4'),
    html: safeHtml,
    version: 1,
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ id: docRef.id }, { status: 201 });
}
