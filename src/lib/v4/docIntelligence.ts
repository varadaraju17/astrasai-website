export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type SupportedDocumentFormat =
  'pdf' | 'docx' | 'xlsx' | 'csv' | 'tsv' | 'txt' | 'md' | 'json' | 'image';

export interface DocumentTypeDetectionResult {
  supported: boolean;
  format: SupportedDocumentFormat | null;
  extension: string;
  mimeType: string;
  reason?: string;
}

export type DocumentValidationErrorCode =
  'EMPTY_DOCUMENT' | 'FILE_TOO_LARGE' | 'ENCRYPTED_DOCUMENT' | 'UNSUPPORTED_FORMAT';

export interface DocumentValidationError {
  code: DocumentValidationErrorCode;
  message: string;
  field: 'filename' | 'sizeBytes' | 'content' | 'isEncrypted';
}

export interface DocumentValidationInput {
  filename: string;
  mimeType?: string;
  sizeBytes?: number;
  content?: string | Uint8Array | null;
  isEncrypted?: boolean;
}

export interface DocumentValidationResult {
  valid: boolean;
  format: SupportedDocumentFormat | null;
  errors: DocumentValidationError[];
}

export interface CurrencyAmountMatch {
  raw: string;
  currency: string;
  amount: number;
}

export interface DeterministicExtractedFields {
  invoiceIds: string[];
  emails: string[];
  phones: string[];
  dates: string[];
  currencyAmounts: CurrencyAmountMatch[];
  primaryInvoiceId: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  primaryDate: string | null;
  primaryAmount: CurrencyAmountMatch | null;
  confidence: number;
  extractedCount: number;
}

const EXTENSION_FORMAT_MAP: Record<string, SupportedDocumentFormat> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.xlsx': 'xlsx',
  '.csv': 'csv',
  '.tsv': 'tsv',
  '.txt': 'txt',
  '.md': 'md',
  '.markdown': 'md',
  '.json': 'json',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
};

const MIME_FORMAT_MAP: Record<string, SupportedDocumentFormat> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/csv': 'csv',
  'application/csv': 'csv',
  'text/tab-separated-values': 'tsv',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'application/json': 'json',
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/jpg': 'image',
  'image/webp': 'image',
};

const TEXT_SUBFORMATS = new Set<SupportedDocumentFormat>(['csv', 'tsv', 'txt', 'md', 'json']);

function extractExtension(filename: string): string {
  const base = filename.trim().split(/[/\\]/).pop() ?? '';
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === base.length - 1) return '';
  return base.slice(dotIdx).toLowerCase();
}

function normalizeMime(mimeType?: string): string {
  if (!mimeType) return '';
  return mimeType.split(';')[0].trim().toLowerCase();
}

/**
 * Detects whether a document filename and optional MIME type correspond to a
 * supported ingestion format without relying on LLM calls.
 */
export function detectSupportedDocumentType(
  filename: string,
  mimeType?: string
): DocumentTypeDetectionResult {
  const extension = extractExtension(filename);
  const normalizedMime = normalizeMime(mimeType);

  const extFormat = extension ? EXTENSION_FORMAT_MAP[extension] : undefined;
  const mimeFormat =
    normalizedMime && normalizedMime !== 'application/octet-stream'
      ? MIME_FORMAT_MAP[normalizedMime]
      : undefined;

  if (extension && !extFormat) {
    return {
      supported: false,
      format: null,
      extension,
      mimeType: normalizedMime,
      reason: `Unsupported file extension "${extension}".`,
    };
  }

  if (normalizedMime && normalizedMime !== 'application/octet-stream' && !mimeFormat) {
    return {
      supported: false,
      format: null,
      extension,
      mimeType: normalizedMime,
      reason: `Unsupported MIME type "${normalizedMime}".`,
    };
  }

  if (extFormat && mimeFormat && extFormat !== mimeFormat) {
    const compatibleText = mimeFormat === 'txt' && TEXT_SUBFORMATS.has(extFormat);
    if (!compatibleText) {
      return {
        supported: false,
        format: null,
        extension,
        mimeType: normalizedMime,
        reason: `File extension "${extension}" does not match MIME type "${normalizedMime}".`,
      };
    }
  }

  const format = extFormat ?? mimeFormat ?? null;
  if (!format) {
    return {
      supported: false,
      format: null,
      extension,
      mimeType: normalizedMime,
      reason: 'Could not determine a supported document format from filename or MIME type.',
    };
  }

  return {
    supported: true,
    format,
    extension,
    mimeType: normalizedMime,
  };
}

