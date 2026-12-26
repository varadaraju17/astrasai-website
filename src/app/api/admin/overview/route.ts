import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { buildCacheKey, cacheGet, cacheSet } from '@/lib/cache/redisCache';
import { getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getSystemSettings } from '@/lib/system/settings';
import { rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  getProviderBudgetSnapshot,
  type ProviderBudgetStatus,
} from '@/lib/security/providerBudget';
import { isConfiguredValue } from '@/lib/env';

export const runtime = 'nodejs';
const OVERVIEW_CACHE_KEY = buildCacheKey('admin', 'overview');
const OVERVIEW_CACHE_TTL_SECONDS = 30;

interface SkillStat {
  tool: string;
  runs: number;
  errors: number;
  tokens: number;
}

interface OverviewPayload {
  kpis: {
    totalUsers: number;
    activeToday: number;
    totalPreviews: number;
    totalUsageEvents: number;
    errorEvents: number;
  };
  providerBudgets: ProviderBudgetStatus[];
  skillStats: SkillStat[];
  health: {
    firebase: boolean;
    upstash: boolean;
    sentry: boolean;
    groq: boolean;
    gemini: boolean;
    openrouter: boolean;
    smtp: boolean;
    fastApiConfigured: boolean;
    fastApiHealthy: boolean;
  };
}

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;

  const limit = await checkRateLimit('admin-overview', authorization.user.uid, 20, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const fresh = new URL(req.url).searchParams.get('fresh') === '1';
  const settings = await getSystemSettings().catch(() => null);
  if (!settings)
    return NextResponse.json({ error: 'System settings unavailable.' }, { status: 503 });

  if (!fresh) {
    const cached = await cacheGet<OverviewPayload>(OVERVIEW_CACHE_KEY);
    if (cached) {
      return NextResponse.json(
        { ...cached, settings },
        { headers: { 'Cache-Control': 'no-store', 'X-Cache': 'HIT' } }
      );
    }
  }

  const db = getAdminDb();

  let totalUsers = 0;
  let activeToday = 0;
  let totalPreviews = 0;
  let totalUsageEvents = 0;
  let errorEvents = 0;
  let skillStats: SkillStat[] = [];

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  if (db) {
    try {
      const users = db.collection('users');
      const events = db.collection('usage_events');
      const [usersCount, activeCount, previewsCount, eventsCount, errorsCount, recentEventsSnap] =
        await Promise.all([
          users.count().get(),
          users.where('lastSeenAt', '>=', todayStart).count().get(),
          db.collection('saved_previews').count().get(),
          events.count().get(),
          events.where('ok', '==', false).count().get(),
          events.orderBy('createdAt', 'desc').limit(500).get(),
        ]);
      totalUsers = usersCount.data().count;
      activeToday = activeCount.data().count;
      totalPreviews = previewsCount.data().count;
      totalUsageEvents = eventsCount.data().count;
      errorEvents = errorsCount.data().count;

      const agg = new Map<string, SkillStat>();
      for (const doc of recentEventsSnap.docs) {
        const d = doc.data() as { tool?: unknown; ok?: unknown; totalTokens?: unknown };
        const tool = typeof d.tool === 'string' && d.tool.trim() ? d.tool.trim() : 'unknown';
        const cur = agg.get(tool) ?? { tool, runs: 0, errors: 0, tokens: 0 };
        cur.runs += 1;
        if (d.ok === false) cur.errors += 1;
        if (typeof d.totalTokens === 'number' && Number.isFinite(d.totalTokens)) {
          cur.tokens += Math.max(0, Math.round(d.totalTokens));
        }
        agg.set(tool, cur);
      }
      skillStats = Array.from(agg.values())
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 12);
    } catch {
      return NextResponse.json({ error: 'Could not load admin overview.' }, { status: 503 });
    }
  }

  const providerBudgets = await getProviderBudgetSnapshot();

  let fastApiHealthy = false;
  const fastApiUrl = (process.env.FASTAPI_URL || '').trim().replace(/\/+$/, '');
  if (fastApiUrl) {
    try {
      const r = await fetch(`${fastApiUrl}/health`, { signal: AbortSignal.timeout(4000) });
      fastApiHealthy = r.ok;
    } catch {
      fastApiHealthy = false;
    }
  }

  const payload: OverviewPayload = {
    kpis: { totalUsers, activeToday, totalPreviews, totalUsageEvents, errorEvents },
    providerBudgets,
    skillStats,
    health: {
      firebase: isFirebaseAdminConfigured(),
      upstash:
        isConfiguredValue(process.env.UPSTASH_REDIS_REST_URL || '') &&
        isConfiguredValue(process.env.UPSTASH_REDIS_REST_TOKEN || ''),
      sentry: isConfiguredValue(process.env.SENTRY_DSN || ''),
      groq: isConfiguredValue(process.env.GROQ_API_KEY || ''),
      gemini: isConfiguredValue(process.env.GEMINI_API_KEY || ''),
      openrouter: isConfiguredValue(process.env.OPENROUTER_API_KEY || ''),
      smtp:
        isConfiguredValue(process.env.EMAIL_USER || '') &&
        isConfiguredValue(process.env.EMAIL_PASS || ''),
      fastApiConfigured: Boolean(fastApiUrl),
      fastApiHealthy,
    },
  };

  await cacheSet(OVERVIEW_CACHE_KEY, payload, OVERVIEW_CACHE_TTL_SECONDS);

  return NextResponse.json(
    { ...payload, settings },
    { headers: { 'Cache-Control': 'no-store', 'X-Cache': 'MISS' } }
  );
}
