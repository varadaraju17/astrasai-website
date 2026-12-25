import { describe, expect, it } from 'vitest';
import { buildHighlightSegments } from '@/lib/agent/rag/citationHighlight';
import { rewriteFollowUpQuery } from '@/lib/agent/rag/queryRewriter';
import {
  computeTableAnalytics,
  formatTableStatsMarkdown,
  isAnalyticalQuestion,
} from '@/lib/agent/rag/tableStats';

describe('Enterprise RAG Phase 1 modules', () => {
  it('computes exact deterministic analytics on semicolon CSV logs', () => {
    const csv = `timestamp;location;status;code
2026-12-11;Cafe A;bright_sync_success;200
2026-12-12;Cafe A;bright_sync_success;200
2026-12-13;Cafe B;sync_error;500`;
    const report = computeTableAnalytics(csv);
    expect(report).not.toBeNull();
    expect(report?.delimiter).toBe(';');
    expect(report?.rowCount).toBe(3);

    const statusCol = report?.categorical.find((c) => c.column === 'status');
    expect(statusCol?.topValues[0]).toEqual({ value: 'bright_sync_success', count: 2 });

    const codeCol = report?.numeric.find((n) => n.column === 'code');
    expect(codeCol?.sum).toBe(900);
    expect(codeCol?.min).toBe(200);
    expect(codeCol?.max).toBe(500);

    expect(isAnalyticalQuestion('How many rows and status counts?')).toBe(true);
    const md = formatTableStatsMarkdown(report!, 'audit.csv', 'status breakdown');
    expect(md).toContain('bright_sync_success (2)');
    expect(md).toContain('sync_error (1)');
  });

  it('rewrites short follow-up queries with prior turn context', () => {
    const res = rewriteFollowUpQuery('and its email?', ['Tell me about Invoice INV-3337']);
    expect(res.didRewrite).toBe(true);
    expect(res.rewritten).toContain('INV-3337');

    const standalone = rewriteFollowUpQuery('Summarize all payment terms and late penalties', [
      'Hi',
    ]);
    expect(standalone.didRewrite).toBe(false);
  });

  it('highlights matched terms, emails, and amounts safely', () => {
    const segs = buildHighlightSegments(
      'Contact admin@slicedinvoices.com for $93.50 total due.',
      'give issuer email and total',
      ['#email', '#amount']
    );
    const matched = segs.filter((s) => s.matched).map((s) => s.text.toLowerCase());
    expect(matched).toContain('admin@slicedinvoices.com');
    expect(matched).toContain('$93.50');
    expect(matched).toContain('total');
  });
});
