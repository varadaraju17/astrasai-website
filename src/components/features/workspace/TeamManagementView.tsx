'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type {
  WorkspaceAuditEntry,
  WorkspaceMemberRecord,
  WorkspaceRole,
} from '@/lib/workspace/types';

interface WorkspaceSummaryItem {
  workspace: {
    id: string;
    orgId: string;
    name: string;
    description: string;
    quota: { maxDailyRuns: number; maxMembers: number; confidentialOnly: boolean };
  };
  role: WorkspaceRole;
}

export function TeamManagementView() {
  const { profile, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummaryItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [auditEntries, setAuditEntries] = useState<WorkspaceAuditEntry[]>([]);
  const [auditValid, setAuditValid] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [newWsName, setNewWsName] = useState('');
  const [newWsConfidential, setNewWsConfidential] = useState(false);
  const [creating, setCreating] = useState(false);

  const [memberUid, setMemberUid] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'admin' | 'editor' | 'viewer'>('editor');
  const [addingMember, setAddingMember] = useState(false);

  const loadWorkspaces = useCallback(async () => {
    if (!profile) {
      setWorkspaces([]);
      setSelectedId('');
      setError('Sign in to manage enterprise workspaces.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/workspaces', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as {
        workspaces?: WorkspaceSummaryItem[];
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || 'Sign in to manage enterprise workspaces.');
        setWorkspaces([]);
        return;
      }
      const list = data?.workspaces ?? [];
      setWorkspaces(list);
      setSelectedId((prev) =>
        prev && list.some((w) => w.workspace.id === prev) ? prev : (list[0]?.workspace.id ?? '')
      );
    } catch {
      setError('Unable to load workspaces right now.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  const loadDetails = useCallback(async (wsId: string) => {
    if (!wsId) {
      setMembers([]);
      setAuditEntries([]);
      setAuditValid(null);
      return;
    }
    try {
      const [mRes, aRes] = await Promise.all([
        fetch(`/api/workspaces/${wsId}/members`, { cache: 'no-store' }),
        fetch(`/api/workspaces/${wsId}/audit?limit=30`, { cache: 'no-store' }),
      ]);
      if (mRes.ok) {
        const md = (await mRes.json()) as { members?: WorkspaceMemberRecord[] };
        setMembers(md.members ?? []);
      }
      if (aRes.ok) {
        const ad = (await aRes.json()) as { entries?: WorkspaceAuditEntry[]; valid?: boolean };
        setAuditEntries(ad.entries ?? []);
        setAuditValid(typeof ad.valid === 'boolean' ? ad.valid : null);
      } else {
        setAuditEntries([]);
        setAuditValid(null);
      }
    } catch {
      setError('Unable to load workspace members or audit log.');
    }
  }, []);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    fetch('/api/workspaces', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as {
          workspaces?: WorkspaceSummaryItem[];
          error?: string;
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError(data?.error || 'Sign in to manage enterprise workspaces.');
          setWorkspaces([]);
          return;
        }
        const list = data?.workspaces ?? [];
        setError('');
        setWorkspaces(list);
        setSelectedId((prev) =>
          prev && list.some((w) => w.workspace.id === prev) ? prev : (list[0]?.workspace.id ?? '')
        );
      })
      .catch(() => {
        if (active) setError('Unable to load workspaces right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    Promise.all([
      fetch(`/api/workspaces/${selectedId}/members`, { cache: 'no-store' }),
      fetch(`/api/workspaces/${selectedId}/audit?limit=30`, { cache: 'no-store' }),
    ])
      .then(async ([mRes, aRes]) => {
        if (!active) return;
        if (mRes.ok) {
          const md = (await mRes.json()) as { members?: WorkspaceMemberRecord[] };
          setMembers(md.members ?? []);
        }
        if (aRes.ok) {
          const ad = (await aRes.json()) as { entries?: WorkspaceAuditEntry[]; valid?: boolean };
          setAuditEntries(ad.entries ?? []);
          setAuditValid(typeof ad.valid === 'boolean' ? ad.valid : null);
        } else {
          setAuditEntries([]);
          setAuditValid(null);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load workspace members or audit log.');
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreating(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newWsName.trim(), confidentialOnly: newWsConfidential }),
      });
      const data = (await res.json().catch(() => null)) as {
        workspace?: { id: string };
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || 'Could not create workspace.');
        return;
      }
      setNewWsName('');
      setNewWsConfidential(false);
      setStatusMsg('Workspace created.');
      await loadWorkspaces();
      if (data?.workspace?.id) setSelectedId(data.workspace.id);
    } finally {
      setCreating(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !memberEmail.trim()) return;
    setAddingMember(true);
    setError('');
    setStatusMsg('');
    try {
      const payload: { email: string; role: 'admin' | 'editor' | 'viewer'; userId?: string } = {
        email: memberEmail.trim(),
        role: memberRole,
      };
      if (memberUid.trim()) payload.userId = memberUid.trim();
      const res = await fetch(`/api/workspaces/${selectedId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error || 'Could not add or update member.');
        return;
      }
      setMemberUid('');
      setMemberEmail('');
      setStatusMsg('Member saved and recorded in audit log.');
      await loadDetails(selectedId);
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(targetUserId: string) {
    if (!selectedId) return;
    setError('');
    setStatusMsg('');
    const res = await fetch(`/api/workspaces/${selectedId}/members`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: targetUserId }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(data?.error || 'Could not remove member.');
      return;
    }
    setStatusMsg('Member removed.');
    await loadDetails(selectedId);
  }

  const visibleWorkspaces = profile ? workspaces : [];
  const effectiveLoading = authLoading || (Boolean(profile) && loading);
  const effectiveError =
    !authLoading && !profile ? 'Sign in to manage enterprise workspaces.' : error;
  const active = visibleWorkspaces.find((w) => w.workspace.id === selectedId) ?? null;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
            <Users className="h-4 w-4 text-[#0C7C92]" />
            Enterprise Workspaces
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspaces()}
            disabled={effectiveLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 bg-white px-2.5 py-1 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${effectiveLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {effectiveError && (
          <p className="mt-3 rounded-xl border border-[#C97A1B]/30 bg-[#C97A1B]/10 px-3 py-2 text-xs text-[#9A5B10]">
            {effectiveError}
          </p>
        )}
        {statusMsg && (
          <p className="mt-3 rounded-xl border border-[#0C7C92]/30 bg-[#0C7C92]/10 px-3 py-2 text-xs text-[#0C7C92]">
            {statusMsg}
          </p>
        )}

        <form onSubmit={handleCreateWorkspace} className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="New workspace name (e.g. Growth Team)"
            maxLength={80}
            className="min-w-[220px] flex-1 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs text-[#07212B]"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-[#3A535E]">
            <input
              type="checkbox"
              checked={newWsConfidential}
              onChange={(e) => setNewWsConfidential(e.target.checked)}
            />
            Confidential-only
          </label>
          <button
            type="submit"
            disabled={creating || !profile || newWsName.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#07212B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A3140] disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Create
          </button>
        </form>

        {effectiveLoading ? (
          <p className="mt-4 flex items-center gap-2 text-xs text-[#3A535E]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading workspaces…
          </p>
        ) : !profile ? null : visibleWorkspaces.length === 0 ? (
          <p className="mt-4 text-xs text-[#3A535E]">
            No enterprise workspaces yet. Create one above to invite teammates and link shared RAG
            knowledge bases.
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {visibleWorkspaces.map((item) => (
              <button
                key={item.workspace.id}
                type="button"
                onClick={() => setSelectedId(item.workspace.id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  selectedId === item.workspace.id
                    ? 'border-[#0C7C92] bg-[#0C7C92]/10 text-[#07212B]'
                    : 'border-[#07212B]/10 bg-[#F7FAFB] text-[#3A535E] hover:bg-white'
                }`}
              >
                <span className="font-semibold">{item.workspace.name}</span>
                <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#0C7C92]">
                  {item.role}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {active && (
        <>
          <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
                <UserPlus className="h-4 w-4 text-[#0C7C92]" />
                Members · {active.workspace.name}
              </div>
              <span className="font-mono text-[11px] text-[#4B6470]">
                ID: {active.workspace.id}
              </span>
            </div>

            <form onSubmit={handleAddMember} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Account email"
                className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs text-[#07212B] sm:col-span-2"
              />
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as 'admin' | 'editor' | 'viewer')}
                className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs text-[#07212B]"
              >
                <option value="viewer">viewer</option>
                <option value="editor">editor</option>
                <option value="admin">admin</option>
              </select>
              <button
                type="submit"
                disabled={addingMember || !memberEmail.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0C7C92] px-3 py-2 text-xs font-semibold text-white hover:bg-[#096476] disabled:opacity-50"
              >
                {addingMember ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                Save Member
              </button>
              <input
                type="text"
                value={memberUid}
                onChange={(e) => setMemberUid(e.target.value)}
                placeholder="Optional Firebase UID (leave blank to auto-resolve from email)"
                className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-1.5 text-[11px] text-[#3A535E] sm:col-span-4"
              />
            </form>

            <div className="mt-4 divide-y divide-[#07212B]/10 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB]">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#07212B]">{m.email || m.userId}</p>
                    <p className="font-mono text-[10px] text-[#4B6470]">UID: {m.userId}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#0C7C92]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#0C7C92]">
                      {m.role}
                    </span>
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(m.userId)}
                        aria-label={`Remove ${m.email || m.userId}`}
                        className="rounded-lg border border-[#07212B]/10 bg-white p-1.5 text-[#BE123C] hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {members.length === 0 && (
                <p className="px-3.5 py-3 text-xs text-[#3A535E]">No members listed yet.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
                <ShieldCheck className="h-4 w-4 text-[#0C7C92]" />
                SHA-256 Audit Ledger (Recent 30)
              </div>
              {auditValid !== null && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    auditValid ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {auditValid ? 'Chain Verified' : 'Chain Mismatch'}
                </span>
              )}
            </div>
            <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-[#07212B]/10 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB]">
              {auditEntries.map((entry) => (
                <div key={entry.id} className="px-3.5 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#07212B]">
                      #{entry.seq} · {entry.action}
                    </span>
                    <span className="font-mono text-[10px] text-[#4B6470]">
                      {entry.createdAt?.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#3A535E]">{entry.details}</p>
                </div>
              ))}
              {auditEntries.length === 0 && (
                <p className="px-3.5 py-3 text-xs text-[#3A535E]">
                  No audit events yet (requires admin/owner audit:read permission).
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
