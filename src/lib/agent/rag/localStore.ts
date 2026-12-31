export interface RagLibraryDoc {
  id: string;
  name: string;
  format: string;
  text: string;
  enabled: boolean;
  addedAt: number;
  workspace?: string;
}

const DB_NAME = 'astras-rag-library-v1';
const STORE_NAME = 'documents';
const DB_VERSION = 1;

function canUseIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadLocalLibrary(): Promise<RagLibraryDoc[]> {
  if (!canUseIndexedDb()) return [];
  try {
    const db = await openLibraryDb();
    return await new Promise<RagLibraryDoc[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const docs = (Array.isArray(req.result) ? req.result : []) as RagLibraryDoc[];
        docs.sort((a, b) => a.addedAt - b.addedAt);
        resolve(docs);
      };
      req.onerror = () => reject(req.error ?? new Error('Read failed'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function saveLocalLibrary(docs: RagLibraryDoc[]): Promise<void> {
  if (!canUseIndexedDb()) return;
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const doc of docs) {
        store.put(doc);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Write failed'));
      };
    });
  } catch {
    // Gracefully skip persistence in restricted browsing contexts
  }
}

export async function clearLocalLibrary(): Promise<void> {
  await saveLocalLibrary([]);
}

export interface StoredRagSource {
  id: number;
  label: string;
  heading?: string;
  text: string;
  score: number;
  matchedTerms: string[];
}

export interface StoredRagMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  queryContext?: string;
  badge?: string;
  sources?: StoredRagSource[];
  suggestions?: string[];
  feedback?: 'up' | 'down';
  lowConfidence?: boolean;
}

export interface RagChatThread {
  id: string;
  workspace: string;
  title: string;
  updatedAt: number;
  messages: StoredRagMessage[];
}

const THREADS_KEY = 'astras-rag-threads-v1';
const EVAL_CASES_KEY = 'astras-rag-eval-cases-v1';

export interface StoredEvalCase {
  id: string;
  question: string;
  expectedTerms: string[];
  createdAt?: number;
}

export const DEFAULT_EVAL_CASES: StoredEvalCase[] = [
  { id: 'c1', question: 'Summarize the key points', expectedTerms: [] },
  { id: 'c2', question: 'What contact emails are listed?', expectedTerms: ['@'] },
];

export function loadRagEvalCases(): StoredEvalCase[] {
  if (typeof window === 'undefined') return [...DEFAULT_EVAL_CASES];
  try {
    const raw = window.localStorage.getItem(EVAL_CASES_KEY);
    if (!raw) return [...DEFAULT_EVAL_CASES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_EVAL_CASES];
    const valid = parsed.filter(
      (c): c is StoredEvalCase =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as StoredEvalCase).id === 'string' &&
        typeof (c as StoredEvalCase).question === 'string' &&
        Array.isArray((c as StoredEvalCase).expectedTerms)
    );
    return valid.length > 0 ? valid.slice(0, 100) : [...DEFAULT_EVAL_CASES];
  } catch {
    return [...DEFAULT_EVAL_CASES];
  }
}

export function saveRagEvalCases(cases: StoredEvalCase[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      EVAL_CASES_KEY,
      JSON.stringify(
        cases.slice(0, 100).map((c) => ({
          id: c.id.slice(0, 80),
          question: c.question.slice(0, 300),
          expectedTerms: c.expectedTerms.slice(0, 12).map((t) => t.slice(0, 60)),
          createdAt: c.createdAt ?? Date.now(),
        }))
      )
    );
  } catch {
    // Gracefully skip if localStorage quota is full
  }
}

export function loadRagThreads(): RagChatThread[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is RagChatThread =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as RagChatThread).id === 'string' &&
          typeof (t as RagChatThread).workspace === 'string' &&
          Array.isArray((t as RagChatThread).messages)
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 25);
  } catch {
    return [];
  }
}

export function saveRagThreads(threads: RagChatThread[]): void {
  if (typeof window === 'undefined') return;
  const compact = threads.slice(0, 25).map((t) => ({
    ...t,
    messages: t.messages.slice(-40).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content.slice(0, 8000),
      queryContext: m.queryContext,
      badge: m.badge,
      sources: m.sources?.slice(0, 5).map((s) => ({
        id: s.id,
        label: s.label.slice(0, 48),
        heading: s.heading?.slice(0, 120),
        text: s.text.slice(0, 900),
        score: s.score,
        matchedTerms: s.matchedTerms.slice(0, 10),
      })),
      suggestions: m.suggestions?.slice(0, 6),
      feedback: m.feedback,
      lowConfidence: m.lowConfidence,
    })),
  }));
  try {
    window.localStorage.setItem(THREADS_KEY, JSON.stringify(compact));
  } catch {
    // Retry compact save without source excerpts if localStorage quota is tight
    try {
      const stripped = compact.map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({ ...m, sources: undefined })),
      }));
      window.localStorage.setItem(THREADS_KEY, JSON.stringify(stripped));
    } catch {
      // Gracefully skip if storage is unavailable
    }
  }
}
