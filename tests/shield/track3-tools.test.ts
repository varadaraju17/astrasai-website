import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { computeDpdpReadiness, exportReadinessMarkdown } from '@/lib/shield/dpdpReadiness';
import { redactFileLocally } from '@/lib/shield/fileRedactor';

const require = createRequire(import.meta.url);

describe('Track 3 — Shield File Redactor, DPDP Readiness & MV3 Paste Guard', () => {
  it('redacts CSV files while preserving headers/quotes and emits a zero-PII SHA-256 receipt', async () => {
    const csv = [
      'name,notes,amount',
      '"Acme","Aadhaar 2341 2341 2341, UPI demo@okaxis",4500',
      '"Beta","Email ops@example.invalid",9000',
    ].join('\n');

    const out = await redactFileLocally({ fileName: 'Customer Export!!.csv', content: csv });
    expect(out.outputFileName).toBe('customer-export.redacted.csv');
    expect(out.receiptFileName).toBe('customer-export.shield-receipt.json');
    expect(out.redactedContent.split('\n')[0]).toBe('name,notes,amount');
    expect(out.redactedContent).not.toContain('2341 2341 2341');
    expect(out.redactedContent).not.toContain('demo@okaxis');
    expect(out.redactedContent).not.toContain('ops@example.invalid');
    expect(out.redactedContent).toContain('[AADHAAR_1]');
    expect(out.redactedContent).toContain('4500');

    const receiptStr = JSON.stringify(out.receipt);
    expect(receiptStr).not.toContain('2341 2341 2341');
    expect(receiptStr).not.toContain('demo@okaxis');
    expect(out.receipt.localOnly).toBe(true);
    expect(out.receipt.inputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(out.receipt.outputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(out.receipt.totalRedacted).toBe(3);
  });

  it('redacts nested JSON strings while preserving schema keys, numbers, and booleans', async () => {
    const json = JSON.stringify({
      active: true,
      count: 42,
      customer: { pan: 'ABCDE1234F', phone: '+91 9876543210' },
    });
    const out = await redactFileLocally({ fileName: 'payload.json', content: json });
    const parsed = JSON.parse(out.redactedContent) as {
      active: boolean;
      count: number;
      customer: { pan: string; phone: string };
    };
    expect(parsed.active).toBe(true);
    expect(parsed.count).toBe(42);
    expect(parsed.customer.pan).toBe('[PAN_1]');
    expect(parsed.customer.phone).toBe('[PHONE_1]');
  });

  it('falls back safely on invalid JSON and computes DPDP readiness score honestly', async () => {
    const badJson = await redactFileLocally({
      fileName: 'broken.json',
      content: '{ broken PAN ABCDE1234F',
    });
    expect(badJson.receipt.warnings.length).toBeGreaterThan(0);
    expect(badJson.redactedContent).not.toContain('ABCDE1234F');

    const emptyReport = computeDpdpReadiness({}, Date.parse('2026-12-31T00:00:00.000Z'));
    expect(emptyReport.score).toBe(0);
    expect(emptyReport.band).toBe('at_risk');
    expect(emptyReport.criticalGaps.length).toBeGreaterThan(0);
    expect(emptyReport.daysUntilPhase3).toBe(133);
    const md = exportReadinessMarkdown(emptyReport);
    expect(md).toContain('not legal advice');

    const fullReport = computeDpdpReadiness({
      notice_versioned: true,
      notice_languages: true,
      ai_egress_redaction: true,
      employee_paste_guard: true,
      breach_72h_workflow: true,
      retention_and_holds: true,
      rights_erasure_receipts: true,
    });
    expect(fullReport.score).toBe(100);
    expect(fullReport.band).toBe('strong');
    expect(fullReport.criticalGaps).toHaveLength(0);
  });

  it('keeps MV3 Paste-Guard extension strictly local with no <all_urls> or network APIs', () => {
    const extDir = path.resolve(process.cwd(), 'packages/shield-extension');
    const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8')) as {
      manifest_version: number;
      permissions: string[];
      host_permissions: string[];
    };
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.host_permissions.join(',')).not.toContain('<all_urls>');

    const contentSrc = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
    expect(contentSrc).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|eval)\s*\(/);

    // Load and execute pure redactor from content.js
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { addEventListener: () => {} };
    try {
      const ext = require(path.join(extDir, 'content.js')) as {
        redactSensitive: (raw: string) => { text: string; count: number };
      };
      const res = ext.redactSensitive('ಆಧಾರ್ ೨೩೪೧ ೨೩೪೧ ೨೩೪೧, PAN ABCDE1234F, UPI demo@okaxis');
      expect(res.count).toBe(3);
      expect(res.text).toContain('[AADHAAR_1]');
      expect(res.text).toContain('[PAN_1]');
      expect(res.text).toContain('[UPI_1]');
    } finally {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  });
});
