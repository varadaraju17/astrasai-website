import { describe, expect, it } from 'vitest';
import {
  resolveDocumentVersion,
  type VersionedDocumentRecord,
} from '@/lib/agent/rag/docVersioning';
import { hybridMergeVectorAndLexicalHits } from '@/lib/agent/rag/firestoreVectorStore';
import { expandDomainQuery } from '@/lib/agent/rag/queryRewriter';
import { rerankChunks, retrieveChunksForQuery, type RagChunk } from '@/lib/agent/skills/ragEngine';

describe('V4 Phase 2 — Enterprise Knowledge Intelligence', () => {
  const sampleChunks: RagChunk[] = [
    {
      id: 1,
      label: 'Cost Policy',
      heading: 'Zero-Cost Enforcement',
      text: 'Server-side ALLOW_PAID_INFERENCE=false enforces strict zero-cost inference across all providers.',
    },
    {
      id: 2,
      label: 'Deployment',
      heading: 'Cloud Run Backend Region',
      text: 'The FastAPI microservice runs on Cloud Run in asia-south1 (Mumbai) with concurrency 64.',
    },
    {
      id: 3,
      label: 'Security',
      heading: 'Backend Auth Header',
      text: 'Requests from Next.js to FastAPI require the X-Internal-Secret header and return 403 on mismatch.',
    },
  ];

  it('retrieves natural-language queries matching compound identifiers (ev-05, ev-14, ev-19) and refuses unanswerable (ev-21)', () => {
    const q1 = retrieveChunksForQuery(sampleChunks, 'How are paid calls blocked?', 3);
    expect(q1.chunks[0]?.id).toBe(1);

    const q2 = retrieveChunksForQuery(sampleChunks, 'Backend region?', 3);
    expect(q2.chunks[0]?.id).toBe(2);

    const q3 = retrieveChunksForQuery(sampleChunks, 'Internal secret protection?', 3);
    expect(q3.chunks[0]?.id).toBe(3);

    const unanswerable = retrieveChunksForQuery(
      sampleChunks,
      'What is the favorite pizza topping in the office?',
      3
    );
    expect(unanswerable.mode).toBe('none');
    expect(unanswerable.chunks).toHaveLength(0);
  });

  it('reranks chunks deterministically by heading and term coverage', () => {
    const res = retrieveChunksForQuery(sampleChunks, 'Cloud Run region', 3);
    const reranked = rerankChunks(res.chunks, 'Cloud Run region');
    expect(reranked[0]?.id).toBe(2);
  });

  it('expands short technical queries at zero token cost', () => {
    const expanded = expandDomainQuery('How are paid calls handled?');
    expect(expanded.addedTerms).toContain('allow_paid_inference');
    const unchanged = expandDomainQuery('List onboarding steps');
    expect(unchanged.addedTerms).toHaveLength(0);
  });

  it('fuses vector candidates with lexical BM25 rank via RRF', () => {
    const vectorHits = [
      {
        id: 1,
        label: 'Doc A',
        heading: 'Overview',
        text: 'General platform introduction.',
        aclTag: 'public' as const,
        score: 82,
      },
      {
        id: 2,
        label: 'Doc B',
        heading: 'Cloud Run Region',
        text: 'Deployed in asia-south1 Mumbai with X-Internal-Secret guard.',
        aclTag: 'public' as const,
        score: 80,
      },
    ];
    const merged = hybridMergeVectorAndLexicalHits(vectorHits, 'asia-south1 region', 2);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe(2);
  });

  it('deduplicates identical document content and supersedes prior versions', () => {
    const first = resolveDocumentVersion([], 'policy.md', 'Rule A\nRule B', '2026-12-28T00:00:00Z');
    expect(first.duplicate).toBe(false);
    expect(first.record.version).toBe(1);

    const dup = resolveDocumentVersion(
      first.updatedExisting,
      'policy.md',
      'Rule A   Rule B',
      '2026-12-28T00:01:00Z'
    );
    expect(dup.duplicate).toBe(true);
    expect(dup.record.version).toBe(1);

    const next: VersionedDocumentRecord[] = first.updatedExisting;
    const second = resolveDocumentVersion(
      next,
      'policy.md',
      'Rule A\nRule B\nRule C',
      '2026-12-28T00:02:00Z'
    );
    expect(second.duplicate).toBe(false);
    expect(second.record.version).toBe(2);
    expect(second.record.supersedesVersion).toBe(1);
    expect(second.updatedExisting.find((r) => r.version === 1)?.status).toBe('superseded');
  });
});
