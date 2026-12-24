import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import type { ChatMessage } from '@/types';
import { TIER_QUOTAS } from '@/data/quotas';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { astrasResponder, astrasStreamResponder } from '@/lib/ai/responder';
import { buildCacheKey, cacheGet, cacheSet, hashCacheKey } from '@/lib/cache/redisCache';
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
import { askRequestSchema } from '@/lib/security/schemas';

export const maxDuration = 30;
const MAX_BODY_BYTES = 32 * 1024;
const GLOBAL_DAILY_LIMIT = Math.max(1, Number(process.env.ASK_GLOBAL_DAILY_LIMIT || 1500));
const GUEST_FAQ_CACHE_TTL_SECONDS = 6 * 3600;
const GUEST_FAQ_MAX_QUERY_LEN = 200;

function getGuestFaqCacheKey(mode: string, history: ChatMessage[]): string | null {
  if (mode !== 'guest' || history.length !== 1) return null;
  const first = history[0];
  if (!first || first.role !== 'user') return null;
  const normalized = first.content.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized || normalized.length > GUEST_FAQ_MAX_QUERY_LEN) return null;
  return buildCacheKey('ask-guest', hashCacheKey(normalized));
}

function withHeaders<T extends Response>(res: T, requestId: string, mode: string): T {
  res.headers.set('X-Request-Id', requestId);
  res.headers.set('X-Astra-Mode', mode);
  return res;
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    if (!isAllowedOrigin(req)) return withHeaders(forbiddenOriginResponse(), requestId, 'guest');

    const user = await getOptionalAuthUser(req);
    if (user?.disabled) {
      return withHeaders(
        NextResponse.json(
          { error: 'Account suspended.', response: 'This account has been suspended. Contact services@astrasai.in.' },
          { status: 403 }
        ),
        requestId,
        'guest'
      );
    }

    const sysSettings = await getSystemSettings();
    if (!sysSettings.askEnabled && user?.role !== 'admin') {
      const msg =
        sysSettings.maintenanceMessage ||
        'Astra AI chat is temporarily paused for maintenance. Email services@astrasai.in anytime.';
      return withHeaders(NextResponse.json({ error: msg, response: msg }, { status: 503 }), requestId, 'guest');
    }

    const tier = user ? user.tier : 'guest';
    const mode = user ? 'authenticated' : 'guest';
    const tierConfig = TIER_QUOTAS[tier];
    const identityKey = user ? user.uid : getClientIp(req);

    if (tierConfig.askCooldownSeconds > 0) {
      const cd = await checkRateLimit('ask-cd', identityKey, 1, tierConfig.askCooldownSeconds);
      if (!cd.ok) {
        return withHeaders(
          rateLimitedResponse('Please wait a moment before sending another message.', cd.retryAfter),
          requestId,
          mode
        );
      }
    }

    const dailyLimit = await checkRateLimit(
      `ask-day:${getUtcDayBucket()}`,
      identityKey,
      tierConfig.askPerDay,
      86_400
    );
    if (!dailyLimit.ok) {
      const msg = user
        ? `Daily limit reached (${tierConfig.askPerDay} messages/day on ${tierConfig.label}). Try again tomorrow or request Pro access.`
        : `Guest daily limit reached (${tierConfig.askPerDay} messages/day). Sign in free at /login for 30 messages/day and AI tools.`;
      return withHeaders(rateLimitedResponse(msg, dailyLimit.retryAfter), requestId, mode);
    }

    const globalLimit = await checkGlobalDailyLimit(
      'ask',
      sysSettings.askDailyLimit || GLOBAL_DAILY_LIMIT
    );
    if (!globalLimit.ok) {
      return withHeaders(
        rateLimitedResponse(
          'Daily AI assistant capacity has been reached. Please email services@astrasai.in.',
          globalLimit.retryAfter
        ),
        requestId,
        mode
      );
    }

    const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      if (bodyResult.reason === 'too_large') {
        return withHeaders(
          payloadTooLargeResponse('Message payload exceeds maximum size.'),
          requestId,
          mode
        );
      }
      return withHeaders(
        NextResponse.json(
          { error: 'Invalid request', response: 'Please provide a valid question.' },
          { status: 400 }
        ),
        requestId,
        mode
      );
    }

    const parsed = askRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return withHeaders(
        NextResponse.json(
          { error: 'Invalid request', response: 'Please provide a valid question.' },
          { status: 400 }
        ),
        requestId,
        mode
      );
    }

    const history: ChatMessage[] = parsed.data.messages?.length
      ? parsed.data.messages
      : parsed.data.query
        ? [{ role: 'user', content: parsed.data.query }]
        : [];

    if (history.length === 0) {
      return withHeaders(
        NextResponse.json(
          { error: 'Invalid request', response: 'Please provide a valid question.' },
          { status: 400 }
        ),
        requestId,
        mode
      );
    }

    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user?.uid || 'guest',
          tool: 'ask-ai',
          provider: 'chat',
          ok: true,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    const guestCacheKey = getGuestFaqCacheKey(mode, history);
    if (guestCacheKey) {
      const cachedReply = await cacheGet<string>(guestCacheKey);
      if (cachedReply) {
        if (parsed.data.stream === true) {
          const res = new Response(cachedReply, {
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              'X-Cache': 'HIT',
            },
          });
          return withHeaders(res, requestId, mode);
        }
        const res = NextResponse.json({ response: cachedReply }, { headers: { 'X-Cache': 'HIT' } });
        return withHeaders(res, requestId, mode);
      }
    }

    if (parsed.data.stream === true) {
      const readable = await astrasStreamResponder(history, requestId, mode);
      if (guestCacheKey) {
        const [clientStream, teeStream] = readable.tee();
        void new Response(teeStream)
          .text()
          .then((fullText) => {
            const trimmed = fullText.trim();
            if (trimmed.length >= 20 && !trimmed.startsWith("Sorry, I couldn't")) {
              return cacheSet(guestCacheKey, trimmed, GUEST_FAQ_CACHE_TTL_SECONDS);
            }
            return undefined;
          })
          .catch(() => {});
        return withHeaders(
          new Response(clientStream, {
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              'X-Cache': 'MISS',
            },
          }),
          requestId,
          mode
        );
      }
      return withHeaders(
        new Response(readable, {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'X-Cache': 'BYPASS',
          },
        }),
        requestId,
        mode
      );
    }

    const response = await astrasResponder(history, requestId, mode);
    const cleaned = response.trim();
    if (guestCacheKey && cleaned.length >= 20 && !cleaned.startsWith("Sorry, I couldn't")) {
      void cacheSet(guestCacheKey, cleaned, GUEST_FAQ_CACHE_TTL_SECONDS);
    }
    return withHeaders(
      NextResponse.json(
        {
          response:
            cleaned ||
            "Sorry, I couldn't generate a response. Please try again or contact us at services@astrasai.in",
        },
        { headers: { 'X-Cache': guestCacheKey ? 'MISS' : 'BYPASS' } }
      ),
      requestId,
      mode
    );
  } catch (error) {
    Sentry.captureException(error);
    console.error('Error in /api/ask:', error instanceof Error ? error.message : 'Unknown error');
    return withHeaders(
      NextResponse.json(
        {
          error: 'Internal server error',
          response:
            'Sorry, I encountered an error. Please try again or contact us at services@astrasai.in',
        },
        { status: 500 }
      ),
      requestId,
      'guest'
    );
  }
}
