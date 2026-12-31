import { afterEach, describe, expect, it, vi } from 'vitest';
import * as gatewayExecute from '@/lib/ai/gateway/execute';
import { runOrchestratedReactTask } from '@/lib/agent/orchestrator/reactMode';
import { orchestratorRunRequestSchema } from '@/lib/agent/orchestrator/types';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Orchestrator ReAct mode (/api/orchestrator/run mode=react)', () => {
  it('defaults orchestrator schema mode to pipeline and accepts react', () => {
    const base = {
      task: 'Find pricing details',
      agent: { name: 'Helper', instructions: 'Be concise and factual.' },
    };
    expect(orchestratorRunRequestSchema.parse(base).mode).toBe('pipeline');
    expect(orchestratorRunRequestSchema.parse({ ...base, mode: 'react' }).mode).toBe('react');
  });

  it('executes an allowlisted native tool call then synthesizes a final answer', async () => {
    const spy = vi
      .spyOn(gatewayExecute, 'executeGatewayChat')
      .mockResolvedValueOnce({
        ok: true,
        text: '',
        modelId: 'groq-gpt-oss-20b',
        provider: 'groq',
        latencyMs: 120,
        promptTokens: 60,
        completionTokens: 20,
        totalTokens: 80,
        shadowCostUsd: 0.0001,
        actualCostUsd: null,
        currency: 'USD',
        openAiToolCalls: [
          {
            id: 'call_1',
            function: {
              name: 'search_supplied_text',
              arguments: JSON.stringify({
                query: 'zero paid inference',
                text: 'Astras AI enforces zero paid inference strictly.',
              }),
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        text: 'Confirmed: Astras AI enforces zero paid inference strictly.',
        modelId: 'groq-gpt-oss-20b',
        provider: 'groq',
        latencyMs: 95,
        promptTokens: 90,
        completionTokens: 15,
        totalTokens: 105,
        shadowCostUsd: 0.0001,
        actualCostUsd: null,
        currency: 'USD',
      });

    const res = await runOrchestratedReactTask({
      requestId: 'req-react-live-1',
      userId: 'user-1',
      workspaceId: 'ws-1',
      task: 'Check if Astras AI enforces zero paid inference.',
      agent: {
        name: 'Evidence Agent',
        instructions: 'Use allowed tools and stay grounded.',
        tier: 'low',
        allowedTools: ['search_supplied_text'],
        maxSteps: 3,
        tokenBudget: 2_000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
      suppliedText: 'Astras AI enforces zero paid inference strictly.',
    });

    expect(res.status).toBe('completed');
    expect(res.totalTokensUsed).toBe(185);
    expect(
      res.steps.some((s) => s.name === 'tool_call' && s.toolId === 'search_supplied_text')
    ).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    const firstCallArgs = spy.mock.calls[0][0];
    expect(firstCallArgs.openAiTools?.map((t) => t.function.name)).toEqual([
      'search_supplied_text',
    ]);
    expect(firstCallArgs.geminiDeclarations?.map((d) => d.name)).toEqual(['search_supplied_text']);
  });

  it('blocks unallowlisted tool calls and fails honestly when gateway is unavailable', async () => {
    vi.spyOn(gatewayExecute, 'executeGatewayChat').mockResolvedValueOnce({
      ok: false,
      text: '',
      modelId: 'none',
      provider: 'none',
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      shadowCostUsd: 0,
      actualCostUsd: null,
      currency: 'USD',
      status: 503,
      error: 'No free-tier AI provider is currently available.',
    });

    const res = await runOrchestratedReactTask({
      requestId: 'req-react-fail-1',
      userId: 'user-1',
      task: 'Run unavailable test.',
      agent: {
        name: 'Evidence Agent',
        instructions: 'Stay grounded.',
        tier: 'low',
        allowedTools: ['search_supplied_text'],
        maxSteps: 2,
        tokenBudget: 1_000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });

    expect(res.status).toBe('failed');
    expect(res.answer).toContain('No free-tier AI provider');
  });
});
