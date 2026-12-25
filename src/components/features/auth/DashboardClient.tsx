'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Clock,
  LayoutGrid,
  Loader2,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { SavedPreviewSummary } from '@/types';
import { useAuth } from '@/components/features/auth/AuthContext';
import DashboardOverviewTab from '@/components/features/dashboard/DashboardOverviewTab';
import PreviewModal from '@/components/features/dashboard/PreviewModal';
import ProfileSettingsTab from '@/components/features/dashboard/ProfileSettingsTab';
import { useDashboardData } from '@/components/features/dashboard/useDashboardData';
import WorkspaceError from '@/components/ui/WorkspaceError';
import { navigateWithDocumentPolicy } from '@/components/layout/DocumentPolicyBoundary';
import { downloadPreviewHtml } from '@/lib/demo/downloadPreview';
import SavedPreviewsTab from '@/components/features/dashboard/SavedPreviewsTab';

type DashTab = 'overview' | 'previews' | 'activity' | 'profile';

function getUtcResetCountdown(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const h = Math.floor(diffMs / 3_600_000);
  const m = Math.floor((diffMs % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export default function DashboardClient() {
  const {
    profile,
    quotas,
    loading,
    signOut,
    refreshSession,
    sendPasswordReset,
    sessionError,
    sessionExpired,
    expireSession,
  } = useAuth();
  const [activeTab, setActiveTab] = useState<DashTab>('overview');
  const [actionError, setActionError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const dashboard = useDashboardData(profile?.uid, expireSession);
  const {
    previews,
    events,
    previewsError,
    activityError,
    loadingPreviews,
    loadingActivity,
    retry,
  } = dashboard;
  const [modalPreview, setModalPreview] = useState<{
    title: string;
    industry: string;
    html: string;
  } | null>(null);
  const [resetIn] = useState(getUtcResetCountdown);

  useEffect(() => {
    if (!loading && !profile && !sessionError && !signingOut) {
      navigateWithDocumentPolicy(
        sessionExpired ? '/login?next=/dashboard&expired=1' : '/login?next=/dashboard',
        'replace'
      );
    }
  }, [loading, profile, sessionError, sessionExpired, signingOut]);

  const triggerDownload = (title: string, html: string) => {
    downloadPreviewHtml(
      html,
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'preview'}.html`
    );
  };

  const getSavedHtml = async (id: string) => {
    const res = await fetch(`/api/previews/${id}`, { cache: 'no-store' });
    if (res.status === 401) {
      expireSession();
      return;
    }
    if (!res.ok) throw new Error('Saved preview request failed');
    const data = (await res.json()) as { html?: string };
    if (!data?.html || typeof data.html !== 'string') throw new Error('Missing saved preview');
    return data.html;
  };

  const openPreview = async (preview: SavedPreviewSummary) => {
    setActionError('');
    try {
      const html = await getSavedHtml(preview.id);
      if (html) setModalPreview({ title: preview.businessName, industry: preview.industry, html });
    } catch {
      setActionError('Could not open the saved preview. Please try again.');
    }
  };

  const handleDownloadPreview = async (preview: SavedPreviewSummary) => {
    setActionError('');
    try {
      const html = await getSavedHtml(preview.id);
      if (html) triggerDownload(preview.businessName, html);
    } catch {
      setActionError('Could not download the saved preview. Please try again.');
    }
  };

  const handleDeletePreview = async (id: string) => {
    setActionError('');
    try {
      const res = await fetch(`/api/previews/${id}`, { method: 'DELETE' });
      if (res.status === 401) {
        expireSession();
        return false;
      }
      if (!res.ok) throw new Error('Delete failed');
      dashboard.removePreview(id);
      await refreshSession();
      return true;
    } catch {
      setActionError('Could not delete the saved preview. Please try again.');
      return false;
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setActionError('');
    try {
      await signOut();
      navigateWithDocumentPolicy('/');
    } catch {
      setActionError('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  };

  if (!profile && sessionError) {
    return <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />;
  }

  if (loading || !profile) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-[#475569] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading your workspace...
      </div>
    );
  }

  const tabs: Array<{
    id: DashTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Overview', icon: Sparkles },
    {
      id: 'previews',
      label:
        loadingPreviews || previewsError ? 'Saved Previews' : `Saved Previews (${previews.length})`,
      icon: LayoutGrid,
    },
    { id: 'activity', label: 'My Activity', icon: Activity },
    { id: 'profile', label: 'Profile & Settings', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-[26px] p-[1px] bg-gradient-to-r from-cyan-400/35 via-indigo-400/35 to-pink-400/35 shadow-[0_24px_70px_rgba(99,102,241,0.14)]">
        <div className="rounded-[25px] bg-gradient-to-br from-[#F3F5FA] via-[#F3F5FA] to-[#F3F5FA] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(168,85,247,0.22), rgba(34,211,238,0.12) 45%, transparent 72%)',
            }}
          />
          <div className="relative flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl border border-[#60A5FA]/35 bg-[#3B82F6]/15 flex items-center justify-center text-xl font-bold text-[#4F46E5] shrink-0">
              {profile.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#60A5FA]/35 bg-[#3B82F6]/10 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#4F46E5]">
                  <Shield className="w-3 h-3" />
                  {quotas?.tierLabel || 'Member'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                  <Clock className="w-3 h-3" />
                  Quotas reset in {resetIn}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight truncate">
                Welcome, {profile.displayName}
              </h1>
              <p className="text-xs text-[#475569] truncate">
                {profile.email}
                {profile.company ? ` · ${profile.company}` : ''}
                {profile.useCase ? ` · ${profile.useCase}` : ''}
              </p>
            </div>
          </div>

          <div className="relative flex flex-wrap gap-2.5">
            {profile.role === 'admin' && (
              <Link
                href="/admin"
                className="px-4 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Console
              </Link>
            )}
            <Link
              href="/demo-preview"
              className="aurora-btn px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              New Preview
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="px-3.5 py-2.5 rounded-xl border border-slate-900/[0.1] hover:border-[#60A5FA]/50 text-[#334155] hover:text-[#0F172A] text-sm font-medium inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {/* Onboarding Prompt for Google users missing details */}
      {!profile.onboardingCompleted && activeTab !== 'profile' && (
        <div className="rounded-2xl border border-[#60A5FA]/30 bg-[#3B82F6]/10 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#1D4ED8]">
            Finish setting up your profile (company, phone, and role) to personalize your workspace.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="aurora-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold"
          >
            Complete Profile →
          </button>
        </div>
      )}

      {actionError && <WorkspaceError message={actionError} />}
      {sessionError && (
        <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.35)]'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.03]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && <DashboardOverviewTab quotas={quotas} />}

      {/* Saved Previews Tab */}
      {activeTab === 'previews' && (
        <SavedPreviewsTab
          previews={previews}
          loading={loadingPreviews}
          error={previewsError}
          onRetry={retry}
          onOpenPreview={openPreview}
          onDownloadPreview={handleDownloadPreview}
          onDeletePreview={handleDeletePreview}
        />
      )}

      {/* Activity Tab */}
      {activeTab === 'activity' && (
        <div className="rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] p-6 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#0F172A]">Recent Activity</h2>
          {loadingActivity ? (
            <p role="status" className="text-sm text-[#475569] py-8 text-center">
              Loading recent activity...
            </p>
          ) : activityError ? (
            <WorkspaceError message={activityError} onRetry={retry} />
          ) : events.length === 0 ? (
            <p className="text-sm text-[#475569] py-8 text-center">No activity logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-900/[0.08]">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full ${ev.ok ? 'bg-emerald-400' : 'bg-rose-400'}`}
                    />
                    <span className="font-semibold text-[#0F172A]">{ev.tool}</span>
                    <span className="text-[#475569] font-mono">{ev.provider}</span>
                  </div>
                  <span className="text-[#475569]">
                    {new Date(ev.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <ProfileSettingsTab
          profile={profile}
          onSaved={refreshSession}
          onResetPassword={sendPasswordReset}
          onSessionExpired={expireSession}
          onAccountDeleted={async () => {
            setSigningOut(true);
            try {
              await signOut();
              navigateWithDocumentPolicy('/');
            } catch {
              setSigningOut(false);
              throw new Error('Account deleted, but sign-out could not finish. Please try again.');
            }
          }}
        />
      )}

      {modalPreview && (
        <PreviewModal
          title={modalPreview.title}
          industry={modalPreview.industry}
          html={modalPreview.html}
          onClose={() => setModalPreview(null)}
          onDownload={() => triggerDownload(modalPreview.title, modalPreview.html)}
        />
      )}
    </div>
  );
}
