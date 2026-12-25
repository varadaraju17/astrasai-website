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

  const tokenTotals = useMemo(() => {
    let prompt = 0;
    let completion = 0;
    let total = 0;
    let trackedCount = 0;
    for (const l of filteredUsage) {
      if (typeof l.totalTokens === 'number' && l.totalTokens > 0) {
        prompt += l.promptTokens ?? 0;
        completion += l.completionTokens ?? 0;
        total += l.totalTokens;
        trackedCount += 1;
      }
    }
    return { prompt, completion, total, trackedCount };
  }, [filteredUsage]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#0F172A]">AI Usage Logs</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'generate-demo', 'ask-ai', 'errors'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                  filter === f
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white border-indigo-400/60'
                    : 'bg-white text-[#475569] border-slate-900/[0.08] hover:text-[#0F172A]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {tokenTotals.trackedCount > 0 && (
          <div className="px-3.5 py-2 rounded-xl border border-slate-900/[0.08] bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#475569]">Tracked ({tokenTotals.trackedCount} runs)</span>
            <span className="text-[#334155]">
              <strong className="text-cyan-700">{tokenTotals.total.toLocaleString('en-IN')}</strong>{' '}
              tokens ({tokenTotals.prompt.toLocaleString('en-IN')} in ·{' '}
              {tokenTotals.completion.toLocaleString('en-IN')} out)
            </span>
          </div>
        )}
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-900/[0.08] pr-1">
          {filteredUsage.length === 0 ? (
            <p className="text-xs text-[#475569] py-8 text-center">No matching usage events.</p>
          ) : (
            filteredUsage.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${log.ok ? 'bg-emerald-400' : 'bg-rose-400'}`}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F172A] truncate">
                      {log.tool}{' '}
                      <span className="font-mono font-normal text-[#475569]">· {log.provider}</span>
                    </p>
                    <p className="text-[11px] text-[#475569] truncate font-mono">{log.userId}</p>
                    {typeof log.totalTokens === 'number' && log.totalTokens > 0 && (
                      <p className="text-[10px] font-mono text-cyan-700 mt-0.5">
                        {log.totalTokens.toLocaleString('en-IN')} tok (
                        {(log.promptTokens ?? 0).toLocaleString('en-IN')} in ·{' '}
                        {(log.completionTokens ?? 0).toLocaleString('en-IN')} out)
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-[#475569] shrink-0">
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#0F172A]">Admin Audit Trail</h2>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-900/[0.08] pr-1">
          {adminLogs.length === 0 ? (
            <p className="text-xs text-[#475569] py-8 text-center">
              No admin changes recorded yet.
            </p>
          ) : (
            adminLogs.map((log) => (
              <div key={log.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#4F46E5] font-mono">{log.action}</span>
                  <span className="text-[11px] text-[#475569]">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[#334155]">
                  <span className="text-[#475569]">{log.actorEmail} →</span> {log.target}
                </p>
                <p className="text-[11px] text-[#475569] font-mono">{log.details}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
