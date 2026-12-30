import type { Detection, NormalizedText, ShieldOptions } from '../types';
import {
  BANK_ACCOUNT_CONTEXT_RE,
  UPI_CONTEXT_RE,
  hasNearbyContext,
} from '../normalization/indianLanguages';
import { mapSpanToOriginal } from '../normalization/unicode';
import { isValidLuhn } from './checksums';

/**
 * Maintained NPCI-approved PSP handles (no TLD dot — distinguishes UPI from email).
 */
export const KNOWN_UPI_HANDLES = new Set([
  'upi',
  'okhdfcbank',
  'okicici',
  'oksbi',
  'okaxis',
  'okpaytm',
  'ybl',
  'ibl',
  'axl',
  'ptaxis',
  'ptyes',
  'ptsbi',
  'pthdfc',
  'paytm',
  'apl',
  'yapl',
  'rapl',
  'waicici',
  'waaxis',
  'wahdfcbank',
  'wasbi',
  'axisb',
  'axisbank',
  'yescred',
  'yescurie',
  'yesbank',
  'tapicici',
  'icici',
  'hdfcbank',
  'sbi',
  'airtel',
  'airtelpaymentsbank',
  'barodampay',
  'bob',
  'kotak',
  'fbl',
  'federal',
  'indus',
  'idfcfirst',
  'idfcbank',
  'pnb',
  'cnrb',
  'unionbank',
  'hsbc',
  'sc',
  'citi',
  'dbs',
  'rbl',
  'jio',
  'postbank',
  'freecharge',
  'mobikwik',
  'slice',
  'jupiteraxis',
  'fi',
  'fam',
  'fampay',
  'naviaxis',
  'superyes',
  'pingpay',
  'imobile',
  'payzapp',
]);

// Matches user@handle where handle has NO dot (so standard emails like foo@bar.com are excluded)
const UPI_CANDIDATE_RE =
  /(?<![A-Za-z0-9._%+-])([A-Za-z0-9][A-Za-z0-9._-]{1,63})@([A-Za-z][A-Za-z0-9]{1,31})(?![A-Za-z0-9.])/g;

const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;

const BANK_ACCOUNT_RE = /(?<!\d)(\d{9,18})(?!\d)/g;

export function detectFinancial(norm: NormalizedText, options: ShieldOptions): Detection[] {
  const { text } = norm;
  const out: Detection[] = [];

  // 1. UPI / VPA (known PSP handle OR explicit UPI context cue with non-TLD handle)
  if (options.profile !== 'legacy-compat') {
    for (const m of text.matchAll(UPI_CANDIDATE_RE)) {
      const start = m.index ?? 0;
      const full = m[0];
      const handle = m[2].toLowerCase();
      const end = start + full.length;
      const isKnownHandle = KNOWN_UPI_HANDLES.has(handle);
      const labelled = hasNearbyContext(text, start, end, UPI_CONTEXT_RE, 36, true);
      if (isKnownHandle || labelled) {
        const span = mapSpanToOriginal(norm, start, end);
        out.push({
          type: 'upi',
          start: span.start,
          end: span.end,
          confidence: isKnownHandle && labelled ? 0.99 : isKnownHandle ? 0.94 : 0.8,
          ruleId: isKnownHandle ? 'upi.known_psp' : 'upi.contextual',
          reasons: isKnownHandle ? ['psp_handle'] : ['context_label'],
        });
      }
    }
  }

  // 2. Credit / Debit cards (Luhn checksum validated)
  for (const m of text.matchAll(CARD_CANDIDATE_RE)) {
    const start = m.index ?? 0;
    const raw = m[0];
    if (!isValidLuhn(raw)) continue;
    const end = start + raw.length;
    const span = mapSpanToOriginal(norm, start, end);
    out.push({
      type: 'card_number',
      start: span.start,
      end: span.end,
      confidence: 0.96,
      ruleId: 'card.luhn',
      reasons: ['luhn_valid'],
    });
  }

  // 3. Bank account numbers (context-gated to prevent false positives on order/timestamp numbers)
  if (options.profile !== 'legacy-compat') {
    for (const m of text.matchAll(BANK_ACCOUNT_RE)) {
      const start = m.index ?? 0;
      const raw = m[1];
      const end = start + raw.length;
      if (hasNearbyContext(text, start, end, BANK_ACCOUNT_CONTEXT_RE, 40, true)) {
        const span = mapSpanToOriginal(norm, start, end);
        out.push({
          type: 'bank_account',
          start: span.start,
          end: span.end,
          confidence: 0.86,
          ruleId: 'bank_account.labelled',
          reasons: ['digit_9_18', 'context_label'],
        });
      }
    }
  }

  return out;
}
