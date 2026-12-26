'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Loader2,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type {
  AdminAuditLogRow,
  AdminUserRow,
  SystemSettings,
  UsageLogRow,
  UserPlan,
  UserRole,
} from '@/types';
import { useAuth } from '@/components/features/auth/AuthContext';
import AdminUsersTab from '@/components/features/admin/AdminUsersTab';
import AdminControlsTab from '@/components/features/admin/AdminControlsTab';
import AdminGovernancePanel, {
  type ProviderBudgetItem,
  type SkillStatItem,
} from '@/components/features/admin/AdminGovernancePanel';
import WorkspaceError from '@/components/ui/WorkspaceError';
import { navigateWithDocumentPolicy } from '@/components/layout/DocumentPolicyBoundary';
import AdminLogsTab from '@/components/features/admin/AdminLogsTab';

type AdminTab = 'users' | 'controls' | 'logs';

interface OverviewPayload {
  kpis: {
    totalUsers: number;
    activeToday: number;
    totalPreviews: number;
    totalUsageEvents: number;
    errorEvents: number;
  };
  providerBudgets?: ProviderBudgetItem[];
  skillStats?: SkillStatItem[];
  settings: SystemSettings;
  health: {
    firebase: boolean;
    upstash: boolean;
    sentry: boolean;
    groq: boolean;
    gemini: boolean;
    openrouter: boolean;
    smtp: boolean;
    fastApiConfigured: boolean;
    fastApiHealthy: boolean;
  };
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const { profile, loading, sessionError, sessionExpired, expireSession, refreshSession } =
    useAuth();
  const [tab, setTab] = useState<AdminTab>('users');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLogRow[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminAuditLogRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [actionPending, setActionPending] = useState(false);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      if (signal?.aborted) return;
      setBusy(true);
      setError('');
      try {
        const responses = await Promise.all([
          fetch('/api/admin/overview', { cache: 'no-store', signal }),
          fetch('/api/admin/users', { cache: 'no-store', signal }),
          fetch('/api/admin/logs', { cache: 'no-store', signal }),
        ]);
        if (signal?.aborted) return;
        if (responses.some((res) => res.status === 401)) {
          expireSession();
          return;
        }
        if (responses.some((res) => res.status === 403)) {
          setForbidden(true);
          setError('Admin access required.');
          return;
        }
        if (responses.some((res) => !res.ok)) throw new Error('Admin data unavailable');
        const [ovRes, uRes, lRes] = responses;
        const [ov, u, l] = await Promise.all([
          ovRes.json() as Promise<OverviewPayload>,
          uRes.json() as Promise<{ users: AdminUserRow[] }>,
          lRes.json() as Promise<{ usageLogs: UsageLogRow[]; adminLogs: AdminAuditLogRow[] }>,
        ]);
        if (signal?.aborted) return;
        if (
          !ov?.kpis ||
          !ov.settings ||
          !ov.health ||
          !Array.isArray(u?.users) ||
          !Array.isArray(l?.usageLogs) ||
          !Array.isArray(l?.adminLogs)
        ) {
          throw new Error('Invalid admin response');
        }
        setForbidden(false);
        setOverview(ov);
        setUsers(u.users);
        setUsageLogs(l.usageLogs);
        setAdminLogs(l.adminLogs);
      } catch {
        if (!signal?.aborted) setError('Could not load admin telemetry right now.');
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [expireSession]
  );

  const uid = profile?.uid;
  const role = profile?.role;
  useEffect(() => {
    if (loading || (!uid && sessionError)) return;
    if (!uid) {
      router.replace(sessionExpired ? '/login?next=/admin&expired=1' : '/login?next=/admin');
      return;
    }
    if (role !== 'admin') {
      navigateWithDocumentPolicy('/dashboard', 'replace');
      return;
    }
    const controller = new AbortController();
    queueMicrotask(() => void loadAll(controller.signal));
    return () => controller.abort();
  }, [loading, uid, role, router, loadAll, sessionError, sessionExpired]);

  const update = async (endpoint: string, payload: object, failure: string) => {
    setActionError('');
    setActionPending(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.status === 401) {
        expireSession();
        return false;
      }
      if (response.status === 403) {
        setForbidden(true);
        setError('Admin access required.');
        return false;
      }
      if (!response.ok) {
        const responseBody = (await response.json().catch(() => null)) as { error?: string } | null;
        setActionError(responseBody?.error || failure);
        return false;
      }
      await loadAll();
      return true;
    } catch {
      setActionError(failure);
      return false;
    } finally {
      setActionPending(false);
    }
  };

  const handleUpdateUser = (payload: {
    uid: string;
    role?: UserRole;
    plan?: UserPlan;
    disabled?: boolean;
  }) => update('/api/admin/users', payload, 'Could not update user. Please try again.');

