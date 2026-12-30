import type { NormalizedText } from '../types';

const INVISIBLE_CODE_POINT_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u034F\u180E\u00AD\uFEFF]/;

const INDIC_ZERO_BASES = [
  0x0966, // Devanagari (Hindi, Marathi) ०-९
  0x0ce6, // Kannada ೦-೯
  0x0c66, // Telugu ౦-౯
  0x0be6, // Tamil ௦-௯
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Odia
  0x0d66, // Malayalam
  0x09e6, // Bengali
];

/**
 * Normalizes Indic digits (Devanagari, Kannada, Telugu, Tamil, etc.),
 * full-width ASCII digits/letters/symbols, and NBSPs while stripping zero-width/bidi
 * invisibles — keeping an exact UTF-16 offset map back to the original input string.
 */
export function normalizeWithOffsets(input: string): NormalizedText {
  const outChars: string[] = [];
  const origStarts: number[] = [];
  const origEnds: number[] = [];
  let hadInvisibleChars = false;
  let hadIndicDigits = false;
  let hadFullWidth = false;

  let i = 0;
  while (i < input.length) {
    const cp = input.codePointAt(i)!;
    const width = cp > 0xffff ? 2 : 1;
    const origStart = i;
    const origEnd = i + width;
    const ch = input.slice(origStart, origEnd);

    // Strip Unicode Tag characters (U+E0000..U+E007F) & invisible formatters
    if ((cp >= 0xe0000 && cp <= 0xe007f) || (width === 1 && INVISIBLE_CODE_POINT_RE.test(ch))) {
      hadInvisibleChars = true;
      i = origEnd;
      continue;
    }

    // Indic numerals -> ASCII '0'..'9'
    let mapped: string | null = null;
    for (const base of INDIC_ZERO_BASES) {
      if (cp >= base && cp <= base + 9) {
        mapped = String(cp - base);
        hadIndicDigits = true;
        break;
      }
    }

    // Full-width ASCII variants (０-９, Ａ-Ｚ, ａ-ｚ, ＠, ．, －)
    if (mapped === null) {
      if (cp >= 0xff01 && cp <= 0xff5e) {
        mapped = String.fromCharCode(cp - 0xfee0);
        hadFullWidth = true;
      } else if (cp === 0x00a0 || cp === 0x2009 || cp === 0x202f || cp === 0x3000) {
        mapped = ' ';
      } else {
        mapped = ch;
      }
    }

    for (let k = 0; k < mapped.length; k++) {
      outChars.push(mapped[k]);
      origStarts.push(origStart);
      origEnds.push(origEnd);
    }
    i = origEnd;
  }

  return {
    text: outChars.join(''),
    origStarts,
    origEnds,
    hadInvisibleChars,
    hadIndicDigits,
    hadFullWidth,
  };
}

/**
 * Converts a [start, end) span in normalized text back into the exact
 * [origStart, origEnd) UTF-16 span in the original string.
 */
export function mapSpanToOriginal(
  norm: NormalizedText,
  normStart: number,
  normEnd: number
): { start: number; end: number } {
  if (norm.origStarts.length === 0 || normStart >= normEnd) {
    return { start: 0, end: 0 };
  }
  const safeStart = Math.max(0, Math.min(normStart, norm.origStarts.length - 1));
  const safeLast = Math.max(safeStart, Math.min(normEnd - 1, norm.origEnds.length - 1));
  return {
    start: norm.origStarts[safeStart],
    end: norm.origEnds[safeLast],
  };
}
