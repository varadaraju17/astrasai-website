'use client';

import { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';

interface MfaChallengeProps {
  onVerified: () => void;
  onCancel: () => Promise<void>;
}

export default function MfaChallengePanel({ onVerified, onCancel }: MfaChallengeProps) {
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error || 'Invalid verification code.');
        return;
      }
      onVerified();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#0C7C92]/25 bg-[#0C7C92]/10 dark:border-[#22D3EE]/30 dark:bg-[#102F3D]">
          <ShieldCheck className="h-5 w-5 text-[#0C7C92] dark:text-[#22D3EE]" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#07212B] dark:text-[#ECF6F9]">
            Two-Factor Verification
          </h1>
          <p className="text-xs text-[#4A6B78] dark:text-[#B4CED7]">
            {useRecovery
              ? 'Enter one of your single-use 8-character recovery codes.'
              : 'Enter the 6-digit code from your authenticator app.'}
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200"
        >
          {error}
        </p>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <input
          type="text"
          inputMode={useRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          autoFocus
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={useRecovery ? 'XXXX-XXXX' : '123456'}
          className="w-full rounded-xl border border-[#07212B]/15 bg-white px-4 py-3 text-center font-mono text-base tracking-[0.2em] text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9]"
        />
        <button
          type="submit"
          disabled={submitting || !code.trim()}
          className="aurora-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Verify &amp; Continue
        </button>
      </form>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => {
            setUseRecovery((prev) => !prev);
            setCode('');
            setError('');
          }}
          className="font-medium text-[#0C7C92] hover:underline dark:text-[#22D3EE]"
        >
          {useRecovery ? 'Use authenticator code' : 'Use a recovery code instead'}
        </button>
        <button
          type="button"
          onClick={() => void onCancel()}
          className="text-[#4A6B78] hover:text-[#07212B] dark:text-[#B4CED7]"
        >
          Cancel &amp; sign out
        </button>
      </div>
    </div>
  );
}
