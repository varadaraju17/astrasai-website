import { NextResponse } from 'next/server';
import { z } from 'zod';
import { redactPiiText, scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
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

const ragUrlSchema = z.object({
  url: z.string().trim().min(1, 'Enter a public website URL.').max(300),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox')) {
      const user = await getOptionalAuthUser(req);
      if (user?.role !== 'admin') {
        return NextResponse.json(
          { error: 'URL import is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const quota = await checkRateLimit('rag-url', getClientIp(req), 12, 60, req.signal, {
    failClosed: true,
  });
  if (!quota.ok) {
    return rateLimitedResponse('Too many URL imports. Please wait a minute.', quota.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 2048);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = ragUrlSchema.safeParse(bodyResult.data);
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
      { error: note || 'Could not fetch readable content from that website.' },
      { status: 422 }
    );
  }

  const sections: string[] = [];
  if (summary.title) sections.push(`# ${summary.title}`);
  sections.push(`Source URL: ${summary.url}`);
  if (summary.metaDescription) sections.push(`Summary\n${summary.metaDescription}`);
  if (summary.headings.length > 0) sections.push(`Key Sections\n${summary.headings.join('\n')}`);
  if (summary.navItems.length > 0) sections.push(`Navigation\n${summary.navItems.join(' | ')}`);
  if (summary.bodyExcerpt) sections.push(`Content\n${summary.bodyExcerpt}`);

  const rawText = sections.join('\n\n').trim();
  const injectionScan = scanForPromptInjection(rawText);
  const piiResult = redactPiiText(injectionScan.sanitizedText);
  const text = piiResult.redactedText.trim();

  if (text.length < 40) {
    return NextResponse.json(
      {
        error:
          'This site returned very little static text (it may render via client-side JavaScript). Try pasting its text or exporting as PDF.',
      },
      { status: 422 }
    );
  }

  let hostname = summary.url;
  try {
    hostname = new URL(summary.url).hostname.replace(/^www\./, '');
  } catch {
    // Keep full URL label
  }

  return NextResponse.json(
    {
      name: summary.title ? `${hostname} — ${summary.title.slice(0, 42)}` : hostname,
      url: summary.url,
      text,
      ...(injectionScan.safe ? {} : { injectionFlagged: true }),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
