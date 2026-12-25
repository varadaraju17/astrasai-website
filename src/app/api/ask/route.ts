import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { after, NextResponse } from 'next/server';
import type { ChatMessage, TokenUsage } from '@/types';
import { TIER_QUOTAS } from '@/data/quotas';
import { recordUserUsage } from '@/lib/account/usage';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { MAX_CHAT_BODY_BYTES } from '@/lib/ai/chatHistory';
import { withinDeadline } from '@/lib/ai/deadline';
import { isTimeSensitiveQuery } from '@/lib/ai/knowledgeBase';
import { astrasResponder, astrasStreamResponder } from '@/lib/ai/responder';
import { buildCacheKey, cacheGet, cacheSet, hashCacheKey } from '@/lib/cache/redisCache';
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
import { askRequestSchema } from '@/lib/security/schemas';

export const maxDuration = 30;
const REQUEST_TIMEOUT_MS = 27_000;
const GUEST_FAQ_CACHE_TTL_SECONDS = 6 * 3600;
const GUEST_FAQ_MAX_QUERY_LEN = 200;

function getGuestFaqCacheKey(history: ChatMessage[]): string | null {
  if (history.length !== 1 || history[0].role !== 'user') return null;
  if (isTimeSensitiveQuery(history[0].content)) return null;
  const normalized = history[0].content.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized || normalized.length > GUEST_FAQ_MAX_QUERY_LEN) return null;
  // Entries from before completion was verified may contain truncated output.
  return buildCacheKey('ask-guest-completed', hashCacheKey(normalized));
}

async function recordUsage(
  userId: string | undefined,
  provider: string,
  ok: boolean,
  usage?: TokenUsage
): Promise<void> {
  try {
    const db = getAdminDb();
    if (!db) return;
    const data = {
      tool: 'ask-ai',
      provider,
      ok,
      ...usage,
      createdAt: FieldValue.serverTimestamp(),
    };
    if (userId) await recordUserUsage(db, userId, data);
    else await db.collection('usage_events').add({ userId: 'guest', ...data });
  } catch {
    Sentry.captureMessage('Could not persist chat usage event.', 'warning');
  }
}

