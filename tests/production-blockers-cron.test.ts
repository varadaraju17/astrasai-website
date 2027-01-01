import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isCronDue,
  isCronDueSince,
  isValidTimeZone,
  validateCronExpression,
} from '@/lib/v51/automations';

const mocks = vi.hoisted(() => ({
  getWorkflowDefById: vi.fn(),
  getWorkspaceForMember: vi.fn(),
}));

vi.mock('@/lib/v4/workflowStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/v4/workflowStore')>();
  return {
    ...actual,
    getWorkflowDefById: mocks.getWorkflowDefById,
  };
});

vi.mock('@/lib/workspace/store', () => ({
  getWorkspaceForMember: mocks.getWorkspaceForMember,
}));

import { authorizeScheduleWorkflow } from '@/lib/v51/scheduleDispatch';

describe('Production Blockers — Cron Evaluation, Durable Dispatch & Workflow Tenant Auth', () => {
  beforeEach(() => {
    mocks.getWorkflowDefById.mockReset();
    mocks.getWorkspaceForMember.mockReset();
  });

  it('validates cron field bounds and IANA time zones strictly', () => {
    expect(validateCronExpression('0 9 * * 1').valid).toBe(true);
    expect(validateCronExpression('*/15 8-18 * * 1-5').valid).toBe(true);
    expect(validateCronExpression('60 9 * * 1').valid).toBe(false);
    expect(validateCronExpression('0 24 * * 1').valid).toBe(false);
    expect(validateCronExpression('0 9 1 13 1').valid).toBe(false);
    expect(validateCronExpression('0 9 ? * 1').valid).toBe(false);

    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('evaluates cron expressions in the configured IANA time zone (IST vs UTC)', () => {
    // 2027-01-04 is a Monday. 09:00 Asia/Kolkata (UTC+05:30) === 03:30 UTC.
    const mondayIst9am = new Date('2027-01-04T03:30:00.000Z');
    const mondayUtc9am = new Date('2027-01-04T09:00:00.000Z');

    expect(isCronDue('0 9 * * 1', 'Asia/Kolkata', mondayIst9am)).toBe(true);
    expect(isCronDue('0 9 * * 1', 'Asia/Kolkata', mondayUtc9am)).toBe(false);
    expect(isCronDue('0 9 * * 1', 'UTC', mondayUtc9am)).toBe(true);

    // Sunday matches both 0 and 7 (2027-01-03 is Sunday)
    const sundayUtc8am = new Date('2027-01-03T08:00:00.000Z');
    expect(isCronDue('0 8 * * 0', 'UTC', sundayUtc8am)).toBe(true);
    expect(isCronDue('0 8 * * 7', 'UTC', sundayUtc8am)).toBe(true);
  });

  it('recovers missed ticks inside bounded lookback window and ignores stale ticks', () => {
    // Due at 09:00 IST (03:30 UTC), cron runs 3 minutes late at 03:33 UTC
    const threeMinutesLate = new Date('2027-01-04T03:33:00.000Z');
    const hit = isCronDueSince('0 9 * * 1', 'Asia/Kolkata', threeMinutesLate, 5);
    expect(hit.due).toBe(true);
    expect(hit.matchedBucket).toBe('2027-01-04T03:30');

    // 10 minutes late with 5-minute lookback must NOT fire
    const tenMinutesLate = new Date('2027-01-04T03:40:00.000Z');
    const miss = isCronDueSince('0 9 * * 1', 'Asia/Kolkata', tenMinutesLate, 5);
    expect(miss.due).toBe(false);
    expect(miss.matchedBucket).toBeNull();
  });

  it('blocks deleted workflows, cross-workspace IDs, and revoked access in authorizeScheduleWorkflow', async () => {
    // 1. Deleted workflow -> 404 workflow_not_found
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue(null);
    const deletedRes = await authorizeScheduleWorkflow({
      workflowId: 'wf-deleted',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(deletedRes.ok).toBe(false);
    if (!deletedRes.ok) {
      expect(deletedRes.status).toBe(404);
      expect(deletedRes.reason).toBe('workflow_not_found');
    }

    // 2. Cross-workspace workflow -> 404 tenant_mismatch
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue({
      id: 'wf-b',
      name: 'Tenant B Workflow',
      version: 1,
      workspaceId: 'ws-b',
      ownerUid: 'u2',
      nodes: [],
      edges: [],
    });
    const crossRes = await authorizeScheduleWorkflow({
      workflowId: 'wf-b',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(crossRes.ok).toBe(false);
    if (!crossRes.ok) {
      expect(crossRes.status).toBe(404);
      expect(crossRes.reason).toBe('tenant_mismatch');
    }

    // 3. Revoked access (viewer) -> 403 access_revoked
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'viewer' });
    const revokedRes = await authorizeScheduleWorkflow({
      workflowId: 'tpl-technical-seo-audit',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(revokedRes.ok).toBe(false);
    if (!revokedRes.ok) {
      expect(revokedRes.status).toBe(403);
      expect(revokedRes.reason).toBe('access_revoked');
    }

    // 4. Personal workflow attached to a shared workspace -> 403 tenant_mismatch
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'owner' });
    mocks.getWorkflowDefById.mockResolvedValue({
      id: 'wf-personal',
      name: 'Personal WF',
      version: 1,
      workspaceId: null,
      ownerUid: 'u1',
      nodes: [],
      edges: [],
    });
    const personalInWs = await authorizeScheduleWorkflow({
      workflowId: 'wf-personal',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(personalInWs.ok).toBe(false);
    if (!personalInWs.ok) {
      expect(personalInWs.reason).toBe('tenant_mismatch');
    }
  });

  it('verifies durable cron dispatch and RAG Sandbox hardening invariants', () => {
    const cronSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/automations/cron/route.ts'),
      'utf8'
    );
    expect(cronSrc).toContain('isCronDueSince');
    expect(cronSrc).toContain('startAfter(lastDoc)');
    expect(cronSrc).toContain('authorizeScheduleWorkflow');
    expect(cronSrc).toContain('executeWorkflow');
    expect(cronSrc).toContain('dryRunNoLlm: true');

    const ragSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/features/tools/RagSandboxView.tsx'),
      'utf8'
    );
    expect(ragSrc).not.toContain("verification.status === 'warning'");
    expect(ragSrc).toContain("verification.status !== 'verified'");
    expect(ragSrc).toContain('expectedTerms: []');
  });
});
