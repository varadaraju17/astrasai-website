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
