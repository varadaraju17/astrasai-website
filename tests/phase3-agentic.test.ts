import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleMcpJsonRpc, MCP_PROTOCOL_VERSION } from '@/lib/agent/mcp/server';
import { validateRemoteMcpEndpoint } from '@/lib/agent/mcp/client';
import { compactEvidenceSections } from '@/lib/agent/orchestrator/compaction';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
import { AGENT_TEMPLATES } from '@/lib/agent/orchestrator/templates';
import { agentConfigSchema } from '@/lib/agent/orchestrator/types';
import { resetInMemoryProviderBudgets } from '@/lib/security/providerBudget';

function asRpcBody(body: unknown): { result?: unknown; error?: unknown } {
  return (body ?? {}) as { result?: unknown; error?: unknown };
}

describe('Phase 3 Stateless MCP Server (2026-07-28)', () => {
  it('supports initialize, tools/list, resources/read, prompts/get without session state', async () => {
    const init = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 1, method: 'initialize' },
      { requestId: 'mcp-1' }
    );
    expect(init.status).toBe(200);
    expect(asRpcBody(init.body).result).toMatchObject({
      protocolVersion: MCP_PROTOCOL_VERSION,
      stateless: true,
    });

    const list = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { requestId: 'mcp-2' }
    );
    const tools = (asRpcBody(list.body).result as { tools: Array<{ name: string }> }).tools;
    expect(tools.some((t) => t.name === 'audit_seo_html')).toBe(true);
    expect(tools.some((t) => t.name === 'extract_claim_evidence')).toBe(true);

    const resRead = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'resources/read',
        params: { uri: 'astras://policy/zero-cost' },
      },
      { requestId: 'mcp-3' }
    );
    expect(asRpcBody(resRead.body).result).toBeDefined();

    const promptGet = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 4, method: 'prompts/get', params: { name: 'site_audit_brief' } },
      { requestId: 'mcp-4' }
    );
    expect(asRpcBody(promptGet.body).result).toBeDefined();
  });

  it('executes allowed zero-cost tool calls and rejects invalid schemas or unknown tools', async () => {
    const ok = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 't1',
        method: 'tools/call',
        params: {
          name: 'audit_seo_html',
          arguments: {
            url: 'https://astrasai.in',
            html: '<html><head><title>Astras AI</title></head><body><h1>Test</h1></body></html>',
          },
        },
      },
      { requestId: 'mcp-5' }
    );
    expect((asRpcBody(ok.body).result as { isError: boolean }).isError).toBe(false);

    const denied = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 't2',
        method: 'tools/call',
        params: { name: 'nonexistent_paid_tool', arguments: {} },
      },
      { requestId: 'mcp-6' }
    );
    expect((asRpcBody(denied.body).result as { isError: boolean }).isError).toBe(true);

    const badSchema = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 't3',
        method: 'tools/call',
        params: { name: 'audit_seo_html', arguments: { url: 'invalid', html: '' } },
      },
      { requestId: 'mcp-7' }
    );
    expect((asRpcBody(badSchema.body).result as { isError: boolean }).isError).toBe(true);
  });
});

describe('Phase 3 Allowlisted MCP Client Security', () => {
  it('blocks non-HTTPS and non-allowlisted external MCP servers', async () => {
    const httpBlocked = await validateRemoteMcpEndpoint('http://example.com/mcp', [
      'http://example.com',
    ]);
    expect(httpBlocked.ok).toBe(false);

    const unlisted = await validateRemoteMcpEndpoint('https://evil.example/mcp', [
      'https://trusted.example',
    ]);
    expect(unlisted.ok).toBe(false);
  });
});

