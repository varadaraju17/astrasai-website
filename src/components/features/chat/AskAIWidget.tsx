'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const AskAI = dynamic(() => import('@/components/features/chat/AskAI'), { ssr: false });

/** Official WhatsApp brand mark (single clean monochrome path). */
function OfficialWhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.353.614 4.651 1.78 6.678L2.667 29.333l6.827-1.79a13.28 13.28 0 0 0 6.51 1.693h.006c7.36 0 13.327-5.973 13.327-13.337 0-3.562-1.387-6.912-3.905-9.431a13.24 13.24 0 0 0-9.428-3.801zm0 24.324h-.005a11.04 11.04 0 0 1-5.63-1.542l-.404-.24-4.051 1.063 1.081-3.949-.263-.418a11.037 11.037 0 0 1-1.692-5.9c0-6.102 4.965-11.067 11.07-11.067 2.956 0 5.735 1.152 7.824 3.243a11.005 11.005 0 0 1 3.24 7.829c-.003 6.103-4.968 11.067-11.07 11.067zm6.071-8.29c-.333-.166-1.969-.971-2.274-1.082-.305-.111-.527-.166-.749.166-.222.333-.86 1.082-1.054 1.304-.194.222-.388.25-.721.083-.333-.166-1.405-.518-2.676-1.651-.99-.882-1.658-1.972-1.852-2.305-.194-.333-.021-.513.146-.679.15-.149.333-.388.499-.582.166-.194.222-.333.333-.555.111-.222.055-.416-.028-.582-.083-.166-.749-1.803-1.026-2.469-.27-.649-.545-.561-.749-.571l-.638-.011c-.222 0-.582.083-.887.416-.305.333-1.164 1.137-1.164 2.774s1.192 3.218 1.358 3.44c.166.222 2.346 3.583 5.685 5.025.794.343 1.414.548 1.898.701.797.253 1.523.217 2.096.132.64-.096 1.969-.805 2.246-1.582.277-.777.277-1.442.194-1.582-.083-.139-.305-.222-.638-.388z" />
    </svg>
  );
}

/** Bespoke Astras AI Chat mark: rounded architectural bubble + 4-point AI star. */
function AstrasChatIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={className}>
      <path
        d="M5.5 13.2C5.5 8.67 9.3 5 14 5s8.5 3.67 8.5 8.2c0 4.53-3.8 8.2-8.5 8.2-1.35 0-2.62-.3-3.75-.84L6 22l1.15-3.65A7.94 7.94 0 0 1 5.5 13.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M14 8.75l1.02 2.83 2.83 1.02-2.83 1.02L14 16.45l-1.02-2.83-2.83-1.02 2.83-1.02L14 8.75Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function AskAIWidget() {
  const pathname = usePathname();
  const [hasOpened, setHasOpened] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Hide floating launchers on full-screen app workspaces and embed widgets
  if (
    pathname === '/agent' ||
    pathname === '/demo-preview' ||
    pathname === '/admin' ||
    pathname === '/dashboard' ||
    pathname?.startsWith('/workspace') ||
    pathname?.startsWith('/tools/') ||
    pathname?.startsWith('/widget/')
  )
    return null;

  return (
    <>
      <a
        href="https://wa.me/918197489255"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-[4.75rem] right-4 sm:bottom-[5.5rem] sm:right-6 z-50 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_8px_22px_-4px_rgba(37,211,102,0.45)] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 motion-reduce:transition-none"
        aria-label="Chat on WhatsApp"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#25D366]/20 duration-[2.4s] motion-reduce:animate-none"
        />
        <OfficialWhatsAppIcon className="relative h-6 w-6 sm:h-7 sm:w-7" />
      </a>

      <button
        type="button"
        aria-label="Ask AI Assistant"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setHasOpened(true);
          setIsOpen(true);
        }}
        className="group fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full border border-[#22D3EE]/40 bg-gradient-to-br from-[#07212B] via-[#0B3544] to-[#082631] text-[#67E8F9] shadow-[0_12px_30px_-8px_rgba(7,33,43,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all hover:scale-105 hover:border-[#22D3EE]/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE] focus-visible:ring-offset-2 motion-reduce:transition-none"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-[#07212B] bg-[#22D3EE]"
        />
        <AstrasChatIcon className="h-6 w-6 sm:h-7 sm:w-7 transition-transform group-hover:scale-105" />
      </button>

      {hasOpened && <AskAI isOpen={isOpen} onClose={() => setIsOpen(false)} />}
    </>
  );
}
