import { describe, expect, it } from 'vitest';
import {
  buildEntityGraph,
  extractEntities,
  GRAPH_RAG_FEATURE_FLAG,
  searchWithEntityGraph,
} from '@/lib/agent/rag/graphRag';
import {
  compareRetrievalStrategies,
  generateHydePassage,
  generateMultiQueries,
  HYDE_FEATURE_FLAG,
  type RetrievalEvalCase,
} from '@/lib/agent/rag/queryExpansion';

const CORPUS = [
  {
    id: 1,
    text: 'Astras Gateway enforces ALLOW_PAID_INFERENCE=false so every route stays strictly free-tier with zero billing risk.',
  },
  {
    id: 2,
    text: 'Cloud Run deploys FastAPI in asia-south1 Mumbai behind X-Internal-Secret authentication.',
  },
  {
    id: 3,
    text: 'Enterprise Workspace RBAC defines viewer, editor, admin, and owner roles with tenant isolation.',
  },
  {
    id: 4,
    text: 'SHA-256 hash-chained audit logs link every Workspace mutation to the previous entry.',
  },
  {
    id: 5,
    text: 'Phoenix Bridge connects the RAG Sandbox to Enterprise Workspace ACL filtering.',
  },
  {
    id: 6,
    text: 'Aurora Porcelain defines the light-mode design system used across Unified Chat and Doc Studio.',
  },
  {
    id: 7,
    text: 'Backup snapshots export synthetic collections with SHA-256 checksums for local restore verification.',
  },
];

const EVAL_CASES: RetrievalEvalCase[] = [
  { id: 'c1', query: 'What is our cost policy for paid API calls?', expectedChunkIds: [1] },
  { id: 'c2', query: 'Which region hosts FastAPI?', expectedChunkIds: [2] },
  { id: 'c3', query: 'How does tenant isolation protect org data?', expectedChunkIds: [3] },
  { id: 'c4', query: 'Which bridge links RAG Sandbox to ACL filtering?', expectedChunkIds: [5] },
  { id: 'c5', query: 'How are backup snapshots verified on restore?', expectedChunkIds: [7] },
];

describe('V4.3 GraphRAG & HyDE/Multi-Query offline experiments', () => {
  it('keeps experimental feature flags clearly named and zero-cost', () => {
    expect(GRAPH_RAG_FEATURE_FLAG).toBe('experimental_graph_rag');
    expect(HYDE_FEATURE_FLAG).toBe('experimental_hyde');
  });

  it('builds a co-occurrence entity graph and expands 1-hop neighbors with provenance', () => {
    const entities = extractEntities(CORPUS[4].text);
    expect(entities.length).toBeGreaterThanOrEqual(2);

    const graph = buildEntityGraph(CORPUS);
    expect(graph.entityCount).toBeGreaterThan(5);
    expect(graph.edgeCount).toBeGreaterThan(5);

    const hits = searchWithEntityGraph(graph, 'Phoenix Bridge', { maxHops: 1, topK: 5 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe(5);
    expect(hits.some((h) => h.id === 3 && h.expandedVia.length > 0)).toBe(true);
  });

  it('generates deterministic HyDE passages and multi-query variants', () => {
    const hyde = generateHydePassage('What is our cost limit?');
    expect(hyde).toContain('Documentation regarding');
    expect(hyde.toLowerCase()).toContain('budget');

    const variants = generateMultiQueries('What is our cost and billing limit?', 4);
    expect(variants.length).toBeGreaterThanOrEqual(2);
    expect(variants.length).toBeLessThanOrEqual(4);
  });

  it('benchmarks lexical baseline vs Multi-Query, HyDE, and GraphRAG-Hybrid RRF', () => {
    const results = compareRetrievalStrategies(CORPUS, EVAL_CASES, 3);
    expect(results).toHaveLength(4);
    for (const row of results) {
      expect(row.caseCount).toBe(EVAL_CASES.length);
      expect(row.hitRateAt3).toBeGreaterThanOrEqual(0);
      expect(row.hitRateAt3).toBeLessThanOrEqual(1);
      expect(row.mrr).toBeGreaterThanOrEqual(0);
      expect(row.ndcgAt3).toBeGreaterThanOrEqual(0);
    }

    const baseline = results.find((r) => r.strategy === 'lexical_baseline')!;
    const hybrid = results.find((r) => r.strategy === 'hybrid_graph_rrf')!;
    expect(hybrid.hitRateAt3).toBeGreaterThanOrEqual(baseline.hitRateAt3);
    expect(hybrid.mrr).toBeGreaterThanOrEqual(baseline.mrr);
    expect(hybrid.hitRateAt3).toBe(1);
  });
});