function measureContentBytes(content: string | Uint8Array | null | undefined): number {
  if (content === null || content === undefined) return 0;
  if (typeof content === 'string') return new TextEncoder().encode(content).byteLength;
  return content.byteLength;
}

function isContentEmpty(content: string | Uint8Array | null | undefined): boolean {
  if (content === null || content === undefined) return true;
  if (typeof content === 'string') return content.trim().length === 0;
  return content.byteLength === 0;
}

function hasPdfEncryptionMarker(content: string | Uint8Array | null | undefined): boolean {
  if (!content) return false;
  const preview =
    typeof content === 'string'
      ? content.slice(0, 8192)
      : new TextDecoder('latin1').decode(content.slice(0, 8192));
  return preview.startsWith('%PDF-') && /\/Encrypt\b/.test(preview);
}

/**
 * Validates document input before parsing/chunking and returns structured errors
 * for empty files, oversized (>10 MB) files, encrypted/password-protected files,
 * and unsupported formats.
 */
export function validateDocumentInput(input: DocumentValidationInput): DocumentValidationResult {
  const errors: DocumentValidationError[] = [];
  const typeCheck = detectSupportedDocumentType(input.filename, input.mimeType);

  if (!typeCheck.supported) {
    errors.push({
      code: 'UNSUPPORTED_FORMAT',
      message: typeCheck.reason ?? 'Unsupported document format.',
      field: 'filename',
    });
  }

  const encrypted =
    input.isEncrypted === true ||
    (typeCheck.format === 'pdf' && hasPdfEncryptionMarker(input.content));
  if (encrypted) {
    errors.push({
      code: 'ENCRYPTED_DOCUMENT',
      message:
        'Encrypted or password-protected documents cannot be processed. Upload an unencrypted file.',
      field: 'isEncrypted',
    });
  }

  const contentBytes = input.content !== undefined ? measureContentBytes(input.content) : undefined;
  const effectiveBytes =
    typeof input.sizeBytes === 'number' && Number.isFinite(input.sizeBytes)
      ? Math.max(input.sizeBytes, contentBytes ?? 0)
      : contentBytes;

  if (effectiveBytes !== undefined && effectiveBytes > MAX_DOCUMENT_SIZE_BYTES) {
    errors.push({
      code: 'FILE_TOO_LARGE',
      message: `Document size (${effectiveBytes} bytes) exceeds the 10 MB (${MAX_DOCUMENT_SIZE_BYTES} bytes) limit.`,
      field: 'sizeBytes',
    });
  }

  const missingMetadataAndContent = input.sizeBytes === undefined && input.content === undefined;
  const zeroDeclaredSize =
    typeof input.sizeBytes === 'number' &&
    (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0);
  const emptyContent = input.content !== undefined && isContentEmpty(input.content);

  if (missingMetadataAndContent || zeroDeclaredSize || emptyContent) {
    errors.push({
      code: 'EMPTY_DOCUMENT',
      message: 'Document is empty or contains no readable content.',
      field: input.content !== undefined ? 'content' : 'sizeBytes',
    });
  }

  return {
    valid: errors.length === 0,
    format: typeCheck.format,
    errors,
  };
}

