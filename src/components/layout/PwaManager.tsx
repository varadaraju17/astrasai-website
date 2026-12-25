'use client';

import React, { useEffect, useState } from 'react';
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
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);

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

  if (!deferredPrompt && !showIosTip) return null;

  return (
    <div
      role="region"
      aria-label="Install Astras AI app"
      className="fixed bottom-4 left-4 z-40 max-w-[300px] rounded-2xl p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-violet-400/50 shadow-[0_16px_44px_rgba(15,23,42,0.08)]"
    >
      <div className="rounded-[15px] bg-[#F3F5FA]/95 backdrop-blur-md px-3.5 py-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#0F172A]">Install Astras AI</p>
          {deferredPrompt ? (
            <p className="text-[11px] text-[#475569] leading-snug mt-0.5">
              One-tap access from your home screen.
            </p>
          ) : (
            <p className="text-[11px] text-[#475569] leading-snug mt-0.5 flex items-center gap-1 flex-wrap">
              Tap <Share className="w-3 h-3 text-cyan-700 inline" /> then{' '}
              <strong className="text-[#334155]">Add to Home Screen</strong>.
            </p>
          )}
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="aurora-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <Download className="w-3 h-3" />
            <span>Install</span>
          </button>
        )}

        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="p-1 rounded-lg text-[#475569] hover:text-[#0F172A] transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
