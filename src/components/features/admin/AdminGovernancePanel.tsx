'use client';

import React from 'react';
import { BarChart3, Gauge } from 'lucide-react';

export interface ProviderBudgetItem {
  provider: string;
  used: number;
  limit: number;
  pct: number;
  storageMode?: 'redis' | 'local-fallback';
}

export interface SkillStatItem {
  tool: string;
  runs: number;
  errors: number;
  tokens: number;
}

export default function AdminGovernancePanel({
  providerBudgets,
  skillStats,
}: {
  providerBudgets: ProviderBudgetItem[];
  skillStats: SkillStatItem[];
}) {
  const usingLocalFallback = providerBudgets.some((b) => b.storageMode === 'local-fallback');
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Daily Provider Budgets — Signature Petrol Panel */}
      <section className="lg:col-span-5 rounded-2xl petrol-panel p-5 sm:p-6 text-white space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#6DE4F2]" />
              Daily Provider Budgets (UTC)
            </h3>
            <p className="text-xs text-[#BDD6DF] mt-0.5">
              Shared caps across all routes, retries &amp; fallbacks.
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#18C4D8]/15 text-[#6DE4F2] border border-[#18C4D8]/30 shrink-0">
            {usingLocalFallback ? 'Local' : 'Redis Synced'}
          </span>
        </div>
        {usingLocalFallback && (
          <p className="px-3 py-2 rounded-lg border border-amber-300/40 bg-amber-500/15 text-[11px] text-amber-100">
            Distributed Redis unavailable — token counters and model cooldowns are currently
            per-instance.
          </p>
        )}
        <div className="space-y-3.5">
          {providerBudgets.map((b) => {
            const barColor =
              b.pct >= 90 ? 'bg-rose-400' : b.pct >= 70 ? 'bg-[#E3A148]' : 'bg-[#18C4D8]';
            return (
              <div key={b.provider} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-[0.06em] text-[#E3F2F6] font-mono">
                    {b.provider}
                  </span>
                  <span className="font-mono text-[#BDD6DF]">
                    {b.used} / {b.limit} ({b.pct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${b.pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Per-Skill Telemetry */}
      <section className="lg:col-span-7 rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-sky-700" />
            Tool &amp; Skill Telemetry (Recent 500 Events)
          </h3>
          <p className="text-xs text-[#475569]">
            Run volume, error rate, and token usage aggregated per tool.
          </p>
        </div>
        {skillStats.length === 0 ? (
          <p className="text-xs text-[#475569]">No usage events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[#475569]">
                  <th className="py-2 pr-3">Tool / Skill</th>
                  <th className="py-2 pr-3 text-right">Runs</th>
                  <th className="py-2 pr-3 text-right">Errors</th>
                  <th className="py-2 text-right">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[#1E293B]">
                {skillStats.map((s) => {
                  const errRate = s.runs > 0 ? Math.round((s.errors / s.runs) * 100) : 0;
                  return (
                    <tr key={s.tool}>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{s.tool}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{s.runs}</td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono ${
                          s.errors > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {s.errors} ({errRate}%)
                      </td>
                      <td className="py-2.5 text-right font-mono text-cyan-700">
                        {s.tokens.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
