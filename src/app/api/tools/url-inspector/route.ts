import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { fetchReferenceSummary } from '@/lib/demo/referenceExtractor';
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
export const maxDuration = 15;

const urlInspectorSchema = z.object({
  url: z.string().trim().min(1, 'Please enter a website URL.').max(300),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'fetch_url')) {
      const user = await getOptionalAuthUser(req);
      if (user?.role !== 'admin') {
        return NextResponse.json(
          { error: 'URL Inspector is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const limit = await checkRateLimit('url-inspector', getClientIp(req), 12, 60, req.signal);
  if (!limit.ok) {
    return rateLimitedResponse(
      'Too many inspection requests. Please wait a moment.',
      limit.retryAfter
    );
  }

  const bodyResult = await readJsonWithLimit(req, 2048);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = urlInspectorSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid public website URL.' },
      { status: 400 }
    );
  }

  const refParsed = normalizeReferenceUrl(parsed.data.url);
  if (refParsed.invalid || !refParsed.url) {
    return NextResponse.json(
      { error: 'Please enter a valid public http(s) website URL.' },
      { status: 400 }
    );
  }

  const { summary, note } = await fetchReferenceSummary(refParsed.url);
  if (!summary) {
    return NextResponse.json(
      { error: note || 'Could not extract content from that website.' },
      { status: 422 }
    );
  }

  return NextResponse.json({ summary }, { headers: { 'Cache-Control': 'no-store' } });
}
