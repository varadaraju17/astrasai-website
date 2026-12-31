import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { readPersistedOrchestratorMode } from '@/lib/agent/orchestrator/engine';
import { runOrchestratedReactTask } from '@/lib/agent/orchestrator/reactMode';
import { hasNegationContradiction, verifyAnswerClaimLevel } from '@/lib/agent/rag/citationVerifier';
import * as toolRegistry from '@/lib/agent/tools/registry';
import * as gatewayExecute from '@/lib/ai/gateway/execute';
import { clearLocalPersistentState } from '@/lib/security/persistentState';

describe('V4.3 P0/P1 Agent Reliability, Budget & Citation Hardening', () => {
  beforeEach(() => {
    clearLocalPersistentState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearLocalPersistentState();
  });

  it('persists ReAct approval checkpoint, blocks self-approval, resumes exact-once on peer approve, and rejects replay', async () => {
    const gatedExecute = vi.fn().mockResolvedValue({
      ok: true,
      toolId: 'gated_publish_tool',
      data: { published: true },
      tokensUsed: 0,
      latencyMs: 5,
    });
    const fakeGatedTool = {
      id: 'gated_publish_tool',
      title: 'Gated Publish Tool',
      description: 'Publishes content after human approval.',
      costTier: 'zero' as const,
      sideEffect: 'external' as const,
      requiresAuth: true,
      requiresApproval: true,
      exposeOverMcp: false,
      inputSchema: z.object({ note: z.string() }),
      execute: gatedExecute,
    };

    const origGet = toolRegistry.getRegisteredTool;
    const origList = toolRegistry.listRegisteredTools;
    const origExec = toolRegistry.executeRegisteredTool;
    vi.spyOn(toolRegistry, 'getRegisteredTool').mockImplementation((id) =>
      id === 'gated_publish_tool' ? fakeGatedTool : origGet(id)
    );
    vi.spyOn(toolRegistry, 'listRegisteredTools').mockImplementation((opts) => [
      ...origList(opts),
      fakeGatedTool,
    ]);
    vi.spyOn(toolRegistry, 'executeRegisteredTool').mockImplementation((id, input, ctx, opts) => {
      if (id === 'gated_publish_tool') {
        if (!opts?.approved) {
          return Promise.resolve({
            ok: false,
            toolId: id,
            error: 'Approval required',
            tokensUsed: 0,
            latencyMs: 0,
          });
        }
        return gatedExecute(input, ctx);
      }
      return origExec(id, input, ctx, opts);
    });

    vi.spyOn(gatewayExecute, 'executeGatewayChat')
      .mockResolvedValueOnce({
        ok: true,
        text: '',
        modelId: 'groq-gpt-oss-20b',
        provider: 'groq',
        latencyMs: 40,
        promptTokens: 50,
        completionTokens: 20,
        totalTokens: 70,
        shadowCostUsd: 0,
        actualCostUsd: null,
        currency: 'USD',
        openAiToolCalls: [
          {
            id: 'call_pub',
            function: {
              name: 'gated_publish_tool',
              arguments: JSON.stringify({ note: 'Launch summary' }),
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        text: 'Published after peer approval.',
        modelId: 'groq-gpt-oss-20b',
        provider: 'groq',
        latencyMs: 35,
        promptTokens: 80,
        completionTokens: 12,
        totalTokens: 92,
        shadowCostUsd: 0,
        actualCostUsd: null,
        currency: 'USD',
      });

    const baseAgent = {
      name: 'Publisher Agent',
      instructions: 'Only publish with approval.',
      tier: 'low' as const,
      allowedTools: ['gated_publish_tool'],
      maxSteps: 3,
      tokenBudget: 2_000,
      requiresApprovalForActions: true,
      confidentialOnly: false,
    };

    const paused = await runOrchestratedReactTask({
      requestId: 'req-react-hitl-1',
      userId: 'creator-1',
      workspaceId: 'ws-team-1',
      task: 'Publish the launch summary.',
      agent: baseAgent,
    });
    expect(paused.status).toBe('awaiting_approval');
    expect(paused.checkpoint.mode).toBe('react');
    expect(paused.checkpoint.pendingToolId).toBe('gated_publish_tool');
    expect(gatedExecute).not.toHaveBeenCalled();

    // Shared mode lookup identifies this checkpoint as ReAct for /api/approvals/[runId]/decision
    expect(await readPersistedOrchestratorMode('peer-admin', 'ws-team-1', paused.runId)).toBe(
      'react'
    );

    // Creator cannot self-approve inside a workspace
    const selfAttempt = await runOrchestratedReactTask({
      requestId: 'req-react-hitl-self',
      userId: 'creator-1',
      workspaceId: 'ws-team-1',
      task: 'Publish the launch summary.',
      agent: baseAgent,
      resumeRunId: paused.runId,
      approvalDecision: 'approved',
    });
    expect(selfAttempt.status).toBe('failed');
    expect(selfAttempt.answer).toMatch(/self-approve/i);
    expect(gatedExecute).not.toHaveBeenCalled();

    // Peer reviewer approves -> tool runs EXACTLY ONCE and synthesizes final answer
    const resumed = await runOrchestratedReactTask({
      requestId: 'req-react-hitl-peer',
      userId: 'peer-admin',
      workspaceId: 'ws-team-1',
      task: 'Publish the launch summary.',
      agent: baseAgent,
      resumeRunId: paused.runId,
      approvalDecision: 'approved',
    });
    expect(resumed.status).toBe('completed');
    expect(resumed.runId).toBe(paused.runId);
    expect(resumed.answer).toContain('Published after peer approval');
    expect(resumed.totalTokensUsed).toBe(162);
    expect(gatedExecute).toHaveBeenCalledTimes(1);

    // Replaying the same approval runId must fail and NEVER re-run the tool
    const replay = await runOrchestratedReactTask({
      requestId: 'req-react-hitl-replay',
      userId: 'peer-admin',
      workspaceId: 'ws-team-1',
      task: 'Publish the launch summary.',
      agent: baseAgent,
      resumeRunId: paused.runId,
      approvalDecision: 'approved',
    });
    expect(replay.status).toBe('failed');
    expect(gatedExecute).toHaveBeenCalledTimes(1);
  });

  it('rejects a persisted ReAct approval checkpoint without running the gated tool', async () => {
    const gatedExecute = vi.fn();
    const fakeGatedTool = {
      id: 'gated_delete_tool',
      title: 'Gated Delete Tool',
      description: 'Deletes a draft record.',
      costTier: 'zero' as const,
      sideEffect: 'write' as const,
      requiresAuth: true,
      requiresApproval: true,
      exposeOverMcp: false,
      inputSchema: z.object({ id: z.string() }),
      execute: gatedExecute,
    };

    const origGet = toolRegistry.getRegisteredTool;
    const origList = toolRegistry.listRegisteredTools;
    vi.spyOn(toolRegistry, 'getRegisteredTool').mockImplementation((id) =>
      id === 'gated_delete_tool' ? fakeGatedTool : origGet(id)
    );
    vi.spyOn(toolRegistry, 'listRegisteredTools').mockImplementation((opts) => [
      ...origList(opts),
      fakeGatedTool,
    ]);
    vi.spyOn(gatewayExecute, 'executeGatewayChat').mockResolvedValueOnce({
      ok: true,
      text: '',
      modelId: 'groq-gpt-oss-20b',
      provider: 'groq',
      latencyMs: 30,
      promptTokens: 40,
      completionTokens: 15,
      totalTokens: 55,
      shadowCostUsd: 0,
      actualCostUsd: null,
      currency: 'USD',
      openAiToolCalls: [
        {
          id: 'call_del',
          function: { name: 'gated_delete_tool', arguments: JSON.stringify({ id: 'draft-1' }) },
        },
      ],
    });

    const baseAgent = {
      name: 'Cleanup Agent',
      instructions: 'Ask before deleting.',
      tier: 'low' as const,
      allowedTools: ['gated_delete_tool'],
      maxSteps: 3,
      tokenBudget: 2_000,
      requiresApprovalForActions: true,
      confidentialOnly: false,
    };

    const paused = await runOrchestratedReactTask({
      requestId: 'req-react-rej-1',
      userId: 'creator-2',
      workspaceId: 'ws-team-2',
      task: 'Delete draft-1.',
      agent: baseAgent,
    });
    expect(paused.status).toBe('awaiting_approval');

    const rejected = await runOrchestratedReactTask({
      requestId: 'req-react-rej-2',
      userId: 'reviewer-2',
      workspaceId: 'ws-team-2',
      task: 'Delete draft-1.',
      agent: baseAgent,
      resumeRunId: paused.runId,
      approvalDecision: 'rejected',
    });
    expect(rejected.status).toBe('rejected');
    expect(gatedExecute).not.toHaveBeenCalled();
  });

  it('maps max_steps_reached and cancelled honestly instead of completed or failed', async () => {
    vi.spyOn(gatewayExecute, 'executeGatewayChat').mockResolvedValue({
      ok: true,
      text: '',
      modelId: 'groq-gpt-oss-20b',
      provider: 'groq',
      latencyMs: 25,
      promptTokens: 20,
      completionTokens: 10,
      totalTokens: 30,
      shadowCostUsd: 0,
      actualCostUsd: null,
      currency: 'USD',
      openAiToolCalls: [
        {
          id: 'call_loop',
          function: {
            name: 'search_supplied_text',
            arguments: JSON.stringify({
              query: 'pricing',
              documentText: 'Starter websites start at INR 25,000.',
            }),
          },
        },
      ],
    });

    const maxStepsRes = await runOrchestratedReactTask({
      requestId: 'req-react-max',
      userId: 'u1',
      task: 'Keep searching forever.',
      agent: {
        name: 'Loop Agent',
        instructions: 'Use tools.',
        tier: 'low',
        allowedTools: ['search_supplied_text'],
        maxSteps: 2,
        tokenBudget: 2_000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
      suppliedText: 'Starter websites start at INR 25,000.',
    });
    expect(maxStepsRes.status).toBe('max_steps_reached');

    const ac = new AbortController();
    ac.abort();
    const cancelledRes = await runOrchestratedReactTask({
      requestId: 'req-react-cancel',
      userId: 'u1',
      task: 'Cancelled run.',
      signal: ac.signal,
      agent: {
        name: 'Cancel Agent',
        instructions: 'Stay grounded.',
        tier: 'low',
        allowedTools: ['search_supplied_text'],
        maxSteps: 2,
        tokenBudget: 2_000,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(cancelledRes.status).toBe('cancelled');
  });

  it('clamps maxTokens dynamically to remaining token budget and stops before overspending', async () => {
    const spy = vi.spyOn(gatewayExecute, 'executeGatewayChat').mockResolvedValueOnce({
      ok: true,
      text: 'Done.',
      modelId: 'groq-gpt-oss-20b',
      provider: 'groq',
      latencyMs: 20,
      promptTokens: 50,
      completionTokens: 10,
      totalTokens: 60,
      shadowCostUsd: 0,
      actualCostUsd: null,
      currency: 'USD',
    });

    // Small budget (256): after prompt + systemPrompt estimate, output cap must be strictly < 768
    const clamped = await runOrchestratedReactTask({
      requestId: 'req-react-clamp',
      userId: 'u1',
      task: 'Short summary.',
      agent: {
        name: 'Budget Agent',
        instructions: 'Be brief.',
        tier: 'low',
        allowedTools: [],
        maxSteps: 2,
        tokenBudget: 256,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(clamped.status).toBe('completed');
    const calledMaxTokens = spy.mock.calls[0][0].maxTokens ?? 9999;
    expect(calledMaxTokens).toBeLessThan(256);
    expect(calledMaxTokens).toBeGreaterThanOrEqual(64);

    // Oversized input leaves < 64 output tokens -> must short-circuit without calling provider
    spy.mockClear();
    const exhausted = await runOrchestratedReactTask({
      requestId: 'req-react-exhaust',
      userId: 'u1',
      task: 'Summarize this huge text. '.repeat(60),
      agent: {
        name: 'Budget Agent',
        instructions: 'Be brief.',
        tier: 'low',
        allowedTools: [],
        maxSteps: 2,
        tokenBudget: 256,
        requiresApprovalForActions: true,
        confidentialOnly: false,
      },
    });
    expect(exhausted.status).toBe('budget_exhausted');
    expect(spy).not.toHaveBeenCalled();
  });

  it('flags negation polarity contradictions against cited source sentences at 0 LLM tokens', () => {
    const source = 'Refunds are not available for custom enterprise plans after delivery.';
    expect(
      hasNegationContradiction('Refunds are available for custom enterprise plans.', source)
    ).toBe(true);
    expect(
      hasNegationContradiction('Refunds are not available for custom enterprise plans.', source)
    ).toBe(false);

    const report = verifyAnswerClaimLevel(
      'Refunds are available for custom enterprise plans after delivery [Source #1].',
      [{ id: 1, text: source }]
    );
    expect(report.unsupportedClaimCount).toBe(1);
    expect(report.claims[0].reasons.join(' ')).toMatch(/contradiction/i);
  });
});
