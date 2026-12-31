import {
  retrieveChunksForQuery,
  type RagChunk,
  type RagRetrievalMode,
  type RankedRagChunk,
} from '@/lib/agent/skills/ragEngine';
import { enrichChunksWithContext, toSearchableChunks } from './contextualRetrieval';
import { computeAdaptiveTopK, detectInsufficientEvidence } from './evalRunner';
import { generateMultiQueries } from './queryExpansion';
import { expandDomainQuery as expandRuleQuery } from './queryRewriter';

export interface AgenticHopTrace {
  hop: number;
  query: string;
  strategy: 'contextual_hybrid' | 'expanded_query' | 'subquery_decomposition';
  retrievedCount: number;
  topScore: number;
  sufficient: boolean;
}

export interface AgenticRagResult {
  chunks: RankedRagChunk[];
  mode: RagRetrievalMode;
  sufficient: boolean;
  abstentionReason?: string;
  hops: AgenticHopTrace[];
  totalHops: number;
  usedContextualRetrieval: boolean;
}

const COMPARE_SPLIT_RE =
  /\b(?:compare|difference\s+between|contrast)\s+(.{2,60}?)\s+(?:and|vs\.?|versus)\s+(.{2,60})/i;

function mergeRankedChunks(
  existing: RankedRagChunk[],
  incoming: RankedRagChunk[],
  topK: number
): RankedRagChunk[] {
  const byId = new Map<number, RankedRagChunk>();
  for (const c of existing) byId.set(c.id, c);
  for (const c of incoming) {
    const prev = byId.get(c.id);
    if (!prev) {
      byId.set(c.id, c);
      continue;
    }
    const mergedTerms = Array.from(new Set([...prev.matchedTerms, ...c.matchedTerms]));
    byId.set(c.id, {
      ...prev,
      score: Math.max(prev.score, c.score),
      matchedTerms: mergedTerms,
    });
  }
  return Array.from(byId.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Bounded deterministic Agentic RAG loop (Concept #58, max 3 hops, 0 LLM tokens).
 * 1) Hop 1: Contextualized hybrid retrieval with adaptive top-k.
 * 2) Hop 2: If evidence is insufficient OR query is a comparison, split comparison sides
 *    or run deterministic domain/synonym expansion and merge results.
 * 3) Hop 3: If still insufficient, probe concise expanded query tokens before honestly abstaining.
 */
export function runAgenticRetrieval(
  chunks: readonly RagChunk[],
  query: string,
  options: {
    topK?: number;
    maxHops?: number;
    minScore?: number;
    useContextual?: boolean;
  } = {}
): AgenticRagResult {
  const trimmed = query.trim();
  if (chunks.length === 0 || !trimmed) {
    return {
      chunks: [],
      mode: 'none',
      sufficient: false,
      abstentionReason: 'No source chunks or query provided.',
      hops: [],
      totalHops: 0,
      usedContextualRetrieval: false,
    };
  }

  const maxHops = Math.min(Math.max(options.maxHops ?? 3, 1), 3);
  const topK = options.topK ?? computeAdaptiveTopK(trimmed, chunks.length);
  const minScore = options.minScore ?? 25;
  const useContextual = options.useContextual !== false;

  const contextual = useContextual ? enrichChunksWithContext(chunks) : null;
  const { searchChunks, displayById } = contextual
    ? toSearchableChunks(contextual)
    : { searchChunks: [...chunks], displayById: null };

  const restoreDisplay = (ranked: RankedRagChunk[]): RankedRagChunk[] =>
    displayById
      ? ranked.map((r) => {
          const orig = displayById.get(r.id);
          return orig
            ? {
                ...r,
                text: orig.text,
                heading: orig.contextPrefix || orig.heading,
              }
            : r;
        })
      : ranked;

  const hops: AgenticHopTrace[] = [];

  // Hop 1: Contextualized hybrid retrieval
  const hop1 = retrieveChunksForQuery(searchChunks, trimmed, topK);
  let merged = hop1.chunks;
  let sufficiency = detectInsufficientEvidence(merged, minScore);
  hops.push({
    hop: 1,
    query: trimmed,
    strategy: 'contextual_hybrid',
    retrievedCount: hop1.chunks.length,
    topScore: hop1.chunks[0]?.score ?? 0,
    sufficient: sufficiency.sufficient,
  });

  // Hop 2: Comparison decomposition (if comparison) or deterministic query expansion
  const compareMatch = COMPARE_SPLIT_RE.exec(trimmed);
  if (maxHops >= 2 && (!sufficiency.sufficient || compareMatch)) {
    if (compareMatch) {
      const sideA = compareMatch[1].replace(/[?.,!]+$/, '').trim();
      const sideB = compareMatch[2].replace(/[?.,!]+$/, '').trim();
      const resA = retrieveChunksForQuery(searchChunks, sideA, Math.max(2, Math.ceil(topK / 2)));
      const resB = retrieveChunksForQuery(searchChunks, sideB, Math.max(2, Math.ceil(topK / 2)));
      merged = mergeRankedChunks(merged, [...resA.chunks, ...resB.chunks], topK);
      sufficiency = detectInsufficientEvidence(merged, minScore);
      hops.push({
        hop: 2,
        query: `${sideA} || ${sideB}`,
        strategy: 'subquery_decomposition',
        retrievedCount: resA.chunks.length + resB.chunks.length,
        topScore: Math.max(resA.chunks[0]?.score ?? 0, resB.chunks[0]?.score ?? 0),
        sufficient: sufficiency.sufficient,
      });
    } else {
      const ruleExpanded = expandRuleQuery(trimmed).expanded;
      const hop2 = retrieveChunksForQuery(searchChunks, ruleExpanded, topK);
      merged = mergeRankedChunks(merged, hop2.chunks, topK);
      sufficiency = detectInsufficientEvidence(merged, minScore);
      hops.push({
        hop: 2,
        query: ruleExpanded,
        strategy: 'expanded_query',
        retrievedCount: hop2.chunks.length,
        topScore: hop2.chunks[0]?.score ?? 0,
        sufficient: sufficiency.sufficient,
      });
    }
  }

  // Hop 3: Broader synonym/multi-query expansion when still insufficient
  if (maxHops >= 3 && !sufficiency.sufficient) {
    const variants = generateMultiQueries(trimmed, 4);
    let combined: RankedRagChunk[] = [];
    for (const variant of variants.slice(1, 3)) {
      const r = retrieveChunksForQuery(searchChunks, variant, topK);
      combined = mergeRankedChunks(combined, r.chunks, topK);
    }
    merged = mergeRankedChunks(merged, combined, topK);
    sufficiency = detectInsufficientEvidence(merged, minScore);
    hops.push({
      hop: 3,
      query: variants.slice(1, 3).join(' | ') || trimmed,
      strategy: 'expanded_query',
      retrievedCount: combined.length,
      topScore: combined[0]?.score ?? 0,
      sufficient: sufficiency.sufficient,
    });
  }

  return {
    chunks: restoreDisplay(merged),
    mode: hop1.mode,
    sufficient: sufficiency.sufficient,
    abstentionReason: sufficiency.sufficient ? undefined : sufficiency.reason,
    hops,
    totalHops: hops.length,
    usedContextualRetrieval: useContextual,
  };
}
