import { z } from 'zod';

export const SYNC_SOURCE_TYPES = [
  'website',
  'github',
  'pdf',
  'faq',
  'csv',
  'google_drive',
  'notion',
] as const;

export type SyncSourceType = (typeof SYNC_SOURCE_TYPES)[number];

export interface SyncSourceCatalogItem {
  type: SyncSourceType;
  label: string;
  description: string;
  requiresOAuth: boolean;
  zeroCostReady: boolean;
}

export const SYNC_SOURCE_CATALOG: readonly SyncSourceCatalogItem[] = [
  {
    type: 'website',
    label: 'Website Refresh',
    description: 'Re-fetch public pages via existing SSRF-safe URL inspector.',
    requiresOAuth: false,
    zeroCostReady: true,
  },
  {
    type: 'github',
    label: 'GitHub Docs',
    description: 'Index public README/Markdown docs from a repository branch.',
    requiresOAuth: false,
    zeroCostReady: true,
  },
  {
    type: 'pdf',
    label: 'PDF Uploads',
    description: 'Detect updated versions of uploaded PDFs and re-index.',
    requiresOAuth: false,
    zeroCostReady: true,
  },
  {
    type: 'faq',
    label: 'FAQ Markdown',
    description: 'Publish reviewed FAQ gap drafts directly from Astras Support.',
    requiresOAuth: false,
    zeroCostReady: true,
  },
  {
    type: 'csv',
    label: 'CSV / XLSX Catalog',
    description: 'Sync structured product, invoice, or price lists.',
    requiresOAuth: false,
    zeroCostReady: true,
  },
  {
    type: 'google_drive',
    label: 'Google Drive',
    description: 'Sync authorized Drive folders (requires Google OAuth app verification).',
    requiresOAuth: true,
    zeroCostReady: false,
  },
  {
    type: 'notion',
    label: 'Notion Pages',
    description: 'Sync selected Notion docs (requires Notion OAuth integration token).',
    requiresOAuth: true,
    zeroCostReady: false,
  },
];

const CRON_FIELD_BOUNDS: readonly [string, number, number][] = [
  ['minute', 0, 59],
  ['hour', 0, 23],
  ['day-of-month', 1, 31],
  ['month', 1, 12],
  ['day-of-week', 0, 7],
];

export function isValidTimeZone(tz: string): boolean {
  const trimmed = tz.trim();
  if (!trimmed) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function parseCronFieldValues(field: string, min: number, max: number): Set<number> | null {
  const values = new Set<number>();
  const segments = field.split(',');

  for (const segment of segments) {
    if (!segment) return null;
    const stepParts = segment.split('/');
    if (stepParts.length > 2) return null;

    const rangeExpr = stepParts[0];
    const step = stepParts.length === 2 ? Number(stepParts[1]) : 1;
    if (!Number.isInteger(step) || step < 1 || step > max - min + 1) return null;

    let start = min;
    let end = max;
    if (rangeExpr === '*') {
      // keep full range
    } else if (/^\d+$/.test(rangeExpr)) {
      start = Number(rangeExpr);
      end = stepParts.length === 2 ? max : start;
    } else {
      const m = rangeExpr.match(/^(\d+)-(\d+)$/);
      if (!m) return null;
      start = Number(m[1]);
      end = Number(m[2]);
    }

    if (start < min || end > max || start > end) return null;
    for (let v = start; v <= end; v += step) {
      values.add(v);
    }
  }

  return values.size > 0 ? values : null;
}

export const EXECUTION_MODES = ['simulation', 'live'] as const;
export type ScheduleExecutionMode = (typeof EXECUTION_MODES)[number];

export const scheduleRuleSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(100),
  cron: z.string().trim().min(9).max(64),
  timezone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
  workflowId: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(true),
  maxRetries: z.number().int().min(0).max(3).default(2),
  executionMode: z.enum(EXECUTION_MODES).default('simulation'),
});

export type ScheduleRule = z.infer<typeof scheduleRuleSchema>;

