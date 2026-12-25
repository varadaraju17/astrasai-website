'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import AuthShowcasePanel from '@/components/features/auth/AuthShowcasePanel';
import AuthSignedInCard from '@/components/features/auth/AuthSignedInCard';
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
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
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

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      navigateAfterSignIn();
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
      navigateAfterSignIn();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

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
      <div className="lg:col-span-7 aurora-card-frame rounded-[29px] p-[1.5px] shadow-[0_30px_90px_rgba(99,102,241,0.22)]">
        <div className="h-full rounded-[27.5px] bg-[#F8FAFC] p-7 sm:p-9 space-y-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          {sessionExpired && (
            <p role="status" className="text-sm text-amber-700">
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
              className="grid grid-cols-2 p-1 rounded-2xl bg-white border border-slate-900/[0.08]"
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
                className={`py-2.5 rounded-xl text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60 ${
                  mode === 'signin'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.35)]'
                    : 'text-[#475569] hover:text-[#0F172A]'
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
                className={`py-2.5 rounded-xl text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60 ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.35)]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold text-[#0F172A]">Reset your password</h1>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setNotice('');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:text-[#4F46E5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60 rounded px-1"
              >
                ← Back to Sign In
              </button>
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
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{notice}</span>
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogle()}
                className="w-full px-4 py-3 rounded-xl bg-white text-[#0B101C] hover:bg-slate-100 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark />}
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-[#475569]">
                <span className="h-px flex-1 bg-slate-900/[0.05]" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-slate-900/[0.05]" />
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
              className="text-[#4F46E5] hover:underline rounded px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
            >
              Terms
            </Link>{' '}
            and{' '}
            <Link
              href="/privacy-policy"
              className="text-[#4F46E5] hover:underline rounded px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
