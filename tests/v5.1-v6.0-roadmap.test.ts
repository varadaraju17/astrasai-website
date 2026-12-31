import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractTemplateVariables,
  interpolatePromptTemplate,
  STARTER_PROMPTS,
} from '@/lib/v51/promptLibrary';
import {
  buildMultilingualSystemPrompt,
  detectDominantLanguage,
  SUPPORTED_LANGUAGES,
} from '@/lib/v51/multilingual';
import { analyzeSpreadsheet } from '@/lib/v51/spreadsheetAnalyst';
import {
  computeLineDiffSummary,
  createCanvasState,
  getActiveCanvasContent,
  pushCanvasVersion,
  redoCanvas,
  restoreCanvasVersion,
  undoCanvas,
} from '@/lib/v51/artifactCanvas';
import {
  buildCitedResearchReport,
  buildResearchPlan,
  detectSourceConflicts,
} from '@/lib/v51/deepResearch';
import {
  describeCronSchedule,
  SYNC_SOURCE_CATALOG,
  validateCronExpression,
} from '@/lib/v51/automations';
import { hasPlanEntitlement, SAAS_PLANS, whiteLabelConfigSchema } from '@/lib/v6/portalAndBilling';

describe('V5.1 – V6.0 Roadmap Modules', () => {
  it('registers all 7 routes without nested <main> landmarks', () => {
    const pages = [
      'src/app/workspace/prompts/page.tsx',
      'src/app/workspace/multilingual/page.tsx',
      'src/app/workspace/spreadsheet/page.tsx',
      'src/app/workspace/canvas/page.tsx',
      'src/app/workspace/research/page.tsx',
      'src/app/workspace/automations/page.tsx',
      'src/app/workspace/portal-billing/page.tsx',
    ];
    for (const rel of pages) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).toContain('WorkspaceShell');
      expect(src).not.toMatch(/<main[\s>]/);
    }
  });

  it('extracts and interpolates Shared Prompt Library variables', () => {
    expect(STARTER_PROMPTS.length).toBeGreaterThanOrEqual(3);
    const body = 'Hello {{name}}, welcome to {{company}}. Ask {{name}} anything.';
    expect(extractTemplateVariables(body)).toEqual(['name', 'company']);
    expect(interpolatePromptTemplate(body, { name: 'Raju', company: 'Astras AI' })).toBe(
      'Hello Raju, welcome to Astras AI. Ask Raju anything.'
    );
  });

  it('detects regional scripts (EN/HI/KN/TE/TA) and builds multilingual instructions', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual(['en', 'hi', 'kn', 'te', 'ta']);
    expect(detectDominantLanguage('ನಮಸ್ಕಾರ ನಿಮ್ಮ ಸಹಾಯ ಬೇಕು price').code).toBe('kn');
    expect(detectDominantLanguage('ನಮಸ್ಕಾರ ನಿಮ್ಮ ಸಹಾಯ ಬೇಕು price').mixed).toBe(true);
    expect(detectDominantLanguage('नमस्ते दुनिया').code).toBe('hi');
    expect(buildMultilingualSystemPrompt('ta', { allowMixedLanguage: true })).toContain('தமிழ்');
  });

  it('analyzes CSV deterministically (numeric stats, duplicates, overdue)', () => {
    const csv = [
      'Invoice,Amount,DueDate,Status',
      'INV-1,1000,2026-10-01,Overdue',
      'INV-2,2000,2026-12-01,Paid',
      'INV-1,1000,2026-10-01,Overdue',
    ].join('\n');
    const result = analyzeSpreadsheet(csv, new Date('2026-12-31T00:00:00Z'));
    expect(result.rowCount).toBe(3);
    expect(result.duplicateRowIndices).toEqual([3]);
    expect(result.overdueRowIndices).toEqual([1, 3]);
    expect(result.columns[1].numeric?.sum).toBe(4000);
  });

  it('handles Artifact Canvas undo, redo, restore, and diff summary', () => {
    let state = createCanvasState('line 1\nline 2');
    state = pushCanvasVersion(state, 'line 1\nline 3', 'v2 edit');
    expect(getActiveCanvasContent(state)).toBe('line 1\nline 3');
    expect(computeLineDiffSummary('line 1\nline 2', 'line 1\nline 3')).toEqual({
      added: 1,
      removed: 1,
      unchanged: 1,
    });
    state = undoCanvas(state);
    expect(getActiveCanvasContent(state)).toBe('line 1\nline 2');
    state = redoCanvas(state);
    expect(getActiveCanvasContent(state)).toBe('line 1\nline 3');
    state = restoreCanvasVersion(state, 'v1');
    expect(getActiveCanvasContent(state)).toBe('line 1\nline 2');
  });

  it('detects polarity conflicts and builds cited Deep Research reports', () => {
    const plan = buildResearchPlan('Refund policy?');
    expect(plan.length).toBe(5);
    const sources = [
      {
        id: 'a',
        title: 'Policy A',
        excerpt: 'Annual subscriptions offer refunds within fourteen days.',
      },
      {
        id: 'b',
        title: 'Policy B',
        excerpt: 'Annual subscriptions do not offer refunds after activation.',
      },
    ];
    const conflicts = detectSourceConflicts(sources);
    expect(conflicts.length).toBeGreaterThanOrEqual(1);
    const report = buildCitedResearchReport({ question: 'Refund?', plan, sources, conflicts });
    expect(report).toContain('[Source #1]');
    expect(report).toContain('Policy A');
  });

  it('validates cron schedules, sync connectors, white-label hex colors, and plan entitlements', () => {
    expect(validateCronExpression('0 9 * * 1').valid).toBe(true);
    expect(validateCronExpression('bad cron').valid).toBe(false);
    expect(describeCronSchedule('0 9 * * 1')).toBe('Every Monday at 09:00');
    expect(SYNC_SOURCE_CATALOG.some((s) => s.type === 'google_drive' && s.requiresOAuth)).toBe(
      true
    );

    expect(SAAS_PLANS.every((p) => p.zeroCostDevMode)).toBe(true);
    expect(
      whiteLabelConfigSchema.safeParse({
        brandName: 'Acme AI',
        portalSlug: 'acme-ai',
        primaryHex: '#0C7C92',
        supportGreeting: 'Welcome to Acme support.',
        hidePoweredBy: true,
      }).success
    ).toBe(true);
    expect(
      whiteLabelConfigSchema.safeParse({
        brandName: 'Acme AI',
        portalSlug: 'Bad Slug!',
        primaryHex: 'not-hex',
        supportGreeting: 'Hi',
        hidePoweredBy: false,
      }).success
    ).toBe(false);
    expect(hasPlanEntitlement('support', 'white_label')).toBe(false);
    expect(hasPlanEntitlement('enterprise', 'white_label')).toBe(true);
  });

  it('registers fail-closed backend persistence APIs for automations, cron, canvas, and portal config', () => {
    const authRoutes = [
      'src/app/api/prompts/route.ts',
      'src/app/api/automations/schedules/route.ts',
      'src/app/api/canvas/route.ts',
      'src/app/api/portal/config/route.ts',
    ];
    for (const rel of authRoutes) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).toContain('requireActiveUser');
      expect(src).toContain('isAllowedOrigin');
    }

    const cronSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/automations/cron/route.ts'),
      'utf8'
    );
    expect(cronSrc).toContain('CRON_SECRET');
    expect(cronSrc).toContain('timingSafeEqual');
  });
});
