'use client';

import React, { useMemo, useState } from 'react';
import type { AdminAuditLogRow, UsageLogRow } from '@/types';

interface AdminLogsTabProps {
  usageLogs: UsageLogRow[];
  adminLogs: AdminAuditLogRow[];
}

export default function AdminLogsTab({ usageLogs, adminLogs }: AdminLogsTabProps) {
  const [filter, setFilter] = useState<'all' | 'generate-demo' | 'ask-ai' | 'errors'>('all');

  const filteredUsage = useMemo(() => {
    return usageLogs.filter((l) => {
      if (filter === 'all') return true;
      if (filter === 'errors') return !l.ok;
      return l.tool === filter;
    });
  }, [usageLogs, filter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#F5F7FB]">AI Usage Logs</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'generate-demo', 'ask-ai', 'errors'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                  filter === f
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white border-indigo-400/60'
                    : 'bg-[#05070E] text-[#94A3B8] border-white/[0.08] hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-white/[0.06] pr-1">
          {filteredUsage.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-8 text-center">No matching usage events.</p>
          ) : (
            filteredUsage.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${log.ok ? 'bg-emerald-400' : 'bg-rose-400'}`}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F5F7FB] truncate">
                      {log.tool} <span className="font-mono font-normal text-[#94A3B8]">· {log.provider}</span>
                    </p>
                    <p className="text-[11px] text-[#94A3B8] truncate font-mono">{log.userId}</p>
                  </div>
                </div>
                <span className="text-[11px] text-[#94A3B8] shrink-0">
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#F5F7FB]">Admin Audit Trail</h2>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-white/[0.06] pr-1">
          {adminLogs.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-8 text-center">No admin changes recorded yet.</p>
          ) : (
            adminLogs.map((log) => (
              <div key={log.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#93C5FD] font-mono">{log.action}</span>
                  <span className="text-[11px] text-[#94A3B8]">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[#E2E8F0]">
                  <span className="text-[#94A3B8]">{log.actorEmail} →</span> {log.target}
                </p>
                <p className="text-[11px] text-[#94A3B8] font-mono">{log.details}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
