'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { MessageCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';

const AskAI = dynamic(() => import('@/components/features/chat/AskAI'), { ssr: false });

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
        className="fixed bottom-[4.75rem] right-4 sm:bottom-[5.5rem] sm:right-6 z-50 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_4px_15px_rgba(37,211,102,0.3)] transition-transform hover:scale-105 motion-reduce:transition-none"
        aria-label="Chat on WhatsApp"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#25D366]/20 duration-[2s] motion-reduce:animate-none"
        />
        <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" />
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
        className="btn-petrol fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full shadow-[0_10px_28px_-6px_rgba(7,33,43,0.45)]"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <Sparkles className="h-5 w-5 sm:h-6 sm:w-6 text-[#6DE4F2]" />
      </button>
      {hasOpened && <AskAI isOpen={isOpen} onClose={() => setIsOpen(false)} />}
    </>
  );
}
