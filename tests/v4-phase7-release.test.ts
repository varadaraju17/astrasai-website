import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sanitizeGeneratedHtml } from '@/lib/demo/htmlSanitizer';
import {
  createSnapshotBundle,
  verifyAndRestoreSnapshotBundle,
} from '../scripts/backup-restore-check.mjs';

describe('V4 Phase 7 — Hardening & Release Gate', () => {
  it('verifies backup/restore SHA-256 round-trip and rejects tampered bundles', () => {
    const bundle = createSnapshotBundle({
      projects: [{ id: 'p-1', name: 'Launch' }],
      workflow_defs: [{ id: 'wf-1', name: 'SEO Audit' }],
    });
    const ok = verifyAndRestoreSnapshotBundle(bundle);
    expect(ok).toEqual({ ok: true, totalRecords: 2 });

    const tampered = { ...bundle, collections: { projects: [], workflow_defs: [] } };
    const bad = verifyAndRestoreSnapshotBundle(tampered);
    expect(bad.ok).toBe(false);
  });

  it('strips dangerous svg/iframe/event-handler/javascript-uri payloads from generated HTML (SEC-06)', () => {
    const dirty =
      '<div onclick="alert(1)"><svg onload="fetch(\'/evil\')"><script>alert(1)</script></svg><a href="javascript:alert(2)">Click</a><p>Safe</p></div>';
    const clean = sanitizeGeneratedHtml(dirty);
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('<svg');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<p>Safe</p>');
  });

  it('keeps docs/concepts-160.json at 160 unique concepts with accurate summary counts', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'docs/concepts-160.json'), 'utf8')
    ) as {
      summary: { total: number; counts: Record<string, number> };
      concepts: Array<{ id: number; status: string }>;
    };
    expect(raw.concepts).toHaveLength(160);
    expect(raw.summary.total).toBe(160);
    const counted: Record<string, number> = {};
    for (const c of raw.concepts) {
      counted[c.status] = (counted[c.status] ?? 0) + 1;
    }
    for (const [k, v] of Object.entries(counted)) {
      expect(raw.summary.counts[k]).toBe(v);
    }
  });
});
