'use client';

import React, { useMemo, useState } from 'react';
import { Loader2, Search, ShieldAlert, UserCheck } from 'lucide-react';
import type { AdminUserRow, UserPlan, UserRole } from '@/types';

interface AdminUsersTabProps {
  users: AdminUserRow[];
  currentAdminUid: string;
  onUpdateUser: (payload: {
    uid: string;
    role?: UserRole;
    plan?: UserPlan;
    disabled?: boolean;
  }) => Promise<boolean>;
}

export default function AdminUsersTab({
  users,
  currentAdminUid,
  onUpdateUser,
}: AdminUsersTabProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchQ =
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.company.toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [users, query, roleFilter]);

  const mutate = async (payload: {
    uid: string;
    role?: UserRole;
    plan?: UserPlan;
    disabled?: boolean;
  }) => {
    setBusyUid(payload.uid);
    try {
      await onUpdateUser(payload);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Users &amp; Access Control</h2>
          <p className="text-xs text-[#475569]">
            Showing {filtered.length} of {users.length} accounts. Changes apply immediately and are
            logged.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search users"
              placeholder="Search name, email, company..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-white border border-slate-900/[0.1] text-xs text-[#0F172A] placeholder:text-[#475569]/60 focus:outline-none focus:border-[#60A5FA]"
            />
          </div>
          {(['all', 'user', 'client', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize border transition-colors ${
                roleFilter === r
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white border-indigo-400/60'
                  : 'bg-white text-[#475569] border-slate-900/[0.1] hover:text-[#0F172A]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-900/[0.08] text-[#475569] uppercase tracking-wider text-[10px]">
              <th className="py-3 pr-4">User</th>
              <th className="py-3 pr-4">Details</th>
              <th className="py-3 pr-4">Role</th>
              <th className="py-3 pr-4">Plan</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-900/[0.08]">
            {filtered.map((u) => {
              const isSelf = u.uid === currentAdminUid;
              const isBusy = busyUid === u.uid;
              return (
                <tr key={u.uid} className="hover:bg-slate-900/[0.03]">
                  <td className="py-3.5 pr-4">
                    <p className="font-semibold text-[#0F172A]">{u.displayName || 'Unnamed'}</p>
                    <p className="text-[#475569]">{u.email}</p>
                    {isSelf && (
                      <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-700">
                        You
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 pr-4 text-[#334155] space-y-0.5">
                    <p>{u.company || '—'}</p>
                    <p className="text-[#475569]">
                      {[u.useCase, u.industry, u.phone].filter(Boolean).join(' · ') ||
                        'No extra details'}
                    </p>
                  </td>
                  <td className="py-3.5 pr-4">
                    <select
                      aria-label={`Role for ${u.email}`}
                      disabled={isSelf || isBusy}
                      value={u.role}
                      onChange={(e) =>
                        void mutate({ uid: u.uid, role: e.target.value as UserRole })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-900/[0.1] text-xs text-[#0F172A] disabled:opacity-50"
                    >
                      <option value="user">user</option>
                      <option value="client">client</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="py-3.5 pr-4">
                    <select
                      aria-label={`Plan for ${u.email}`}
                      disabled={isBusy}
                      value={u.plan}
                      onChange={(e) =>
                        void mutate({ uid: u.uid, plan: e.target.value as UserPlan })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-900/[0.1] text-xs text-[#0F172A] disabled:opacity-50"
                    >
                      <option value="free">free</option>
                      <option value="pro">pro</option>
                    </select>
                  </td>
                  <td className="py-3.5 pr-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        u.disabled
                          ? 'bg-rose-500/15 text-rose-700 border border-rose-500/30'
                          : 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                      }`}
                    >
                      {u.disabled ? 'Suspended' : 'Active'}
                    </span>
                  </td>
                  <td className="py-3.5 text-right">
                    <button
                      type="button"
                      disabled={isSelf || isBusy}
                      onClick={() => void mutate({ uid: u.uid, disabled: !u.disabled })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 border disabled:opacity-40 transition-colors ${
                        u.disabled
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : u.disabled ? (
                        <UserCheck className="w-3 h-3" />
                      ) : (
                        <ShieldAlert className="w-3 h-3" />
                      )}
                      {u.disabled ? 'Restore' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
