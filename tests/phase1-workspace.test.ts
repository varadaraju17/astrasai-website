import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getDefaultSystemSettings,
  isFeatureEnabled,
} from '@/lib/system/settings';
import {
  AUDIT_GENESIS_HASH,
  computeAuditEntryHash,
  verifyAuditChain,
} from '@/lib/workspace/auditLog';
import {
  assertWorkspaceTenantMatch,
  canAssignWorkspaceRole,
  hasWorkspacePermission,
  isRoleAtLeast,
} from '@/lib/workspace/rbac';
import type { WorkspaceAuditEntry } from '@/lib/workspace/types';

function makeEntry(seq: number, prevHash: string, action: string): WorkspaceAuditEntry {
  const base = {
    seq,
    orgId: 'org-1',
    workspaceId: 'ws-1',
    actorUid: 'u-owner',
    actorEmail: 'owner@astrasai.in',
    action,
    target: 'ws-1',
    details: `event ${seq}`,
    prevHash,
    createdAt: `2026-12-26T10:00:0${seq}.000Z`,
  };
  return { id: `log-${seq}`, ...base, hash: computeAuditEntryHash(base) };
}

describe('Phase 1 Workspace RBAC & Tenant Isolation', () => {
  it('enforces hierarchical permissions accurately', () => {
    expect(isRoleAtLeast('owner', 'admin')).toBe(true);
    expect(isRoleAtLeast('viewer', 'editor')).toBe(false);

    expect(hasWorkspacePermission('viewer', 'workspace:read')).toBe(true);
    expect(hasWorkspacePermission('viewer', 'agents:run')).toBe(false);
    expect(hasWorkspacePermission('editor', 'agents:run')).toBe(true);
    expect(hasWorkspacePermission('editor', 'members:manage')).toBe(false);
    expect(hasWorkspacePermission('admin', 'audit:read')).toBe(true);
    expect(hasWorkspacePermission('admin', 'workspace:delete')).toBe(false);
    expect(hasWorkspacePermission('owner', 'workspace:delete')).toBe(true);
  });

  it('prevents privilege escalation on role assignments', () => {
    expect(canAssignWorkspaceRole('owner', 'admin')).toBe(true);
    expect(canAssignWorkspaceRole('owner', 'owner')).toBe(false);
    expect(canAssignWorkspaceRole('admin', 'editor')).toBe(true);
    expect(canAssignWorkspaceRole('admin', 'admin')).toBe(false);
    expect(canAssignWorkspaceRole('admin', 'owner')).toBe(false);
    expect(canAssignWorkspaceRole('editor', 'viewer')).toBe(false);
  });

  it('blocks cross-tenant resource access', () => {
    expect(
      assertWorkspaceTenantMatch('ws-1', 'org-1', { workspaceId: 'ws-1', orgId: 'org-1' })
    ).toEqual({ ok: true });
    expect(
      assertWorkspaceTenantMatch('ws-1', 'org-1', { workspaceId: 'ws-2', orgId: 'org-1' }).ok
    ).toBe(false);
    expect(
      assertWorkspaceTenantMatch('ws-1', 'org-1', { workspaceId: 'ws-1', orgId: 'org-2' }).ok
    ).toBe(false);
    expect(assertWorkspaceTenantMatch('ws-1', 'org-1', {}).ok).toBe(false);
  });
});

describe('Phase 1 Tamper-Evident Audit Hash Chain', () => {
  it('verifies an intact SHA-256 chain', () => {
    const e1 = makeEntry(1, AUDIT_GENESIS_HASH, 'workspace.created');
    const e2 = makeEntry(2, e1.hash, 'member.added');
    const e3 = makeEntry(3, e2.hash, 'workspace.updated');
    expect(verifyAuditChain([e1, e2, e3])).toEqual({ valid: true, checked: 3 });
  });

  it('detects tampered fields, broken links, and missing entries', () => {
    const e1 = makeEntry(1, AUDIT_GENESIS_HASH, 'workspace.created');
    const e2 = makeEntry(2, e1.hash, 'member.added');
    const e3 = makeEntry(3, e2.hash, 'workspace.updated');

    const tampered = [{ ...e1 }, { ...e2, details: 'forged' }, { ...e3 }];
    expect(verifyAuditChain(tampered)).toMatchObject({
      valid: false,
      brokenAtSeq: 2,
      reason: 'entry hash mismatch',
    });

    const missing = [e1, e3];
    expect(verifyAuditChain(missing)).toMatchObject({
      valid: false,
      brokenAtSeq: 3,
    });
  });
});

describe('Phase 1 Enterprise Feature Flags', () => {
  it('keeps incomplete/experimental enterprise modules OFF by default', () => {
    const defaults = getDefaultSystemSettings();
    for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as Array<
      keyof typeof DEFAULT_FEATURE_FLAGS
    >) {
      expect(isFeatureEnabled(defaults, key)).toBe(false);
    }
    expect(
      isFeatureEnabled({ ...defaults, featureFlags: { playground: true } }, 'playground')
    ).toBe(true);
  });
});
