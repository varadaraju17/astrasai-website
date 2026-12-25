'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Power, Save, XCircle } from 'lucide-react';
import type { AgentSkillId, SystemSettings } from '@/types';
import { AGENT_SKILLS } from '@/lib/agent/registry';

interface HealthStatus {
  firebase: boolean;
  upstash: boolean;
  sentry: boolean;
  groq: boolean;
  gemini: boolean;
  openrouter: boolean;
  smtp: boolean;
  fastApiConfigured: boolean;
  fastApiHealthy: boolean;
}

interface AdminControlsTabProps {
  settings: SystemSettings;
  health: HealthStatus;
  onSaveSettings: (patch: Partial<SystemSettings>) => Promise<boolean>;
}

export default function AdminControlsTab({
  settings,
  health,
  onSaveSettings,
}: AdminControlsTabProps) {
  const [demoEnabled, setDemoEnabled] = useState(settings.demoEnabled);
  const [askEnabled, setAskEnabled] = useState(settings.askEnabled);
  const [agentEnabled, setAgentEnabled] = useState(settings.agentEnabled !== false);
  const [enabledSkills, setEnabledSkills] = useState<Record<AgentSkillId, boolean>>(() => {
    const base = {} as Record<AgentSkillId, boolean>;
    for (const s of AGENT_SKILLS) {
      base[s.id] =
        typeof settings.enabledSkills?.[s.id] === 'boolean'
          ? Boolean(settings.enabledSkills[s.id])
          : s.defaultEnabled;
    }
    return base;
  });
  const [demoDailyLimit, setDemoDailyLimit] = useState(String(settings.demoDailyLimit));
  const [askDailyLimit, setAskDailyLimit] = useState(String(settings.askDailyLimit));
  const [maintenanceMessage, setMaintenanceMessage] = useState(settings.maintenanceMessage);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const saved = await onSaveSettings({
        demoEnabled,
        askEnabled,
        agentEnabled,
        enabledSkills,
        demoDailyLimit: Math.max(1, Number(demoDailyLimit) || 200),
        askDailyLimit: Math.max(1, Number(askDailyLimit) || 1500),
        maintenanceMessage: maintenanceMessage.trim(),
      });
      setSavedNotice(saved);
    } finally {
      setSaving(false);
    }
  };

  const healthItems = [
    { label: 'Firebase Auth + Firestore', ok: health.firebase },
    { label: 'Upstash Redis Rate Limiter', ok: health.upstash },
    { label: 'Sentry Error Monitoring', ok: health.sentry },
    { label: 'Groq API Key', ok: health.groq },
    { label: 'Gemini API Key', ok: health.gemini },
    { label: 'OpenRouter API Key', ok: health.openrouter },
    { label: 'Gmail SMTP (/api/contact)', ok: health.smtp },
    {
      label: 'Cloud Run FastAPI (/health)',
      ok: health.fastApiConfigured && health.fastApiHealthy,
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-7 rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Power className="w-4 h-4 text-[#2563EB]" />
              Global Kill Switches &amp; Limits
            </h2>
            <p className="text-xs text-[#475569]">
              Applies globally within ~15 seconds without redeploying Vercel. Admins bypass pauses.
            </p>
          </div>
          {savedNotice && (
            <span
              role="status"
              className="text-xs text-emerald-700 bg-emerald-500/15 border border-emerald-500/30 rounded-full px-3 py-1"
            >
              Saved live
            </span>
          )}
        </div>

        <div className="space-y-3">
          {[
            {
              label: 'AI Website Preview Generator (/api/generate-demo)',
              desc: 'Pause immediately during AI provider outages or abuse spikes.',
              checked: demoEnabled,
              toggle: () => setDemoEnabled((v) => !v),
            },
            {
              label: 'Astra AI Chatbot (/api/ask)',
              desc: 'Pause guest & member chat completions sitewide.',
              checked: askEnabled,
              toggle: () => setAskEnabled((v) => !v),
            },
            {
              label: 'Unified Agent Hub (/api/agent/run)',
              desc: 'Master kill switch for the deterministic Agent Hub and skills.',
              checked: agentEnabled,
              toggle: () => setAgentEnabled((v) => !v),
            },
          ].map((sw) => (
            <div
              key={sw.label}
              className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-slate-900/[0.08] bg-white"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">{sw.label}</p>
                <p className="text-xs text-[#475569] mt-0.5">{sw.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label={sw.label}
                aria-checked={sw.checked}
                onClick={sw.toggle}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                  sw.checked
                    ? 'bg-emerald-500/20 text-emerald-700 border border-emerald-500/40'
                    : 'bg-rose-500/20 text-rose-700 border border-rose-500/40'
                }`}
              >
                {sw.checked ? 'LIVE' : 'PAUSED'}
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-900/[0.08]">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#475569]">
            Per-Skill Controls (new skills default OFF)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {AGENT_SKILLS.map((skill) => {
              const on = enabledSkills[skill.id];
              return (
                <button
                  key={skill.id}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() =>
                    setEnabledSkills((prev) => ({ ...prev, [skill.id]: !prev[skill.id] }))
                  }
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-900/[0.08] bg-white text-left hover:border-slate-900/[0.14] transition-colors"
                >
                  <span className="text-xs font-medium text-[#334155] truncate">
                    {skill.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                      on
                        ? 'bg-emerald-500/20 text-emerald-700 border border-emerald-500/35'
                        : 'bg-slate-900/[0.05] text-[#475569] border border-slate-900/[0.1]'
                    }`}
                  >
                    {on ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="demo-cap" className="block text-xs font-medium text-[#334155]">
              Global Daily Preview Cap
            </label>
            <input
              id="demo-cap"
              type="number"
              min={1}
              max={100000}
              value={demoDailyLimit}
              onChange={(e) => setDemoDailyLimit(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-900/[0.1] text-sm text-[#0F172A]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ask-cap" className="block text-xs font-medium text-[#334155]">
              Global Daily Chat Cap
            </label>
            <input
              id="ask-cap"
              type="number"
              min={1}
              max={500000}
              value={askDailyLimit}
              onChange={(e) => setAskDailyLimit(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-900/[0.1] text-sm text-[#0F172A]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="maint-msg" className="block text-xs font-medium text-[#334155]">
            Optional Maintenance Message
          </label>
          <input
            id="maint-msg"
            type="text"
            maxLength={240}
            value={maintenanceMessage}
            onChange={(e) => setMaintenanceMessage(e.target.value)}
            placeholder="e.g., Scheduled upgrade in progress — back in 15 minutes."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-900/[0.1] text-sm text-[#0F172A] placeholder:text-[#475569]/60"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="aurora-btn px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm font-semibold inline-flex items-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save System Controls
        </button>
      </form>

      <div className="lg:col-span-5 rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Infrastructure Health</h2>
          <p className="text-xs text-[#475569]">
            Live key presence &amp; Cloud Run status (zero secrets exposed).
          </p>
        </div>
        <div className="space-y-2.5">
          {healthItems.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-900/[0.08] bg-white text-xs"
            >
              <span className="text-[#334155] font-medium">{item.label}</span>
              {item.ok ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  OK
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                  <XCircle className="w-3.5 h-3.5" />
                  Check
                </span>
              )}
            </div>
          ))}
        </div>
        {settings.updatedBy && (
          <p className="text-[11px] text-[#475569] pt-2">
            Last updated by <strong className="text-[#334155]">{settings.updatedBy}</strong>
          </p>
        )}
      </div>
    </div>
  );
}
