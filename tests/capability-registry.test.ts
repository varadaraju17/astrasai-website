import { describe, expect, it } from 'vitest';
import {
  CAPABILITY_REGISTRY,
  findCapabilitiesForIntent,
  getCapabilityById,
  getCapabilitySummary,
  listCapabilities,
} from '@/lib/ai/capabilityRegistry';

describe('capabilityRegistry (V4.2 unified SSOT)', () => {
  it('unifies studios, agents, workflows, and tools with unique IDs', () => {
    const ids = CAPABILITY_REGISTRY.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);

    const summary = getCapabilitySummary();
    expect(summary.total).toBe(CAPABILITY_REGISTRY.length);
    expect(summary.byKind.studio).toBeGreaterThan(0);
    expect(summary.byKind.agent).toBeGreaterThan(0);
    expect(summary.byKind.workflow).toBeGreaterThan(0);
    expect(summary.byKind.tool).toBeGreaterThan(0);
    expect(summary.zeroCostCount).toBeGreaterThan(0);
    expect(summary.mcpExposedCount).toBeGreaterThan(0);
    expect(summary.approvalGatedCount).toBeGreaterThan(0);
  });

  it('filters by kind, zeroCostOnly, mcpOnly, and search query', () => {
    const mcpTools = listCapabilities({ mcpOnly: true });
    expect(mcpTools.length).toBeGreaterThan(0);
    expect(mcpTools.every((t) => t.kind === 'tool' && t.exposeOverMcp)).toBe(true);

    const zeroCost = listCapabilities({ zeroCostOnly: true });
    expect(zeroCost.every((t) => t.costTier === 'zero')).toBe(true);

    const seoMatches = listCapabilities({ query: 'seo' });
    expect(seoMatches.length).toBeGreaterThan(0);
    expect(getCapabilityById(seoMatches[0].id)).toEqual(seoMatches[0]);
    expect(getCapabilityById('does-not-exist')).toBeNull();
  });

  it('ranks relevant capabilities for natural-language intents', () => {
    const invoiceMatches = findCapabilitiesForIntent('audit my invoice csv spreadsheet');
    expect(invoiceMatches.length).toBeGreaterThan(0);
    expect(
      invoiceMatches.some((c) => c.sourceId.includes('invoice') || c.tags.includes('invoice'))
    ).toBe(true);
    expect(findCapabilitiesForIntent('a')).toEqual([]);
  });
});
