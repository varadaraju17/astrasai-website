export const EMBEDDING_MODEL_ID = 'gemini-embedding-001';
export const EMBEDDING_DIM = 768;

export interface CachedVectorEntry {
  cacheKey: string;
  model: string;
  dim: number;
  vector: number[];
  updatedAt: number;
}

const DB_NAME = 'astras-rag-vectors-v1';
const STORE_NAME = 'vectors';
const DB_VERSION = 1;

function canUseIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

/**
 * Deterministic dual-lane 64-bit synchronous hash (FNV-1a + Murmur-style avalanche)
 * to avoid re-embedding unchanged chunks with minimal collision risk in both browser & Node.
 */
export function hashChunkContent(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
    h2 = (h2 << 13) | (h2 >>> 19);
  }
  h1 ^= text.length;
  h1 = Math.imul(h1 ^ (h1 >>> 16), 0x85ebca6b);
  h1 = Math.imul(h1 ^ (h1 >>> 13), 0xc2b2ae35);
  h1 ^= h1 >>> 16;
  h2 ^= text.length;
  h2 = Math.imul(h2 ^ (h2 >>> 16), 0x27d4eb2f);
  h2 ^= h2 >>> 15;
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${EMBEDDING_MODEL_ID}:${EMBEDDING_DIM}:${hex1}${hex2}`;
}

function openVectorDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Vector DB open failed'));
  });
}

export async function loadCachedVectors(keys: string[]): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  if (!canUseIndexedDb() || keys.length === 0) return result;
  try {
    const db = await openVectorDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      for (const key of keys) {
        const req = store.get(key);
        req.onsuccess = () => {
          const entry = req.result as CachedVectorEntry | undefined;
          if (
            entry &&
            entry.model === EMBEDDING_MODEL_ID &&
            entry.dim === EMBEDDING_DIM &&
            Array.isArray(entry.vector) &&
            entry.vector.length === EMBEDDING_DIM
          ) {
            result.set(key, entry.vector);
          }
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    return result;
  }
  return result;
}

export async function saveCachedVectors(entries: CachedVectorEntry[]): Promise<void> {
  if (!canUseIndexedDb() || entries.length === 0) return;
  try {
    const db = await openVectorDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of entries) {
        store.put(entry);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Gracefully ignore in restricted browsing modes
  }
}

export async function clearVectorCache(): Promise<void> {
  if (!canUseIndexedDb()) return;
  try {
    const db = await openVectorDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore
  }
}
