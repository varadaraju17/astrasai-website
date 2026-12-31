import { describe, expect, it } from 'vitest';
import { GET as getAgentCard } from '@/app/.well-known/agent.json/route';
import { extractA2UiSegments } from '@/lib/ai/a2uiParser';
import {
  buildGeminiFunctionDeclarations,
  buildOpenAiTools,
  executeNormalizedToolCalls,
  parseToolCallsFromResponse,
} from '@/lib/ai/nativeToolCalling';
import {
  buildReactToolDeclarations,
  runBoundedReactLoop,
  toReactStepDecisionFromModelResponse,
} from '@/lib/v4/reactLoop';
import {
  classifyOpenInferenceKind,
  exportOpenInferenceSpans,
} from '@/lib/observability/openInference';
import { clearSpans, startSpan } from '@/lib/observability/tracing';

describe('Track 4 — Native Tool Calling, OpenInference Tracing, A2A Card & A2UI', () => {
  it('exports provider-compatible tool declarations and parses native + fallback tool calls', async () => {
    const oai = buildOpenAiTools();
    const gem = buildGeminiFunctionDeclarations();
    expect(oai.length).toBeGreaterThan(0);
    expect(oai.length).toBe(gem.length);
    expect(oai[0].type).toBe('function');
    expect(oai[0].function.parameters.type).toBe('object');
    expect(gem[0].parameters.type).toBe('object');

    const fromOai = parseToolCallsFromResponse({
      openAiToolCalls: [
        {
          id: 'call_1',
          function: {
            name: oai[0].function.name,
            arguments: JSON.stringify({ url: 'https://astrasai.in' }),
          },
        },
      ],
    });
    expect(fromOai[0].source).toBe('native_openai');

    const fromGem = parseToolCallsFromResponse({
      geminiParts: [{ functionCall: { name: gem[0].name, args: { query: 'test' } } }],
    });
    expect(fromGem[0].source).toBe('native_gemini');

    const fromFallback = parseToolCallsFromResponse({
      text: '```json\n{"tool":"missing_tool","arguments":{}}\n```',
    });
    expect(fromFallback[0].source).toBe('json_fallback');

    // Allowlist strictly blocks unauthorized tools even when proposed by a model
    const results = await executeNormalizedToolCalls(
      fromFallback,
      { requestId: 'req-1' },
      { allowlist: ['other_tool'] }
    );
    expect(results[0].ok).toBe(false);
    expect(results[0].error).toContain('not registered');

    // Verify reactLoop native tool declaration filtering & step conversion
    const decls = buildReactToolDeclarations([oai[0].function.name]);
    expect(decls.openAiTools).toHaveLength(1);
    expect(decls.geminiDeclarations).toHaveLength(1);
    const loopRes = await runBoundedReactLoop({
      goal: 'Answer with native tool adapter',
      allowedTools: [oai[0].function.name],
      maxSteps: 2,
      ctx: { requestId: 'req-loop' },
      decideStep: async ({ step }) =>
        step === 1
          ? toReactStepDecisionFromModelResponse({
              openAiToolCalls: [{ id: 'c1', function: { name: 'unlisted_tool', arguments: '{}' } }],
            })
          : toReactStepDecisionFromModelResponse({ text: 'Done cleanly.' }),
    });
    expect(loopRes.status).toBe('completed');
    expect(loopRes.answer).toBe('Done cleanly.');
    expect(loopRes.trace.some((t) => t.summary.includes('not allowlisted'))).toBe(true);
  });

  it('exports OpenInference spans with semantic kinds and strictly redacted secret/prompt fields', () => {
    clearSpans();
    const s1 = startSpan('shield.redact_egress', {
      attributes: { prompt: 'secret user prompt', model: 'gemini-2.0-flash' },
    });
    s1.end('OK');

    const s2 = startSpan('rag.hybrid_search', {
      parent: s1.traceparent,
      attributes: { totalTokens: 0 },
    });
    s2.end('OK');

    const s3 = startSpan('gateway.llm_call', {
      parent: s2.traceparent,
      attributes: { model: 'llama-3.3-70b', promptTokens: 120, completionTokens: 45 },
    });
    s3.end('OK');

    expect(classifyOpenInferenceKind('shield.redact_egress')).toBe('GUARDRAIL');
    expect(classifyOpenInferenceKind('rag.hybrid_search')).toBe('RETRIEVER');
    expect(classifyOpenInferenceKind('gateway.llm_call')).toBe('LLM');
    expect(classifyOpenInferenceKind('mcp.execute_tool')).toBe('TOOL');
    expect(classifyOpenInferenceKind('brain.route_agent')).toBe('AGENT');

    const exported = exportOpenInferenceSpans(10);
    expect(exported.schema).toBe('openinference/1.0');
    expect(exported.count).toBe(3);
    expect(exported.spans[0].attributes['openinference.span.kind']).toBe('GUARDRAIL');
    expect(exported.spans[0].attributes.prompt).toBe('[REDACTED]');
    expect(exported.spans[2].attributes['llm.model_name']).toBe('llama-3.3-70b');
    expect(exported.spans[2].attributes['llm.token_count.prompt']).toBe(120);
    expect(exported.spans[2].attributes['llm.token_count.completion']).toBe(45);
    expect(exported.spans[2].parentSpanId).toBe(s2.spanId);
  });

  it('serves a valid public A2A agent card derived live from capabilityRegistry with zero secrets', async () => {
    const res = await getAgentCard();
    expect(res.status).toBe(200);
    const card = (await res.json()) as {
      protocolVersion: string;
      name: string;
      capabilities: { mcpEndpoint: string; privacyShield: { allowPaidInference: boolean } };
      skills: Array<{ id: string; name: string }>;
    };
    expect(card.protocolVersion).toBe('0.2');
    expect(card.name).toBe('Astras AI Platform');
    expect(card.capabilities.mcpEndpoint).toContain('/api/mcp');
    expect(card.capabilities.privacyShield.allowPaidInference).toBe(false);
    expect(card.skills.length).toBeGreaterThan(0);
    expect(JSON.stringify(card)).not.toMatch(/API_KEY|SECRET|sk-|AIza/);
  });

  it('parses A2UI table, approval, steps, and artifact blocks safely and ignores malformed JSON', () => {
    const md = [
      'Here is your comparison:',
      '```a2ui-table\n{"title":"Plans","headers":["Plan","Price"],"rows":[["Starter","₹15,000"]]}\n```',
      '```a2ui-approval\n{"title":"Publish Draft","summary":"Requires review","risk":"high"}\n```',
      '```a2ui-steps\n{"title":"Plan","steps":[{"label":"Index","status":"done"},{"label":"Verify","status":"active"}]}\n```',
      '```a2ui-artifact\n{"title":"Brief","format":"markdown","content":"# Hello"}\n```',
      '```a2ui-table\n{ broken json\n```',
    ].join('\n\n');

    const segs = extractA2UiSegments(md);
    const blocks = segs.filter((s) => s.type === 'a2ui').map((s) => s.block);
    expect(blocks.map((b) => b.kind)).toEqual(['table', 'approval', 'steps', 'artifact']);
    // Malformed block safely stays markdown instead of crashing
    expect(segs.some((s) => s.type === 'markdown' && s.content.includes('broken json'))).toBe(true);
  });
});
