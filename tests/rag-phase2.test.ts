import { describe, expect, it } from 'vitest';
import { buildParentChildChunks } from '@/lib/agent/rag/parentChild';
import { cosineSimilarity, fuseRankingsRrf, l2Normalize } from '@/lib/agent/rag/rrf';
import { buildDocumentSuggestions } from '@/lib/agent/rag/suggestions';
import { hashChunkContent } from '@/lib/agent/rag/vectorStore';

describe('Enterprise RAG Phase 2 modules', () => {
  it('L2-normalizes vectors and computes accurate cosine similarity', () => {
    const a = l2Normalize([3, 4]);
    const mag = Math.sqrt(a[0] * a[0] + a[1] * a[1]);
    expect(mag).toBeCloseTo(1, 5);
    expect(cosineSimilarity(a, l2Normalize([6, 8]))).toBeCloseTo(1, 5);
    expect(cosineSimilarity(a, l2Normalize([-4, 3]))).toBeCloseTo(0, 5);
  });

  it('fuses BM25 and vector rankings with RRF so dual matches rank first', () => {
    const fused = fuseRankingsRrf(
      [
        {
          name: 'bm25',
          items: [
            { id: 1, score: 80 },
            { id: 2, score: 60 },
          ],
        },
        {
          name: 'vector',
          items: [
            { id: 3, score: 0.9 },
            { id: 2, score: 0.85 },
          ],
        },
      ],
      60,
      3
    );
    expect(fused[0].id).toBe(2);
    expect(fused[0].sources).toEqual(['bm25', 'vector']);
  });

  it('builds parent-child chunks without bleeding across different documents', () => {
    const parented = buildParentChildChunks([
      { id: 1, label: 'Source #1', heading: 'Doc A', text: 'Intro line.' },
      { id: 2, label: 'Source #2', heading: 'Doc A', text: 'Target clause.' },
      { id: 3, label: 'Source #3', heading: 'Doc B', text: 'Unrelated doc.' },
    ]);
    expect(parented[1].parentText).toContain('Intro line.');
    expect(parented[1].parentText).toContain('Target clause.');
    expect(parented[1].parentText).not.toContain('Unrelated doc.');
  });

  it('hashes chunk content deterministically with model and dim prefix', () => {
    const h1 = hashChunkContent('hello world');
    const h2 = hashChunkContent('hello world');
    const h3 = hashChunkContent('hello worlds');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toContain('gemini-embedding-001:768:');
  });

  it('builds clean natural suggestions without raw bullets or already-asked questions', () => {
    const docs = [
      {
        name: 'report.md',
        text: `# Executive Summary\n- Business Name: MyCORE\nConfiguration Sidebar Elements\nTotal due: $93.50\nContact admin@example.com`,
      },
    ];
    const suggestions = buildDocumentSuggestions(docs, ['Give me the Executive Summary'], 6);
    expect(suggestions.every((s) => !s.includes(' - Business Name'))).toBe(true);
    expect(suggestions).not.toContain('Give me the Executive Summary');
    expect(suggestions).toContain('What are the Configuration Sidebar Elements?');
    expect(suggestions).toContain('What contact emails are listed?');
    expect(suggestions).toContain('List all prices, totals, and fees');
  });
});
