'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import SavedPreviewsTab from '@/components/features/dashboard/SavedPreviewsTab';

type DashTab = 'overview' | 'previews' | 'activity' | 'profile';

interface UserEventItem {
  id: string;
  tool: string;
  provider: string;
  ok: boolean;
  createdAt: string;
}

function getUtcResetCountdown(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  const h = Math.floor(diffMs / 3_600_000);
  const m = Math.floor((diffMs % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export default function DashboardClient() {
  const router = useRouter();
  const { profile, quotas, loading, signOut, refreshSession, sendPasswordReset } = useAuth();
  const [activeTab, setActiveTab] = useState<DashTab>('overview');
  const [previews, setPreviews] = useState<SavedPreviewSummary[]>([]);
  const [events, setEvents] = useState<UserEventItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [modalPreview, setModalPreview] = useState<{
    title: string;
    industry: string;
    html: string;
  } | null>(null);
  const [resetIn] = useState(getUtcResetCountdown);

  // Ensure /dashboard loads with demoPreviewCsp so saved previews in PreviewModal
  // can load Tailwind CDN and Google Fonts inside the sandboxed srcDoc iframe.
  useEffect(() => {
    try {
      const navEntry = window.performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined;
      if (!navEntry?.name) return;
      const initialPath = new URL(navEntry.name).pathname;
      if (initialPath !== '/dashboard' && initialPath !== '/demo-preview') {
        window.location.replace(window.location.href);
      }
    } catch {
      // Ignore navigation timing errors in restricted environments
    }
  }, []);

  useEffect(() => {
    if (!loading && !profile) {
      router.replace('/login?next=/dashboard');
      return;
    }
    if (!profile) return;

    let active = true;
    Promise.all([
      fetch('/api/previews', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/account/activity', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([prevData, actData]: [{ previews?: SavedPreviewSummary[] } | null, { events?: UserEventItem[] } | null]) => {
        if (!active) return;
        if (prevData?.previews) setPreviews(prevData.previews);
        if (actData?.events) setEvents(actData.events);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [loading, profile, router]);

  const triggerDownload = (title: string, html: string) => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'preview'}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const openPreview = async (preview: SavedPreviewSummary) => {
    const res = await fetch(`/api/previews/${preview.id}`);
    if (!res.ok) return;
    const data = (await res.json()) as { html?: string };
    if (data.html) {
      setModalPreview({ title: preview.businessName, industry: preview.industry, html: data.html });
    }
  };

  const handleDownloadPreview = async (preview: SavedPreviewSummary) => {
    const res = await fetch(`/api/previews/${preview.id}`);
    if (!res.ok) return;
    const data = (await res.json()) as { html?: string };
    if (data.html) triggerDownload(preview.businessName, data.html);
  };

  const handleDeletePreview = async (id: string) => {
    const res = await fetch(`/api/previews/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setPreviews((prev) => prev.filter((p) => p.id !== id));
      await refreshSession();
    }
  };

  if (loading || !profile) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-[#94A3B8] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading your workspace...
      </div>
    );
  }

  const tabs: Array<{ id: DashTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Sparkles },
    { id: 'previews', label: `Saved Previews (${previews.length})`, icon: LayoutGrid },
    { id: 'activity', label: 'My Activity', icon: Activity },
    { id: 'profile', label: 'Profile & Settings', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-[26px] p-[1px] bg-gradient-to-r from-cyan-400/35 via-indigo-400/35 to-pink-400/35 shadow-[0_24px_70px_rgba(99,102,241,0.14)]">
      <div className="rounded-[25px] bg-gradient-to-br from-[#0B101C] via-[#0E1328] to-[#0B0F1F] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-5 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(168,85,247,0.22), rgba(34,211,238,0.12) 45%, transparent 72%)',
          }}
        />
        <div className="relative flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl border border-[#60A5FA]/35 bg-[#3B82F6]/15 flex items-center justify-center text-xl font-bold text-[#93C5FD] shrink-0">
            {profile.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#60A5FA]/35 bg-[#3B82F6]/10 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#93C5FD]">
                <Shield className="w-3 h-3" />
                {quotas?.tierLabel || 'Member'}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
                <Clock className="w-3 h-3" />
                Quotas reset in {resetIn}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F7FB] tracking-tight truncate">
              Welcome, {profile.displayName}
            </h1>
            <p className="text-xs text-[#94A3B8] truncate">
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
              className="px-4 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-sm font-semibold inline-flex items-center gap-1.5"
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
            onClick={async () => {
              await signOut();
              router.push('/');
            }}
            className="px-3.5 py-2.5 rounded-xl border border-white/[0.12] hover:border-[#60A5FA]/50 text-[#CBD5E1] hover:text-white text-sm font-medium inline-flex items-center gap-1.5"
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
          <p className="text-xs sm:text-sm text-[#BFDBFE]">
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

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl border border-white/[0.08] bg-[#0B101C]"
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
                  : 'text-[#94A3B8] hover:text-[#F5F7FB] hover:bg-white/[0.04]'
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
          loading={loadingData}
          onOpenPreview={openPreview}
          onDownloadPreview={handleDownloadPreview}
          onDeletePreview={handleDeletePreview}
        />
      )}

      {/* Activity Tab */}
      {activeTab === 'activity' && (
        <div className="rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#F5F7FB]">Recent Activity</h2>
          {events.length === 0 ? (
            <p className="text-sm text-[#94A3B8] py-8 text-center">No activity logged yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {events.map((ev) => (
                <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full ${ev.ok ? 'bg-emerald-400' : 'bg-rose-400'}`}
                    />
                    <span className="font-semibold text-[#F5F7FB]">{ev.tool}</span>
                    <span className="text-[#94A3B8] font-mono">{ev.provider}</span>
                  </div>
                  <span className="text-[#94A3B8]">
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
          onAccountDeleted={async () => {
            await signOut();
            router.push('/');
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
