import { describe, expect, it } from 'vitest';
import { validateRemoteMcpEndpoint } from '@/lib/agent/mcp/client';
import {
  exportAgentConfigJson,
  parseImportedAgentConfig,
  validateAllowedToolIds,
  type SavedAgentConfigRecord,
} from '@/lib/v4/agentConfigs';
import { classifyBrainIntent } from '@/lib/v4/brain';
import { runBoundedReactLoop } from '@/lib/v4/reactLoop';

describe('V4 Phase 3 — Agentic Intelligence', () => {
  it('routes SEO & invoice intents cleanly and requests clarification when inputs are missing', () => {
    const seoMissingUrl = classifyBrainIntent('Run a full SEO audit for my company website');
    expect(seoMissingUrl.intent).toBe('seo_audit');
    expect(seoMissingUrl.needsClarification).toBe(true);
    expect(seoMissingUrl.clarificationQuestions.length).toBeGreaterThan(0);

    const seoReady = classifyBrainIntent('Run an SEO audit on https://astrasai.in');
    expect(seoReady.intent).toBe('seo_audit');
    expect(seoReady.needsClarification).toBe(false);
    expect(seoReady.recommendedTools).toContain('audit_seo_html');

    const invoiceReady = classifyBrainIntent('Audit this invoice CSV for GST errors', {
      hasCsv: true,
    });
    expect(invoiceReady.intent).toBe('invoice_audit');
    expect(invoiceReady.needsClarification).toBe(false);
    expect(invoiceReady.recommendedTools).toContain('audit_invoice_csv');
  });

  it('validates allowed tool IDs and round-trips portable agent config export/import', () => {
    expect(validateAllowedToolIds(['search_supplied_text', 'audit_seo_html']).ok).toBe(true);
    const badTools = validateAllowedToolIds(['search_supplied_text', 'nonexistent_shell_tool']);
    expect(badTools.ok).toBe(false);
    expect(badTools.unknownTools).toContain('nonexistent_shell_tool');

    const sample: SavedAgentConfigRecord = {
      id: 'agent-1',
      workspaceId: 'ws-1',
      ownerUid: 'user-1',
      name: 'SEO Auditor V4',
      description: 'Audits meta tags and canonicals',
      instructions: 'Inspect URLs using audit_seo_html and report issues neutrally.',
      tier: 'low',
      allowedTools: ['audit_seo_html'],
      maxSteps: 3,
      tokenBudget: 1500,
      requiresApprovalForActions: true,
      confidentialOnly: false,
      version: 2,
      status: 'active',
      createdAt: '2026-12-28T00:00:00Z',
      updatedAt: '2026-12-28T00:00:00Z',
    };
    const json = exportAgentConfigJson(sample);
    const parsed = parseImportedAgentConfig(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.name).toBe('SEO Auditor V4');
      expect(parsed.data.allowedTools).toEqual(['audit_seo_html']);
    }
  });

  it('runs bounded ReAct loop with tool execution, reflection, and handoff caps', async () => {
    const res = await runBoundedReactLoop({
      goal: 'Check evidence and summarize',
      allowedTools: ['extract_claim_evidence'],
      maxSteps: 4,
      tokenBudget: 2000,
      ctx: { requestId: 'req-phase3-1', userId: 'u-1', workspaceId: 'ws-1' },
      decideStep: async ({ step, observations }) => {
        if (step === 1) {
          return {
            thought: 'Delegate initial verification scan.',
            handoffTo: { agentName: 'Verifier', reason: 'Run grounded check' },
            tokensUsed: 50,
          };
        }
        if (step === 2) {
          return {
            thought: 'Execute extract_claim_evidence tool.',
            action: {
              toolId: 'extract_claim_evidence',
              input: {
                claim: 'Astras AI enforces zero paid inference.',
                evidenceText: 'Astras AI enforces zero paid inference in server config.',
              },
            },
            tokensUsed: 80,
          };
        }
        return {
          thought: 'All evidence gathered.',
          reflectionNote: 'Verified grounded claim match.',
          finalAnswer: `Verified: ${observations.length} observations recorded.`,
          tokensUsed: 40,
        };
      },
    });

    expect(res.status).toBe('completed');
    expect(res.handoffsUsed).toBe(1);
    expect(res.stepsUsed).toBe(3);
    expect(res.trace.some((t) => t.phase === 'reflection')).toBe(true);
    expect(res.trace.some((t) => t.phase === 'tool_call')).toBe(true);
  });

  it('blocks unallowlisted MCP origins and HTTP endpoints', async () => {
    const httpRes = await validateRemoteMcpEndpoint('http://example.com/mcp', [
      'http://example.com',
    ]);
    expect(httpRes.ok).toBe(false);

    const unallowed = await validateRemoteMcpEndpoint('https://evil.example/mcp', [
      'https://trusted.example',
    ]);
    expect(unallowed.ok).toBe(false);
  });
});
