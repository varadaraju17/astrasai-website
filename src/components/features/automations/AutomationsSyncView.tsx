'use client';

import { useEffect, useState } from 'react';
import { Clock, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  describeCronSchedule,
  SYNC_SOURCE_CATALOG,
  validateCronExpression,
  type ScheduleExecutionMode,
  type ScheduleRule,
} from '@/lib/v51/automations';

const INITIAL_RULES: ScheduleRule[] = [
  {
    id: 'sched-weekly-seo',
    name: 'Weekly SEO Performance Digest',
    cron: '0 9 * * 1',
    timezone: 'Asia/Kolkata',
    workflowId: 'tpl-technical-seo-audit',
    enabled: true,
    maxRetries: 2,
    executionMode: 'simulation',
  },
];

export function AutomationsSyncView() {
  const { profile, loading: authLoading } = useAuth();
  const [rules, setRules] = useState<ScheduleRule[]>(INITIAL_RULES);
  const [name, setName] = useState('');
  const [cron, setCron] = useState('0 8 * * *');
  const [workflowId, setWorkflowId] = useState('tpl-technical-seo-audit');
  const [executionMode] = useState<ScheduleExecutionMode>('simulation');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/automations/schedules', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { schedules?: ScheduleRule[] };
        if (active && data.schedules && data.schedules.length > 0) {
          setRules(data.schedules);
        }
      } catch {
        // Keep starter draft visible offline
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCronExpression(cron);
    if (!check.valid) {
      setError(check.reason ?? 'Invalid cron expression.');
      return;
    }
    setError(null);
    setNotice(null);

    if (!profile) {
      setRules((prev) => [
        ...prev,
        {
          id: `sched-${Date.now()}`,
          name: name.trim(),
          cron: cron.trim(),
          timezone: 'Asia/Kolkata',
          workflowId: workflowId.trim(),
          enabled: true,
          maxRetries: 2,
          executionMode,
        },
      ]);
      setName('');
      setNotice('Added locally in simulation mode. Sign in to persist schedules to Firestore.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/automations/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          cron: cron.trim(),
          timezone: 'Asia/Kolkata',
          workflowId: workflowId.trim(),
          enabled: true,
          maxRetries: 2,
          executionMode,
        }),
      });
      const data = (await res.json()) as { error?: string; schedule?: ScheduleRule };
      if (!res.ok || !data.schedule) {
        throw new Error(data.error ?? 'Could not save schedule.');
      }
      setRules((prev) => [data.schedule!, ...prev]);
      setName('');
      setNotice('Schedule saved to Firestore (triggered via CRON_SECRET runner).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    if (profile && id !== 'sched-weekly-seo') {
      const res = await fetch(`/api/automations/schedules?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'Unable to delete schedule.');
        return;
      }
    }
    setRules((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Clock className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
          Scheduled AI Automations (persisted to Firestore · trigger via POST /api/automations/cron)
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
            {notice}
          </div>
        )}

        <div className="space-y-2.5">
          {rules.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#07212B]">{r.name}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      r.executionMode === 'live'
                        ? 'bg-sky-50 text-sky-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {r.executionMode === 'live'
                      ? 'Live (free-tier only)'
                      : 'Simulation (₹0 · no AI calls)'}
                  </span>
                </div>
                <p className="text-xs text-[#4A6B78]">
                  {describeCronSchedule(r.cron)} · {r.timezone} · Workflow:{' '}
                  <span className="font-mono text-[11px]">{r.workflowId}</span>
                </p>
              </div>
              <button
                type="button"
                aria-label={`Delete ${r.name}`}
                onClick={() => void handleDelete(r.id)}
                className="rounded-lg p-1.5 text-[#4A6B78] hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAdd}
          className="space-y-2 rounded-2xl border border-[#0C7C92]/30 bg-white/90 p-4"
        >
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Automation name"
              className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs text-[#07212B]"
            />
            <input
              required
              value={cron}
              onChange={(e) => setCron(e.target.value)}
              placeholder="0 9 * * 1"
              className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 font-mono text-xs text-[#07212B]"
            />
            <input
              required
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
              placeholder="Workflow ID"
              className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 font-mono text-xs text-[#07212B]"
            />
          </div>
          {error && <p className="text-xs text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Add schedule rule'}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <RefreshCw className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
          Knowledge Base Auto-Sync Sources
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SYNC_SOURCE_CATALOG.map((src) => (
            <div key={src.type} className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#07212B]">{src.label}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    src.zeroCostReady
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {src.zeroCostReady ? '₹0 ready' : 'OAuth required'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#4A6B78]">{src.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
