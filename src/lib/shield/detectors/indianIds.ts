import type { Detection, NormalizedText, ShieldOptions } from '../types';
import {
  AADHAAR_CONTEXT_RE,
  GSTIN_CONTEXT_RE,
  IFSC_CONTEXT_RE,
  PAN_CONTEXT_RE,
  PASSPORT_CONTEXT_RE,
  VOTER_CONTEXT_RE,
  hasNearbyContext,
} from '../normalization/indianLanguages';
import { mapSpanToOriginal } from '../normalization/unicode';
import { isValidGstinChecksum, isValidVerhoeff } from './checksums';

const GSTIN_RE =
  /(?<![A-Z0-9])((?:0[1-9]|[12]\d|3[0-8]|97|99)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])(?![A-Z0-9])/gi;

const AADHAAR_RE = /(?<!\d)(\d{4}[\s-]\d{4}[\s-]\d{4}|\d{12})(?!\d)/g;

const PAN_RE = /(?<![A-Z0-9])([A-Z]{5}\d{4}[A-Z])(?![A-Z0-9])/gi;

const PAN_ENTITY_LETTERS = new Set(['P', 'C', 'H', 'F', 'A', 'T', 'B', 'L', 'J', 'G']);

const IFSC_RE = /(?<![A-Z0-9])([A-Z]{4}0[A-Z0-9]{6})(?![A-Z0-9])/g;

const PASSPORT_RE = /(?<![A-Z0-9])([A-PR-WY][1-9]\d\s?\d{4}[1-9])(?![A-Z0-9])/g;

const VOTER_ID_RE = /(?<![A-Z0-9])([A-Z]{3}\d{7})(?![A-Z0-9])/g;

export function detectIndianIds(norm: NormalizedText, options: ShieldOptions): Detection[] {
  const { text } = norm;
  const strictLabels = options.strictInvalidLabels ?? options.profile !== 'legacy-compat';
  const out: Detection[] = [];

  // 1. GSTIN (Mod-36 validated, or context-labelled in strict mode)
  for (const m of text.matchAll(GSTIN_RE)) {
    const start = m.index ?? 0;
    const raw = m[1];
    const end = start + raw.length;
    const valid = isValidGstinChecksum(raw);
    const labelled = hasNearbyContext(text, start, end, GSTIN_CONTEXT_RE, 28, true);
    if (valid || (strictLabels && labelled)) {
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'gstin',
        start: span.start,
        end: span.end,
        confidence: valid ? 0.98 : 0.72,
        ruleId: valid ? 'gstin.mod36' : 'gstin.labelled',
        reasons: valid ? ['format_match', 'mod36_valid'] : ['format_match', 'context_label'],
      });
    }
  }

  // 2. Aadhaar (Verhoeff OR multilingual label context)
  for (const m of text.matchAll(AADHAAR_RE)) {
    const start = m.index ?? 0;
    const raw = m[1];
    const end = start + raw.length;
    const verhoeffOk = isValidVerhoeff(raw);
    const labelled = hasNearbyContext(text, start, end, AADHAAR_CONTEXT_RE, 40, true);
    if (verhoeffOk || (strictLabels && labelled) || labelled) {
      const span = mapSpanToOriginal(norm, start, end);
      const reasons: string[] = ['digit_12'];
      if (verhoeffOk) reasons.push('verhoeff_valid');
      if (labelled) reasons.push('context_label');
      if (norm.hadIndicDigits) reasons.push('indic_digits_normalized');
      out.push({
        type: 'aadhaar',
        start: span.start,
        end: span.end,
        confidence: verhoeffOk && labelled ? 0.99 : verhoeffOk ? 0.92 : 0.85,
        ruleId: verhoeffOk ? 'aadhaar.verhoeff' : 'aadhaar.labelled',
        reasons,
      });
    }
  }

  // 3. PAN (uppercase structural check + 4th-char entity code boost or context label)
  for (const m of text.matchAll(PAN_RE)) {
    const start = m.index ?? 0;
    const raw = m[1];
    const end = start + raw.length;
    const upper = raw.toUpperCase();
    const validEntity = PAN_ENTITY_LETTERS.has(upper[3]);
    const isAllUpper = raw === upper;
    const labelled = hasNearbyContext(text, start, end, PAN_CONTEXT_RE, 32, true);
    if ((isAllUpper && validEntity) || labelled) {
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'pan',
        start: span.start,
        end: span.end,
        confidence: labelled ? 0.97 : validEntity ? 0.9 : 0.78,
        ruleId: labelled ? 'pan.labelled' : 'pan.structural',
        reasons: labelled ? ['format_match', 'context_label'] : ['format_match', 'entity_code'],
      });
    }
  }

  // 4. IFSC (only when opted in OR explicitly labelled in strict mode)
  if (options.redactIfsc || options.profile === 'india-strict') {
    for (const m of text.matchAll(IFSC_RE)) {
      const start = m.index ?? 0;
      const raw = m[1];
      const end = start + raw.length;
      const labelled = hasNearbyContext(text, start, end, IFSC_CONTEXT_RE, 24, true);
      if (options.redactIfsc || labelled) {
        const span = mapSpanToOriginal(norm, start, end);
        out.push({
          type: 'ifsc',
          start: span.start,
          end: span.end,
          confidence: labelled ? 0.9 : 0.7,
          ruleId: labelled ? 'ifsc.labelled' : 'ifsc.structural',
          reasons: labelled ? ['format_match', 'context_label'] : ['format_match'],
        });
      }
    }
  }

  // 5. Indian Passport & Voter ID (context-gated to prevent false positives on order/SKU codes)
  for (const m of text.matchAll(PASSPORT_RE)) {
    const start = m.index ?? 0;
    const end = start + m[1].length;
    if (hasNearbyContext(text, start, end, PASSPORT_CONTEXT_RE, 32, true)) {
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'passport',
        start: span.start,
        end: span.end,
        confidence: 0.88,
        ruleId: 'passport.labelled',
        reasons: ['format_match', 'context_label'],
      });
    }
  }

  for (const m of text.matchAll(VOTER_ID_RE)) {
    const start = m.index ?? 0;
    const end = start + m[1].length;
    if (hasNearbyContext(text, start, end, VOTER_CONTEXT_RE, 32, true)) {
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'voter_id',
        start: span.start,
        end: span.end,
        confidence: 0.88,
        ruleId: 'voter_id.labelled',
        reasons: ['format_match', 'context_label'],
      });
    }
  }

  return out;
}
