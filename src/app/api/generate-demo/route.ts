import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import type { DemoInput, TokenUsage } from '@/types';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { TIER_QUOTAS } from '@/data/quotas';
import { proxyGenerateDemoToFastApi } from '@/lib/demo/fastApiProxy';
import { generateDemoLocally } from '@/lib/demo/localGenerator';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import { getAdminDb } from '@/lib/firebase/admin';
import { getSystemSettings } from '@/lib/system/settings';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkGlobalDailyLimit, checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { generateDemoSchema, normalizeHex } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;
const MAX_BODY_BYTES = 16 * 1024;
const GLOBAL_DAILY_LIMIT = Math.max(1, Number(process.env.DEMO_GLOBAL_DAILY_LIMIT || 200));

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set('X-Request-Id', requestId);
  return res;
}

async function recordUsageEvent(
  userId: string,
  provider: string,
  ok: boolean,
  usage?: TokenUsage
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    await db.collection('usage_events').add({
      userId,
      tool: 'generate-demo',
      provider,
      ok,
      ...(usage
        ? {
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
          }
        : {}),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    if (!isAllowedOrigin(req)) return withRequestId(forbiddenOriginResponse(), requestId);

    const user = await getOptionalAuthUser(req);
    if (!user) {
      return withRequestId(
        NextResponse.json(
          {
            error: 'Please sign in free to generate custom AI website previews.',
            requiresAuth: true,
          },
          { status: 401 }
        ),
        requestId
      );
    }
    if (user.disabled) {
      return withRequestId(
        NextResponse.json(
          { error: 'This account has been suspended. Please contact services@astrasai.in.' },
          { status: 403 }
        ),
        requestId
      );
    }

    const sysSettings = await getSystemSettings();
    if (!sysSettings.demoEnabled && user.role !== 'admin') {
      return withRequestId(
        NextResponse.json(
          {
            error:
              sysSettings.maintenanceMessage ||
              'The AI preview generator is temporarily paused for maintenance. Please check back shortly.',
          },
          { status: 503 }
        ),
        requestId
      );
    }

    const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      if (bodyResult.reason === 'too_large') {
        return withRequestId(payloadTooLargeResponse(), requestId);
      }
      return withRequestId(
        NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 }),
        requestId
      );
    }

    const parsed = generateDemoSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return withRequestId(
        NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Business Name and Industry are required.' },
          { status: 400 }
        ),
        requestId
      );
    }

    const refParsed = normalizeReferenceUrl(parsed.data.referenceUrl);
    if (refParsed.invalid) {
      return withRequestId(
        NextResponse.json(
          {
            error:
              'Please enter a valid public http(s) reference website URL (ports 80/443 only, e.g., https://example.com).',
          },
          { status: 400 }
        ),
        requestId
      );
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() || '';
    const hasGemini = Boolean(geminiKey && geminiKey !== 'your_gemini_api_key_here');
    const hasOpenRouter = Boolean(
      openRouterKey && openRouterKey !== 'your_openrouter_api_key_here'
    );

    if (!hasGemini && !hasOpenRouter) {
      return withRequestId(
        NextResponse.json(
          {
            error:
              'The live demo generator is not configured yet. Please add GEMINI_API_KEY (or OPENROUTER_API_KEY) on the server.',
          },
          { status: 503 }
        ),
        requestId
      );
    }

    const tierConfig = TIER_QUOTAS[user.tier];
    if (tierConfig.previewCooldownSeconds > 0) {
      const cooldown = await checkRateLimit(
        'generate-demo-cd',
        user.uid,
        1,
        tierConfig.previewCooldownSeconds
      );
      if (!cooldown.ok) {
        return withRequestId(
          rateLimitedResponse(
            `Please wait ${cooldown.retryAfter} second${cooldown.retryAfter === 1 ? '' : 's'} before generating another preview.`,
            cooldown.retryAfter
          ),
          requestId
        );
      }
    }

    const dailyLimit = await checkRateLimit(
      `demo-day:${getUtcDayBucket()}`,
      user.uid,
      tierConfig.previewsPerDay,
      86_400
    );
    if (!dailyLimit.ok) {
      return withRequestId(
        rateLimitedResponse(
          `You have reached your daily limit of ${tierConfig.previewsPerDay} preview${tierConfig.previewsPerDay === 1 ? '' : 's'} (${tierConfig.label}). Upgrade for higher daily limits or try again tomorrow.`,
          dailyLimit.retryAfter
        ),
        requestId
      );
    }

    const globalLimit = await checkGlobalDailyLimit(
      'generate-demo',
      sysSettings.demoDailyLimit || GLOBAL_DAILY_LIMIT
    );
    if (!globalLimit.ok) {
      return withRequestId(
        rateLimitedResponse(
          'Daily preview capacity has been reached. Please try again shortly or contact services@astrasai.in.',
          globalLimit.retryAfter
        ),
        requestId
      );
    }

    const input: DemoInput = {
      businessName: parsed.data.businessName,
      industry: parsed.data.industry,
      description: parsed.data.description,
      services: parsed.data.services,
      contact: parsed.data.contact,
      primaryColor: normalizeHex(parsed.data.primaryColor, '#2563eb'),
      accentColor: normalizeHex(parsed.data.accentColor, '#06b6d4'),
      theme: parsed.data.theme,
      referenceMode: parsed.data.referenceMode,
    };

    const ip = getClientIp(req);
    const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
    if (fastApiUrl) {
      const proxyResult = await proxyGenerateDemoToFastApi({
        fastApiUrl,
        user,
        ip,
        requestId,
        input,
        referenceUrl: refParsed.url ? refParsed.url.toString() : '',
      });
      if (proxyResult.kind === 'passthrough_error') {
        return withRequestId(
          NextResponse.json(
            {
              error: proxyResult.error,
              ...(proxyResult.status === 429
                ? { retryAfter: proxyResult.retryAfter ?? 30 }
                : {}),
            },
            {
              status: proxyResult.status,
              headers:
                proxyResult.status === 429
                  ? { 'Retry-After': String(proxyResult.retryAfter ?? 30) }
                  : undefined,
            }
          ),
          requestId
        );
      }
      if (proxyResult.kind === 'ok') {
        void recordUsageEvent(user.uid, 'fastapi', true);
        return withRequestId(
          NextResponse.json(
            {
              html: proxyResult.html,
              ...(proxyResult.referenceStatus
                ? {
                    referenceStatus: proxyResult.referenceStatus,
                    referenceNote: proxyResult.referenceNote,
                  }
                : {}),
            },
            { headers: { 'Cache-Control': 'no-store' } }
          ),
          requestId
        );
      }
    }

    const local = await generateDemoLocally({
      input,
      referenceUrl: refParsed.url,
      hasGemini,
      geminiKey,
      hasOpenRouter,
      openRouterKey,
      requestId,
    });
    if (local.html) {
      void recordUsageEvent(user.uid, local.provider, true, local.usage);
      return withRequestId(
        NextResponse.json(
          {
            html: local.html,
            ...(local.referenceStatus
              ? { referenceStatus: local.referenceStatus, referenceNote: local.referenceNote }
              : {}),
          },
          { headers: { 'Cache-Control': 'no-store' } }
        ),
        requestId
      );
    }

    void recordUsageEvent(user.uid, 'none', false);
    return withRequestId(
      NextResponse.json(
        {
          error:
            'We could not generate a preview right now (the AI model may be busy or rate-limited). Please try again in a moment.',
        },
        { status: 502 }
      ),
      requestId
    );
  } catch (err) {
    Sentry.captureException(err);
    console.error('Error in /api/generate-demo:', err instanceof Error ? err.message : 'Unknown');
    return withRequestId(
      NextResponse.json(
        { error: 'An unexpected error occurred while generating your preview.' },
        { status: 500 }
      ),
      requestId
    );
  }
}
