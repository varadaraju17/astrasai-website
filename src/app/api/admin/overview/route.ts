import { NextResponse } from 'next/server';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { buildCacheKey, cacheGet, cacheSet } from '@/lib/cache/redisCache';
import { getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getSystemSettings } from '@/lib/system/settings';
import { isConfiguredValue } from '@/lib/env';

export const runtime = 'nodejs';
const OVERVIEW_CACHE_KEY = buildCacheKey('admin', 'overview');
const OVERVIEW_CACHE_TTL_SECONDS = 30;

interface OverviewPayload {
  kpis: {
    totalUsers: number;
    activeToday: number;
    totalPreviews: number;
    totalUsageEvents: number;
    errorEvents: number;
  };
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
  const user = await getOptionalAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  if (user.role !== 'admin') return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const fresh = new URL(req.url).searchParams.get('fresh') === '1';
  const settings = await getSystemSettings();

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

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  if (db) {
    try {
      const [usersSnap, previewsCountSnap, eventsSnap] = await Promise.all([
        db.collection('users').limit(500).get(),
        db.collection('saved_previews').count().get(),
        db.collection('usage_events').limit(500).get(),
      ]);
      totalUsers = usersSnap.size;
      activeToday = usersSnap.docs.filter((doc) => {
        const ts = (doc.data() as { lastSeenAt?: { toDate?: () => Date } }).lastSeenAt;
        const dt = ts?.toDate ? ts.toDate() : null;
        return Boolean(dt && dt >= todayStart);
      }).length;
      totalPreviews = previewsCountSnap.data().count;
      totalUsageEvents = eventsSnap.size;
      errorEvents = eventsSnap.docs.filter((d) => !(d.data() as { ok?: boolean }).ok).length;
    } catch {
      // Leave default zeros if a query fails
    }
  }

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
