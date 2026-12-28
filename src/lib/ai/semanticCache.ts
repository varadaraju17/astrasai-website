import { cacheDelete, cacheGet, cacheSet, hashCacheKey } from '@/lib/cache/redisCache';

const DEFAULT_TTL_SECONDS = 600;
const MAX_LOCAL_ENTRIES = 500;
const REDIS_NAMESPACE = 'astras:semcache:v1:';

export interface SemanticCacheKeyParams {
  workspaceId?: string | null;
  aclTag?: string | null;
  modelId: string;
  query: string;
  systemPrompt?: string;
  jsonMode?: boolean;
  promptVersion?: string;
}

export interface SemanticCacheEntry<T = string> {
  value: T;
  exactHash: string;
  normalizedText: string;
  workspaceId: string;
  aclTag: string;
  modelId: string;
  promptVersion?: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface SemanticCacheLookupResult<T = string> {
  hit: true;
  key: string;
  matchType: 'exact' | 'normalized';
  value: T;
  cachedAtMs: number;
  expiresAtMs: number;
}

export interface SemanticCacheGetOptions {
  confidentialOnly?: boolean;
  signal?: AbortSignal;
  nowMs?: number;
}

export interface SemanticCacheSetOptions {
  ttlSeconds?: number;
  confidentialOnly?: boolean;
  nowMs?: number;
}

export interface SemanticCacheSetResult {
  stored: boolean;
  key: string | null;
  reason?: 'confidential_bypass' | 'invalid_ttl' | 'empty_query';
}

const localEntries = new Map<string, SemanticCacheEntry<unknown>>();
const workspaceKeyIndex = new Map<string, Set<string>>();

function sanitizeSegment(raw: string | null | undefined, fallback: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return fallback;
  return trimmed.replace(/:/g, '_');
}

function isRedisConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  return Boolean(url && token && !url.includes('your_'));
}

function toRedisKey(cacheKey: string): string {
  const prefix = process.env.REDIS_KEY_PREFIX?.trim();
  const normalizedPrefix = prefix ? (prefix.endsWith(':') ? prefix : `${prefix}:`) : '';
  return `${normalizedPrefix}${REDIS_NAMESPACE}${cacheKey}`;
}

function trackWorkspaceKey(workspaceKey: string, cacheKey: string): void {
  let set = workspaceKeyIndex.get(workspaceKey);
  if (!set) {
    set = new Set<string>();
    workspaceKeyIndex.set(workspaceKey, set);
  }
  set.add(cacheKey);
}

function deleteLocalEntry(cacheKey: string): void {
  const existing = localEntries.get(cacheKey);
  localEntries.delete(cacheKey);
  if (existing) {
    const keys = workspaceKeyIndex.get(existing.workspaceId);
    if (keys) {
      keys.delete(cacheKey);
      if (keys.size === 0) workspaceKeyIndex.delete(existing.workspaceId);
    }
  }
}

function pruneLocalEntries(nowMs: number): void {
  localEntries.forEach((entry, key) => {
    if (nowMs >= entry.expiresAtMs) deleteLocalEntry(key);
  });
  while (localEntries.size >= MAX_LOCAL_ENTRIES) {
    const oldest = localEntries.keys().next().value;
    if (!oldest) break;
    deleteLocalEntry(oldest);
  }
}

/**
 * Normalizes a query for semantic-equivalent exact/normalized lookup by
 * collapsing whitespace, lowercasing, and trimming trailing punctuation noise.
 */
export function normalizeSemanticQuery(
  query: string,
  systemPrompt?: string,
  jsonMode = false
): string {
  const cleanQuery = query
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[?.!,;:]+$/g, '')
    .trim();
  const cleanSystem = systemPrompt
    ? systemPrompt.trim().toLowerCase().replace(/\s+/g, ' ').trim()
    : '';
  return `${cleanSystem}\0${cleanQuery}\0json=${jsonMode ? '1' : '0'}`;
}

/**
 * Builds the canonical permission-scoped cache key:
 * `${workspaceId ?? 'personal'}:${aclTag ?? 'public'}:${modelId}:${normalizedHash}`
 * (inserting `:${promptVersion}` before `${normalizedHash}` when `promptVersion !== 'v1'`).
 */
export function buildSemanticCacheKey(params: {
  workspaceId?: string | null;
  aclTag?: string | null;
  modelId: string;
  normalizedHash: string;
  promptVersion?: string | null;
}): string {
  const workspaceKey = sanitizeSegment(params.workspaceId, 'personal');
  const aclKey = sanitizeSegment(params.aclTag, 'public');
  const modelKey = sanitizeSegment(params.modelId, 'unknown');
  const promptVersionKey = sanitizeSegment(params.promptVersion, 'v1');
  if (promptVersionKey === 'v1') {
    return `${workspaceKey}:${aclKey}:${modelKey}:${params.normalizedHash}`;
  }
  return `${workspaceKey}:${aclKey}:${modelKey}:${promptVersionKey}:${params.normalizedHash}`;
}

