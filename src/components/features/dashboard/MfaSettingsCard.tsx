'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';

interface MfaStatusData {
  configured: boolean;
  enabled: boolean;
  enrolledAt: string | null;
  remainingRecoveryCodes: number;
}

export default function MfaSettingsCard() {
  const [status, setStatus] = useState<MfaStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Enrollment state
  const [setupSecret, setSetupSecret] = useState('');
  const [otpAuthUri, setOtpAuthUri] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  // Recovery codes (shown once after enable/regenerate)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  // Disable / regenerate action inputs
  const [actionMode, setActionMode] = useState<'none' | 'disable' | 'regen'>('none');
  const [actionCode, setActionCode] = useState('');

  async function loadStatus() {
    try {
      const res = await fetch('/api/auth/mfa/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as MfaStatusData;
        setStatus(data);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus();
  }, []);

  async function handleStartSetup() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/auth/mfa/enroll', { method: 'POST' });
      const data = (await res.json().catch(() => null)) as {
        secret?: string;
        otpAuthUri?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.secret || !data.otpAuthUri) {
        setError(data?.error || 'Could not start 2FA setup.');
        return;
      }
      setSetupSecret(data.secret);
      setOtpAuthUri(data.otpAuthUri);
      setVerifyCode('');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSetup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/mfa/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        recoveryCodes?: string[];
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || 'Invalid 6-digit code.');
        return;
      }
      setSetupSecret('');
      setOtpAuthUri('');
      setVerifyCode('');
      setRecoveryCodes(data?.recoveryCodes ?? []);
      setNotice('Two-factor authentication is now enabled. Save your recovery codes below.');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableOrRegen(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const endpoint =
        actionMode === 'disable' ? '/api/auth/mfa/disable' : '/api/auth/mfa/recovery';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: actionCode.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        recoveryCodes?: string[];
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error || 'Verification failed.');
        return;
      }
      if (actionMode === 'disable') {
        setRecoveryCodes(null);
        setNotice('Two-factor authentication has been disabled.');
      } else {
        setRecoveryCodes(data?.recoveryCodes ?? []);
        setNotice('Generated 10 new single-use recovery codes. Old codes no longer work.');
      }
      setActionMode('none');
      setActionCode('');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  function downloadRecoveryCodes(codes: string[]) {
    const content = [
      'Astras AI — 2FA Recovery Codes',
      'Keep these codes in a safe place. Each code works ONCE.',
      '',
      ...codes,
      '',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astras-ai-2fa-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-xl border border-[#07212B]/10 bg-white/80 dark:border-white/10 dark:bg-[#0D2B38]/80 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#0C7C92]/25 bg-[#0C7C92]/10 dark:border-[#22D3EE]/30 dark:bg-[#102F3D]">
            <ShieldCheck className="h-4.5 w-4.5 text-[#0C7C92] dark:text-[#22D3EE]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#07212B] dark:text-[#ECF6F9]">
              Two-Factor Authentication (Authenticator App)
            </h3>
            <p className="text-xs text-[#4A6B78] dark:text-[#B4CED7] mt-0.5">
              Works with Google Authenticator, Microsoft Authenticator, Apple Passwords, 1Password,
              Bitwarden, or Authy (RFC 6238 TOTP · ₹0).
            </p>
          </div>
        </div>
        {!loading && status && (
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              status.enabled
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30'
                : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-white/10 dark:text-[#CBE0E7] dark:border-white/15'
            }`}
          >
            {status.enabled ? 'Enabled' : 'Not enabled'}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-700 dark:text-rose-200">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {!loading && status && !status.configured && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
          Add <code className="font-mono">MFA_ENCRYPTION_KEY</code> (32+ random characters) in your
          environment variables to activate authenticator enrollment.
        </p>
      )}

      {recoveryCodes && recoveryCodes.length > 0 && (
        <div className="rounded-xl border border-[#0C7C92]/25 bg-[#F4F9FA] dark:border-[#22D3EE]/30 dark:bg-[#0B232E] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#07212B] dark:text-[#ECF6F9]">
              Save these 10 single-use recovery codes (shown only once)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(recoveryCodes.join('\n'));
                  setCopiedCodes(true);
                  setTimeout(() => setCopiedCodes(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#07212B] dark:border-white/15 dark:bg-[#102F3D] dark:text-[#ECF6F9]"
              >
                {copiedCodes ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedCodes ? 'Copied' : 'Copy all'}
              </button>
              <button
                type="button"
                onClick={() => downloadRecoveryCodes(recoveryCodes)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0C7C92] px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                <Download className="h-3 w-3" />
                Download .txt
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {recoveryCodes.map((code) => (
              <code
                key={code}
                className="rounded-lg border border-[#07212B]/10 bg-white px-2 py-1.5 text-center font-mono text-xs text-[#07212B] dark:border-white/10 dark:bg-[#102F3D] dark:text-[#67E8F9]"
              >
                {code}
              </code>
            ))}
          </div>
        </div>
      )}

      {!loading && status?.configured && !status.enabled && !setupSecret && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleStartSetup()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096476] disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <KeyRound className="h-3.5 w-3.5" />
          )}
          Enable Authenticator (2FA)
        </button>
      )}

      {setupSecret && (
        <form
          onSubmit={(e) => void handleConfirmSetup(e)}
          className="space-y-3 border-t border-[#07212B]/10 dark:border-white/10 pt-4"
        >
          <p className="text-xs text-[#334E59] dark:text-[#CBE0E7]">
            1. Add this setup key to your authenticator app (or tap the button below on a device
            with an authenticator installed).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-[#07212B]/15 bg-[#F4F9FA] px-3 py-2 font-mono text-xs tracking-wider text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#67E8F9]">
              {setupSecret}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(setupSecret);
                setCopiedKey(true);
                setTimeout(() => setCopiedKey(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 px-3 py-2 text-xs font-medium text-[#07212B] dark:border-white/15 dark:text-[#ECF6F9]"
            >
              {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey ? 'Copied' : 'Copy key'}
            </button>
            <a
              href={otpAuthUri}
              className="inline-flex items-center gap-1 rounded-lg border border-[#0C7C92]/30 bg-[#0C7C92]/10 px-3 py-2 text-xs font-semibold text-[#0C7C92] dark:border-[#22D3EE]/35 dark:text-[#22D3EE]"
            >
              Open in Authenticator App
            </a>
          </div>
          <p className="text-xs text-[#334E59] dark:text-[#CBE0E7]">
            2. Enter the 6-digit code shown in your app to confirm:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="123456"
              className="w-36 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-sm tracking-widest text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9]"
            />
            <button
              type="submit"
              disabled={busy || verifyCode.replace(/\D/g, '').length !== 6}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Verify &amp; Enable 2FA
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupSecret('');
                setOtpAuthUri('');
                setVerifyCode('');
              }}
              className="px-3 py-2 text-xs text-[#4A6B78] hover:text-[#07212B] dark:text-[#B4CED7]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {!loading && status?.enabled && (
        <div className="space-y-3 border-t border-[#07212B]/10 dark:border-white/10 pt-3">
          <p className="text-xs text-[#4A6B78] dark:text-[#B4CED7]">
            Remaining unused recovery codes:{' '}
            <strong className="text-[#07212B] dark:text-[#ECF6F9]">
              {status.remainingRecoveryCodes}
            </strong>
          </p>
          {actionMode === 'none' ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setActionMode('regen');
                  setActionCode('');
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs font-medium text-[#07212B] dark:border-white/15 dark:text-[#ECF6F9]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate Recovery Codes
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMode('disable');
                  setActionCode('');
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-400/35 dark:text-rose-200"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                Disable 2FA
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleDisableOrRegen(e)}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                required
                value={actionCode}
                onChange={(e) => setActionCode(e.target.value)}
                placeholder={
                  actionMode === 'disable' ? '6-digit or recovery code' : '6-digit TOTP code'
                }
                className="w-52 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-xs text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9]"
              />
              <button
                type="submit"
                disabled={busy}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  actionMode === 'disable' ? 'bg-rose-600' : 'bg-[#0C7C92]'
                }`}
              >
                {actionMode === 'disable' ? 'Confirm Disable' : 'Generate New Codes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMode('none');
                  setActionCode('');
                }}
                className="px-3 py-2 text-xs text-[#4A6B78] dark:text-[#B4CED7]"
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
