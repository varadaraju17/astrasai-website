'use client';

import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Save, UserX } from 'lucide-react';
import MfaSettingsCard from '@/components/features/dashboard/MfaSettingsCard';
import type { SessionUserProfile } from '@/components/features/auth/AuthContext';

const USE_CASES = [
  'Founder / Startup',
  'Business Owner',
  'Agency / Freelancer',
  'Product / Developer',
  'Student / Researcher',
];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder:text-[#475569]/60 focus:outline-none focus:border-[#60A5FA] focus-visible:ring-2 focus-visible:ring-[#60A5FA]/30';

interface ProfileSettingsTabProps {
  profile: SessionUserProfile;
  onSaved: () => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onAccountDeleted: () => Promise<void>;
  onSessionExpired: () => void;
}

export default function ProfileSettingsTab({
  profile,
  onSaved,
  onResetPassword,
  onAccountDeleted,
  onSessionExpired,
}: ProfileSettingsTabProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone);
  const [company, setCompany] = useState(profile.company);
  const [industry, setIndustry] = useState(profile.industry);
  const [useCase, setUseCase] = useState(profile.useCase || USE_CASES[0]);
  const [saving, setSaving] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setSaving(true);
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          phone: phone.trim(),
          company: company.trim(),
          industry: industry.trim(),
          useCase,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        setStatusMsg({ ok: false, text: data?.error || 'Could not save profile.' });
        return;
      }
      await onSaved();
      setStatusMsg({ ok: true, text: 'Profile updated successfully.' });
    } catch {
      setStatusMsg({ ok: false, text: 'Could not save profile. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleteText !== 'DELETE') return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch('/api/account', { method: 'DELETE' });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setDeleteError(data?.error || 'Could not delete account. Please try again.');
        return;
      }
      setShowDeleteConfirm(false);
      await onAccountDeleted().catch(() =>
        setDeleteError('Account deleted. Please sign out to end this session.')
      );
    } catch {
      setDeleteError('Could not delete account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Profile Details</h2>
            <p className="text-xs text-[#475569]">Keep your workspace profile up to date.</p>
          </div>
          {statusMsg && (
            <span
              role={statusMsg.ok ? 'status' : 'alert'}
              className={`text-xs font-medium inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                statusMsg.ok
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {statusMsg.ok && <CheckCircle2 className="w-3.5 h-3.5" />}
              {statusMsg.text}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#334155]">
              Full Name
            </label>
            <input
              id="prof-name"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-email" className="block text-xs font-medium text-[#334155]">
              Email (read-only)
            </label>
            <input
              id="prof-email"
              value={profile.email}
              disabled
              className={`${INPUT_CLASS} opacity-60 cursor-not-allowed`}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-phone" className="block text-xs font-medium text-[#334155]">
              Phone / WhatsApp
            </label>
            <input
              id="prof-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-company" className="block text-xs font-medium text-[#334155]">
              Company / Brand
            </label>
            <input
              id="prof-company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme Studio"
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-industry" className="block text-xs font-medium text-[#334155]">
              Industry
            </label>
            <input
              id="prof-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="SaaS, Healthcare, Retail..."
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-usecase" className="block text-xs font-medium text-[#334155]">
              Primary Role
            </label>
            <select
              id="prof-usecase"
              value={useCase}
              onChange={(e) => setUseCase(e.target.value)}
              className={INPUT_CLASS}
            >
              {USE_CASES.map((opt) => (
                <option key={opt} value={opt} className="bg-white">
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white disabled:opacity-50 text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Changes
          </button>
          <button
            type="button"
            onClick={async () => {
              setStatusMsg(null);
              try {
                await onResetPassword(profile.email);
                setResetSent(true);
              } catch {
                setStatusMsg({
                  ok: false,
                  text: 'Could not send the password reset email. Please try again.',
                });
              }
            }}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-[#60A5FA]/50 text-[#334155] hover:text-[#0F172A] text-sm font-medium inline-flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            {resetSent ? 'Reset Email Sent' : 'Send Password Reset Email'}
          </button>
        </div>
      </form>

      <MfaSettingsCard />

      <div className="rounded-xl border border-rose-200 bg-rose-50/60 dark:border-rose-400/30 dark:bg-rose-500/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-rose-800 dark:text-rose-200">
              Danger Zone — Delete Account
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#CBE0E7] mt-0.5">
              Permanently removes your profile and personal data. Shared workspace records stay with
              the workspace. Resolve any workspace ownership before deleting your account.
            </p>
          </div>
          {!showDeleteConfirm && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="px-4 py-2 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25 inline-flex items-center gap-1.5"
            >
              <UserX className="w-3.5 h-3.5" />
              Delete Account
            </button>
          )}
        </div>
        {deleteError && (
          <p role="alert" className="text-sm text-rose-800 dark:text-rose-200">
            {deleteError}
          </p>
        )}
        {showDeleteConfirm && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-rose-200 dark:border-rose-400/25">
            <input
              type="text"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              aria-label="Type DELETE to confirm account deletion"
              placeholder='Type "DELETE" to confirm'
              className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-xs text-[#0F172A] dark:bg-[#0B232E] dark:border-rose-400/35 dark:text-[#ECF6F9] focus:outline-none focus:border-rose-400"
            />
            <button
              type="button"
              disabled={deleteText !== 'DELETE' || deleting}
              onClick={() => void handleDelete()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-semibold"
            >
              {deleting ? 'Deleting...' : 'Confirm Permanent Delete'}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setShowDeleteConfirm(false);
                setDeleteText('');
                setDeleteError('');
              }}
              className="px-3 py-2 text-xs text-[#475569] hover:text-[#0F172A]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
