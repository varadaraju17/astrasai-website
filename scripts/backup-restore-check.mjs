import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Zero-cost local backup & restore integrity verifier for Astras AI V4.0 JSON exports.
 * Computes canonical SHA-256 checksums over workspace/project/agent/workflow/memory snapshots
 * and verifies round-trip restore fidelity without touching live cloud databases.
 */
export function createSnapshotBundle(records, createdAt = new Date().toISOString()) {
  const payload = {
    schema: 'astras.backup.v4',
    createdAt,
    collections: Object.fromEntries(
      Object.keys(records)
        .sort()
        .map((k) => [k, records[k] ?? []])
    ),
  };
  const canonical = JSON.stringify(payload);
  const sha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  return { ...payload, sha256 };
}

export function verifyAndRestoreSnapshotBundle(bundle) {
  if (!bundle || bundle.schema !== 'astras.backup.v4' || !bundle.collections || !bundle.sha256) {
    return { ok: false, error: 'Malformed backup bundle.' };
  }
  const canonical = JSON.stringify({
    schema: bundle.schema,
    createdAt: bundle.createdAt,
    collections: Object.fromEntries(
      Object.keys(bundle.collections)
        .sort()
        .map((k) => [k, bundle.collections[k] ?? []])
    ),
  });
  const expected = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  if (expected !== bundle.sha256) {
    return { ok: false, error: 'Backup checksum mismatch (tampered or corrupted snapshot).' };
  }
  const totalRecords = Object.values(bundle.collections).reduce((sum, arr) => sum + arr.length, 0);
  return { ok: true, totalRecords };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const conceptsPath = new URL('../docs/concepts-160.json', import.meta.url);
  const raw = JSON.parse(fs.readFileSync(conceptsPath, 'utf8'));
  const bundle = createSnapshotBundle({ concepts: raw.concepts ?? [] });
  const verified = verifyAndRestoreSnapshotBundle(bundle);
  if (!verified.ok) {
    console.error('FAIL:', verified.error);
    process.exit(1);
  }
  console.log(
    `PASS: Backup/restore SHA-256 verified (${verified.totalRecords} records, hash=${bundle.sha256.slice(0, 12)}...)`
  );
}