const PREFIXED_ID_RE = /\b(?:INV|ORD|PO|REF|REC)[-#_]\s*[A-Z0-9][A-Z0-9\-_/]{1,22}\b/gi;
const LABELED_ID_RE =
  /\b(?:invoice|inv|order|purchase\s+order|po|receipt|reference|ref)\s*(?:no\.?|number|id|#)?\s*[:#]\s*([A-Z0-9][A-Z0-9\-_/]{1,24})\b/gi;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const LABELED_PHONE_RE =
  /\b(?:phone|tel|telephone|mobile|mob|whatsapp|fax|contact)\s*(?:no\.?|number)?\s*[:#-]\s*(\+?\d[\d\s().-]{6,18}\d)\b/gi;
const FORMATTED_PHONE_RE =
  /(?:\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,6}|\(\d{3}\)\s?\d{3}[-.\s]\d{4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g;

const MONTH_NAME_RE =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const SLASH_DATE_RE = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/g;
const TEXT_DATE_RE = new RegExp(
  `\\b(?:\\d{1,2}\\s+${MONTH_NAME_RE}\\s+\\d{2,4}|${MONTH_NAME_RE}\\s+\\d{1,2},?\\s+\\d{2,4})\\b`,
  'gi'
);

const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  '₹': 'INR',
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  inr: 'INR',
  rs: 'INR',
  'rs.': 'INR',
  usd: 'USD',
  eur: 'EUR',
  gbp: 'GBP',
};

const CURRENCY_PREFIX_RE = /(?:([₹$€£])|\b(INR|Rs\.?|USD|EUR|GBP))\s?(\d[\d,]*(?:\.\d{1,2})?)/gi;
const CURRENCY_SUFFIX_RE = /(\d[\d,]*(?:\.\d{1,2})?)\s?(INR|USD|EUR|GBP)\b/gi;
const TOTAL_LINE_HINT_RE = /\b(?:grand\s+total|total\s+due|amount\s+due|balance\s+due|total)\b/i;

function pushUnique(list: string[], value: string, seen: Set<string>, key = value): void {
  if (!seen.has(key)) {
    seen.add(key);
    list.push(value);
  }
}

function isValidIsoParts(year: number, month: number, day: number): boolean {
  return year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

function isValidSlashParts(a: number, b: number, year: number): boolean {
  const fullYear = year < 100 ? 2000 + year : year;
  if (fullYear < 1900 || fullYear > 2100) return false;
  if (a < 1 || b < 1 || a > 31 || b > 31) return false;
  return a <= 12 || b <= 12;
}

function extractInvoiceIds(text: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(PREFIXED_ID_RE)) {
    const token = match[0].replace(/\s+/g, '').trim();
    if (/\d/.test(token)) {
      pushUnique(results, token, seen, token.toLowerCase());
    }
  }

  for (const match of text.matchAll(LABELED_ID_RE)) {
    const token = match[1].trim();
    if (/\d/.test(token)) {
      pushUnique(results, token, seen, token.toLowerCase());
    }
  }

  return results;
}

function extractDates(text: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(ISO_DATE_RE)) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (isValidIsoParts(y, m, d)) {
      pushUnique(results, match[0], seen, match[0]);
    }
  }

  for (const match of text.matchAll(SLASH_DATE_RE)) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const y = Number(match[3]);
    if (isValidSlashParts(a, b, y)) {
      pushUnique(results, match[0], seen, match[0]);
    }
  }

  for (const match of text.matchAll(TEXT_DATE_RE)) {
    const raw = match[0].replace(/\s+/g, ' ').trim();
    pushUnique(results, raw, seen, raw.toLowerCase());
  }

  return results;
}

function extractPhones(text: string, dateStrings: readonly string[]): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const dateDigitKeys = new Set(dateStrings.map((d) => d.replace(/\D/g, '')));

  const tryAdd = (raw: string) => {
    const cleaned = raw.trim().replace(/\s+/g, ' ');
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned) || dateDigitKeys.has(digits)) return;
    pushUnique(results, cleaned, seen, digits);
  };

  for (const match of text.matchAll(LABELED_PHONE_RE)) {
    tryAdd(match[1]);
  }
  for (const match of text.matchAll(FORMATTED_PHONE_RE)) {
    tryAdd(match[0]);
  }

  return results;
}

