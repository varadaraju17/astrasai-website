import { NextResponse } from 'next/server';
import { z } from 'zod';
import { TIER_QUOTAS } from '@/data/quotas';
import { saveOwnedPreview } from '@/lib/account/previews';
import { requireActiveUser } from '@/lib/auth/authorize';
import { sanitizeGeneratedHtml, validatePreviewHtmlStructure } from '@/lib/demo/htmlSanitizer';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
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
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('previews-get', user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const snap = await db
      .collection('saved_previews')
      .where('userId', '==', user.uid)
      .select(
        'businessName',
        'industry',
        'theme',
        'primaryColor',
        'accentColor',
        'version',
        'createdAt'
      )
      .limit(50)
      .get();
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
  } catch {
    return NextResponse.json({ error: 'Could not load previews.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('previews-post', user.uid, 20, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many preview saves. Please wait a minute.', limit.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 300 * 1024);
  if (!bodyResult.ok) {
    return NextResponse.json(
      {
        error:
          bodyResult.reason === 'too_large' ? 'Preview is too large to save.' : 'Invalid JSON.',
      },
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
  let saved: Awaited<ReturnType<typeof saveOwnedPreview>>;
  try {
    saved = await saveOwnedPreview(
      db,
      user.uid,
      maxSaved,
      {
        businessName: parsed.data.businessName,
        industry: parsed.data.industry,
        theme: parsed.data.theme,
        primaryColor: normalizeHex(parsed.data.primaryColor, '#2563eb'),
        accentColor: normalizeHex(parsed.data.accentColor, '#06b6d4'),
        html: safeHtml,
        version: 1,
      },
      user.role === 'admin' ? user.email : null
    );
  } catch {
    return NextResponse.json({ error: 'Could not save preview.' }, { status: 503 });
  }
  if (saved.status === 'suspended') {
    return NextResponse.json({ error: 'Account suspended.' }, { status: 403 });
  }
  if (saved.status === 'limited') {
    return NextResponse.json(
      {
        error: `Saved preview limit reached (${maxSaved}/${maxSaved}). Delete an older preview or request Pro access.`,
      },
      { status: 429 }
    );
  }

  return NextResponse.json({ id: saved.id }, { status: 201 });
}
