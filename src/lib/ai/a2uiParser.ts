export type A2UiBlock =
  | {
      kind: 'table';
      title: string;
      headers: string[];
      rows: string[][];
    }
  | {
      kind: 'approval';
      title: string;
      summary: string;
      risk: 'low' | 'medium' | 'high';
      actionLabel?: string;
    }
  | {
      kind: 'steps';
      title: string;
      steps: Array<{ label: string; status: 'done' | 'active' | 'pending' | 'blocked' }>;
    }
  | {
      kind: 'artifact';
      title: string;
      format: 'markdown' | 'json' | 'csv' | 'text';
      content: string;
    };

export type A2UiSegment =
  { type: 'markdown'; content: string } | { type: 'a2ui'; block: A2UiBlock };

const A2UI_FENCE_RE = /```a2ui-(table|approval|steps|artifact)\s*\n([\s\S]*?)```/gi;

function parseBlock(kind: string, rawJson: string): A2UiBlock | null {
  let data: unknown;
  try {
    data = JSON.parse(rawJson.trim());
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const obj = data as Record<string, unknown>;

  if (kind === 'table') {
    const headers = Array.isArray(obj.headers)
      ? obj.headers.map((h) => String(h).slice(0, 60)).slice(0, 12)
      : [];
    const rows = Array.isArray(obj.rows)
      ? obj.rows
          .filter(Array.isArray)
          .map((r) =>
            (r as unknown[]).map((c) => String(c).slice(0, 200)).slice(0, headers.length || 12)
          )
          .slice(0, 50)
      : [];
    if (headers.length === 0) return null;
    return {
      kind: 'table',
      title: String(obj.title ?? 'Comparison Table').slice(0, 80),
      headers,
      rows,
    };
  }

  if (kind === 'approval') {
    const riskRaw = String(obj.risk ?? 'medium').toLowerCase();
    const risk = riskRaw === 'high' || riskRaw === 'low' ? riskRaw : 'medium';
    if (typeof obj.summary !== 'string' || !obj.summary.trim()) return null;
    return {
      kind: 'approval',
      title: String(obj.title ?? 'Human Approval Required').slice(0, 80),
      summary: obj.summary.slice(0, 320),
      risk,
      ...(typeof obj.actionLabel === 'string' ? { actionLabel: obj.actionLabel.slice(0, 48) } : {}),
    };
  }

  if (kind === 'steps') {
    const steps = Array.isArray(obj.steps)
      ? obj.steps
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s) => {
            const st = String(s.status ?? 'pending');
            const status: 'done' | 'active' | 'pending' | 'blocked' =
              st === 'done' || st === 'active' || st === 'blocked' ? st : 'pending';
            return { label: String(s.label ?? '').slice(0, 120), status };
          })
          .filter((s) => s.label.length > 0)
          .slice(0, 16)
      : [];
    if (steps.length === 0) return null;
    return { kind: 'steps', title: String(obj.title ?? 'Execution Plan').slice(0, 80), steps };
  }

  if (kind === 'artifact') {
    const fmt = String(obj.format ?? 'markdown').toLowerCase();
    const format = fmt === 'json' || fmt === 'csv' || fmt === 'text' ? fmt : 'markdown';
    if (typeof obj.content !== 'string' || !obj.content.trim()) return null;
    return {
      kind: 'artifact',
      title: String(obj.title ?? 'Generated Artifact').slice(0, 80),
      format,
      content: obj.content.slice(0, 20_000),
    };
  }

  return null;
}

/**
 * Safely splits AI markdown into plain markdown segments and validated A2UI structured blocks.
 * Never throws on malformed JSON — gracefully falls back to rendering the original markdown.
 */
export function extractA2UiSegments(markdown: string): A2UiSegment[] {
  if (!markdown || !markdown.includes('```a2ui-')) {
    return [{ type: 'markdown', content: markdown }];
  }

  const segments: A2UiSegment[] = [];
  let lastIndex = 0;
  A2UI_FENCE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = A2UI_FENCE_RE.exec(markdown)) !== null) {
    const before = markdown.slice(lastIndex, match.index);
    if (before.trim()) segments.push({ type: 'markdown', content: before });

    const block = parseBlock(match[1].toLowerCase(), match[2]);
    if (block) {
      segments.push({ type: 'a2ui', block });
    } else {
      segments.push({ type: 'markdown', content: match[0] });
    }
    lastIndex = match.index + match[0].length;
  }

  const after = markdown.slice(lastIndex);
  if (after.trim()) segments.push({ type: 'markdown', content: after });

  return segments.length > 0 ? segments : [{ type: 'markdown', content: markdown }];
}
