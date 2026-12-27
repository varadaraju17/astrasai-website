/**
 * Shared Redis-backed key-value JSON store with strict TTL, tight timeouts,
 * and fail-closed production semantics for idempotency receipts and HITL checkpoints.
 */

const MAX_LOCAL_ENTRIES = 200;
const localStore = new Map<string, { value: string; expiresAt: number }>();

function isProductionLike(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  );
}

function getValidatedRedisConfig(): { url: string; token: string } | null {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '') || '';
  const rawToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (!rawUrl || !rawToken) return null;
  if (rawUrl.toLowerCase().startsWith('your_') || rawToken.toLowerCase().startsWith('your_')) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return { url: rawUrl, token: rawToken };
}

function getStatePrefix(): string {
  const custom = process.env.REDIS_KEY_PREFIX?.trim();
  if (custom) return `${custom.endsWith(':') ? custom : `${custom}:`}state:`;
  return process.env.VERCEL_ENV === 'preview' ? 'staging:state:' : 'state:';
}

function pruneLocalStore(nowMs: number): void {
  for (const [k, entry] of localStore.entries()) {
    if (nowMs >= entry.expiresAt) localStore.delete(k);
  }
  while (localStore.size >= MAX_LOCAL_ENTRIES) {
    const oldest = localStore.keys().next().value;
    if (oldest === undefined) break;
    localStore.delete(oldest);
  }
}

export function clearLocalPersistentState(): void {
  localStore.clear();
}

export type PersistentWriteResult = { ok: true; backend: 'redis' | 'local' } | { ok: false };

export async function writePersistentJson(
  key: string,
  value: unknown,
  ttlSeconds: number,
  options?: { failClosedInProd?: boolean }
): Promise<PersistentWriteResult> {
  const serialized = JSON.stringify(value);
  const ttl = Math.max(10, Math.min(86_400 * 7, Math.floor(ttlSeconds)));
  const failClosed = options?.failClosedInProd ?? true;
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = `${getStatePrefix()}${key}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', redisKey, serialized, 'EX', ttl]]),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        return { ok: true, backend: 'redis' };
      }
      if (failClosed && isProductionLike()) return { ok: false };
    } catch {
      if (failClosed && isProductionLike()) return { ok: false };
    }
  } else if (failClosed && isProductionLike()) {
    return { ok: false };
  }

  const nowMs = Date.now();
  pruneLocalStore(nowMs);
  localStore.set(key, { value: serialized, expiresAt: nowMs + ttl * 1000 });
  return { ok: true, backend: 'local' };
}

export async function readPersistentJson<T>(
  key: string,
  options?: { failClosedInProd?: boolean }
): Promise<{ ok: true; value: T | null } | { ok: false }> {
  const failClosed = options?.failClosedInProd ?? true;
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = encodeURIComponent(`${getStatePrefix()}${key}`);
      const res = await fetch(`${redis.url}/get/${redisKey}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) {
        return failClosed && isProductionLike() ? { ok: false } : { ok: true, value: null };
      }
      const data = (await res.json()) as { result?: string | null; error?: unknown } | null;
      if (!data || data.error) {
        return failClosed && isProductionLike() ? { ok: false } : { ok: true, value: null };
      }
      if (typeof data.result !== 'string') return { ok: true, value: null };
      return { ok: true, value: JSON.parse(data.result) as T };
    } catch {
      return failClosed && isProductionLike() ? { ok: false } : { ok: true, value: null };
    }
  } else if (failClosed && isProductionLike()) {
    return { ok: false };
  }

  const entry = localStore.get(key);
  if (!entry) return { ok: true, value: null };
  if (Date.now() >= entry.expiresAt) {
    localStore.delete(key);
    return { ok: true, value: null };
  }
  try {
    return { ok: true, value: JSON.parse(entry.value) as T };
  } catch {
    localStore.delete(key);
    return { ok: true, value: null };
  }
}

export async function deletePersistentJson(key: string): Promise<void> {
  localStore.delete(key);
  const redis = getValidatedRedisConfig();
  if (!redis) return;
  try {
    const redisKey = encodeURIComponent(`${getStatePrefix()}${key}`);
    await fetch(`${redis.url}/del/${redisKey}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${redis.token}` },
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Best-effort cleanup after approval consumption.
  }
}

/**
 * Atomically acquires an exclusive lock using Redis `SET key value NX EX ttl`.
 * Returns `{ acquired: true }` if this caller owns the lock, `{ acquired: false }` if held,
 * or `{ ok: false }` when Redis is unavailable and failClosedInProd applies.
 */
export async function acquirePersistentLock(
  key: string,
  ownerToken: string,
  ttlSeconds: number,
  options?: { failClosedInProd?: boolean }
): Promise<{ ok: true; acquired: boolean } | { ok: false }> {
  const ttl = Math.max(5, Math.min(300, Math.floor(ttlSeconds)));
  const failClosed = options?.failClosedInProd ?? true;
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = `${getStatePrefix()}${key}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', redisKey, ownerToken, 'NX', 'EX', ttl]]),
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) {
        return failClosed && isProductionLike() ? { ok: false } : { ok: true, acquired: true };
      }
      const rows = (await res.json()) as Array<{ result?: string | null; error?: unknown }> | null;
      if (!Array.isArray(rows) || !rows[0] || rows[0].error) {
        return failClosed && isProductionLike() ? { ok: false } : { ok: true, acquired: true };
      }
      return { ok: true, acquired: rows[0].result === 'OK' };
    } catch {
      return failClosed && isProductionLike() ? { ok: false } : { ok: true, acquired: true };
    }
  } else if (failClosed && isProductionLike()) {
    return { ok: false };
  }

  const nowMs = Date.now();
  pruneLocalStore(nowMs);
  const existing = localStore.get(key);
  if (existing && nowMs < existing.expiresAt) {
    return { ok: true, acquired: false };
  }
  localStore.set(key, { value: ownerToken, expiresAt: nowMs + ttl * 1000 });
  return { ok: true, acquired: true };
}
