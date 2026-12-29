/**
 * Lightweight zero-cost GraphRAG entity-graph experiment (flagged off by default).
 * Builds an in-memory entity co-occurrence graph across chunk records and performs
 * 1–2 hop neighbor expansion with full provenance edges (no LLM calls, no DB deps).
 */

export const GRAPH_RAG_FEATURE_FLAG = 'experimental_graph_rag' as const;

export interface GraphChunkInput {
  id: number;
  text: string;
  source?: string;
}

export interface EntityEdge {
  from: string;
  to: string;
  weight: number;
  chunkIds: number[];
}

export interface EntityGraph {
  /** Normalized entity -> chunk IDs mentioning that entity */
  entityToChunks: Map<string, Set<number>>;
  /** Chunk ID -> normalized entities extracted from that chunk */
  chunkToEntities: Map<number, string[]>;
  /** Normalized entity -> weighted neighbor edges */
  adjacency: Map<string, EntityEdge[]>;
  entityCount: number;
  edgeCount: number;
}

export interface GraphSearchHit {
  id: number;
  score: number;
  matchedEntities: string[];
  expandedVia: string[];
}

const STOP_ENTITIES = new Set([
  'the',
  'this',
  'that',
  'these',
  'those',
  'with',
  'from',
  'into',
  'when',
  'where',
  'what',
  'which',
  'will',
  'have',
  'been',
  'your',
  'their',
  'about',
  'after',
  'before',
  'under',
  'over',
  'only',
  'also',
  'more',
  'than',
  'then',
  'such',
  'each',
  'some',
  'most',
  'both',
  'does',
  'must',
]);

const ENTITY_RE =
  /\b(?:[A-Z][A-Za-z0-9]*(?:[\s-]+[A-Z][A-Za-z0-9]*){0,2}|[A-Z]{2,}[A-Z0-9-]*|[a-z]+-[a-z0-9-]+)\b/g;

