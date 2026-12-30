import { detectContact } from './detectors/contact';
import { detectCredentials } from './detectors/credentials';
import { detectFinancial } from './detectors/financial';
import { detectIndianIds } from './detectors/indianIds';
import { normalizeWithOffsets } from './normalization/unicode';
import { ENTITY_PRIORITY, type Detection, type ShieldOptions } from './types';

/**
 * Deterministic overlap resolution:
 * prefers higher entity priority, then higher confidence, then longer span,
 * then earlier start offset.
 */
export function resolveOverlaps(candidates: readonly Detection[]): Detection[] {
  if (candidates.length <= 1) return [...candidates];

  const sorted = [...candidates].sort((a, b) => {
    const pDiff = (ENTITY_PRIORITY[b.type] ?? 0) - (ENTITY_PRIORITY[a.type] ?? 0);
    if (pDiff !== 0) return pDiff;
    const cDiff = b.confidence - a.confidence;
    if (Math.abs(cDiff) > 0.001) return cDiff;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const accepted: Detection[] = [];
  for (const cand of sorted) {
    if (cand.end <= cand.start) continue;
    const intersects = accepted.some((acc) => cand.start < acc.end && cand.end > acc.start);
    if (!intersects) accepted.push(cand);
  }

  return accepted.sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * Runs all local deterministic detectors across Unicode-normalized text
 * and returns non-overlapping Detection spans mapped back to the original UTF-16 string.
 * Consumes zero LLM tokens and performs zero network I/O.
 */
export function detectEntities(input: string, options: ShieldOptions = {}): Detection[] {
  if (!input) return [];
  const profile = options.profile ?? 'india-strict';
  const resolvedOpts: ShieldOptions = {
    ...options,
    profile,
  };
  const norm = normalizeWithOffsets(input);
  const raw: Detection[] = [
    ...detectCredentials(norm, resolvedOpts),
    ...detectIndianIds(norm, resolvedOpts),
    ...detectFinancial(norm, resolvedOpts),
    ...detectContact(norm, resolvedOpts),
  ];
  return resolveOverlaps(raw);
}

export function countCategories(detections: readonly Detection[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const d of detections) {
    counts[d.type] = (counts[d.type] ?? 0) + 1;
  }
  return counts;
}
