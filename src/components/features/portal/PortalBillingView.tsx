'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Palette, Save } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  DEFAULT_WHITE_LABEL,
  SAAS_PLANS,
  whiteLabelConfigSchema,
  type WhiteLabelConfig,
} from '@/lib/v6/portalAndBilling';

export function PortalBillingView() {
  const { profile, loading: authLoading } = useAuth();
  const [config, setConfig] = useState<WhiteLabelConfig>(DEFAULT_WHITE_LABEL);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const validation = whiteLabelConfigSchema.safeParse(config);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/portal/config', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { config?: WhiteLabelConfig };
        if (active && data.config) setConfig(data.config);
      } catch {
        // Leave default branding preview
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  const handleSave = async () => {
    if (!validation.success || !profile) return;
    setSaving(true);
    setNotice(null);
    setSaveError(null);
    try {
      const res = await fetch('/api/portal/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: validation.data }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save branding.');
      setNotice('White-label branding saved to Firestore.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save branding.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Zero-charge development mode:</strong> Payment gateway webhooks (Razorpay/Stripe)
          and live billing are intentionally disabled until KYC and explicit launch approval.
          Pricing below is illustrative only.
        </p>
      </div>

      {/* White-label Branding Config + Live Preview */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
              <Palette className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
              White-Label Client Portal Config
            </div>
            <button
              type="button"
              disabled={!profile || !validation.success || saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
          <input
            value={config.brandName}
            onChange={(e) => setConfig((c) => ({ ...c, brandName: e.target.value }))}
            placeholder="Client brand name"
            className="w-full rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs text-[#07212B]"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={config.portalSlug}
              onChange={(e) => setConfig((c) => ({ ...c, portalSlug: e.target.value }))}
              placeholder="client-slug"
              className="rounded-xl border border-[#07212B]/15 px-3 py-2 font-mono text-xs text-[#07212B]"
            />
            <input
              value={config.primaryHex}
              onChange={(e) => setConfig((c) => ({ ...c, primaryHex: e.target.value }))}
              placeholder="#0C7C92"
              className="rounded-xl border border-[#07212B]/15 px-3 py-2 font-mono text-xs text-[#07212B]"
            />
          </div>
          <textarea
            rows={2}
            value={config.supportGreeting}
            onChange={(e) => setConfig((c) => ({ ...c, supportGreeting: e.target.value }))}
            className="w-full rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs text-[#07212B]"
          />
          <label className="flex items-center gap-2 text-xs text-[#4A6B78]">
            <input
              type="checkbox"
              checked={config.hidePoweredBy}
              onChange={(e) => setConfig((c) => ({ ...c, hidePoweredBy: e.target.checked }))}
            />
            Hide &quot;Powered by Astras AI&quot; badge (Enterprise plan)
          </label>
          {!validation.success && (
            <p className="text-xs text-rose-700">
              {validation.error.issues[0]?.message ?? 'Invalid branding configuration.'}
            </p>
          )}
          {saveError && <p className="text-xs text-rose-700">{saveError}</p>}
          {notice && <p className="text-xs text-emerald-700">{notice}</p>}
        </div>

        <div className="rounded-2xl border border-[#07212B]/10 bg-white/90 p-5">
          <div
            className="rounded-xl p-4 text-white"
            style={{
              backgroundColor: validation.success ? config.primaryHex : '#0C7C92',
            }}
          >
            <p className="text-base font-bold">{config.brandName || 'Client Portal'}</p>
            <p className="mt-1 text-xs opacity-90">{config.supportGreeting}</p>
          </div>
          <p className="mt-3 text-xs text-[#4A6B78]">
            Portal path preview:{' '}
            <span className="font-mono text-[#07212B]">/portal/{config.portalSlug || 'demo'}</span>
          </p>
          {!config.hidePoweredBy && (
            <p className="mt-2 text-[11px] text-[#4A6B78]">Powered by Astras AI</p>
          )}
        </div>
      </div>

      {/* Illustrative SaaS Plans — spacious 2x2 grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {SAAS_PLANS.map((plan) => (
          <div
            key={plan.id}
            className="flex flex-col rounded-2xl border border-[#07212B]/10 bg-white/85 p-5 transition-colors hover:border-[#0C7C92]/35 dark:border-white/10 dark:bg-[#0B222C]/85"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                  {plan.name}
                </h3>
                <p className="text-xs text-[#4A6B78] dark:text-[#9CBCC7]">{plan.target}</p>
              </div>
              <p className="whitespace-nowrap text-base font-bold text-[#0C7C92] dark:text-[#22D3EE]">
                {plan.priceLabel}
              </p>
            </div>
            <ul className="mt-4 space-y-2 border-t border-[#07212B]/10 pt-4 text-xs text-[#07212B] dark:border-white/10 dark:text-[#D5E6EC]">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0C7C92] dark:text-[#22D3EE]"
                    aria-hidden="true"
                  />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