  const handleSaveSettings = (patch: Partial<SystemSettings>) =>
    update('/api/admin/settings', patch, 'Could not update settings. Please try again.');

  if (!profile && sessionError) {
    return <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />;
  }

  if (loading || !profile || profile.role !== 'admin') {
    return (
      <div className="flex-1 flex items-center justify-center text-[#4F6E79] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Verifying admin access...
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Crisp 48px Aurora Porcelain workspace bar */}
      <div className="h-12 px-4 sm:px-5 border-b border-slate-200/80 porcelain-sidebar flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <h1 className="text-[13px] font-semibold text-[#07212B] truncate">Admin Console</h1>
          <span className="hidden lg:inline text-[12px] text-[#5B7883] truncate">
            · Astras AI Operations
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-[10px] font-medium text-emerald-700 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Live
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || actionPending}
            onClick={() => void loadAll()}
            className="px-3 py-1.5 rounded-lg border border-[#07212B]/10 bg-white hover:border-[#0C7C92]/45 text-xs font-medium text-[#31525E] hover:text-[#07212B] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Link
            href="/dashboard"
            className="px-3 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            My Dashboard
          </Link>
        </div>
      </div>

      {/* Pinned hairline section tabs */}
      <div className="px-4 sm:px-5 border-b border-[#07212B]/10 bg-white shrink-0">
        <div
          role="tablist"
          aria-label="Admin sections"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {[
            {
              id: 'users' as const,
              label: overview && !forbidden ? `Users (${users.length})` : 'Users',
              icon: Users,
            },
            { id: 'controls' as const, label: 'Controls & Health', icon: SlidersHorizontal },
            { id: 'logs' as const, label: 'Logs & Audit Trail', icon: ScrollText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border-b-2 -mb-px ${
                  active
                    ? 'border-[#07212B] text-[#07212B]'
                    : 'border-transparent text-[#4F6E79] hover:text-[#07212B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable workspace body */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#EFF5F7]/70">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 space-y-5">
          {error && <WorkspaceError message={error} />}
          {actionError && <WorkspaceError message={actionError} />}
          {sessionError && (
            <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />
          )}

          {overview && !forbidden && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                {
                  label: 'Total Users',
                  value: overview.kpis.totalUsers,
                  tone: 'text-slate-900',
                  variant: 'porcelain-sky',
                },
                {
                  label: 'Active Today',
                  value: overview.kpis.activeToday,
                  tone: 'text-sky-700',
                  variant: 'porcelain-mint',
                },
                {
                  label: 'Saved Previews',
                  value: overview.kpis.totalPreviews,
                  tone: 'text-slate-900',
                  variant: 'porcelain-amber',
                },
                {
                  label: 'AI Events (recent)',
                  value: overview.kpis.totalUsageEvents,
                  tone: 'text-emerald-700',
                  variant: 'porcelain-mint',
                },
                {
                  label: 'Errors (recent)',
                  value: overview.kpis.errorEvents,
                  tone: overview.kpis.errorEvents > 0 ? 'text-rose-700' : 'text-slate-500',
                  variant: 'porcelain-sky',
                },
              ].map((k) => (
                <div key={k.label} className={`rounded-2xl px-4 py-3.5 space-y-1 ${k.variant}`}>
                  <p className="text-[11px] text-slate-500 font-medium">{k.label}</p>
                  <p className={`text-2xl font-semibold tracking-tight ${k.tone}`}>{k.value}</p>
                </div>
              ))}
            </div>
          )}

          {busy && !overview ? (
            <div
              role="status"
              className="py-16 text-center text-sm text-[#4F6E79] flex items-center justify-center gap-2"
            >
              <Activity className="w-4 h-4 animate-pulse" />
              Loading telemetry...
            </div>
          ) : overview && !forbidden ? (
            <fieldset disabled={busy || actionPending} className="min-w-0 space-y-5">
              {tab === 'users' && (
                <AdminUsersTab
                  users={users}
                  currentAdminUid={profile.uid}
                  onUpdateUser={handleUpdateUser}
                />
              )}
              {tab === 'controls' && overview && (
                <>
                  <AdminControlsTab
                    settings={overview.settings}
                    health={overview.health}
                    onSaveSettings={handleSaveSettings}
                  />
                  <AdminGovernancePanel
                    providerBudgets={overview.providerBudgets ?? []}
                    skillStats={overview.skillStats ?? []}
                  />
                </>
              )}
              {tab === 'logs' && <AdminLogsTab usageLogs={usageLogs} adminLogs={adminLogs} />}
            </fieldset>
          ) : null}
        </div>
      </div>
    </div>
  );
}
