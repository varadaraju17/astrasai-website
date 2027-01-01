'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import AuthShowcasePanel from '@/components/features/auth/AuthShowcasePanel';
import AuthSignedInCard from '@/components/features/auth/AuthSignedInCard';
import MfaChallengePanel from '@/components/features/auth/MfaChallengePanel';
import PasswordFields from '@/components/features/auth/PasswordFields';
import SignUpDetailsFields, { GoogleMark } from '@/components/features/auth/SignUpDetailsFields';
import {
  AUTH_INPUT_CLASS,
  AUTH_USE_CASES,
  formatAuthError,
  getPasswordStrength,
  getSafeRedirectPath,
} from '@/components/features/auth/authHelpers';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  navigateWithDocumentPolicy,
  usesPreviewPolicy,
} from '@/components/layout/DocumentPolicyBoundary';
import WorkspaceError from '@/components/ui/WorkspaceError';

export default function LoginCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get('next'));
  const sessionExpired = searchParams.get('expired') === '1';
  const {
    profile,
    loading,
    sessionError,
    refreshSession,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [useCase, setUseCase] = useState(AUTH_USE_CASES[0]);
  const [industry, setIndustry] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const navigateAfterSignIn = () => {
    if (usesPreviewPolicy(new URL(nextPath, window.location.href).pathname)) {
      navigateWithDocumentPolicy(nextPath);
    } else {
      router.push(nextPath);
      router.refresh();
    }
  };

  const completeSignInOrChallenge = async () => {
    try {
      const mfaRes = await fetch('/api/auth/mfa/status', { cache: 'no-store' });
      if (mfaRes.ok) {
        const mfaData = (await mfaRes.json()) as { enabled?: boolean; mfaVerified?: boolean };
        if (mfaData.enabled && !mfaData.mfaVerified) {
          setMfaRequired(true);
          return;
        }
      }
    } catch {
      // Proceed if status check fails transiently; protected MFA routes enforce server-side.
    }
    navigateAfterSignIn();
  };

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      await completeSignInOrChallenge();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'reset') {
      if (!email.trim()) {
        setError('Please enter your email address.');
        return;
      }
      setSubmitting(true);
      try {
        await sendPasswordReset(email.trim());
        setNotice('Password reset link sent. Check your inbox (and spam folder).');
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'signup') {
      if (!name.trim() || name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          company: company.trim(),
          useCase,
          industry: industry.trim(),
        });
      } else {
        await signInWithEmail(email.trim(), password);
      }
      await completeSignInOrChallenge();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (mfaRequired) {
    return (
      <div className="max-w-md mx-auto porcelain-sky rounded-3xl p-7 sm:p-9 shadow-[0_22px_54px_-22px_rgba(15,23,42,0.14)]">
        <MfaChallengePanel
          onVerified={() => {
            setMfaRequired(false);
            navigateAfterSignIn();
          }}
          onCancel={async () => {
            setMfaRequired(false);
            await signOut().catch(() => {});
          }}
        />
      </div>
    );
  }

  if (!loading && profile) {
    return (
      <AuthSignedInCard
        displayName={profile.displayName}
        email={profile.email}
        isAdmin={profile.role === 'admin'}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch max-w-5xl mx-auto">
      {/* Left Value Showcase */}
      <AuthShowcasePanel />

      {/* Right Interactive Auth Card */}
      <div className="lg:col-span-7 porcelain-sky rounded-3xl p-7 sm:p-9 space-y-6 shadow-[0_22px_54px_-22px_rgba(15,23,42,0.14)]">
        {sessionExpired && (
          <p role="status" className="text-sm text-amber-800">
            Your session expired. Please sign in again.
          </p>
        )}
        {sessionError && (
          <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />
        )}
        {mode !== 'reset' ? (
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-2xl bg-slate-50 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError('');
                setNotice('');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]/50 ${
                mode === 'signin' ? 'btn-petrol' : 'text-[#385763] hover:text-[#07212B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]/50 ${
                mode === 'signup' ? 'btn-petrol' : 'text-[#385763] hover:text-[#07212B]'
              }`}
            >
              Create Account
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#0C7C92]/25 bg-[#0C7C92]/10 dark:border-[#22D3EE]/30 dark:bg-[#102F3D]">
                <Lock className="h-5 w-5 text-[#0C7C92] dark:text-[#22D3EE]" aria-hidden="true" />
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setNotice('');
                }}
                className="rounded px-1.5 py-1 text-xs font-semibold text-[#0C7C92] hover:text-[#07212B] dark:text-[#22D3EE] dark:hover:text-[#ECF6F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]/50"
              >
                ← Back to Sign In
              </button>
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-[#07212B] dark:text-[#ECF6F9]">
                Reset your password
              </h1>
              <p className="text-xs leading-relaxed text-[#4A6B78] dark:text-[#B4CED7]">
                Enter the email linked to your Astras AI account. We&apos;ll send a secure reset
                link — check your spam or promotions folder if it doesn&apos;t arrive within 2
                minutes.
              </p>
            </div>
          </div>
        )}

        {mode !== 'reset' && (
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#2563EB]" />
              {mode === 'signin' ? 'Sign in to your account' : 'Create your free account'}
            </h1>
            <p className="text-xs text-[#475569]">
              {mode === 'signin'
                ? 'Welcome back! Enter your credentials or continue with Google.'
                : 'Tell us a little about you so we can tailor your AI workspace.'}
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogle()}
              className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200/90 text-slate-900 hover:bg-slate-50 hover:border-sky-300 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark />}
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-[#475569]">
              <span className="h-px flex-1 bg-slate-100" />
              <span>or with email</span>
              <span className="h-px flex-1 bg-slate-100" />
            </div>
          </>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'signup' && (
            <SignUpDetailsFields
              name={name}
              phone={phone}
              company={company}
              industry={industry}
              useCase={useCase}
              onNameChange={setName}
              onPhoneChange={setPhone}
              onCompanyChange={setCompany}
              onIndustryChange={setIndustry}
              onUseCaseChange={setUseCase}
            />
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#334155]">
              Email Address <span className="text-[#2563EB]">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className={AUTH_INPUT_CLASS}
            />
          </div>

          {mode !== 'reset' && (
            <PasswordFields
              mode={mode}
              password={password}
              confirmPassword={confirmPassword}
              showPassword={showPassword}
              strength={strength}
              onPasswordChange={setPassword}
              onConfirmPasswordChange={setConfirmPassword}
              onToggleShow={() => setShowPassword((s) => !s)}
              onForgotPassword={() => {
                setMode('reset');
                setError('');
                setNotice('');
              }}
            />
          )}

          <button
            type="submit"
            disabled={submitting}
            className="aurora-btn w-full px-4 py-3 rounded-xl disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
                ? 'Create Free Account'
                : 'Send Password Reset Email'}
          </button>
        </form>

        <p className="text-[11px] text-center text-[#475569] leading-relaxed">
          By continuing, you agree to our{' '}
          <Link
            href="/terms-of-service"
            className="text-[#1D4ED8] hover:underline rounded px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
          >
            Terms
          </Link>{' '}
          and{' '}
          <Link
            href="/privacy-policy"
            className="text-sky-700 hover:underline rounded px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
