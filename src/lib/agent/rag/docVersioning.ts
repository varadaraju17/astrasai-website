import crypto from 'node:crypto';

export interface VersionedDocumentRecord {
  docKey: string;
  version: number;
  contentHash: string;
  status: 'active' | 'superseded';
  createdAt: string;
  supersedesVersion?: number;
}

export function normalizeDocContent(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
}

export function computeContentFingerprint(rawContent: string): string {
  const normalized = normalizeDocContent(rawContent);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/**
 * Resolves deduplication & version lineage when ingesting a document into a
 * tenant knowledge base (zero LLM cost).
 */
export function resolveDocumentVersion(
  existing: readonly VersionedDocumentRecord[],
  docKey: string,
  rawContent: string,
  nowIso = new Date().toISOString()
): {
  duplicate: boolean;
  record: VersionedDocumentRecord;
  updatedExisting: VersionedDocumentRecord[];
} {
  const contentHash = computeContentFingerprint(rawContent);
  const sameDoc = existing.filter((d) => d.docKey === docKey);
  const exactDup = existing.find((d) => d.contentHash === contentHash && d.status === 'active');

  if (exactDup) {
    return {
      duplicate: true,
      record: exactDup,
      updatedExisting: existing.slice(),
    };
  }

  const latestVersion = sameDoc.reduce((max, d) => Math.max(max, d.version), 0);
  const nextVersion = latestVersion + 1;
  const activePrior = sameDoc.find((d) => d.status === 'active');

  const record: VersionedDocumentRecord = {
    docKey,
    version: nextVersion,
    contentHash,
    status: 'active',
    createdAt: nowIso,
    ...(activePrior ? { supersedesVersion: activePrior.version } : {}),
  };

  const updatedExisting = existing.map((d) =>
    d.docKey === docKey && d.status === 'active' ? { ...d, status: 'superseded' as const } : d
  );

  return {
    duplicate: false,
    record,
    updatedExisting: [...updatedExisting, record],
  };
}