function normalizeEntity(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function extractEntities(text: string): string[] {
  const seen = new Set<string>();
  const matches = text.match(ENTITY_RE) ?? [];
  for (const raw of matches) {
    const norm = normalizeEntity(raw);
    if (norm.length < 2 || STOP_ENTITIES.has(norm)) continue;
    seen.add(norm);
    // Also index individual component tokens of multi-word entities so
    // "Enterprise Workspace ACL" bridges with "Enterprise Workspace RBAC".
    if (norm.includes(' ')) {
      const parts = norm.split(' ');
      for (const p of parts) {
        if (p.length >= 3 && !STOP_ENTITIES.has(p)) {
          seen.add(p);
        }
      }
      if (parts.length >= 3) {
        for (let i = 0; i < parts.length - 1; i++) {
          const bigram = `${parts[i]} ${parts[i + 1]}`;
          if (!STOP_ENTITIES.has(parts[i]) || !STOP_ENTITIES.has(parts[i + 1])) {
            seen.add(bigram);
          }
        }
      }
    }
    if (seen.size >= 60) break;
  }
  return Array.from(seen);
}

export function buildEntityGraph(chunks: readonly GraphChunkInput[]): EntityGraph {
  const entityToChunks = new Map<string, Set<number>>();
  const chunkToEntities = new Map<number, string[]>();
  const edgeMap = new Map<string, EntityEdge>();

  for (const chunk of chunks) {
    const entities = extractEntities(chunk.text);
    chunkToEntities.set(chunk.id, entities);

    for (const ent of entities) {
      let set = entityToChunks.get(ent);
      if (!set) {
        set = new Set<number>();
        entityToChunks.set(ent, set);
      }
      set.add(chunk.id);
    }

    for (let i = 0; i < entities.length; i++) {
      for (let j = i + 1; j < entities.length; j++) {
        const a = entities[i] < entities[j] ? entities[i] : entities[j];
        const b = entities[i] < entities[j] ? entities[j] : entities[i];
        const key = `${a}::${b}`;
        const existing = edgeMap.get(key);
        if (existing) {
          existing.weight += 1;
          if (!existing.chunkIds.includes(chunk.id)) existing.chunkIds.push(chunk.id);
        } else {
          edgeMap.set(key, { from: a, to: b, weight: 1, chunkIds: [chunk.id] });
        }
      }
    }
  }

  const adjacency = new Map<string, EntityEdge[]>();
  const edges = Array.from(edgeMap.values());
  for (const edge of edges) {
    const listA = adjacency.get(edge.from) ?? [];
    listA.push(edge);
    adjacency.set(edge.from, listA);

    const listB = adjacency.get(edge.to) ?? [];
    listB.push({ from: edge.to, to: edge.from, weight: edge.weight, chunkIds: edge.chunkIds });
    adjacency.set(edge.to, listB);
  }

  return {
    entityToChunks,
    chunkToEntities,
    adjacency,
    entityCount: entityToChunks.size,
    edgeCount: edges.length,
  };
}

/**
 * Performs 1-hop or 2-hop graph-expanded chunk retrieval using entity co-occurrence.
 * Returns ranked chunk IDs with provenance showing direct vs. expanded entity matches.
 */
export function searchWithEntityGraph(
  graph: EntityGraph,
  query: string,
  options?: { maxHops?: 1 | 2; topK?: number }
): GraphSearchHit[] {
  const maxHops = options?.maxHops ?? 1;
  const topK = Math.max(1, Math.min(options?.topK ?? 5, 20));

  const queryLower = query.toLowerCase();
  const seedEntities = new Set<string>(extractEntities(query));
  // Also match known graph entities that appear as exact substrings in lowercased queries
  for (const ent of Array.from(graph.entityToChunks.keys())) {
    if (ent.length >= 3 && queryLower.includes(ent)) {
      seedEntities.add(ent);
    }
  }
  if (seedEntities.size === 0) return [];

  const chunkScores = new Map<number, { score: number; matched: Set<string>; via: Set<string> }>();

  const bump = (chunkId: number, weight: number, ent: string, via?: string) => {
    const entry = chunkScores.get(chunkId) ?? {
      score: 0,
      matched: new Set<string>(),
      via: new Set<string>(),
    };
    entry.score += weight;
    entry.matched.add(ent);
    if (via) entry.via.add(via);
    chunkScores.set(chunkId, entry);
  };

  // Direct seed entity hits (hop 0)
  let frontier = new Map<string, number>();
  for (const ent of Array.from(seedEntities)) {
    frontier.set(ent, 1.0);
    const ids = graph.entityToChunks.get(ent);
    if (!ids) continue;
    for (const id of Array.from(ids)) {
      bump(id, 1.0, ent);
    }
  }

  // Co-occurrence neighbor expansion (hop 1..maxHops)
  const visited = new Set<string>(seedEntities);
  for (let hop = 1; hop <= maxHops; hop++) {
    const decay = hop === 1 ? 0.55 : 0.25;
    const nextFrontier = new Map<string, number>();

    for (const [ent, baseScore] of Array.from(frontier.entries())) {
      const edges = graph.adjacency.get(ent) ?? [];
      for (const edge of edges) {
        if (visited.has(edge.to)) continue;
        const hopScore = baseScore * decay * Math.min(2, 0.7 + edge.weight * 0.3);
        const prev = nextFrontier.get(edge.to) ?? 0;
        if (hopScore > prev) nextFrontier.set(edge.to, hopScore);

        const targetChunks = graph.entityToChunks.get(edge.to);
        if (!targetChunks) continue;
        for (const id of Array.from(targetChunks)) {
          bump(id, hopScore, edge.to, `${ent}->${edge.to}`);
        }
      }
    }

    for (const ent of Array.from(nextFrontier.keys())) {
      visited.add(ent);
    }
    frontier = nextFrontier;
    if (frontier.size === 0) break;
  }

  return Array.from(chunkScores.entries())
    .map(([id, entry]) => ({
      id,
      score: Number(entry.score.toFixed(4)),
      matchedEntities: Array.from(entry.matched),
      expandedVia: Array.from(entry.via),
    }))
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, topK);
}
