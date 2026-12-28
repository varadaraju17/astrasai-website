import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getServerEnv } from '@/lib/env';
import {
  getModelTokenCount,
  isApprovedFreeModel,
  recordProviderTokens,
  reserveModelCall,
  reserveProviderCall,
  resetInMemoryProviderBudgets,
  resolveActualCostUsd,
} from '@/lib/security/providerBudget';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
import { clearWorkflowIdempotencyCache, executeWorkflow } from '@/lib/workflows/engine';
import { WORKFLOW_TEMPLATES } from '@/lib/workflows/templates';
import { GET as obsSnapshotGet } from '@/app/api/observability/snapshot/route';

vi.mock('@/lib/auth/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/session')>();
  return {
    ...actual,
    getOptionalAuthUser: vi.fn(),
  };
});

import { getOptionalAuthUser } from '@/lib/auth/session';

describe('Sprint A regression suite (F-01 through F-08)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.unstubAllEnvs();
    resetInMemoryProviderBudgets();
    clearWorkflowIdempotencyCache();
    vi.mocked(getOptionalAuthUser).mockResolvedValue(null);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // F-01: Legacy reserveProviderCall enforces ALLOW_PAID_INFERENCE + free allowlist when model is passed
  it('F-01: blocks unapproved/paid models in reserveProviderCall when free-only mode is active', async () => {
    vi.stubEnv('ALLOW_PAID_INFERENCE', 'false');
    const blocked = await reserveProviderCall('groq', undefined, 1, { model: 'paid-model-x' });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('paid_blocked');

    expect(isApprovedFreeModel('gemini', 'gemini-embedding-001').allowed).toBe(true);
    expect(isApprovedFreeModel('groq', 'whisper-large-v3-turbo').allowed).toBe(true);
    expect(isApprovedFreeModel('cloudflare', '@cf/black-forest-labs/flux-2-klein-9b').allowed).toBe(
      true
    );
    expect(isApprovedFreeModel('openrouter', 'openai/gpt-4o').allowed).toBe(false);
  });

  // F-02: Workflow idempotency cache is scoped per userId + workspaceId
  it('F-02: isolates workflow idempotency receipts across tenants', async () => {
    const tpl = WORKFLOW_TEMPLATES[1];
    const runA = await executeWorkflow({
      workflow: tpl,
      inputText: 'Tenant A confidential policy draft.',
      requestId: 'wf-a',
      userId: 'user-a',
      workspaceId: 'ws-a',
      idempotencyKey: 'shared-idem-key',
      dryRunNoLlm: true,
    });
    const runB = await executeWorkflow({
      workflow: tpl,
      inputText: 'Tenant B separate inquiry.',
      requestId: 'wf-b',
      userId: 'user-b',
      workspaceId: 'ws-b',
      idempotencyKey: 'shared-idem-key',
      dryRunNoLlm: true,
    });
    expect(runA.status).toBe('completed');
    expect(runB.status).toBe('completed');
    expect(runB.deduplicated).toBeUndefined();
    expect(runB.runId).not.toBe(runA.runId);
    expect(runB.finalOutput).not.toContain('Tenant A');
  });

  // F-03: First-call client approvalDecision bypass is blocked in both orchestrator & workflow engines
  it('F-03: blocks first-call client approvalDecision bypass and resumes from checkpoint without rerunning upstream', async () => {
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', '');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', '');

    const orchBypass = await runOrchestratedTask({
      requestId: 'orch-bypass',
      userId: 'user-1',
      task: 'Delete old records and send email report.',
      approvalDecision: 'approved',
      agent: {
        name: 'Ops Agent',
        instructions: 'Summarize carefully.',
        tier: 'low',
        allowedTools: ['extract_claim_evidence'],
        maxSteps: 3,
        tokenBudget: 2000,
        // F-03: Even client-supplied false MUST still pause on consequential action intents.
        requiresApprovalForActions: false,
        confidentialOnly: false,
      },
    });
    expect(orchBypass.status).toBe('awaiting_approval');

    const tpl = WORKFLOW_TEMPLATES[0];
    const wfBypass = await executeWorkflow({
      workflow: tpl,
      inputText: 'Growth hit 42% in 2026 report.',
      requestId: 'wf-bypass',
      userId: 'user-1',
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(wfBypass.status).toBe('awaiting_approval');

    // Cross-user resume attempt on personal run must fail
    const wrongUser = await executeWorkflow({
      workflow: tpl,
      inputText: '',
      requestId: 'wf-wrong-user',
      userId: 'user-2',
      resumeRunId: wfBypass.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(wrongUser.status).toBe('failed');

    // Tampered workflow graph on resume must fail WITHOUT destroying the checkpoint (SEC-01)
    const wfFresh = await executeWorkflow({
      workflow: tpl,
      inputText: 'Growth hit 42% in 2026 report.',
      requestId: 'wf-fresh',
      userId: 'user-1',
      dryRunNoLlm: true,
    });
    const tampered = {
      ...tpl,
      nodes: tpl.nodes.map((n, i) => (i === 0 ? { ...n, data: { ...n.data, label: 'Evil' } } : n)),
    };
    const tamperRes = await executeWorkflow({
      workflow: tampered,
      inputText: '',
      requestId: 'wf-tamper',
      userId: 'user-1',
      resumeRunId: wfFresh.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(tamperRes.status).toBe('failed');
    expect(tamperRes.finalOutput).toMatch(/changed since approval/i);

    // SEC-02: flipping dryRunNoLlm on resume must be rejected WITHOUT destroying the checkpoint
    const dryRunFlip = await executeWorkflow({
      workflow: tpl,
      inputText: '',
      requestId: 'wf-dryrun-flip',
      userId: 'user-1',
      resumeRunId: wfFresh.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: false,
    });
    expect(dryRunFlip.status).toBe('failed');
    expect(dryRunFlip.conflict).toBe(true);
    expect(dryRunFlip.finalOutput).toMatch(/dryRunNoLlm/i);

    // Valid owner resume on the SAME unconsumed checkpoint still completes cleanly
    const resumed = await executeWorkflow({
      workflow: tpl,
      inputText: '',
      requestId: 'wf-resume',
      userId: 'user-1',
      resumeRunId: wfFresh.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(resumed.status).toBe('completed');
    expect(resumed.runId).toBe(wfFresh.runId);
    expect(resumed.nodeLogs.length).toBe(tpl.nodes.length);

    // SEC-01: Workspace creator cannot self-approve, and self-approval MUST NOT destroy checkpoint
    const wsPaused = await executeWorkflow({
      workflow: tpl,
      inputText: 'Workspace report',
      workspaceId: 'ws-alpha',
      requestId: 'wf-ws-pause',
      userId: 'member-1',
      dryRunNoLlm: true,
    });
    expect(wsPaused.status).toBe('awaiting_approval');
    const selfAttempt = await executeWorkflow({
      workflow: tpl,
      inputText: '',
      workspaceId: 'ws-alpha',
      requestId: 'wf-ws-self',
      userId: 'member-1',
      resumeRunId: wsPaused.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(selfAttempt.status).toBe('failed');
    expect(selfAttempt.finalOutput).toMatch(/self-approve/i);

    // Peer admin can still approve the SAME wsPaused checkpoint afterward
    const peerApproved = await executeWorkflow({
      workflow: tpl,
      inputText: '',
      workspaceId: 'ws-alpha',
      requestId: 'wf-ws-peer',
      userId: 'admin-peer',
      resumeRunId: wsPaused.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(peerApproved.status).toBe('completed');
    expect(peerApproved.runId).toBe(wsPaused.runId);
  });

  // F-04: /api/observability/snapshot requires admin role
  it('F-04: returns 403 for non-admin user and 200 for admin on /api/observability/snapshot', async () => {
    const baseUser = {
      displayName: 'Test User',
      photoURL: '',
      phone: '',
      company: '',
      useCase: '',
      industry: '',
      onboardingCompleted: true,
      disabled: false,
    };
    vi.mocked(getOptionalAuthUser).mockResolvedValueOnce({
      ...baseUser,
      uid: 'u1',
      email: 'member@example.com',
      role: 'user',
      plan: 'free',
      tier: 'free',
    });
    const forbidden = await obsSnapshotGet(
      new Request('https://astrasai.in/api/observability/snapshot')
    );
    expect(forbidden?.status).toBe(403);

    vi.mocked(getOptionalAuthUser).mockResolvedValueOnce({
      ...baseUser,
      uid: 'a1',
      email: 'admin@astrasai.in',
      role: 'admin',
      plan: 'pro',
      tier: 'admin',
    });
    const ok = await obsSnapshotGet(new Request('https://astrasai.in/api/observability/snapshot'));
    expect(ok?.status).toBe(200);
    const body = (await ok?.json()) as { currency: string; actualCostUsd: number | null };
    expect(body.currency).toBe('USD');
    expect(body.actualCostUsd).toBe(0);
  });

  // F-05: actualCostUsd is null (not hardcoded 0) when paid inference is enabled
  it('F-05: returns null actualCostUsd when ALLOW_PAID_INFERENCE=true', () => {
    vi.stubEnv('ALLOW_PAID_INFERENCE', 'false');
    expect(resolveActualCostUsd()).toBe(0);
    vi.stubEnv('ALLOW_PAID_INFERENCE', 'true');
    expect(resolveActualCostUsd()).toBeNull();
  });

  // F-06: Single invalid env var does not wipe valid secrets/keys
  it('F-06: preserves valid env vars when one numeric field is invalid', () => {
    vi.stubEnv('DEMO_GLOBAL_DAILY_LIMIT', 'not-a-number');
    vi.stubEnv('GROQ_API_KEY', 'preserved-groq-key');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.com');

    const env = getServerEnv();
    expect(env.GROQ_API_KEY).toBe('preserved-groq-key');
    expect(env.UPSTASH_REDIS_REST_URL).toBe('https://redis.example.com');
    expect(env.DEMO_GLOBAL_DAILY_LIMIT).toBe(200);
  });

  // F-07: OpenRouter receives provider.data_collection='deny' & agent instructions are PII-redacted
  it('F-07: sends data_collection deny to OpenRouter and redacts PII from agent.instructions', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'fixture-or');
    vi.stubEnv('GROQ_API_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', '');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', '');

    const capturedBodies: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (_url: unknown, init?: RequestInit) => {
      if (typeof init?.body === 'string') capturedBodies.push(init.body);
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Confidential reply.' } }],
          usage: { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    // F-07: openrouter/free is conservatively classified trainsOnData: true, so confidentialOnly blocks it fail-closed.
    const blockedConf = await runOrchestratedTask({
      requestId: 'orch-pii-conf',
      userId: 'u-pii',
      task: 'Draft a short greeting.',
      agent: {
        name: 'Safe Agent',
        instructions: 'Contact support at secret-key sk-1234567890abcdefghij1234 if needed.',
        tier: 'medium',
        allowedTools: [],
        maxSteps: 2,
        tokenBudget: 1500,
        requiresApprovalForActions: false,
        confidentialOnly: true,
      },
    });
    expect(blockedConf.status).toBe('failed');
    expect(capturedBodies).toHaveLength(0);

    // Non-confidential OpenRouter calls still enforce data_collection: 'deny' and redact PII in instructions.
    const res = await runOrchestratedTask({
      requestId: 'orch-pii',
      userId: 'u-pii',
      task: 'Draft a short greeting.',
      agent: {
        name: 'Safe Agent',
        instructions: 'Contact support at secret-key sk-1234567890abcdefghij1234 if needed.',
        tier: 'medium',
        allowedTools: [],
        maxSteps: 2,
        tokenBudget: 1500,
        requiresApprovalForActions: false,
        confidentialOnly: false,
      },
    });
    expect(res.status).toBe('completed');
    expect(capturedBodies.length).toBeGreaterThan(0);
    const parsed = JSON.parse(capturedBodies[0]) as {
      provider?: { data_collection?: string };
      messages?: Array<{ role: string; content: string }>;
    };
    expect(parsed.provider?.data_collection).toBe('deny');
    expect(parsed.messages?.[0]?.content).not.toContain('sk-1234567890abcdefghij1234');
  });

  // F-08: Cloudflare estimates tokens when usage is absent & Groq sibling models stay independent
  it('F-08: estimates Cloudflare tokens and isolates per-model Groq TPD budgets', async () => {
    await recordProviderTokens('groq', 195_000, 'openai/gpt-oss-120b');
    expect(await getModelTokenCount('groq', 'openai/gpt-oss-120b')).toBe(195_000);
    expect(await getModelTokenCount('groq', 'openai/gpt-oss-20b')).toBe(0);

    const exhausted = await reserveModelCall('groq', 'openai/gpt-oss-120b', {
      estimatedTokens: 1_000,
    });
    expect(exhausted.ok).toBe(false);
    expect(exhausted.reason).toBe('token_budget');

    const sibling = await reserveModelCall('groq', 'openai/gpt-oss-20b', {
      estimatedTokens: 500,
    });
    expect(sibling.ok).toBe(true);

    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'acc-123');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', 'tok-123');
    vi.stubEnv('GROQ_API_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ result: { response: 'Hello from Cloudflare Workers AI!' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    const cfRes = await executeGatewayChat({
      prompt: 'Say hi clearly.',
      preferredModelId: 'cloudflare/llama-3.1-8b',
      tier: 'low',
      maxTokens: 128,
    });
    expect(cfRes.ok).toBe(true);
    expect(cfRes.totalTokens).toBeGreaterThan(0);
    expect(await getModelTokenCount('cloudflare', '@cf/meta/llama-3.1-8b-instruct')).toBe(
      cfRes.totalTokens
    );
  });
});
