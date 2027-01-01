'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { loadFirebaseAuthBundle } from '@/lib/firebase/client';

type ResetState = 'verifying' | 'ready' | 'submitting' | 'success' | 'invalid';

export default function ResetPasswordCard() {
  const searchParams = useSearchParams();
  const oobCode = searchParams.get('oobCode')?.trim() || '';

  const [state, setState] = useState<ResetState>(oobCode ? 'verifying' : 'invalid');
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    oobCode ? null : 'This password reset link is missing a verification code.'
  );

  useEffect(() => {
    if (!oobCode) return;
    let active = true;

    void (async () => {
      try {
        const bundle = await loadFirebaseAuthBundle();
        if (!bundle) {
          if (active) {
            setError('Authentication is not configured in this environment.');
            setState('invalid');
          }
          return;
        }
        const email = await bundle.authMod.verifyPasswordResetCode(bundle.auth, oobCode);
        if (active) {
          setAccountEmail(email);
          setState('ready');
        }
      } catch {
        if (active) {
          setError('This reset link is invalid or has expired. Please request a new one.');
          setState('invalid');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [oobCode]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setState('submitting');
    try {
      const bundle = await loadFirebaseAuthBundle();
      if (!bundle) {
        setError('Authentication service is unavailable.');
        setState('ready');
        return;
      }
      await bundle.authMod.confirmPasswordReset(bundle.auth, oobCode, password);
      setState('success');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/weak-password') {
        setError('Please choose a stronger password (at least 8 characters with letters/numbers).');
        setState('ready');
        return;
      }
      setError('This reset link has expired or was already used. Please request a new link.');
      setState('invalid');
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#07212B]/10 bg-white/90 p-6 sm:p-8 shadow-xl backdrop-blur dark:border-white/10 dark:bg-[#0B222C]/90 space-y-5">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0C7C92]/25 bg-[#0C7C92]/10 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#0C7C92] dark:border-[#18C4D8]/30 dark:bg-[#18C4D8]/15 dark:text-[#67E8F9]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Account Security
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#07212B] dark:text-[#ECF6F9]">
          Set a new password
        </h1>
        {accountEmail && state !== 'success' && (
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">
            Updating password for{' '}
            <strong className="font-semibold text-[#07212B] dark:text-[#ECF6F9]">
              {accountEmail}
            </strong>
          </p>
        )}
      </div>

      {state === 'verifying' && (
        <div className="flex items-center gap-2.5 py-6 text-sm text-[#475569] dark:text-[#9CBCC7]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0C7C92] dark:text-[#22D3EE]" />
          Verifying your secure reset link…
        </div>
      )}

      {state === 'success' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-300" />
            <p>Your password has been updated. You can now sign in with your new password.</p>
          </div>
          <Link
            href="/login"
            className="inline-flex w-full min-h-11 items-center justify-center rounded-xl bg-[#0C7C92] hover:bg-[#096477] text-white dark:bg-[#22D3EE] dark:hover:bg-[#38DCF3] dark:text-[#06161D] px-4 text-sm font-semibold transition-colors"
          >
            Continue to Sign In
          </Link>
        </div>
      )}

      {state === 'invalid' && (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <p>{error || 'This password reset link is invalid or expired.'}</p>
          </div>
          <Link
            href="/login"
            className="inline-flex w-full min-h-11 items-center justify-center gap-2 rounded-xl border border-[#07212B]/15 bg-white hover:bg-slate-50 text-[#07212B] dark:border-white/15 dark:bg-[#071A23] dark:hover:bg-[#0E2936] dark:text-[#ECF6F9] px-4 text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Request a New Reset Link
          </Link>
        </div>
      )}

      {(state === 'ready' || state === 'submitting') && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]"
            >
              New password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-[#7FA0AD]" />
              <input
                id="new-password"
                name="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                disabled={state === 'submitting'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-10 py-2.5 text-sm text-[#07212B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600/30 focus:border-cyan-600 dark:border-white/15 dark:bg-[#071A23] dark:text-[#ECF6F9] dark:placeholder:text-[#7FA0AD]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:text-[#7FA0AD] dark:hover:text-[#ECF6F9]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirm-password"
              className="block text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]"
            >
              Confirm new password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-[#7FA0AD]" />
              <input
                id="confirm-password"
                name="confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                disabled={state === 'submitting'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-[#07212B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600/30 focus:border-cyan-600 dark:border-white/15 dark:bg-[#071A23] dark:text-[#ECF6F9] dark:placeholder:text-[#7FA0AD]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={state === 'submitting'}
            className="inline-flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0C7C92] hover:bg-[#096477] disabled:opacity-60 text-white dark:bg-[#22D3EE] dark:hover:bg-[#38DCF3] dark:text-[#06161D] px-4 text-sm font-semibold transition-colors"
          >
            {state === 'submitting' && <Loader2 className="h-4 w-4 animate-spin" />}
            {state === 'submitting' ? 'Updating password…' : 'Update Password'}
          </button>

          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0C7C92] dark:text-[#9CBCC7] dark:hover:text-[#67E8F9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </form>
      )}
    </div>
  );
}
