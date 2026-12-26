'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'astras_pwa_dismissed_v1';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

export default function PwaManager() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const hidePrompt =
    pathname === '/agent' ||
    pathname === '/demo-preview' ||
    pathname === '/admin' ||
    pathname === '/dashboard' ||
    pathname?.startsWith('/tools/') ||
    pathname?.startsWith('/widget/');

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-blocking SW registration
      });
    }

    if (isRunningStandalone()) return;
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    let iosTimer: number | undefined;
    if (isIosSafari()) {
      iosTimer = window.setTimeout(() => setShowIosTip(true), 0);
    }

    return () => {
      if (iosTimer !== undefined) window.clearTimeout(iosTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismiss = () => {
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  };

  if (hidePrompt || (!deferredPrompt && !showIosTip)) return null;

  return (
    <div
      role="region"
      aria-label="Install Astras AI app"
      className="fixed bottom-4 left-4 right-20 sm:right-auto z-40 sm:max-w-[300px] rounded-2xl porcelain-sky shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)]"
    >
      <div className="rounded-2xl px-3.5 py-3 flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900">Install Astras AI</p>
          {deferredPrompt ? (
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
              One-tap access from your home screen.
            </p>
          ) : (
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 flex items-center gap-1 flex-wrap">
              Tap <Share className="w-3 h-3 text-sky-700 inline" /> then{' '}
              <strong className="text-slate-800">Add to Home Screen</strong>.
            </p>
          )}
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="btn-petrol px-3 py-2 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <Download className="w-3 h-3" />
            <span>Install</span>
          </button>
        )}

        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="p-2 -mr-1 rounded-lg text-slate-500 hover:text-slate-900 transition-colors shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
