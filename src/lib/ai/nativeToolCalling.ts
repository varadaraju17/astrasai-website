import { z } from 'zod';
import { executeRegisteredTool, listRegisteredTools } from '@/lib/agent/tools/registry';
import type {
  AstrasToolDefinition,
  ToolExecutionContext,
  ToolExecutionResult,
} from '@/lib/agent/tools/types';

export interface JsonSchemaProperty {
  type: string;
  description?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
}

export interface ToolJsonSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface OpenAiToolSpec {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: ToolJsonSchema;
  };
}

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: ToolJsonSchema;
}

export interface NormalizedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  source: 'native_openai' | 'native_gemini' | 'json_fallback';
}

function unwrapZodType(schema: z.ZodTypeAny): {
  inner: z.ZodTypeAny;
  optional: boolean;
  description?: string;
} {
  let current: z.ZodTypeAny = schema;
  let optional = false;
  let description = current.description;
  for (let i = 0; i < 6; i += 1) {
    const def = current._def as unknown as {
      typeName?: string;
      innerType?: z.ZodTypeAny;
      schema?: z.ZodTypeAny;
      description?: string;
    };
    if (!description && def.description) description = def.description;
    if (def.typeName === 'ZodOptional' || def.typeName === 'ZodDefault') {
      optional = true;
      if (def.innerType) {
        current = def.innerType;
        continue;
      }
    }
    if (def.typeName === 'ZodEffects' && def.schema) {
      current = def.schema;
      continue;
    }
    break;
  }
  return { inner: current, optional, description };
}

/**
 * Converts a Zod object schema into a safe provider-compatible JSON Schema subset.
 */
export function zodObjectToToolSchema(schema: z.ZodTypeAny): ToolJsonSchema {
  const { inner } = unwrapZodType(schema);
  const def = inner._def as unknown as {
    typeName?: string;
    shape?: (() => Record<string, z.ZodTypeAny>) | Record<string, z.ZodTypeAny>;
  };
  if (def.typeName !== 'ZodObject' || !def.shape) {
    return { type: 'object', properties: {} };
  }
  const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
  const properties: Record<string, JsonSchemaProperty> = {};
  const required: string[] = [];

  for (const [key, fieldSchema] of Object.entries(shape)) {
    const info = unwrapZodType(fieldSchema);
    const fdef = info.inner._def as unknown as {
      typeName?: string;
      values?: readonly string[];
    };
    const prop: JsonSchemaProperty = { type: 'string' };
    if (fdef.typeName === 'ZodNumber') prop.type = 'number';
    else if (fdef.typeName === 'ZodBoolean') prop.type = 'boolean';
    else if (fdef.typeName === 'ZodArray') prop.type = 'array';
    else if (fdef.typeName === 'ZodObject') prop.type = 'object';
    else if (fdef.typeName === 'ZodEnum' && Array.isArray(fdef.values)) {
      prop.type = 'string';
      prop.enum = [...fdef.values];
    }
    if (info.description) prop.description = info.description.slice(0, 160);
    properties[key] = prop;
    if (!info.optional) required.push(key);
  }

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

export function buildOpenAiTools(
  tools: readonly AstrasToolDefinition[] = listRegisteredTools({ zeroCostOnly: true })
): OpenAiToolSpec[] {
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: t.id,
      description: t.description.slice(0, 300),
      parameters: zodObjectToToolSchema(t.inputSchema),
    },
  }));
}

export function buildGeminiFunctionDeclarations(
  tools: readonly AstrasToolDefinition[] = listRegisteredTools({ zeroCostOnly: true })
): GeminiFunctionDeclaration[] {
  return tools.map((t) => ({
    name: t.id,
    description: t.description.slice(0, 300),
    parameters: zodObjectToToolSchema(t.inputSchema),
  }));
}

function safeParseArgs(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Extracts normalized tool calls from OpenAI/Groq/OpenRouter, Gemini, or fenced JSON fallback.
 */
export function parseToolCallsFromResponse(payload: {
  openAiToolCalls?: Array<{ id?: string; function?: { name?: string; arguments?: unknown } }>;
  geminiParts?: Array<{ functionCall?: { name?: string; args?: unknown } }>;
  text?: string;
}): NormalizedToolCall[] {
  const calls: NormalizedToolCall[] = [];

  if (Array.isArray(payload.openAiToolCalls)) {
    for (let i = 0; i < payload.openAiToolCalls.length; i += 1) {
      const tc = payload.openAiToolCalls[i];
      const name = tc?.function?.name?.trim();
      const args = safeParseArgs(tc?.function?.arguments ?? {});
      if (!name || !args) continue;
      calls.push({
        id: tc.id || `oai_${i + 1}`,
        name,
        arguments: args,
        source: 'native_openai',
      });
    }
    if (calls.length > 0) return calls;
  }

  if (Array.isArray(payload.geminiParts)) {
    for (let i = 0; i < payload.geminiParts.length; i += 1) {
      const fc = payload.geminiParts[i]?.functionCall;
      const name = fc?.name?.trim();
      const args = safeParseArgs(fc?.args ?? {});
      if (!name || !args) continue;
      calls.push({
        id: `gem_${i + 1}`,
        name,
        arguments: args,
        source: 'native_gemini',
      });
    }
    if (calls.length > 0) return calls;
  }

  if (payload.text) {
    const fenced = /```json\s*([\s\S]*?)```/i.exec(payload.text);
    const candidate = fenced ? fenced[1] : payload.text.trim();
    if (candidate.startsWith('{')) {
      const parsed = safeParseArgs(candidate);
      if (parsed && typeof parsed.tool === 'string' && parsed.tool.trim()) {
        const args = safeParseArgs(parsed.arguments ?? parsed.input ?? {}) ?? {};
        calls.push({
          id: 'fallback_1',
          name: parsed.tool.trim(),
          arguments: args,
          source: 'json_fallback',
        });
      }
    }
  }

  return calls;
}

/**
 * Dispatches normalized model tool calls strictly through `executeRegisteredTool`
 * so allowlists, auth checks, HITL approvals, and Zod validation always apply.
 */
export async function executeNormalizedToolCalls(
  calls: readonly NormalizedToolCall[],
  ctx: ToolExecutionContext,
  options?: { allowlist?: readonly string[]; approved?: boolean; maxCalls?: number }
): Promise<ToolExecutionResult[]> {
  const maxCalls = Math.min(Math.max(options?.maxCalls ?? 4, 1), 8);
  const results: ToolExecutionResult[] = [];
  for (const call of calls.slice(0, maxCalls)) {
    results.push(
      await executeRegisteredTool(call.name, call.arguments, ctx, {
        allowlist: options?.allowlist,
        approved: options?.approved,
      })
    );
  }
  return results;
}
