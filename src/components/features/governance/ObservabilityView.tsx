'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';

interface BudgetRow {
  provider: string;
  used: number;
  limit: number;
  pct: number;
  softLimited?: boolean;
  autoMaintenance?: boolean;
  tokensUsed?: number;
  storageMode?: string;
}

interface LatencySnapshot {
  count: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  avgMs?: number;
}

interface SnapshotPayload {
  capturedAt: string;
  freeOnlyMode: boolean;
  killSwitchActive?: boolean;
  distributedRedisConfigured: boolean;
  qstashConfigured: boolean;
  actualCostUsd: number | null;
  costStatus?: 'policy_free_only' | 'estimated' | 'unknown';
  currency?: 'USD';
  configuredProvidersCount: number;
  budgets: BudgetRow[];
  latency?: LatencySnapshot;
}

const COST_STATUS_LABEL: Record<NonNullable<SnapshotPayload['costStatus']>, string> = {
  policy_free_only: 'Free-Only Policy (Billing Unverified)',
  estimated: 'Estimated',
  unknown: 'Unknown',
};

export function ObservabilityView() {
  const { profile, loading: authLoading } = useAuth();
  const [data, setData] = useState<SnapshotPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!profile) {
      setData(null);
      setError('Sign in to view live telemetry.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/observability/snapshot', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as SnapshotPayload & { error?: string };
      if (!res.ok) {
        setError(
          json.error ||
            (res.status === 403
              ? 'Admin access is required to view global platform telemetry.'
              : `Sign in to view live telemetry (HTTP ${res.status}).`)
        );
        setData(null);
      } else {
        setData(json);
      }
    } catch {
      setError('Unable to fetch observability snapshot.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    fetch('/api/observability/snapshot', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as SnapshotPayload & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(
            json.error ||
              (res.status === 403
                ? 'Admin access is required to view global platform telemetry.'
                : `Sign in to view live telemetry (HTTP ${res.status}).`)
          );
          setData(null);
        } else {
          setData(json);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Unable to fetch observability snapshot.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  const effectiveLoading = authLoading || (Boolean(profile) && loading);
  const effectiveError = !authLoading && !profile ? 'Sign in to view live telemetry.' : error;
  const visibleData = profile ? data : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Activity className="h-4 w-4 text-[#0C7C92]" />
          Live Free-Tier FinOps &amp; Provider Health
          {visibleData && typeof visibleData.killSwitchActive === 'boolean' && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                visibleData.killSwitchActive
                  ? 'border border-rose-600/25 bg-rose-600/10 text-rose-700'
                  : 'bg-[#0C7C92]/10 text-[#0C7C92]'
              }`}
            >
              {visibleData.killSwitchActive ? 'Kill Switch: ACTIVE' : 'Kill Switch: Off'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={effectiveLoading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${effectiveLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {effectiveError && (
        <div className="rounded-2xl border border-[#C97A1B]/30 bg-[#C97A1B]/10 p-4 text-sm text-[#07212B]">
          {effectiveError}
        </div>
      )}

      {visibleData && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">
                Actual Spend ({visibleData.currency ?? 'USD'})
              </p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#0C7C92]">
                {visibleData.actualCostUsd === null
                  ? 'Untracked'
                  : `$${visibleData.actualCostUsd.toFixed(2)}`}
              </p>
              {visibleData.costStatus && (
                <p className="mt-1 text-[11px] font-medium text-[#3A535E]">
                  Status: {COST_STATUS_LABEL[visibleData.costStatus]}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">Free-Only Lock</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {visibleData.freeOnlyMode ? 'ON' : 'OFF'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">
                Redis Distributed
              </p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {visibleData.distributedRedisConfigured ? 'Yes' : 'Local'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">QStash Queue</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {visibleData.qstashConfigured ? 'Ready' : 'Off'}
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
            <h2 className="text-sm font-semibold text-[#07212B]">
              Daily Provider Utilization (Captured{' '}
              {new Date(visibleData.capturedAt).toLocaleTimeString()})
            </h2>
            <div className="mt-4 space-y-3">
              {visibleData.budgets.map((b) => (
                <div key={b.provider} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold uppercase text-[#07212B]">
                      {b.provider}{' '}
                      <span className="font-normal normal-case text-[#4B6470]">
                        ({b.storageMode ?? 'local-fallback'})
                      </span>
                    </span>
                    <span className="font-mono text-[#3A535E]">
                      {b.used} / {b.limit} calls ({b.pct}%) · {b.tokensUsed ?? 0} tok
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EDF4F6]">
                    <div
                      className={`h-full rounded-full ${
                        b.autoMaintenance
                          ? 'bg-rose-600'
                          : b.softLimited
                            ? 'bg-amber-500'
                            : 'bg-[#0C7C92]'
                      }`}
                      style={{ width: `${Math.min(100, b.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {visibleData.latency && (
            <section className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#07212B]">
                  Request Latency Percentiles
                </h2>
                <span className="text-xs text-[#4B6470]">
                  Samples: <strong className="text-[#07212B]">{visibleData.latency.count}</strong>
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#4B6470]">Count</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#07212B]">
                    {visibleData.latency.count}
                  </p>
                </div>
                <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#4B6470]">P50</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#0C7C92]">
                    {visibleData.latency.count > 0 ? `${visibleData.latency.p50Ms} ms` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#4B6470]">P95</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#07212B]">
                    {visibleData.latency.count > 0 ? `${visibleData.latency.p95Ms} ms` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#4B6470]">P99</p>
                  <p className="mt-1 font-display text-xl font-semibold text-[#07212B]">
                    {visibleData.latency.count > 0 ? `${visibleData.latency.p99Ms} ms` : '—'}
                  </p>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
