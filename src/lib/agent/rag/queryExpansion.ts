import {
  buildEntityGraph,
  searchWithEntityGraph,
  type GraphChunkInput,
} from '@/lib/agent/rag/graphRag';
import { expandDomainQuery } from '@/lib/agent/rag/queryRewriter';
import { fuseRankingsRrf } from '@/lib/agent/rag/rrf';

/**
 * Flagged deterministic HyDE & Multi-Query retrieval experiment (0 LLM tokens).
 * Compares baseline lexical search against Multi-Query, HyDE pseudo-passage,
 * and GraphRAG-assisted Hybrid RRF on synthetic multi-hop/paraphrase datasets.
 */
export const HYDE_FEATURE_FLAG = 'experimental_hyde' as const;

const QUESTION_PREFIX_RE =
  /^(?:what|how|why|where|when|who|which|does|do|is|are|can|could|should|will|explain|describe)\s+(?:is|are|does|do|the|our|my|a|an)?\s*/i;

const SYNONYM_MAP: Readonly<Record<string, readonly string[]>> = {
  cost: ['budget', 'spend', 'pricing', 'free'],
  pricing: ['cost', 'plan', 'fee', 'tier'],
  auth: ['authentication', 'login', 'rbac', 'token'],
  security: ['protection', 'guard', 'isolation', 'xss', 'ssrf'],
  backup: ['snapshot', 'restore', 'recovery'],
  memory: ['consent', 'retention', 'context'],
  workflow: ['automation', 'dag', 'approval', 'checkpoint'],
  tenant: ['workspace', 'isolation', 'org'],
  limit: ['quota', 'budget', 'cap', 'rate'],
  error: ['failure', 'fallback', 'retry', 'timeout'],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .filter((t) => t.length >= 2);
}

/**
 * Deterministic zero-token HyDE-style pseudo-answer passage generator.
 * Converts a question into a declarative passage enriched with domain & synonym terms.
 */
export function generateHydePassage(query: string): string {
  const cleaned = query.trim().replace(/[?!.]+$/g, '');
  if (!cleaned) return '';
  const core = cleaned.replace(QUESTION_PREFIX_RE, '').trim() || cleaned;
  const domain = expandDomainQuery(cleaned);
  const terms = tokenize(core);
  const synonyms: string[] = [];
  for (const term of terms) {
    const mapped = SYNONYM_MAP[term];
    if (!mapped) continue;
    for (const s of mapped) {
      if (!synonyms.includes(s) && !terms.includes(s)) synonyms.push(s);
    }
  }
  const extra = [...domain.addedTerms, ...synonyms].slice(0, 8);
  return extra.length > 0
    ? `Documentation regarding ${core} covers ${extra.join(', ')}.`
    : `Documentation regarding ${core}.`;
}

/**
 * Generates up to 4 diverse deterministic query variants for multi-query retrieval.
 */
export function generateMultiQueries(query: string, maxVariants = 4): string[] {
  const q = query.trim();
  if (!q) return [];
  const variants = new Set<string>([q]);

  const expanded = expandDomainQuery(q);
  if (expanded.addedTerms.length > 0) variants.add(expanded.expanded);

  const hyde = generateHydePassage(q);
  if (hyde) variants.add(hyde);

  const synTerms: string[] = [];
  for (const t of tokenize(q)) {
    const mapped = SYNONYM_MAP[t];
    if (mapped) {
      for (const s of mapped.slice(0, 2)) {
        if (!synTerms.includes(s)) synTerms.push(s);
      }
    }
  }
  if (synTerms.length > 0) {
    variants.add(`${q} ${synTerms.slice(0, 4).join(' ')}`);
  }

  return Array.from(variants).slice(0, Math.max(1, Math.min(maxVariants, 6)));
}

