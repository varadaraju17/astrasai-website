import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { after, NextResponse } from 'next/server';
import type { DemoInput, TokenUsage } from '@/types';
import { recordUserUsage } from '@/lib/account/usage';
import { withinDeadline } from '@/lib/ai/deadline';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { TIER_QUOTAS } from '@/data/quotas';
import { hashCacheKey } from '@/lib/cache/redisCache';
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
import { reserveAiQuota } from '@/lib/security/rateLimit';
import { generateDemoSchema, normalizeHex } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;
const REQUEST_TIMEOUT_MS = 56_000;
const PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS = 30_000;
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
    await recordUserUsage(db, userId, {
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
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
  try {
    if (!isAllowedOrigin(req)) return withRequestId(forbiddenOriginResponse(), requestId);

    const user = await withinDeadline(getOptionalAuthUser(req), signal);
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

    const sysSettings = await withinDeadline(getSystemSettings(), signal);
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

    const bodyResult = await withinDeadline(readJsonWithLimit(req, MAX_BODY_BYTES), signal);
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

    const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
    const hasLocalProvider = hasGemini || hasOpenRouter;
    if (!fastApiUrl && !hasLocalProvider) {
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

    const idempotencyKey = req.headers.get('Idempotency-Key');
    if (idempotencyKey !== null && !/^[a-zA-Z0-9._-]{1,128}$/.test(idempotencyKey)) {
      return withRequestId(
        NextResponse.json({ error: 'Invalid Idempotency-Key header.' }, { status: 400 }),
        requestId
      );
    }

    const tierConfig = TIER_QUOTAS[user.tier];
    const quota = await reserveAiQuota(
      'generate-demo',
      user.uid,
      {
        cooldown: tierConfig.previewCooldownSeconds,
        daily: tierConfig.previewsPerDay,
        global: sysSettings.demoDailyLimit || GLOBAL_DAILY_LIMIT,
        idempotencyKey: idempotencyKey ? hashCacheKey(idempotencyKey) : undefined,
      },
      signal
    );
    if (!quota.ok) {
      switch (quota.reason) {
        case 'duplicate':
          return withRequestId(
            NextResponse.json(
              { error: 'This preview request has already been submitted.' },
              { status: 409 }
            ),
            requestId
          );
        case 'unavailable':
          return withRequestId(
            NextResponse.json(
              {
                error:
                  'The preview generator is temporarily unavailable. Please try again shortly.',
              },
              { status: 503 }
            ),
            requestId
          );
        case 'cooldown':
          return withRequestId(
            rateLimitedResponse(
              `Please wait ${quota.retryAfter} second${quota.retryAfter === 1 ? '' : 's'} before generating another preview.`,
              quota.retryAfter
            ),
            requestId
          );
        case 'daily':
          return withRequestId(
            rateLimitedResponse(
              `You have reached your daily limit of ${tierConfig.previewsPerDay} preview${tierConfig.previewsPerDay === 1 ? '' : 's'} (${tierConfig.label}). Upgrade for higher daily limits or try again tomorrow.`,
              quota.retryAfter
            ),
            requestId
          );
        case 'global':
          return withRequestId(
            rateLimitedResponse(
              'Daily preview capacity has been reached. Please try again shortly or contact services@astrasai.in.',
              quota.retryAfter
            ),
            requestId
          );
      }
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

    if (fastApiUrl) {
      const proxySignal = hasLocalProvider
        ? AbortSignal.any([signal, AbortSignal.timeout(PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS)])
        : signal;
      const proxyResult = await withinDeadline(
        proxyGenerateDemoToFastApi({
          fastApiUrl,
          user,
          ip: getClientIp(req),
          requestId,
          input,
          referenceUrl: parsed.data.referenceUrl,
          signal: proxySignal,
          backendTimeoutMs: hasLocalProvider
            ? PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS - 2_000
            : undefined,
        }),
        signal
      );
      if (proxyResult.kind === 'unconfirmed') {
        after(() => recordUsageEvent(user.uid, 'fastapi', false));
        return withRequestId(
          NextResponse.json(
            {
              error:
                'The preview generator could not confirm the result in time. Please try again shortly.',
            },
            { status: 504 }
          ),
          requestId
        );
      }
      if (proxyResult.kind === 'passthrough_error') {
        return withRequestId(
          NextResponse.json(
            {
              error: proxyResult.error,
              ...(proxyResult.status === 429 ? { retryAfter: proxyResult.retryAfter ?? 30 } : {}),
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
        after(() => recordUsageEvent(user.uid, 'fastapi', true, proxyResult.usage));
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

    const local = hasLocalProvider
      ? await withinDeadline(
          generateDemoLocally({
            input,
            referenceUrl: refParsed.url,
            hasGemini,
            geminiKey,
            hasOpenRouter,
            openRouterKey,
            requestId,
            signal,
          }),
          signal
        )
      : null;
    if (local?.html) {
      after(() => recordUsageEvent(user.uid, local.provider, true, local.usage));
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

    after(() =>
      recordUsageEvent(user.uid, fastApiUrl && !hasLocalProvider ? 'fastapi' : 'none', false)
    );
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
    if (signal.aborted) {
      return withRequestId(
        NextResponse.json(
          { error: 'The preview generator took too long to respond. Please try again.' },
          { status: 504 }
        ),
        requestId
      );
    }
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