export function computeSemanticCacheKey(params: SemanticCacheKeyParams): {
  key: string;
  normalizedHash: string;
  exactHash: string;
  normalizedQuery: string;
  workspaceKey: string;
  aclKey: string;
  modelKey: string;
  promptVersionKey: string;
} {
  const workspaceKey = sanitizeSegment(params.workspaceId, 'personal');
  const aclKey = sanitizeSegment(params.aclTag, 'public');
  const modelKey = sanitizeSegment(params.modelId, 'unknown');
  const promptVersionKey = sanitizeSegment(params.promptVersion, 'v1');
  const normalizedQuery = normalizeSemanticQuery(
    params.query,
    params.systemPrompt,
    Boolean(params.jsonMode)
  );
  const normalizedHash = hashCacheKey(normalizedQuery);
  const exactHash = hashCacheKey(
    `${params.systemPrompt ?? ''}\0${params.query}\0json=${params.jsonMode ? '1' : '0'}`
  );
  const key = buildSemanticCacheKey({
    workspaceId: workspaceKey,
    aclTag: aclKey,
    modelId: modelKey,
    normalizedHash,
    promptVersion: promptVersionKey,
  });
  return {
    key,
    normalizedHash,
    exactHash,
    normalizedQuery,
    workspaceKey,
    aclKey,
    modelKey,
    promptVersionKey,
  };
}

/**
 * Looks up a cached response scoped strictly to `(workspaceId, aclTag, modelId)`.
 * Always returns `null` when `confidentialOnly === true`.
 */
export async function getSemanticCache<T = string>(
  params: SemanticCacheKeyParams,
  options: SemanticCacheGetOptions = {}
): Promise<SemanticCacheLookupResult<T> | null> {
  if (options.confidentialOnly === true) return null;
  options.signal?.throwIfAborted();
  if (!params.query.trim()) return null;

  const nowMs = options.nowMs ?? Date.now();
  const computed = computeSemanticCacheKey(params);

  let entry = localEntries.get(computed.key) as SemanticCacheEntry<T> | undefined;
  if (entry && nowMs >= entry.expiresAtMs) {
    deleteLocalEntry(computed.key);
    entry = undefined;
  }

  if (!entry && isRedisConfigured()) {
    const remote = await cacheGet<SemanticCacheEntry<T>>(
      toRedisKey(computed.key),
      options.signal
    ).catch(() => null);
    if (remote && nowMs < remote.expiresAtMs) {
      entry = remote;
      trackWorkspaceKey(computed.workspaceKey, computed.key);
      localEntries.set(computed.key, remote);
    }
  }

  if (!entry) return null;

  // Defense-in-depth tenant/ACL/model/promptVersion boundary verification.
  if (
    entry.workspaceId !== computed.workspaceKey ||
    entry.aclTag !== computed.aclKey ||
    entry.modelId !== computed.modelKey ||
    sanitizeSegment(entry.promptVersion, 'v1') !== computed.promptVersionKey
  ) {
    return null;
  }

  return {
    hit: true,
    key: computed.key,
    matchType: entry.exactHash === computed.exactHash ? 'exact' : 'normalized',
    value: entry.value,
    cachedAtMs: entry.createdAtMs,
    expiresAtMs: entry.expiresAtMs,
  };
}

/**
 * Stores a response in the permission-aware semantic cache.
 * NEVER caches when `confidentialOnly === true`.
 */
export async function setSemanticCache<T = string>(
  params: SemanticCacheKeyParams,
  value: T,
  options: SemanticCacheSetOptions = {}
): Promise<SemanticCacheSetResult> {
  if (options.confidentialOnly === true) {
    return { stored: false, key: null, reason: 'confidential_bypass' };
  }
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    return { stored: false, key: null, reason: 'invalid_ttl' };
  }
  if (!params.query.trim()) {
    return { stored: false, key: null, reason: 'empty_query' };
  }

  const nowMs = options.nowMs ?? Date.now();
  const computed = computeSemanticCacheKey(params);
  const entry: SemanticCacheEntry<T> = {
    value,
    exactHash: computed.exactHash,
    normalizedText: computed.normalizedQuery,
    workspaceId: computed.workspaceKey,
    aclTag: computed.aclKey,
    modelId: computed.modelKey,
    promptVersion: computed.promptVersionKey,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + ttlSeconds * 1000,
  };

  pruneLocalEntries(nowMs);
  localEntries.set(computed.key, entry);
  trackWorkspaceKey(computed.workspaceKey, computed.key);

  if (isRedisConfigured()) {
    await cacheSet(toRedisKey(computed.key), entry, ttlSeconds).catch(() => {});
  }

  return { stored: true, key: computed.key };
}

/**
 * Purges all cached entries belonging to a specific workspace (or `'personal'`).
 */
export async function purgeWorkspaceSemanticCache(workspaceId: string): Promise<number> {
  const workspaceKey = sanitizeSegment(workspaceId, 'personal');
  const tracked = workspaceKeyIndex.get(workspaceKey);
  const keysToDelete = tracked ? Array.from(tracked) : [];

  localEntries.forEach((entry, key) => {
    if (entry.workspaceId === workspaceKey && !keysToDelete.includes(key)) {
      keysToDelete.push(key);
    }
  });

  for (const key of keysToDelete) {
    deleteLocalEntry(key);
  }
  workspaceKeyIndex.delete(workspaceKey);

  if (isRedisConfigured() && keysToDelete.length > 0) {
    await Promise.all(keysToDelete.map((key) => cacheDelete(toRedisKey(key)).catch(() => {})));
  }

  return keysToDelete.length;
}

export function resetSemanticCache(): void {
  localEntries.clear();
  workspaceKeyIndex.clear();
}
