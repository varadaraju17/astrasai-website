import { countCategories, detectEntities } from '../engine';
import type { ShieldOptions } from '../types';
import { applyRedaction } from './redact';

export const DEFAULT_STREAM_HOLDBACK_CHARS = 64;
const MAX_SECRET_HOLDBACK_CHARS = 2048;
const UNCLOSED_SECRET_PREFIX_RE =
  /(?:-----BEGIN [A-Z0-9 ]*(?:PRIVATE KEY)?|\beyJ[A-Za-z0-9_.-]*|\bsk-[A-Za-z0-9_-]*|\bAIza[0-9A-Za-z_-]*|\bgsk_[A-Za-z0-9]*|\bAKIA[0-9A-Z]*|\bghp_[A-Za-z0-9]*|\bcfat_[A-Za-z0-9_-]*|\bxoxb[-_][A-Za-z0-9_-]*|\brk_live_[A-Za-z0-9]*)$/;

function hasUnclosedSecretPrefix(buffer: string): boolean {
  if (buffer.includes('-----BEGIN ') && !buffer.includes('-----END ')) {
    return true;
  }
  return UNCLOSED_SECRET_PREFIX_RE.test(buffer);
}

export interface StreamingShieldGuard {
  /** Feed the next SSE delta and receive ONLY validated safe prefix text. */
  push(delta: string): string;
  /** Flush remaining buffer on stream end or cancellation after full redaction. */
  flush(): string;
  /** Aggregate redacted category counts emitted so far (no raw PII values). */
  getCounts(): Record<string, number>;
}

/**
 * Stateful bounded tail-holdback guard for streaming LLM outputs.
 * Buffers the last `holdbackChars` characters (dynamically expanded up to 2048 chars
 * when an unclosed secret/JWT/PEM prefix is in flight) across chunk boundaries so
 * identifiers split across SSE frames are never emitted raw before detection runs.
 */
export function createStreamingShieldGuard(
  options: ShieldOptions & { holdbackChars?: number } = {}
): StreamingShieldGuard {
  const holdbackChars = Math.max(
    24,
    Math.min(256, options.holdbackChars ?? DEFAULT_STREAM_HOLDBACK_CHARS)
  );
  const counts: Record<string, number> = {};
  let pending = '';

  const mergeCounts = (next: Record<string, number>) => {
    for (const [k, v] of Object.entries(next)) {
      counts[k] = (counts[k] ?? 0) + v;
    }
  };

  const redactChunk = (text: string): string => {
    const detections = detectEntities(text, {
      ...options,
      profile: options.profile ?? 'india-strict',
    });
    if (detections.length === 0) return text;
    mergeCounts(countCategories(detections));
    return applyRedaction(text, detections, 'typed');
  };

  return {
    push(delta: string): string {
      if (!delta) return '';
      pending += delta;
      if (pending.length <= holdbackChars) return '';
      if (pending.length <= MAX_SECRET_HOLDBACK_CHARS && hasUnclosedSecretPrefix(pending)) {
        return '';
      }

      // Cut at a whitespace boundary slightly before the holdback tail whenever possible
      // so words/tokens are never split mid-identifier during emission.
      const maxEmit = pending.length - holdbackChars;
      let emitEnd = maxEmit;
      const wsIdx = pending.lastIndexOf(' ', maxEmit);
      const nlIdx = pending.lastIndexOf('\n', maxEmit);
      const boundary = Math.max(wsIdx, nlIdx);
      if (boundary > Math.floor(maxEmit * 0.4)) {
        emitEnd = boundary + 1;
      }

      // Avoid cutting through the start of an active PEM/JWT/API-key token in the tail.
      const pemStart = pending.lastIndexOf('-----BEGIN ');
      if (pemStart !== -1 && pemStart < emitEnd && !pending.includes('-----END ', pemStart)) {
        if (pending.length - pemStart <= MAX_SECRET_HOLDBACK_CHARS) {
          emitEnd = pemStart;
        }
      }

      if (emitEnd <= 0) return '';
      const candidate = pending.slice(0, emitEnd);
      pending = pending.slice(emitEnd);
      return redactChunk(candidate);
    },

    flush(): string {
      if (!pending) return '';
      const remaining = pending;
      pending = '';
      return redactChunk(remaining);
    },

    getCounts(): Record<string, number> {
      return { ...counts };
    },
  };
}
