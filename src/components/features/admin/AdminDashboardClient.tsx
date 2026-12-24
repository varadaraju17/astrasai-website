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
  const { profile, loading } = useAuth();
  const [tab, setTab] = useState<AdminTab>('users');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLogRow[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminAuditLogRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [ovRes, uRes, lRes] = await Promise.all([
        fetch('/api/admin/overview', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/logs', { cache: 'no-store' }),
      ]);
      if (ovRes.status === 403) {
        setError('Admin access required.');
        return;
      }
      if (!ovRes.ok || !uRes.ok || !lRes.ok) {
        setError('Could not load admin telemetry right now.');
        return;
      }
      const [ov, u, l] = await Promise.all([
        ovRes.json() as Promise<OverviewPayload>,
        uRes.json() as Promise<{ users: AdminUserRow[] }>,
        lRes.json() as Promise<{ usageLogs: UsageLogRow[]; adminLogs: AdminAuditLogRow[] }>,
      ]);
      setOverview(ov);
      setUsers(u.users || []);
      setUsageLogs(l.usageLogs || []);
      setAdminLogs(l.adminLogs || []);
    } catch {
      setError('Network error loading admin data.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!profile) {
      router.replace('/login?next=/admin');
      return;
    }
    if (profile.role !== 'admin') {
      router.replace('/dashboard');
      return;
    }
    let active = true;
    Promise.all([
      fetch('/api/admin/overview', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/admin/users', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/admin/logs', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([ov, u, l]) => {
        if (!active) return;
        if (ov) setOverview(ov as OverviewPayload);
        if (u?.users) setUsers((u as { users: AdminUserRow[] }).users);
        if (l) {
          const logs = l as { usageLogs: UsageLogRow[]; adminLogs: AdminAuditLogRow[] };
          setUsageLogs(logs.usageLogs || []);
          setAdminLogs(logs.adminLogs || []);
        }
      })
      .catch(() => {
        if (active) setError('Network error loading admin data.');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [loading, profile, router]);

  const handleUpdateUser = async (payload: {
    uid: string;
    role?: UserRole;
    plan?: UserPlan;
    disabled?: boolean;
  }) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not update user.');
      return;
    }
    await loadAll();
  };

  const handleSaveSettings = async (patch: Partial<SystemSettings>) => {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not update settings.');
      return;
    }
    await loadAll();
  };

  if (loading || !profile || profile.role !== 'admin') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-[#94A3B8] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Verifying admin access...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-[26px] border border-emerald-500/25 bg-gradient-to-br from-[#0B101C] via-[#0B1520] to-[#081018] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin Control Center
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F7FB] tracking-tight">
            Astras AI Operations
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Manage users, quotas, kill switches, live service health, and audit logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadAll()}
            className="px-4 py-2 rounded-xl border border-white/[0.12] hover:border-[#60A5FA]/50 text-xs font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            href="/dashboard"
            className="aurora-btn px-4 py-2 rounded-xl text-xs font-semibold"
          >
            My Dashboard
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Users', value: overview.kpis.totalUsers, tone: 'text-[#F5F7FB]' },
            { label: 'Active Today', value: overview.kpis.activeToday, tone: 'text-[#93C5FD]' },
            { label: 'Saved Previews', value: overview.kpis.totalPreviews, tone: 'text-[#F5F7FB]' },
            { label: 'AI Events (recent)', value: overview.kpis.totalUsageEvents, tone: 'text-emerald-300' },
            { label: 'Errors (recent)', value: overview.kpis.errorEvents, tone: overview.kpis.errorEvents > 0 ? 'text-rose-300' : 'text-[#94A3B8]' },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-white/[0.08] bg-[#0B101C] p-5 space-y-1">
              <p className="text-[11px] text-[#94A3B8] font-medium">{k.label}</p>
              <p className={`text-2xl font-bold ${k.tone}`}>{k.value}</p>
            </div>
          ))}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl border border-white/[0.08] bg-[#0B101C]"
      >
        {[
          { id: 'users' as const, label: `Users (${users.length})`, icon: Users },
          { id: 'controls' as const, label: 'Controls & Health', icon: SlidersHorizontal },
          { id: 'logs' as const, label: 'Logs & Audit Trail', icon: ScrollText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                tab === item.id
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.35)]'
                  : 'text-[#94A3B8] hover:text-[#F5F7FB] hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {busy && !overview ? (
        <div className="py-12 text-center text-sm text-[#94A3B8] flex items-center justify-center gap-2">
          <Activity className="w-4 h-4 animate-pulse" />
          Loading telemetry...
        </div>
      ) : (
        <>
          {tab === 'users' && (
            <AdminUsersTab
              users={users}
              currentAdminUid={profile.uid}
              onUpdateUser={handleUpdateUser}
            />
          )}
          {tab === 'controls' && overview && (
            <AdminControlsTab
              settings={overview.settings}
              health={overview.health}
              onSaveSettings={handleSaveSettings}
            />
          )}
          {tab === 'logs' && <AdminLogsTab usageLogs={usageLogs} adminLogs={adminLogs} />}
        </>
      )}
    </div>
  );
}
