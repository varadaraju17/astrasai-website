import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { fetchPublicHtmlWithHeaders } from '@/lib/demo/referenceExtractor';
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
import {
  analyzeWebsiteForDpdp,
  discoverPrivacyPolicyUrl,
  isSameSiteHost,
  type WebsiteScanPrivacyPage,
} from '@/lib/shield/dpdpWebsiteScan';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 15;

const dpdpScanSchema = z.object({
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
          { error: 'Website scanning is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const limit = await checkRateLimit('dpdp-scan', getClientIp(req), 8, 60, req.signal);
  if (!limit.ok) {
    return rateLimitedResponse(
      'Too many DPDP scan requests. Please wait a moment.',
      limit.retryAfter
    );
  }

  const bodyResult = await readJsonWithLimit(req, 2048);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = dpdpScanSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Enter a valid public website URL.' },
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

  const startedAt = Date.now();
  const deadline = AbortSignal.any([req.signal, AbortSignal.timeout(12_000)]);
  const home = await fetchPublicHtmlWithHeaders(normalized.url, deadline);
  if (!home.html) {
    return NextResponse.json(
      { error: home.note || 'Could not fetch HTML from that website.' },
      { status: 422 }
    );
  }

  let privacyPage: WebsiteScanPrivacyPage | null = null;
  const discoveredPrivacyUrl = discoverPrivacyPolicyUrl(home.html, home.finalUrl);
  if (discoveredPrivacyUrl) {
    const privNormalized = normalizeReferenceUrl(discoveredPrivacyUrl);
    if (
      !privNormalized.invalid &&
      privNormalized.url &&
      isSameSiteHost(home.finalUrl, privNormalized.url.toString())
    ) {
      if (privNormalized.url.toString() === home.finalUrl) {
        privacyPage = {
          url: discoveredPrivacyUrl,
          fetched: true,
          statusCode: home.statusCode,
          html: home.html,
        };
      } else {
        const fetchedPriv = await fetchPublicHtmlWithHeaders(privNormalized.url, deadline);
        privacyPage = {
          url: fetchedPriv.finalUrl,
          fetched: Boolean(fetchedPriv.html),
          statusCode: fetchedPriv.statusCode,
          html: fetchedPriv.html ?? undefined,
          note: fetchedPriv.note,
        };
      }
    } else {
      privacyPage = {
        url: discoveredPrivacyUrl,
        fetched: false,
        note: 'External privacy policy host was not auto-fetched.',
      };
    }
  }

  const result = analyzeWebsiteForDpdp({
    scannedUrl: normalized.url.toString(),
    finalUrl: home.finalUrl,
    statusCode: home.statusCode,
    html: home.html,
    headers: home.headers,
    privacyPage,
    durationMs: Date.now() - startedAt,
  });

  return NextResponse.json({ result }, { headers: { 'Cache-Control': 'no-store' } });
}
