import { describe, expect, it } from 'vitest';
import { setSemanticCache, getSemanticCache, resetSemanticCache } from '@/lib/ai/semanticCache';
import {
  buildFewShotPrompt,
  categorizeOutputFailures,
  compareOutputsPairwise,
  evaluateAgentTrajectory,
  scoreAnswerWithRubric,
} from '@/lib/v4/qualityEngine';
import { executeParallelWorkflowWaves } from '@/lib/v4/workflowRunner';

describe('V4.1 Sprint 7 & 8 — Quality Engine, Concurrency & Release Hardening', () => {
  it('#28/#85/#87/#84: formats bounded few-shot prompts, scores rubrics, and compares pairwise', () => {
    const prompt = buildFewShotPrompt(
      'Extract totals neutrally.',
      [
        { input: 'Invoice 1: INR 500', output: '500 INR' },
        { input: 'Invoice 2: INR 900', output: '900 INR' },
      ],
      'Invoice 3: INR 1200',
      1
    );
    expect(prompt).toContain('Example 1:');
    expect(prompt).not.toContain('Example 2:');

    const rubric = scoreAnswerWithRubric({
      query: 'What is the refund window?',
      answer: 'The refund window is 7 business days before milestone approval [Source #1].',
      expectedTerms: ['7 business days', 'milestone'],
      citationsValid: true,
    });
    expect(rubric.totalScore).toBeGreaterThanOrEqual(85);

    const cmp = compareOutputsPairwise(
      'What is the refund window?',
      {
        answer: 'The refund window is 7 business days before milestone approval [Source #1].',
        expectedTerms: ['7 business days', 'milestone'],
        citationsValid: true,
      },
      {
        answer: 'Maybe contact support.',
        expectedTerms: ['7 business days', 'milestone'],
        citationsValid: false,
      }
    );
    expect(cmp.winner).toBe('A');
  });

  it('#82/#90/#91: categorizes failures and evaluates agent tool trajectories', () => {
    const summary = categorizeOutputFailures([
      { id: 'c1', category: 'missing_citation' },
      { id: 'c2', category: 'missing_citation' },
      { id: 'c3', category: 'hallucinated_claim' },
    ]);
    expect(summary.missing_citation).toBe(2);
    expect(summary.hallucinated_claim).toBe(1);

    const traj = evaluateAgentTrajectory({
      expectedTools: ['audit_seo_html', 'extract_claim_evidence'],
      actualTools: ['audit_seo_html', 'extract_claim_evidence'],
      requireOrder: true,
    });
    expect(traj.passed).toBe(true);
    expect(traj.toolCallPrecision).toBe(1);
    expect(traj.toolCallRecall).toBe(1);
  });

  it('requires the correct count and order of tool calls in a trajectory', () => {
    const expectedTools = ['lookup', 'export', 'lookup'];
    expect(
      evaluateAgentTrajectory({ expectedTools, actualTools: ['lookup', 'export'] })
    ).toMatchObject({ passed: false, toolCallRecall: 0.6667 });
    expect(
      evaluateAgentTrajectory({
        expectedTools: ['lookup', 'export'],
        actualTools: expectedTools,
        requireOrder: true,
      })
    ).toMatchObject({ passed: false, toolCallPrecision: 0.6667, orderMatched: false });
    expect(
      evaluateAgentTrajectory({
        expectedTools,
        actualTools: ['export', 'lookup', 'lookup'],
        requireOrder: true,
      })
    ).toMatchObject({ passed: false, toolCallPrecision: 1, orderMatched: false });
  });

  it('Sprint 8 bounded concurrency: 20 parallel workflow waves & isolated cache writes succeed with 0 cross-tenant bleed', async () => {
    resetSemanticCache();

    const waveRuns = Array.from({ length: 20 }, (_, i) =>
      executeParallelWorkflowWaves({
        nodes: [
          { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
          { id: 'end', type: 'output', position: { x: 100, y: 0 }, data: { label: 'End' } },
        ],
        edges: [{ id: 'e1', source: 'start', target: 'end' }],
        executeNode: async (ctx) => ({ ok: true, id: `${ctx.node.id}-${i}` }),
      })
    );
    const results = await Promise.all(waveRuns);
    expect(results.every((r) => r.status === 'completed')).toBe(true);

    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        setSemanticCache(
          { workspaceId: `ws-${i}`, aclTag: 'public', modelId: 'groq/gpt-oss-20b', query: 'ping' },
          `pong-${i}`
        )
      )
    );
    const checkWs3 = await getSemanticCache({
      workspaceId: 'ws-3',
      aclTag: 'public',
      modelId: 'groq/gpt-oss-20b',
      query: 'ping',
    });
    expect(checkWs3?.value).toBe('pong-3');
  });
});
