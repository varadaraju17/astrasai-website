'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type { WorkflowRunRecord } from '@/lib/v4/workflowStore';
import {
  filterActivityRuns,
  summarizeActivityRuns,
  toActivityRunItem,
  type ActivityRunItem,
  type ActivityStatusFilter,
} from '@/lib/v5/runsActivity';

interface WorkspaceOption {
  workspace: {
    id: string;
    name: string;
  };
  role: string;
}

const STATUS_BADGE: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  running: 'bg-sky-50 text-sky-800 border-sky-200',
  awaiting_approval: 'bg-amber-50 text-amber-800 border-amber-200',
  failed: 'bg-rose-50 text-rose-800 border-rose-200',
  cancelled: 'bg-slate-100 text-slate-700 border-slate-200',
};

const FILTER_OPTIONS: readonly { value: ActivityStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'awaiting_approval', label: 'Awaiting approval' },
  { value: 'running', label: 'Running' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function AgentActivityCenterView() {
  const { profile, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [runs, setRuns] = useState<ActivityRunItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ActivityStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyRunId, setBusyRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRuns = useCallback(
    async (workspaceId?: string) => {
      if (!profile) return;
      setLoading(true);
      setError(null);
      try {
        const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
        const res = await fetch(`/api/workflows/runs${qs}`, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error('Could not load execution history.');
        }
        const data = (await res.json()) as { runs?: WorkflowRunRecord[] };
        const items = (data.runs ?? []).map(toActivityRunItem);
        setRuns(items);
        setSelectedRunId((prev) => (prev && items.some((r) => r.id === prev) ? prev : null));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load runs.');
      } finally {
        setLoading(false);
      }
    },
    [profile]
  );

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/workspaces', { cache: 'no-store' });
        if (res.ok && active) {
          const data = (await res.json()) as { workspaces?: WorkspaceOption[] };
          const list = data.workspaces ?? [];
          setWorkspaces(list);
          const firstId = list[0]?.workspace.id ?? '';
          setSelectedWorkspaceId(firstId);
          await loadRuns(firstId || undefined);
          return;
        }
      } catch {
        // Fall through to personal runs load
      }
      if (active) await loadRuns(undefined);
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile, loadRuns]);

  const filteredRuns = useMemo(
    () => filterActivityRuns(runs, statusFilter, searchQuery),
    [runs, statusFilter, searchQuery]
  );
  const summary = useMemo(() => summarizeActivityRuns(runs), [runs]);
  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) ?? null,
    [runs, selectedRunId]
  );

  const handleRunPatch = async (run: ActivityRunItem, action: 'cancel' | 'resume') => {
    setBusyRunId(run.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/workflows/runs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: run.id,
          action,
          workspaceId: run.workspaceId ?? (selectedWorkspaceId || undefined),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `Unable to ${action} run.`);
      }
      setNotice(
        action === 'cancel'
          ? `Run ${run.id.slice(0, 8)} cancelled.`
          : `Run ${run.id.slice(0, 8)} resumed from checkpoint.`
      );
      await loadRuns(selectedWorkspaceId || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} run.`);
    } finally {
      setBusyRunId(null);
    }
  };

  const handleRetry = async (run: ActivityRunItem) => {
    setBusyRunId(run.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/workflows/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowId: run.workflowId,
          workspaceId: run.workspaceId ?? (selectedWorkspaceId || undefined),
        }),
      });
      const data = (await res.json()) as { error?: string; run?: { id: string } };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to retry workflow run.');
      }
      setNotice(`Started fresh run${data.run?.id ? ` (${data.run.id.slice(0, 8)})` : ''}.`);
      await loadRuns(selectedWorkspaceId || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry run.');
    } finally {
      setBusyRunId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/75 p-6 text-sm text-[#4A6B78]">
        Loading execution center…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-[#0C7C92]" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-[#07212B]">
              Sign in to view execution history
            </h2>
            <p className="text-sm text-[#4A6B78]">
              Agent and workflow runs are tenant-isolated. Sign in to inspect execution timelines,
              token usage, and approval actions.
            </p>
            <Link
              href="/workspace/agents"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#096477]"
            >
              Open Agent Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip — balanced 2x2 / max 4 cards with generous breathing room */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total runs', value: summary.total, icon: Activity },
          {
            label: 'Active / awaiting',
            value: summary.running + summary.awaitingApproval,
            icon: Clock,
          },
          { label: 'Completed', value: summary.completed, icon: CheckCircle2 },
          { label: 'Failed / cancelled', value: summary.failed + summary.cancelled, icon: XCircle },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4 backdrop-blur dark:border-white/10 dark:bg-[#0B222C]/85"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#4A6B78] dark:text-[#9CBCC7]">
                <span className="truncate">{stat.label}</span>
                <Icon
                  className="h-4 w-4 shrink-0 text-[#0C7C92] dark:text-[#22D3EE]"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#07212B] dark:text-[#ECF6F9]">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === opt.value
                  ? 'bg-[#0C7C92] text-white'
                  : 'border border-[#07212B]/15 bg-[#EDF4F6] text-[#07212B] hover:border-[#0C7C92]/40'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 0 && (
            <select
              aria-label="Select workspace"
              value={selectedWorkspaceId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedWorkspaceId(next);
                void loadRuns(next || undefined);
              }}
              className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            >
              {workspaces.map((ws) => (
                <option key={ws.workspace.id} value={ws.workspace.id}>
                  {ws.workspace.name}
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#4A6B78]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter runs or provider…"
              className="w-48 rounded-xl border border-[#07212B]/15 bg-white py-1.5 pl-8 pr-3 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadRuns(selectedWorkspaceId || undefined)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {/* Run Table + Timeline (full-width empty state when no runs exist) */}
      <div className={filteredRuns.length > 0 ? 'grid gap-4 lg:grid-cols-3' : 'space-y-4'}>
        <div className={filteredRuns.length > 0 ? 'lg:col-span-2' : ''}>
          {loading ? (
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6 text-sm text-[#4A6B78]">
              Loading runs…
            </div>
          ) : filteredRuns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-8 text-center">
              <p className="text-sm font-semibold text-[#07212B]">No matching runs recorded yet</p>
              <p className="mt-1 text-xs text-[#4A6B78]">
                Start a bounded agent or workflow run to track checkpoints, tokens, and approval
                gates here.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Link
                  href="/workspace/workflows"
                  className="rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096477]"
                >
                  Open Workflows
                </Link>
                <Link
                  href="/workspace/agents"
                  className="rounded-xl border border-[#07212B]/15 bg-white px-4 py-2 text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40"
                >
                  Open Agent Studio
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRuns.map((run) => {
                const isSelected = selectedRunId === run.id;
                const badgeClass =
                  STATUS_BADGE[run.status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <div
                    key={run.id}
                    className={`rounded-2xl border p-4 transition ${
                      isSelected
                        ? 'border-[#0C7C92] bg-[#EDF4F6]'
                        : 'border-[#07212B]/10 bg-white/80 hover:border-[#0C7C92]/40'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() => setSelectedRunId(isSelected ? null : run.id)}
                        className="text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#EDF4F6] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#0C7C92]">
                            {run.kind}
                          </span>
                          <span className="text-sm font-semibold text-[#07212B]">{run.title}</span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                          >
                            {run.statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#4A6B78]">
                          Provider:{' '}
                          <span className="font-medium text-[#07212B]">{run.provider}</span> ·
                          Tokens:{' '}
                          <span className="font-medium text-[#07212B]">
                            {run.tokensUsed ?? '0 / deterministic'}
                          </span>{' '}
                          · Step {run.currentStep}
                        </p>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {run.actions.canApprove && (
                          <Link
                            href="/workspace/workflows"
                            className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                          >
                            Review & approve
                          </Link>
                        )}
                        {run.actions.canResume && (
                          <button
                            type="button"
                            disabled={busyRunId === run.id}
                            onClick={() => void handleRunPatch(run, 'resume')}
                            className="rounded-lg bg-[#0C7C92] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#096477] disabled:opacity-60"
                          >
                            Resume
                          </button>
                        )}
                        {run.actions.canCancel && (
                          <button
                            type="button"
                            disabled={busyRunId === run.id}
                            onClick={() => void handleRunPatch(run, 'cancel')}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            Cancel
                          </button>
                        )}
                        {run.actions.canRetry && (
                          <button
                            type="button"
                            disabled={busyRunId === run.id}
                            onClick={() => void handleRetry(run)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#07212B] hover:border-[#0C7C92]/40 disabled:opacity-60"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Execution Timeline Side Panel — only shown when runs exist */}
        {filteredRuns.length > 0 && (
          <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 dark:border-white/10 dark:bg-[#0B222C]/85">
            <h2 className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
              Execution timeline
            </h2>
            {!selectedRun ? (
              <p className="mt-2 text-xs text-[#4A6B78] dark:text-[#9CBCC7]">
                Select any run to inspect its completed nodes, provider metadata, tokens, and
                checkpoint state.
              </p>
            ) : (
              <div className="mt-3 space-y-3 text-xs">
                <div className="rounded-xl bg-[#EDF4F6] p-3 dark:bg-[#071A23]">
                  <p className="font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                    {selectedRun.title}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#4A6B78] dark:text-[#9CBCC7]">
                    {selectedRun.id}
                  </p>
                  <p className="mt-1 text-[#4A6B78] dark:text-[#9CBCC7]">
                    Cost policy:{' '}
                    <span className="font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                      ₹0 (free-tier)
                    </span>
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                    Completed nodes
                  </p>
                  {selectedRun.completedNodeIds.length === 0 ? (
                    <p className="mt-1 text-[#4A6B78] dark:text-[#9CBCC7]">
                      No nodes completed yet.
                    </p>
                  ) : (
                    <ol className="mt-2 space-y-1.5 border-l-2 border-[#0C7C92]/30 pl-3">
                      {selectedRun.completedNodeIds.map((nodeId, index) => (
                        <li
                          key={`${nodeId}-${index}`}
                          className="text-[#07212B] dark:text-[#ECF6F9]"
                        >
                          <span className="font-semibold">Step {index + 1}:</span>{' '}
                          <span className="font-mono text-[11px]">{nodeId}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                <div className="border-t border-[#07212B]/10 pt-2 text-[11px] text-[#4A6B78] dark:border-white/10 dark:text-[#9CBCC7]">
                  <p>Updated: {new Date(selectedRun.updatedAt).toLocaleString()}</p>
                  <p>Created: {new Date(selectedRun.createdAt).toLocaleString()}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
