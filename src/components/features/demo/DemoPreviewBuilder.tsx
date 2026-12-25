'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Lock, Sparkles } from 'lucide-react';
import type { ReferenceMode, ThemeMode, ViewportMode } from '@/types';
import { useAuth } from '@/components/features/auth/AuthContext';
import DesignBriefForm from '@/components/features/demo/DesignBriefForm';
import PreviewStage from '@/components/features/demo/PreviewStage';
import { slugify } from '@/components/features/demo/presets';
import { applyLogoToHtml } from '@/lib/demo/injectLogo';
import { downloadPreviewHtml } from '@/lib/demo/downloadPreview';
import WorkspaceError from '@/components/ui/WorkspaceError';

export default function DemoPreviewBuilder() {
  const {
    profile,
    quotas,
    loading: authLoading,
    refreshSession,
    sessionError,
    sessionExpired,
    expireSession,
  } = useAuth();
  const [businessName, setBusinessName] = useState('');
  const [industry, setIndustry] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [description, setDescription] = useState('');
  const [services, setServices] = useState('');
  const [contact, setContact] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [referenceMode, setReferenceMode] = useState<ReferenceMode>('preserve');
  const [primaryColor, setPrimaryColor] = useState('#2563eb');
  const [accentColor, setAccentColor] = useState('#06b6d4');
  const [theme, setTheme] = useState<ThemeMode>('light');

  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [rawPreviewHtml, setRawPreviewHtml] = useState('');
  const [previewVersion, setPreviewVersion] = useState(0);
  const [previewName, setPreviewName] = useState('');

  const previewHtml = useMemo(
    () => applyLogoToHtml(rawPreviewHtml, logoDataUrl, previewName || businessName),
    [rawPreviewHtml, logoDataUrl, previewName, businessName]
  );
  const [referenceNotice, setReferenceNotice] = useState<{
    status: 'used' | 'unavailable';
    note: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingRef, setIsFetchingRef] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const pendingGeneration = useRef<{ uid: string; body: string; key: string } | null>(null);
  const generationInFlight = useRef(false);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const id = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownLeft]);

  const handleFetchReference = async () => {
    setError('');
    if (!profile) {
      setError('Please sign in first to fetch info from a website URL.');
      return;
    }
    const targetUrl = referenceUrl.trim();
    if (!targetUrl) return;
    setIsFetchingRef(true);
    setReferenceNotice(null);
    try {
      const res = await fetch('/api/demo/fetch-reference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        businessName?: string;
        description?: string;
        services?: string;
        colorHints?: string[];
        error?: string;
      } | null;
      if (res.status === 401) {
        expireSession();
        setError('Your session expired. Sign in again to fetch website info.');
        return;
      }
      if (!res.ok) {
        setError(data?.error || 'Could not fetch info from that website.');
        return;
      }
      if (data?.businessName) setBusinessName(data.businessName);
      if (data?.description) setDescription(data.description);
      if (data?.services) setServices(data.services);
      const summaryParts = [
        data?.businessName ? `Name: ${data.businessName}` : '',
        data?.services ? `Services updated` : '',
        data?.colorHints?.length ? `${data.colorHints.length} color hint(s) found` : '',
      ].filter(Boolean);
      if (data?.url) {
        setReferenceNotice({
          status: 'used',
          note: summaryParts.length
            ? `Imported from ${data.url} — ${summaryParts.join(' · ')}`
            : `Fetched ${data.url}, but no public title or service links were found. Try another page or enter details manually.`,
        });
      }
    } catch {
      setError('Network error while fetching website info.');
    } finally {
      setIsFetchingRef(false);
    }
  };

  const fillExample = () => {
    setBusinessName('Aura Dental Studio');
    setIndustry('Dental Clinic & Cosmetics');
    setDescription(
      'Modern family and cosmetic dentistry offering painless treatments, digital smile design, and transparent care plans.'
    );
    setServices('Teeth Whitening, Clear Aligners, Dental Implants, Preventive Checkups');
    setContact('Book Appointment · hello@auradental.example');
    setReferenceUrl('');
    setReferenceNotice(null);
    setPrimaryColor('#059669');
    setAccentColor('#10b981');
    setTheme('light');
    setError('');
  };

  const generatePreview = async () => {
    if (generationInFlight.current) return;
    setError('');
    if (!profile) {
      setError('Please sign in first to generate custom AI website previews.');
      return;
    }
    if (!businessName.trim() || !industry.trim()) {
      setError('Please enter both your Business Name and Industry.');
      return;
    }
    if (cooldownLeft > 0) {
      setError(`Please wait ${cooldownLeft} seconds before generating another preview.`);
      return;
    }

    const body = JSON.stringify({
      businessName: businessName.trim(),
      industry: industry.trim(),
      description: description.trim(),
      services: services.trim(),
      contact: contact.trim(),
      referenceUrl: referenceUrl.trim(),
      referenceMode,
      primaryColor,
      accentColor,
      theme,
    });
    if (pendingGeneration.current?.uid !== profile.uid || pendingGeneration.current.body !== body) {
      pendingGeneration.current = { uid: profile.uid, body, key: crypto.randomUUID() };
    }
    generationInFlight.current = true;
    setIsLoading(true);
    setIsSaved(false);
    setReferenceNotice(null);
    try {
      const res = await fetch('/api/generate-demo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': pendingGeneration.current.key,
        },
        body,
      });

      const data = (await res.json().catch(() => null)) as {
        html?: string;
        error?: string;
        retryAfter?: number;
        referenceStatus?: 'used' | 'unavailable';
        referenceNote?: string;
      } | null;

      if (res.status === 401) {
        pendingGeneration.current = null;
        expireSession();
        setError('Your session expired. Sign in again to generate a preview.');
        return;
      }
      if (!res.ok) {
        if (
          res.headers.get('X-Generation-Retryable') === 'true' ||
          [400, 403, 409, 413, 422, 504].includes(res.status)
        ) {
          pendingGeneration.current = null;
        }
        if (res.status === 429 && data?.retryAfter) {
          setCooldownLeft(Math.max(1, Number(data.retryAfter)));
        }
        setError(data?.error || 'Could not generate preview right now. Please try again.');
        return;
      }
      if (!data?.html) {
        setError('Received an empty preview response. Please try again.');
        return;
      }

      setRawPreviewHtml(data.html);
      pendingGeneration.current = null;
      setPreviewVersion((v) => v + 1);
      setPreviewName(businessName.trim());
      if (data.referenceStatus && data.referenceNote) {
        setReferenceNotice({ status: data.referenceStatus, note: data.referenceNote });
      }
      setCooldownLeft(profile.tier === 'admin' ? 0 : profile.tier === 'pro' ? 15 : 60);
      await refreshSession();
    } catch {
      setError(
        'Network error while generating your preview. Please check your connection and try again.'
      );
    } finally {
      generationInFlight.current = false;
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!previewHtml || !profile) return;
    setError('');
    setIsSaving(true);
    try {
      const res = await fetch('/api/previews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: previewName || businessName.trim(),
          industry: industry.trim() || 'General',
          theme,
          primaryColor,
          accentColor,
          html: previewHtml,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401) {
        expireSession();
        setError('Your session expired. Sign in again to save your preview.');
        return;
      }
      if (!res.ok) {
        setError(data?.error || 'Could not save preview right now.');
        return;
      }
      setIsSaved(true);
      await refreshSession();
    } catch {
      setError('Could not save preview. Please check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownload = () => {
    if (!previewHtml) return;
    downloadPreviewHtml(previewHtml, `${slugify(previewName || businessName)}-preview.html`);
  };

  return (
    <div className="space-y-5">
      {sessionError && (
        <WorkspaceError message={sessionError} onRetry={() => void refreshSession()} />
      )}
      {!authLoading && !profile && !sessionError ? (
        <div className="rounded-2xl p-[1px] bg-gradient-to-r from-cyan-400/45 via-indigo-400/45 to-pink-400/45 shadow-[0_14px_40px_rgba(99,102,241,0.14)]">
          <div className="rounded-[15px] bg-[#F3F5FA]/95 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-cyan-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Sign in to generate custom AI website previews
                </p>
                <p className="text-xs text-[#334155]">
                  Create an account to generate concepts, save versions, and access all Astras AI
                  workspaces.
                </p>
              </div>
            </div>
            <Link
              href={
                sessionExpired ? '/login?next=/demo-preview&expired=1' : '/login?next=/demo-preview'
              }
              className="aurora-btn px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
            >
              Sign In
            </Link>
          </div>
        </div>
      ) : profile && quotas ? (
        <div className="rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#334155]">
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>
              <strong className="text-[#0F172A]">{quotas.tierLabel}</strong> —{' '}
              {Math.max(0, quotas.previewsLimit - quotas.previewsUsed)} / {quotas.previewsLimit}{' '}
              previews left today · {quotas.savedPreviewsCount} / {quotas.savedPreviewsLimit} saved
            </span>
          </div>
          <Link href="/dashboard" className="text-[#2563EB] hover:text-[#4F46E5] font-semibold">
            View Saved Projects →
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <DesignBriefForm
          businessName={businessName}
          setBusinessName={setBusinessName}
          industry={industry}
          setIndustry={setIndustry}
          logoDataUrl={logoDataUrl}
          setLogoDataUrl={(next) => {
            setLogoDataUrl(next);
            if (rawPreviewHtml) {
              setIsSaved(false);
              setPreviewVersion((v) => v + 1);
            }
          }}
          description={description}
          setDescription={setDescription}
          services={services}
          setServices={setServices}
          contact={contact}
          setContact={setContact}
          referenceUrl={referenceUrl}
          setReferenceUrl={setReferenceUrl}
          referenceMode={referenceMode}
          setReferenceMode={setReferenceMode}
          primaryColor={primaryColor}
          setPrimaryColor={setPrimaryColor}
          accentColor={accentColor}
          setAccentColor={setAccentColor}
          theme={theme}
          setTheme={setTheme}
          isLoading={isLoading}
          isFetchingRef={isFetchingRef}
          cooldownLeft={cooldownLeft}
          error={error}
          referenceNotice={referenceNotice}
          onFetchReference={() => void handleFetchReference()}
          onFillExample={fillExample}
          onSubmit={(e) => {
            e.preventDefault();
            void generatePreview();
          }}
        />
        <PreviewStage
          viewport={viewport}
          setViewport={setViewport}
          previewHtml={previewHtml}
          previewVersion={previewVersion}
          isLoading={isLoading}
          cooldownLeft={cooldownLeft}
          primaryColor={primaryColor}
          accentColor={accentColor}
          referenceNotice={referenceNotice}
          onRegenerate={() => void generatePreview()}
          onDownload={handleDownload}
          onSave={profile ? () => void handleSave() : undefined}
          isSaving={isSaving}
          isSaved={isSaved}
        />
      </div>
    </div>
  );
}