function extractCurrencyAmounts(text: string): {
  amounts: CurrencyAmountMatch[];
  primaryAmount: CurrencyAmountMatch | null;
} {
  const amounts: CurrencyAmountMatch[] = [];
  const seen = new Set<string>();
  const matchedSpans: Array<{ start: number; end: number; item: CurrencyAmountMatch }> = [];

  const record = (raw: string, unitToken: string, numToken: string, index: number) => {
    const currency = CURRENCY_SYMBOL_MAP[unitToken.toLowerCase()] ?? unitToken.toUpperCase();
    const numeric = Number(numToken.replace(/,/g, ''));
    if (!Number.isFinite(numeric)) return;
    const trimmedRaw = raw.trim();
    const key = `${currency}:${numeric}:${trimmedRaw}`;
    if (seen.has(key)) return;
    seen.add(key);
    const item: CurrencyAmountMatch = { raw: trimmedRaw, currency, amount: numeric };
    amounts.push(item);
    matchedSpans.push({ start: index, end: index + raw.length, item });
  };

  for (const match of text.matchAll(CURRENCY_PREFIX_RE)) {
    const unit = match[1] ?? match[2] ?? '';
    const num = match[3] ?? '';
    record(match[0], unit, num, match.index ?? 0);
  }

  for (const match of text.matchAll(CURRENCY_SUFFIX_RE)) {
    const idx = match.index ?? 0;
    const overlaps = matchedSpans.some((s) => idx >= s.start && idx < s.end);
    if (!overlaps) {
      record(match[0], match[2] ?? '', match[1] ?? '', idx);
    }
  }

  if (amounts.length === 0) {
    return { amounts: [], primaryAmount: null };
  }

  // Prefer an exact grounded amount from a line containing a total/due label
  let primaryAmount = amounts[0];
  for (const span of matchedSpans) {
    const lineStart = text.lastIndexOf('\n', span.start) + 1;
    const nextNewline = text.indexOf('\n', span.end);
    const lineEnd = nextNewline === -1 ? text.length : nextNewline;
    const line = text.slice(lineStart, lineEnd);
    if (TOTAL_LINE_HINT_RE.test(line)) {
      primaryAmount = span.item;
      break;
    }
  }

  return { amounts, primaryAmount };
}

/**
 * Deterministically extracts grounded invoice IDs, contact details, dates, and
 * currency amounts directly from text with zero LLM calls and zero fabricated values.
 */
export function extractDeterministicFields(text: string): DeterministicExtractedFields {
  if (!text || text.trim().length === 0) {
    return {
      invoiceIds: [],
      emails: [],
      phones: [],
      dates: [],
      currencyAmounts: [],
      primaryInvoiceId: null,
      primaryEmail: null,
      primaryPhone: null,
      primaryDate: null,
      primaryAmount: null,
      confidence: 0,
      extractedCount: 0,
    };
  }

  const invoiceIds = extractInvoiceIds(text);

  const emails: string[] = [];
  const seenEmails = new Set<string>();
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = match[0].trim();
    pushUnique(emails, email, seenEmails, email.toLowerCase());
  }

  const dates = extractDates(text);
  const phones = extractPhones(text, dates);
  const { amounts: currencyAmounts, primaryAmount } = extractCurrencyAmounts(text);

  const extractedCount =
    invoiceIds.length + emails.length + phones.length + dates.length + currencyAmounts.length;

  let confidence = 0;
  if (extractedCount > 0) {
    if (invoiceIds.length > 0) confidence += 25;
    if (currencyAmounts.length > 0) confidence += 25;
    if (dates.length > 0) confidence += 20;
    if (emails.length > 0) confidence += 15;
    if (phones.length > 0) confidence += 10;
    if (extractedCount >= 3) confidence += 5;
    confidence = Math.min(100, confidence);
  }

  return {
    invoiceIds,
    emails,
    phones,
    dates,
    currencyAmounts,
    primaryInvoiceId: invoiceIds[0] ?? null,
    primaryEmail: emails[0] ?? null,
    primaryPhone: phones[0] ?? null,
    primaryDate: dates[0] ?? null,
    primaryAmount,
    confidence,
    extractedCount,
  };
}