describe('Phase 3 Agent Templates & Context Compaction', () => {
  it('validates all 10 enterprise agent templates cleanly', () => {
    expect(AGENT_TEMPLATES.length).toBe(10);
    for (const tpl of AGENT_TEMPLATES) {
      const parsed = agentConfigSchema.safeParse({
        name: tpl.name,
        instructions: tpl.instructions,
        tier: tpl.defaultTier,
        allowedTools: tpl.allowedTools,
        maxSteps: tpl.maxSteps,
        tokenBudget: tpl.tokenBudget,
        requiresApprovalForActions: tpl.requiresApprovalForActions,
        confidentialOnly: tpl.confidentialOnly,
      });
      expect(parsed.success).toBe(true);
    }
  });

  it('compacts oversized intermediate evidence deterministically', () => {
    const huge = 'word '.repeat(2000);
    const out = compactEvidenceSections(
      [
        { label: 'Source #1', content: huge },
        { label: 'Source #2', content: huge },
      ],
      { maxSectionChars: 500, maxTotalChars: 800 }
    );
    expect(out.truncated).toBe(true);
    expect(out.compacted.length).toBeLessThanOrEqual(860);
    expect(out.estimatedTokens).toBeGreaterThan(0);

    // Fair-share head+tail keeps start, tail, and later sections represented
    const facts = compactEvidenceSections(
      [
        {
          label: 'Policy A',
          content: 'FACT_START: INR 15,000. ' + 'filler '.repeat(350) + ' FACT_TAIL_A: 7 days.',
        },
        { label: 'Policy B', content: 'filler '.repeat(350) },
        { label: 'Policy C', content: 'FACT_END_SECTION: ALLOW_PAID_INFERENCE=false.' },
      ],
      { maxSectionChars: 600, maxTotalChars: 1200 }
    );
    expect(facts.compacted).toContain('FACT_START');
    expect(facts.compacted).toContain('FACT_TAIL_A');
    expect(facts.compacted).toContain('FACT_END_SECTION');
  });
});

describe('Phase 3 Bounded Orchestrator-Worker Engine', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.unstubAllEnvs();
    resetInMemoryProviderBudgets();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('pauses at HITL approval gate for external actions and cancels cleanly on reject', async () => {
    const paused = await runOrchestratedTask({
      requestId: 'orch-1',
      task: 'Send email summary of the report to the client.',
      suppliedText: 'Pilot notes say triage fell by 35% in 2026.',
      agent: {
        name: 'Business Research Agent',
        instructions: 'Summarize evidence concisely.',
        tier: 'low',
        allowedTools: ['extract_claim_evidence'],
        maxSteps: 3,
        tokenBudget: 2000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(paused.status).toBe('awaiting_approval');
    expect(paused.actualCostUsd).toBeNull();
    expect(paused.steps.some((s) => s.role === 'deterministic_worker')).toBe(true);
    expect(paused.steps.some((s) => s.role === 'hitl_gate')).toBe(true);

    const rejected = await runOrchestratedTask({
      requestId: 'orch-2',
      task: 'Send email summary of the report to the client.',
      resumeRunId: paused.runId,
      approvalDecision: 'rejected',
      agent: {
        name: 'Business Research Agent',
        instructions: 'Summarize evidence concisely.',
        tier: 'low',
        allowedTools: ['extract_claim_evidence'],
        maxSteps: 3,
        tokenBudget: 6000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(rejected.status).toBe('rejected');
    expect(rejected.checkpoint.tokenBudget).toBe(paused.checkpoint.tokenBudget);
  });

  it('executes 0-token tools -> synthesis -> 0-token verifier with checkpoint snapshot', async () => {
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', '');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', '');

    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Pilot notes show 35% faster triage [Source #1].' } }],
          usage: { prompt_tokens: 120, completion_tokens: 20, total_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const done = await runOrchestratedTask({
      requestId: 'orch-3',
      task: 'Summarize pilot efficiency metrics.',
      suppliedText: 'According to our 2026 pilot report, triage speed improved by 35%.',
      agent: {
        name: 'Research Agent',
        instructions: 'Be concise and cite [Source #1].',
        tier: 'low',
        allowedTools: ['extract_claim_evidence'],
        maxSteps: 3,
        tokenBudget: 2000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(done.status).toBe('completed');
    expect(done.actualCostUsd).toBeNull();
    expect(done.totalTokensUsed).toBe(140);
    expect(done.verification).toBeDefined();
    expect(done.checkpoint.status).toBe('completed');
    expect(done.steps.some((s) => s.role === 'verifier')).toBe(true);
  });
});