export function validateCronExpression(expr: string): { valid: boolean; reason?: string } {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return {
      valid: false,
      reason: 'Use a standard 5-field cron expression (min hour dom mon dow).',
    };
  }
  if (parts.some((p) => p.includes('?'))) {
    return { valid: false, reason: 'Question mark (?) wildcards are not supported.' };
  }
  for (let i = 0; i < 5; i += 1) {
    const [label, min, max] = CRON_FIELD_BOUNDS[i];
    if (!parseCronFieldValues(parts[i], min, max)) {
      return { valid: false, reason: `Invalid ${label} field: "${parts[i]}".` };
    }
  }
  return { valid: true };
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getZonedDateParts(
  date: Date,
  timezone: string
): { minute: number; hour: number; day: number; month: number; dow: number } | null {
  if (!isValidTimeZone(timezone)) return null;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) map[part.type] = part.value;

  const minute = Number(map.minute);
  const hour = Number(map.hour) % 24;
  const day = Number(map.day);
  const month = Number(map.month);
  const dow = WEEKDAY_MAP[map.weekday ?? ''];

  if (
    !Number.isFinite(minute) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(day) ||
    !Number.isFinite(month) ||
    dow === undefined
  ) {
    return null;
  }
  return { minute, hour, day, month, dow };
}

/**
 * Evaluates whether a 5-field cron expression matches `now` in the schedule's configured IANA time zone.
 * Handles Sunday as both 0 and 7, comma lists, ranges, step values, and standard Vixie/POSIX
 * DOM/DOW semantics (OR when both day-of-month and day-of-week are restricted).
 *
 * DST semantics:
 * - Spring-forward gap (skipped local hour/minute): never matches because that wall-clock time does not exist.
 * - Fall-back overlap (repeated local hour/minute): matches both distinct UTC minutes, each producing
 *   a unique UTC `YYYY-MM-DDTHH:MM` bucket key so deterministic run IDs remain distinct and idempotent.
 */
export function isCronDue(expr: string, timezone: string, now: Date = new Date()): boolean {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;

  const zoned = getZonedDateParts(now, timezone);
  if (!zoned) return false;

  const minutes = parseCronFieldValues(parts[0], 0, 59);
  const hours = parseCronFieldValues(parts[1], 0, 23);
  const doms = parseCronFieldValues(parts[2], 1, 31);
  const months = parseCronFieldValues(parts[3], 1, 12);
  const dows = parseCronFieldValues(parts[4], 0, 7);
  if (!minutes || !hours || !doms || !months || !dows) return false;

  const domRestricted = parts[2] !== '*';
  const dowRestricted = parts[4] !== '*';
  const domMatch = doms.has(zoned.day);
  // Normalize 7 -> 0 for Sunday
  const dowMatch = dows.has(zoned.dow) || (zoned.dow === 0 && dows.has(7));
  const dayMatches =
    domRestricted && dowRestricted
      ? domMatch || dowMatch
      : domRestricted
        ? domMatch
        : dowRestricted
          ? dowMatch
          : true;

  return (
    minutes.has(zoned.minute) && hours.has(zoned.hour) && months.has(zoned.month) && dayMatches
  );
}

/**
 * Returns ALL matching UTC minute buckets (`YYYY-MM-DDTHH:MM`) within `[now - lookback, now]`
 * ordered oldest-to-newest so missed occurrences inside the lookback window are not skipped.
 */
export function findDueCronBucketsSince(
  expr: string,
  timezone: string,
  now: Date,
  lookbackMinutes = 0
): string[] {
  const boundedLookback = Math.min(15, Math.max(0, Math.floor(lookbackMinutes)));
  const nowUtcMinute = Math.floor(now.getTime() / 60_000) * 60_000;
  const buckets: string[] = [];

  for (let offset = boundedLookback; offset >= 0; offset -= 1) {
    const candidate = new Date(nowUtcMinute - offset * 60_000);
    if (isCronDue(expr, timezone, candidate)) {
      buckets.push(candidate.toISOString().slice(0, 16));
    }
  }
  return buckets;
}

/**
 * Checks whether a cron schedule matched at any minute within `[now - lookback, now]`.
 * Returns the most recent matching bucket for compatibility with existing callers.
 */
export function isCronDueSince(
  expr: string,
  timezone: string,
  now: Date,
  lookbackMinutes = 0
): { due: boolean; matchedBucket: string | null } {
  const buckets = findDueCronBucketsSince(expr, timezone, now, lookbackMinutes);
  return buckets.length > 0
    ? { due: true, matchedBucket: buckets[buckets.length - 1] }
    : { due: false, matchedBucket: null };
}

export function describeCronSchedule(expr: string): string {
  const normalized = expr.trim();
  if (normalized === '0 9 * * 1') return 'Every Monday at 09:00';
  if (normalized === '0 9 * * 1-5') return 'Weekdays at 09:00';
  if (normalized === '0 8 * * *') return 'Daily at 08:00';
  if (normalized === '*/30 * * * *') return 'Every 30 minutes';
  return `Custom schedule (${normalized})`;
}
