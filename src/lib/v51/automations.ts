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

const CRON_FIELD_RE =
  /^(\*|[0-9]{1,2}(-[0-9]{1,2})?(\/[0-9]{1,2})?|\*\/[0-9]{1,2})(,([0-9]{1,2}))*$/;

export const scheduleRuleSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(100),
  cron: z.string().trim().min(9).max(64),
  timezone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
  workflowId: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(true),
  maxRetries: z.number().int().min(0).max(3).default(2),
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
  if (!parts.every((p) => CRON_FIELD_RE.test(p))) {
    return { valid: false, reason: 'One or more cron fields contain unsupported syntax.' };
  }
  return { valid: true };
}

export function describeCronSchedule(expr: string): string {
  const normalized = expr.trim();
  if (normalized === '0 9 * * 1') return 'Every Monday at 09:00';
  if (normalized === '0 9 * * 1-5') return 'Weekdays at 09:00';
  if (normalized === '0 8 * * *') return 'Daily at 08:00';
  if (normalized === '*/30 * * * *') return 'Every 30 minutes';
  return `Custom schedule (${normalized})`;
}
