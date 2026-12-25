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
import { getSystemSettings, SystemSettingsUnavailable } from '@/lib/system/settings';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import {
  checkAutoMaintenance,
  formatMaintenanceResponse,
} from '@/lib/security/providerBudget';
import { reserveAiQuota } from '@/lib/security/rateLimit';
import { generateDemoSchema, normalizeHex } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;
const REQUEST_TIMEOUT_MS = 56_000;
const PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS = 24_000;
const MAX_BODY_BYTES = 16 * 1024;

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set('X-Request-Id', requestId);
  return res;
}

function retryableGeneration(status: number, error: string, refunded: boolean): NextResponse {
  return NextResponse.json(
    { error },
    {
      status,
      headers: refunded ? { 'X-Generation-Retryable': 'true' } : undefined,
    }
  );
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
      ...usage,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    Sentry.captureMessage('Could not persist demo usage event.', 'warning');
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  const deadlineAt = Date.now() + REQUEST_TIMEOUT_MS;
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
  let refund: (() => Promise<boolean>) | undefined;
  let dispatched = false;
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
    if (!sysSettings.demoEnabled) {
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

    if (!fastApiUrl && hasLocalProvider) {
      const providersToCheck: Array<'gemini' | 'openrouter'> = [
        ...(hasGemini ? (['gemini'] as const) : []),
        ...(hasOpenRouter ? (['openrouter'] as const) : []),
      ];
      const maintenance = await withinDeadline(checkAutoMaintenance(providersToCheck), signal);
      if (maintenance.underMaintenance) {
        const payload = formatMaintenanceResponse(
          maintenance.retryAfter,
          maintenance.retryAfterIso,
          sysSettings.maintenanceMessage || maintenance.message
        );
        return withRequestId(
          NextResponse.json(payload, {
            status: 503,
            headers: { 'Retry-After': String(payload.retryAfter) },
          }),
          requestId
        );
      }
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
        global: sysSettings.demoDailyLimit,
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
    refund = quota.refund;
    // Reuse the request-scoped settings snapshot on attempt 0; re-check between
    // delegated FastAPI retries (cached in settings.ts in prod) so a mid-flight kill switch halts hop 2+.
    const beforeDispatch = async (recheck = false) => {
      const currentSettings = recheck ? await withinDeadline(getSystemSettings(), signal) : sysSettings;
      if (!currentSettings.demoEnabled) {
        throw new SystemSettingsUnavailable();
      }
      signal.throwIfAborted();
    };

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

    const proxySignal = hasLocalProvider
      ? AbortSignal.any([signal, AbortSignal.timeout(PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS)])
      : signal;
    for (let backendAttempt = 0; fastApiUrl && backendAttempt < 3; backendAttempt++) {
      await beforeDispatch(backendAttempt > 0);
      const wasDispatched: boolean = dispatched;
      dispatched = true;
      const proxyResult = await withinDeadline(
        proxyGenerateDemoToFastApi({
          fastApiUrl,
          user,
          ip: getClientIp(req),
          requestId,
          input,
          referenceUrl: refParsed.url ? refParsed.url.toString() : '',
          signal: proxySignal,
          backendAttempt,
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
            { status: 504, headers: { 'X-Generation-Retryable': 'true' } }
          ),
          requestId
        );
      }
      if (proxyResult.kind === 'passthrough_error') {
        const refunded = !wasDispatched && proxyResult.notStarted ? await refund?.() : false;
        return withRequestId(
          NextResponse.json(
            {
              error: proxyResult.error,
              ...(proxyResult.status === 429 ? { retryAfter: proxyResult.retryAfter ?? 30 } : {}),
            },
            {
              status: proxyResult.status,
              headers: {
                ...(proxyResult.status === 429
                  ? { 'Retry-After': String(proxyResult.retryAfter ?? 30) }
                  : {}),
                ...(refunded || proxyResult.status === 429
                  ? { 'X-Generation-Retryable': 'true' }
                  : {}),
              },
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
      dispatched = wasDispatched || !proxyResult.notStarted;
      if (proxyResult.nextAttempt !== backendAttempt + 1 || proxySignal.aborted) break;
    }

    if (hasLocalProvider) {
      const localProviders: Array<'gemini' | 'openrouter'> = [
        ...(hasGemini ? (['gemini'] as const) : []),
        ...(hasOpenRouter ? (['openrouter'] as const) : []),
      ];
      const maintenance = await withinDeadline(checkAutoMaintenance(localProviders), signal);
      if (maintenance.underMaintenance) {
        if (!dispatched) await refund?.();
        const payload = formatMaintenanceResponse(
          maintenance.retryAfter,
          maintenance.retryAfterIso,
          sysSettings.maintenanceMessage || maintenance.message
        );
        return withRequestId(
          NextResponse.json(payload, {
            status: 503,
            headers: { 'Retry-After': String(payload.retryAfter) },
          }),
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
            deadlineAt,
            beforeAttempt: async () => {
              await beforeDispatch();
              dispatched = true;
            },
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
    if (local?.unconfirmed)
      return withRequestId(
        retryableGeneration(
          504,
          'The preview generator could not confirm the result in time.',
          false
        ),
        requestId
      );
    if (!dispatched) await refund?.();
    return withRequestId(
      retryableGeneration(
        502,
        'We could not generate a preview right now. Please try again in a moment.',
        true
      ),
      requestId
    );
  } catch (err) {
    const refunded = !dispatched && (await refund?.());
    if (err instanceof SystemSettingsUnavailable) {
      return withRequestId(
        retryableGeneration(
          503,
          'The preview generator is temporarily unavailable.',
          !refund || Boolean(refunded)
        ),
        requestId
      );
    }
    if (signal.aborted) {
      return withRequestId(
        retryableGeneration(
          504,
          'The preview generator took too long to respond. Please try again.',
          Boolean(refunded)
        ),
        requestId
      );
    }
    Sentry.captureException(err);
    return withRequestId(
      retryableGeneration(
        500,
        'An unexpected error occurred while generating your preview.',
        Boolean(refunded)
      ),
      requestId
    );
  }
}
