'use client';

import React from 'react';
import { BarChart3, Gauge } from 'lucide-react';

export interface ProviderBudgetItem {
  provider: string;
  used: number;
  limit: number;
  pct: number;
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
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
      {/* Daily Provider Budgets */}
      <section className="lg:col-span-5 rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#F5F7FB] flex items-center gap-2">
            <Gauge className="w-4 h-4 text-cyan-300" />
            Daily Provider Budgets (UTC)
          </h3>
          <p className="text-xs text-[#94A3B8]">
            Shared caps across all routes, retries, fallbacks &amp; intent routing.
          </p>
        </div>
        <div className="space-y-3.5">
          {providerBudgets.map((b) => {
            const barColor =
              b.pct >= 90 ? 'bg-rose-400' : b.pct >= 70 ? 'bg-amber-400' : 'bg-emerald-400';
            return (
              <div key={b.provider} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-[0.06em] text-[#E2E8F0]">
                    {b.provider}
                  </span>
                  <span className="font-mono text-[#94A3B8]">
                    {b.used} / {b.limit} ({b.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${b.pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Per-Skill Telemetry */}
      <section className="lg:col-span-7 rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#F5F7FB] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-300" />
            Tool &amp; Skill Telemetry (Recent 500 Events)
          </h3>
          <p className="text-xs text-[#94A3B8]">
            Run volume, error rate, and token usage aggregated per tool.
          </p>
        </div>
        {skillStats.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">No usage events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                  <th className="py-2 pr-3">Tool / Skill</th>
                  <th className="py-2 pr-3 text-right">Runs</th>
                  <th className="py-2 pr-3 text-right">Errors</th>
                  <th className="py-2 text-right">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-[#E2E8F0]">
                {skillStats.map((s) => {
                  const errRate = s.runs > 0 ? Math.round((s.errors / s.runs) * 100) : 0;
                  return (
                    <tr key={s.tool}>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{s.tool}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{s.runs}</td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono ${
                          s.errors > 0 ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {s.errors} ({errRate}%)
                      </td>
                      <td className="py-2.5 text-right font-mono text-cyan-300">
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