function streamResponse(body: BodyInit, cache: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Cache': cache,
    },
  });
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  let mode: 'guest' | 'authenticated' = 'guest';
  const send = (res: Response) => {
    res.headers.set('X-Request-Id', requestId);
    res.headers.set('X-Astra-Mode', mode);
    return res;
  };
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);

  try {
    if (!isAllowedOrigin(req)) return send(forbiddenOriginResponse());
    const invalid = () =>
      send(
        NextResponse.json(
          { error: 'Invalid request', response: 'Please provide a valid question.' },
          { status: 400 }
        )
      );
    const body = await withinDeadline(readJsonWithLimit(req, MAX_CHAT_BODY_BYTES), signal);
    if (!body.ok) {
      return body.reason === 'too_large'
        ? send(payloadTooLargeResponse('Message payload exceeds maximum size.'))
        : invalid();
    }
    const parsed = askRequestSchema.safeParse(body.data);
    if (!parsed.success) return invalid();
    const history: ChatMessage[] = parsed.data.messages?.length
      ? parsed.data.messages
      : parsed.data.query
        ? [{ role: 'user', content: parsed.data.query }]
        : [];
    if (history.at(-1)?.role !== 'user') return invalid();

    const user = await withinDeadline(getOptionalAuthUser(req), signal);
    if (user?.disabled) {
      return send(
        NextResponse.json(
          {
            error: 'Account suspended.',
            response: 'This account has been suspended. Contact services@astrasai.in.',
          },
          { status: 403 }
        )
      );
    }

    // Read system settings once per request (reused below instead of re-reading per hop).
    const sysSettings = await withinDeadline(getSystemSettings(), signal);
    if (!sysSettings.askEnabled) {
      const msg =
        sysSettings.maintenanceMessage ||
        'Astra AI chat is temporarily paused for maintenance. Email services@astrasai.in anytime.';
      return send(NextResponse.json({ error: msg, response: msg }, { status: 503 }));
    }

    mode = user ? 'authenticated' : 'guest';
    const wantsStream = parsed.data.stream === true;
    const guestCacheKey = user ? null : getGuestFaqCacheKey(history);

    // Check 1-turn guest FAQ cache BEFORE reserving quota so cache hits don't burn daily allowance.
    const cached = guestCacheKey ? await cacheGet<string>(guestCacheKey, signal) : null;
    if (typeof cached === 'string' && cached.trim()) {
      after(() => recordUsage(undefined, 'cache', true));
      return send(
        wantsStream
          ? streamResponse(cached, 'HIT')
          : NextResponse.json({ response: cached }, { headers: { 'X-Cache': 'HIT' } })
      );
    }

    const maintenance = await withinDeadline(
      checkAutoMaintenance(['groq', 'gemini', 'openrouter']),
      signal
    );
    if (maintenance.underMaintenance) {
      const payload = formatMaintenanceResponse(
        maintenance.retryAfter,
        maintenance.retryAfterIso,
        sysSettings.maintenanceMessage || maintenance.message
      );
      return send(
        NextResponse.json(
          { ...payload, response: payload.error },
          { status: 503, headers: { 'Retry-After': String(payload.retryAfter) } }
        )
      );
    }

    const tier = TIER_QUOTAS[user?.tier ?? 'guest'];
    const identity = user?.uid ?? getClientIp(req);

    const quota = await reserveAiQuota(
      'ask',
      identity,
      {
        cooldown: tier.askCooldownSeconds,
        daily: tier.askPerDay,
        global: sysSettings.askDailyLimit,
      },
      signal
    );
    if (!quota.ok) {
      switch (quota.reason) {
        case 'unavailable':
          return send(
            NextResponse.json(
              { error: 'The AI assistant is temporarily unavailable. Please try again shortly.' },
              { status: 503 }
            )
          );
        case 'cooldown':
          return send(
            rateLimitedResponse(
              'Please wait a moment before sending another message.',
              quota.retryAfter
            )
          );
        case 'daily': {
          const message = user
            ? `Daily limit reached (${tier.askPerDay} messages/day on ${tier.label}). Try again tomorrow or request Pro access.`
            : `Guest daily limit reached (${tier.askPerDay} messages/day). Sign in free at /login for 30 messages/day and AI tools.`;
          return send(rateLimitedResponse(message, quota.retryAfter));
        }
        case 'global':
          return send(
            rateLimitedResponse(
              'Daily AI assistant capacity has been reached. Please email services@astrasai.in.',
              quota.retryAfter
            )
          );
      }
    }

    const cacheStatus = guestCacheKey ? 'MISS' : 'BYPASS';
    const beforeAttempt = async () => {
      if (!sysSettings.askEnabled) {
        throw new SystemSettingsUnavailable();
      }
    };
    const finish = async (result: {
      text: string;
      provider: string;
      ok: boolean;
      usage?: TokenUsage;
    }) => {
      const text = result.text.trim();
      await Promise.all([
        recordUsage(user?.uid, result.provider, result.ok, result.usage),
        guestCacheKey && result.ok && text.length >= 20
          ? cacheSet(guestCacheKey, text, GUEST_FAQ_CACHE_TTL_SECONDS)
          : Promise.resolve(),
      ]);
    };

    if (wantsStream) {
      await beforeAttempt();
      let result: { text: string; provider: string; ok: boolean; usage?: TokenUsage } = {
        text: '',
        provider: 'interrupted',
        ok: false,
      };
      const readable = astrasStreamResponder(
        history,
        requestId,
        mode,
        signal,
        (completion) => {
          result = completion;
        },
        beforeAttempt
      );
      after(() => finish(result));
      return send(streamResponse(readable, cacheStatus));
    }

    const result = await withinDeadline(
      astrasResponder(history, requestId, mode, signal, beforeAttempt),
      signal
    );
    after(() => finish(result));
    const responseHeaders: Record<string, string> = { 'X-Cache': cacheStatus };
    if (result.provider === 'fallback') responseHeaders['X-Astra-Fallback'] = '1';
    return send(NextResponse.json({ response: result.text }, { headers: responseHeaders }));
  } catch (error) {
    if (error instanceof SystemSettingsUnavailable) {
      const message = 'The AI assistant is temporarily unavailable.';
      return send(NextResponse.json({ error: message, response: message }, { status: 503 }));
    }
    if (signal.aborted) {
      return send(
        NextResponse.json(
          {
            error: 'The AI assistant took too long to respond.',
            response: 'The AI assistant took too long to respond. Please try again.',
          },
          { status: 504 }
        )
      );
    }
    Sentry.captureException(error);
    return send(
      NextResponse.json(
        {
          error: 'Internal server error',
          response:
            'Sorry, I encountered an error. Please try again or contact us at services@astrasai.in',
        },
        { status: 500 }
      )
    );
  }
}
