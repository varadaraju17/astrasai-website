'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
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
  const [manualTab, setManualTab] = useState<DashTab | null>(null);
  const urlTab = useSyncExternalStore<DashTab>(
    () => () => {},
    () => {
      const t = new URLSearchParams(window.location.search).get('tab');
      return t === 'overview' || t === 'previews' || t === 'activity' || t === 'profile'
        ? t
        : 'overview';
    },
    () => 'overview'
  );
  const activeTab = manualTab ?? urlTab;
  const setActiveTab = (tab: DashTab) => setManualTab(tab);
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
      <div className="flex-1 flex items-center justify-center text-[#4F6E79] text-sm gap-2">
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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Crisp 48px Aurora Porcelain workspace bar */}
      <div className="h-12 px-4 sm:px-5 border-b border-slate-200/80 porcelain-sidebar flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-[#07212B] text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
            {profile.displayName.charAt(0).toUpperCase()}
          </div>
          <h1 className="text-[13px] font-semibold text-[#07212B] truncate">
            {profile.displayName}
          </h1>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#07212B]/10 bg-[#EFF5F7]/70 text-[10px] font-medium text-[#31525E] shrink-0">
            <Shield className="w-2.5 h-2.5" />
            {quotas?.tierLabel || 'Member'}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[#5B7883] shrink-0">
            <Clock className="w-3 h-3" />
            Resets in {resetIn}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {profile.role === 'admin' && (
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin Console</span>
            </Link>
          )}
          <Link
            href="/demo-preview"
            className="px-3 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Preview</span>
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="px-2.5 py-1.5 rounded-lg border border-[#07212B]/10 bg-white hover:border-[#0C7C92]/45 text-[#385763] hover:text-[#07212B] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            aria-label="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Pinned hairline tab bar */}
      <div className="px-4 sm:px-5 border-b border-[#07212B]/10 bg-white shrink-0">
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar"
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
                className={`relative px-3 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border-b-2 -mb-px ${
                  active
                    ? 'border-[#07212B] text-[#07212B]'
                    : 'border-transparent text-[#4F6E79] hover:text-[#07212B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable workspace content */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#EFF5F7]/70">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Petrol Welcome Banner matching Teal Architectural Glass */}
          <div className="petrol-panel rounded-2xl p-6 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E3A148]">
                {quotas?.tierLabel || 'Member'} · Resets in {resetIn}
              </p>
              <h2 className="text-2xl font-bold tracking-tight truncate">
                Welcome back,{' '}
                <span className="font-editorial italic font-normal text-[#6DE4F2]">
                  {profile.displayName}
                </span>
              </h2>
              <p className="text-xs text-[#BDD6DF] truncate">
                {profile.email}
                {profile.company ? ` · ${profile.company}` : ''}
                {profile.useCase ? ` · ${profile.useCase}` : ''}
              </p>
            </div>
            <Link
              href="/demo-preview"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-white text-[#07212B] hover:bg-[#EFF5F7] transition-colors shrink-0 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0C7C92]" />
              New Website Preview
            </Link>
          </div>

          {/* Onboarding Prompt for Google users missing details */}
          {!profile.onboardingCompleted && activeTab !== 'profile' && (
            <div className="rounded-xl porcelain-sky px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-sky-900">
                Finish setting up your profile (company, phone, and role) to personalize your
                workspace.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-3 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium transition-colors"
              >
                Complete Profile →
              </button>
            </div>
          )}

          {actionError && <WorkspaceError message={actionError} />}
          {sessionError && (
            <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />
          )}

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
            <div className="rounded-2xl porcelain-sky p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
              {loadingActivity ? (
                <p role="status" className="text-sm text-[#4F6E79] py-8 text-center">
                  Loading recent activity...
                </p>
              ) : activityError ? (
                <WorkspaceError message={activityError} onRetry={retry} />
              ) : events.length === 0 ? (
                <p className="text-sm text-[#4F6E79] py-8 text-center">No activity logged yet.</p>
              ) : (
                <div className="divide-y divide-[#07212B]/10">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full ${ev.ok ? 'bg-emerald-500' : 'bg-rose-500'}`}
                        />
                        <span className="font-semibold text-[#07212B]">{ev.tool}</span>
                        <span className="text-[#4F6E79] font-mono">{ev.provider}</span>
                      </div>
                      <span className="text-[#4F6E79]">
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
                  throw new Error(
                    'Account deleted, but sign-out could not finish. Please try again.'
                  );
                }
              }}
            />
          )}
        </div>
      </div>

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
