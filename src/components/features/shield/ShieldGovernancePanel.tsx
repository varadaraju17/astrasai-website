'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type {
  ConsentRecord,
  PrivacyIncidentRecord,
  PrivacyPolicyVersion,
  PrivacyPurpose,
  ProcessorEntry,
  RightsRequestRecord,
} from '@/lib/shield/governance/types';

type Tab = 'consent' | 'rights' | 'incidents';

interface IncidentWithSla extends PrivacyIncidentRecord {
  sla?: { remainingHours: number; overdue: boolean; resolved: boolean };
}

export default function ShieldGovernancePanel() {
  const { profile, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>('consent');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [policies, setPolicies] = useState<PrivacyPolicyVersion[]>([]);
  const [purposes, setPurposes] = useState<PrivacyPurpose[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [processors, setProcessors] = useState<ProcessorEntry[]>([]);
  const [requests, setRequests] = useState<RightsRequestRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentWithSla[]>([]);
  const [auditValid, setAuditValid] = useState<boolean | null>(null);

  const [rightsType, setRightsType] = useState<'access' | 'correction' | 'erasure' | 'grievance'>(
    'erasure'
  );
  const [rightsReason, setRightsReason] = useState('');

  const [incTitle, setIncTitle] = useState('Synthetic Exposure Drill');
  const [incSummary, setIncSummary] = useState(
    'Tabletop drill testing Rule 7 72-hour notice workflow.'
  );

  const loadConsent = useCallback(async () => {
    const res = await fetch('/api/shield/consent');
    if (!res.ok) throw new Error('Unable to load consent registry.');
    const data = (await res.json()) as {
      policies: PrivacyPolicyVersion[];
      purposes: PrivacyPurpose[];
      consents: ConsentRecord[];
      processors: ProcessorEntry[];
    };
    setPolicies(data.policies ?? []);
    setPurposes(data.purposes ?? []);
    setConsents(data.consents ?? []);
    setProcessors(data.processors ?? []);
  }, []);

  const loadRights = useCallback(async () => {
    const res = await fetch('/api/shield/rights');
    if (!res.ok) throw new Error('Unable to load rights requests.');
    const data = (await res.json()) as { requests: RightsRequestRecord[] };
    setRequests(data.requests ?? []);
  }, []);

  const loadIncidents = useCallback(async () => {
    const res = await fetch('/api/shield/incidents');
    if (res.status === 403) {
      setIncidents([]);
      setAuditValid(null);
      return;
    }
    if (!res.ok) throw new Error('Unable to load incidents.');
    const data = (await res.json()) as {
      incidents: IncidentWithSla[];
      auditIntegrity?: { valid: boolean };
    };
    setIncidents(data.incidents ?? []);
    setAuditValid(data.auditIntegrity?.valid ?? null);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError('');
    try {
      await Promise.all([loadConsent(), loadRights(), loadIncidents()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to refresh privacy data.');
    } finally {
      setLoading(false);
    }
  }, [profile, loadConsent, loadRights, loadIncidents]);

  useEffect(() => {
    if (authLoading || !profile) return;
    let cancelled = false;
    const loadInitial = async () => {
      try {
        await Promise.all([loadConsent(), loadRights(), loadIncidents()]);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Unable to refresh privacy data.');
        }
      }
    };
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [authLoading, profile, loadConsent, loadRights, loadIncidents]);

  const handleToggleConsent = async (purpose: PrivacyPurpose, nextGranted: boolean) => {
    setError('');
    setMessage('');
    const noticeVersion = policies[0]?.version ?? purpose.requiredNoticeVersion;
    const res = await fetch('/api/shield/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purposeKey: purpose.key, noticeVersion, granted: nextGranted }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not update consent.');
      return;
    }
    setMessage(`${purpose.label}: ${nextGranted ? 'Consent granted' : 'Consent withdrawn'}.`);
    await loadConsent();
  };

  const handleSubmitRights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rightsReason.trim().length < 4) {
      setError('Enter a brief reason (at least 4 characters).');
      return;
    }
    setError('');
    setMessage('');
    const res = await fetch('/api/shield/rights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: rightsType, reason: rightsReason.trim() }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not submit rights request.');
      return;
    }
    setRightsReason('');
    setMessage(`Submitted ${rightsType} request.`);
    await loadRights();
  };

  const handleCreateDrill = async () => {
    setError('');
    setMessage('');
    const res = await fetch('/api/shield/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: incTitle,
        summary: incSummary,
        severity: 'medium',
        isDrill: true,
        affectedCategories: ['email', 'phone'],
        estimatedSubjects: 0,
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not create synthetic drill.');
      return;
    }
    setMessage('Created synthetic Rule 7 drill (72-hour timer started).');
    await loadIncidents();
  };

  const handleIncidentAction = async (
    incidentId: string,
    action:
      | 'draft_initial_notice'
      | 'approve_initial_notice'
      | 'draft_detail_report'
      | 'approve_detail_report'
      | 'close'
  ) => {
    setError('');
    setMessage('');
    const res = await fetch('/api/shield/incidents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incidentId, action }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not update incident.');
      return;
    }
    setMessage(`Updated incident (${action.replace(/_/g, ' ')}).`);
    await loadIncidents();
  };

  const handleExecuteErasure = async (requestId: string, legalHold: boolean) => {
    setError('');
    setMessage('');
    const res = await fetch('/api/shield/rights', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId,
        action: 'execute_erasure',
        legalHold,
        ...(legalHold ? { legalHoldReason: 'Manual governance hold applied.' } : {}),
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error || 'Could not execute erasure request.');
      return;
    }
    setMessage(legalHold ? 'Applied Rule 8 legal hold exception.' : 'Executed erasure request.');
    await loadRights();
  };

  if (authLoading) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] text-sm text-[#475569] dark:text-[#B4CED7]">
        Checking session…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-3">
        <p className="text-sm text-[#07212B] dark:text-[#ECF6F9] font-semibold">
          Sign in required for Consent, Rights &amp; Rule 7 Incident Governance.
        </p>
        <p className="text-xs text-[#475569] dark:text-[#B4CED7]">
          No background governance API requests are sent while signed out.
        </p>
        <Link
          href="/login?next=/workspace/shield/governance"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          DPDP-aligned privacy engineering workflow — not statutory certification or a registered
          Consent Manager. Human approval required before any external Rule 7 notice.
        </span>
        <button
          type="button"
          onClick={() => void refreshAll()}
          disabled={loading}
          className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Shield Governance Sections"
        className="inline-flex flex-wrap gap-1 p-1 rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E]"
      >
        {(
          [
            { id: 'consent', label: 'Consent & Processors', icon: ShieldCheck },
            { id: 'rights', label: 'Rights & Erasure', icon: ClipboardCheck },
            { id: 'incidents', label: 'Incidents (Rule 7)', icon: ShieldAlert },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                  : 'text-[#385763] dark:text-[#9CBCC7] hover:text-[#07212B] dark:hover:text-[#ECF6F9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {message && (
        <div
          role="status"
          className="p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 text-xs flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 text-xs flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {tab === 'consent' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {purposes.map((purpose) => {
              const current = consents.find((c) => c.purposeKey === purpose.key);
              const granted = Boolean(current?.granted);
              return (
                <div
                  key={purpose.key}
                  className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                        {purpose.label}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#8FB0BC]">
                        {purpose.key} · {purpose.retentionDays}d retention · {purpose.legalBasis}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleConsent(purpose, !granted)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors shrink-0 ${
                        granted
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-white/15 dark:bg-[#0F2D3A] dark:text-[#B4CED7]'
                      }`}
                    >
                      {granted ? 'Granted · Withdraw' : 'Grant Consent'}
                    </button>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#B4CED7]">
                    {purpose.description}
                  </p>
                  {current && (
                    <p className="text-[10px] font-mono text-slate-500 dark:text-[#8FB0BC]">
                      rev {current.revision} · notice {current.noticeVersion}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-[#CBE0E7]">
              Approved Processor Registry ({processors.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {processors.map((proc) => (
                <div
                  key={proc.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-1"
                >
                  <p className="text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                    {proc.name}
                  </p>
                  <p className="text-[11px] font-mono text-cyan-700 dark:text-[#67E8F9]">
                    {proc.tier} · {proc.redactionRequired ? 'Shield redacted' : 'server-only'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'rights' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleSubmitRights(e)}
            className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-3"
          >
            <h2 className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
              Submit DPDP Rule 14 Rights Request
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                id="rights-type"
                name="rights-type"
                value={rightsType}
                onChange={(e) =>
                  setRightsType(e.target.value as 'access' | 'correction' | 'erasure' | 'grievance')
                }
                className="ent-input px-3 py-2 rounded-xl text-xs"
              >
                <option value="erasure">Erasure</option>
                <option value="access">Access Summary</option>
                <option value="correction">Correction</option>
                <option value="grievance">Grievance</option>
              </select>
              <input
                id="rights-reason"
                name="rights-reason"
                value={rightsReason}
                onChange={(e) => setRightsReason(e.target.value)}
                placeholder="Reason for request (avoid entering raw PII)"
                className="ent-input sm:col-span-2 px-3 py-2 rounded-xl text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold"
              >
                Submit Request
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {requests.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#8FB0BC]">
                No rights requests recorded for this scope yet.
              </p>
            ) : (
              requests.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-mono font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                      {r.type.toUpperCase()} · {r.status}
                    </p>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-[#8FB0BC]">
                      {r.id}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#B4CED7]">{r.reason}</p>
                  {profile.role === 'admin' && r.type === 'erasure' && r.status !== 'completed' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleExecuteErasure(r.id, false)}
                        className="px-2.5 py-1 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-[11px] font-semibold"
                      >
                        Execute Erasure
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExecuteErasure(r.id, true)}
                        className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200 text-[11px] font-semibold"
                      >
                        Apply Legal Hold
                      </button>
                    </div>
                  )}
                  {r.receipts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {r.receipts.map((rec) => (
                        <span
                          key={rec.target}
                          className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] text-[10px] font-mono text-[#334155] dark:text-[#CBE0E7]"
                        >
                          {rec.target}: {rec.outcome} ({rec.deletedCount})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="space-y-4">
          {profile.role !== 'admin' ? (
            <div className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] text-xs text-[#475569] dark:text-[#B4CED7]">
              Rule 7 incident response and tamper-evident privacy audit chain require administrator
              privileges.
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                    Rule 7 Breach Workflow &amp; Synthetic Drill
                  </h2>
                  {auditValid !== null && (
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                      Audit Chain: {auditValid ? 'VALID' : 'BROKEN'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    id="incident-title"
                    name="incident-title"
                    value={incTitle}
                    onChange={(e) => setIncTitle(e.target.value)}
                    className="ent-input px-3 py-2 rounded-xl text-xs"
                    placeholder="Drill title"
                  />
                  <input
                    id="incident-summary"
                    name="incident-summary"
                    value={incSummary}
                    onChange={(e) => setIncSummary(e.target.value)}
                    className="ent-input px-3 py-2 rounded-xl text-xs"
                    placeholder="Summary (no raw PII)"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateDrill()}
                    className="px-4 py-2 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold"
                  >
                    Start Synthetic Drill
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                        {inc.isDrill ? '[DRILL] ' : ''}
                        {inc.title}
                      </p>
                      <span className="text-[11px] font-mono text-cyan-700 dark:text-[#67E8F9]">
                        {inc.status} · {inc.sla ? `${inc.sla.remainingHours}h left` : '72h SLA'}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-[#B4CED7]">{inc.summary}</p>
                    {inc.status !== 'closed' && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {!inc.initialNoticeDraft && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleIncidentAction(inc.id, 'draft_initial_notice')
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7]"
                          >
                            Draft Initial Notice
                          </button>
                        )}
                        {inc.status === 'initial_notice_drafted' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleIncidentAction(inc.id, 'approve_initial_notice')
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-[11px] font-semibold"
                          >
                            Approve Initial
                          </button>
                        )}
                        {(inc.status === 'initial_notice_approved' ||
                          inc.status === 'contained' ||
                          inc.status === 'detected' ||
                          inc.status === 'triaging') && (
                          <button
                            type="button"
                            onClick={() => void handleIncidentAction(inc.id, 'draft_detail_report')}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7]"
                          >
                            Draft 72h Report
                          </button>
                        )}
                        {inc.status === 'detail_report_drafted' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleIncidentAction(inc.id, 'approve_detail_report')
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-[11px] font-semibold"
                          >
                            Approve 72h Report
                          </button>
                        )}
                        {inc.status !== 'detail_report_drafted' &&
                          inc.status !== 'initial_notice_drafted' && (
                            <button
                              type="button"
                              onClick={() => void handleIncidentAction(inc.id, 'close')}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200 text-[11px] font-semibold"
                            >
                              Close
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
