import { createShield } from './index';
import { SHIELD_DETECTOR_VERSION, type ShieldProfile } from './types';

export const MAX_REDACT_FILE_BYTES = 512 * 1024;
export const SUPPORTED_REDACT_EXTENSIONS = ['txt', 'md', 'csv', 'tsv', 'json', 'log'] as const;
export type SupportedRedactExt = (typeof SUPPORTED_REDACT_EXTENSIONS)[number];

export interface FileRedactionReceipt {
  receiptVersion: '1.0.0';
  detectorVersion: string;
  profile: ShieldProfile;
  mode: 'typed' | 'legacy';
  fileName: string;
  format: SupportedRedactExt;
  inputBytes: number;
  outputBytes: number;
  inputSha256: string;
  outputSha256: string;
  categories: Record<string, number>;
  totalRedacted: number;
  warnings: string[];
  generatedAt: string;
  localOnly: true;
}

export interface FileRedactionOutput {
  outputFileName: string;
  receiptFileName: string;
  redactedContent: string;
  receipt: FileRedactionReceipt;
}

function getExtension(fileName: string): SupportedRedactExt {
  const lower = fileName.toLowerCase();
  const ext = lower.includes('.') ? (lower.split('.').pop() ?? 'txt') : 'txt';
  if ((SUPPORTED_REDACT_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext as SupportedRedactExt;
  }
  return 'txt';
}

function safeFileStem(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || 'document';
}

function mergeCounts(target: Record<string, number>, add: Record<string, number>): void {
  for (const [k, v] of Object.entries(add)) {
    target[k] = (target[k] ?? 0) + v;
  }
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function redactCsvLike(
  content: string,
  delimiter: ',' | '\t',
  redactString: (s: string, keyHint?: string) => string
): string {
  const rows: string[] = [];
  let headers: string[] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const pushCell = (wasQuoted: boolean) => {
    const isHeader = rows.length === 0;
    const colIdx = row.length;
    const processed = isHeader ? cell : redactString(cell, headers[colIdx]);
    if (isHeader) {
      headers.push(cell.trim());
    }
    if (
      wasQuoted ||
      processed.includes(delimiter) ||
      processed.includes('"') ||
      processed.includes('\n')
    ) {
      row.push(`"${processed.replace(/"/g, '""')}"`);
    } else {
      row.push(processed);
    }
    cell = '';
  };

  let cellQuoted = false;
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"' && content[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
      cellQuoted = true;
    } else if (ch === delimiter) {
      pushCell(cellQuoted);
      cellQuoted = false;
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i += 1;
      pushCell(cellQuoted);
      cellQuoted = false;
      rows.push(row.join(delimiter));
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0 || cellQuoted) {
    pushCell(cellQuoted);
    rows.push(row.join(delimiter));
  }
  return rows.join('\n');
}

function redactJsonValue(
  value: unknown,
  redactString: (s: string, keyHint?: string) => string,
  keyHint?: string
): unknown {
  if (typeof value === 'string') {
    return redactString(value, keyHint);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactJsonValue(item, redactString, keyHint));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactJsonValue(v, redactString, k);
    }
    return out;
  }
  return value;
}

/**
 * 100% browser-local structured file redactor (0 network calls, 0 LLM tokens).
 * Preserves JSON schema/types and CSV/TSV headers & RFC-4180 quoting, and supplies
 * JSON keys / CSV column headers as detection context (e.g. `"pan": "ABCDE1234F"`).
 * Emits a counts-only SHA-256 audit receipt containing zero raw PII values.
 */
export async function redactFileLocally(input: {
  fileName: string;
  content: string;
  profile?: ShieldProfile;
  mode?: 'typed' | 'legacy';
  blockHighRiskSecrets?: boolean;
}): Promise<FileRedactionOutput> {
  const byteLength = new TextEncoder().encode(input.content).byteLength;
  if (byteLength > MAX_REDACT_FILE_BYTES) {
    throw new Error(`File exceeds the ${MAX_REDACT_FILE_BYTES / 1024} KB local processing limit.`);
  }

  const profile: ShieldProfile = input.profile ?? 'india-strict';
  const mode: 'typed' | 'legacy' = input.mode ?? 'typed';
  const format = getExtension(input.fileName);
  const shield = createShield({ profile });
  const categories: Record<string, number> = {};
  const warnings: string[] = [];

  const redactString = (text: string, keyHint?: string): string => {
    if (!text) return text;
    // Supply JSON key / CSV header as context prefix so label-gated rules (PAN, Aadhaar, bank, OTP) fire accurately.
    const prefix = keyHint ? `${keyHint}: ` : '';
    const candidate = `${prefix}${text}`;
    const res = shield.redact({
      text: candidate,
      mode,
      blockHighRiskSecrets: false,
    });
    mergeCounts(categories, res.categories);
    if (input.blockHighRiskSecrets && res.warnings.length > 0) {
      warnings.push('High-risk secret pattern detected and redacted locally.');
    }
    const protectedCandidate = res.protectedText ?? '';
    return prefix && protectedCandidate.startsWith(prefix)
      ? protectedCandidate.slice(prefix.length)
      : protectedCandidate;
  };

  let redactedContent = '';
  if (format === 'json') {
    try {
      const parsed = JSON.parse(input.content) as unknown;
      redactedContent = JSON.stringify(redactJsonValue(parsed, redactString), null, 2);
    } catch {
      warnings.push('Invalid JSON syntax — fell back to plain-text redaction.');
      redactedContent = redactString(input.content);
    }
  } else if (format === 'csv') {
    redactedContent = redactCsvLike(input.content, ',', redactString);
  } else if (format === 'tsv') {
    redactedContent = redactCsvLike(input.content, '\t', redactString);
  } else {
    redactedContent = redactString(input.content);
  }

  const [inputSha256, outputSha256] = await Promise.all([
    sha256Hex(input.content),
    sha256Hex(redactedContent),
  ]);
  const totalRedacted = Object.values(categories).reduce((sum, n) => sum + n, 0);
  const stem = safeFileStem(input.fileName);

  const receipt: FileRedactionReceipt = {
    receiptVersion: '1.0.0',
    detectorVersion: SHIELD_DETECTOR_VERSION,
    profile,
    mode,
    fileName: input.fileName.slice(0, 120),
    format,
    inputBytes: byteLength,
    outputBytes: new TextEncoder().encode(redactedContent).byteLength,
    inputSha256,
    outputSha256,
    categories,
    totalRedacted,
    warnings: Array.from(new Set(warnings)),
    generatedAt: new Date().toISOString(),
    localOnly: true,
  };

  return {
    outputFileName: `${stem}.redacted.${format}`,
    receiptFileName: `${stem}.shield-receipt.json`,
    redactedContent,
    receipt,
  };
}
