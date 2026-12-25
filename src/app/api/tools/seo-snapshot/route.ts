import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { analyzeTechnicalSeo } from '@/lib/agent/skills/seoChecks';
import { fetchPublicHtml } from '@/lib/demo/referenceExtractor';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import {
  forbiddenOriginResponse,
  getClientIp,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 20;

const seoRequestSchema = z.object({
  url: z.string().trim().min(1, 'Please enter a website URL.').max(300),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'seo_snapshot')) {
      const user = await getOptionalAuthUser(req);
      if (user?.role !== 'admin') {
        return NextResponse.json(
          { error: 'Technical SEO Checker is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const limit = await checkRateLimit('seo-snapshot', getClientIp(req), 12, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many SEO checks. Please wait a moment.', limit.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 2048);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = seoRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please enter a valid website URL.' },
      { status: 400 }
    );
  }

  const normalized = normalizeReferenceUrl(parsed.data.url);
  if (normalized.invalid || !normalized.url) {
    return NextResponse.json(
      { error: 'Please enter a valid public http(s) website URL.' },
      { status: 400 }
    );
  }

  const fetched = await fetchPublicHtml(normalized.url);
  if (!fetched.html) {
    return NextResponse.json(
      { error: fetched.note || 'Could not reach that website.' },
      { status: 422 }
    );
  }

  const report = analyzeTechnicalSeo(fetched.html, fetched.finalUrl);
  return NextResponse.json(
    { report, tokensUsed: 0 },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