function scoreLexical(chunks: readonly GraphChunkInput[], query: string, topK: number) {
  const qTerms = Array.from(new Set(tokenize(query)));
  if (qTerms.length === 0) return [];
  return chunks
    .map((c) => {
      const tokens = tokenize(c.text);
      const tokenSet = new Set(tokens);
      let hits = 0;
      for (const qt of qTerms) {
        if (tokenSet.has(qt)) hits += 1;
      }
      const score = hits / qTerms.length;
      return { id: c.id, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, topK);
}

export interface RetrievalEvalCase {
  id: string;
  query: string;
  expectedChunkIds: readonly number[];
}

export interface StrategyMetrics {
  strategy: 'lexical_baseline' | 'multi_query_rrf' | 'hyde_lexical' | 'hybrid_graph_rrf';
  hitRateAt3: number;
  mrr: number;
  ndcgAt3: number;
  caseCount: number;
}

function computeCaseMetrics(rankedIds: number[], expected: readonly number[], k = 3) {
  const expectedSet = new Set(expected);
  const top = rankedIds.slice(0, k);
  const hit = top.some((id) => expectedSet.has(id)) ? 1 : 0;
  let rr = 0;
  for (let i = 0; i < rankedIds.length; i++) {
    if (expectedSet.has(rankedIds[i])) {
      rr = 1 / (i + 1);
      break;
    }
  }
  let dcg = 0;
  for (let i = 0; i < top.length; i++) {
    if (expectedSet.has(top[i])) dcg += 1 / Math.log2(i + 2);
  }
  const idealCount = Math.min(expectedSet.size, k);
  let idcg = 0;
  for (let i = 0; i < idealCount; i++) {
    idcg += 1 / Math.log2(i + 2);
  }
  const ndcg = idcg > 0 ? dcg / idcg : 0;
  return { hit, rr, ndcg };
}

/**
 * Runs an offline side-by-side benchmark across 4 zero-cost retrieval strategies.
 */
export function compareRetrievalStrategies(
  chunks: readonly GraphChunkInput[],
  evalCases: readonly RetrievalEvalCase[],
  topK = 3
): StrategyMetrics[] {
  const graph = buildEntityGraph(chunks);
  const strategies: StrategyMetrics['strategy'][] = [
    'lexical_baseline',
    'multi_query_rrf',
    'hyde_lexical',
    'hybrid_graph_rrf',
  ];

  const accum = new Map<StrategyMetrics['strategy'], { hit: number; rr: number; ndcg: number }>();
  for (const s of strategies) accum.set(s, { hit: 0, rr: 0, ndcg: 0 });

  for (const tc of evalCases) {
    const lexical = scoreLexical(chunks, tc.query, 8);
    const hydeQuery = generateHydePassage(tc.query);
    const hyde = scoreLexical(chunks, hydeQuery, 8);

    const multiQueries = generateMultiQueries(tc.query, 4);
    const multiFused = fuseRankingsRrf(
      multiQueries.map((mq, idx) => ({
        name: `mq-${idx}`,
        weight: idx === 0 ? 1.2 : 0.85,
        items: scoreLexical(chunks, mq, 8),
      })),
      60,
      topK
    );

    const graphHits = searchWithEntityGraph(graph, tc.query, { maxHops: 1, topK: 8 });
    const hybridGraph = fuseRankingsRrf(
      [
        { name: 'lexical', weight: 1.0, items: lexical },
        { name: 'hyde', weight: 0.75, items: hyde },
        { name: 'graph', weight: 0.9, items: graphHits.map((g) => ({ id: g.id, score: g.score })) },
      ],
      60,
      topK
    );

    const rankedByStrategy: Record<StrategyMetrics['strategy'], number[]> = {
      lexical_baseline: lexical.slice(0, topK).map((x) => x.id),
      multi_query_rrf: multiFused.map((x) => x.id),
      hyde_lexical: hyde.slice(0, topK).map((x) => x.id),
      hybrid_graph_rrf: hybridGraph.map((x) => x.id),
    };

    for (const s of strategies) {
      const m = computeCaseMetrics(rankedByStrategy[s], tc.expectedChunkIds, topK);
      const bucket = accum.get(s)!;
      bucket.hit += m.hit;
      bucket.rr += m.rr;
      bucket.ndcg += m.ndcg;
    }
  }

  const count = evalCases.length || 1;
  return strategies.map((s) => {
    const b = accum.get(s)!;
    return {
      strategy: s,
      hitRateAt3: Number((b.hit / count).toFixed(4)),
      mrr: Number((b.rr / count).toFixed(4)),
      ndcgAt3: Number((b.ndcg / count).toFixed(4)),
      caseCount: evalCases.length,
    };
  });
}
