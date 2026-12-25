import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { fetchReferenceSummary } from '@/lib/demo/referenceExtractor';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 15;

const fetchRefSchema = z.object({
  url: z.string().trim().min(1, 'Please enter a website URL first.').max(300),
});

function inferBusinessName(title: string, hostname: string): string {
  const cleanedTitle = title.split(/\s*[|\-–—:]\s*/)[0]?.trim() || '';
  if (cleanedTitle && cleanedTitle.length <= 80) return cleanedTitle;
  const base = hostname.replace(/^www\./i, '').split('.')[0] || '';
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : '';
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const user = await getOptionalAuthUser(req);
  if (!user) {
    return NextResponse.json(
      { error: 'Please sign in free to fetch website info.', requiresAuth: true },
      { status: 401 }
    );
  }
  if (user.disabled) {
    return NextResponse.json(
      { error: 'This account has been suspended. Please contact services@astrasai.in.' },
      { status: 403 }
    );
  }

  try {
    const sysSettings = await getSystemSettings();
    if (!sysSettings.demoEnabled && user.role !== 'admin') {
      return NextResponse.json(
        {
          error:
            sysSettings.maintenanceMessage ||
            'The AI preview generator is temporarily paused for maintenance. Please check back shortly.',
        },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const limit = await checkRateLimit('fetch-ref', user.uid, 10, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many fetch requests. Please wait a moment.', limit.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 2048);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = fetchRefSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Please enter a valid website URL.' },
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
      { error: note || 'Could not read content from that website.' },
      { status: 422 }
    );
  }

  const businessName = inferBusinessName(summary.title, refParsed.url.hostname).slice(0, 80);
  const description = (summary.metaDescription || summary.headings.slice(0, 2).join(' — ')).slice(
    0,
    400
  );
  const services = summary.navItems
    .filter((item) => !/^(home|about|contact|login|sign in|blog|faq|privacy|terms)$/i.test(item))
    .slice(0, 6)
    .join(', ')
    .slice(0, 300);

  return NextResponse.json(
    {
      url: summary.url,
      businessName,
      description,
      services,
      colorHints: summary.colorHints,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
