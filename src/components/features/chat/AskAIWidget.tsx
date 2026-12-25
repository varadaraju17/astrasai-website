'use client';

import dynamic from 'next/dynamic';
import { MessageCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';

const AskAI = dynamic(() => import('@/components/features/chat/AskAI'), { ssr: false });

export default function AskAIWidget() {
  const [hasOpened, setHasOpened] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <a
        href="https://wa.me/918197489255"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-[5.5rem] right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_4px_15px_rgba(37,211,102,0.3)] transition-transform hover:scale-105 motion-reduce:transition-none"
        aria-label="Chat on WhatsApp"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#25D366]/20 duration-[2s] motion-reduce:animate-none"
        />
        <MessageCircle className="h-7 w-7" />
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
        className="aurora-btn fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-[0_8px_28px_rgba(59,130,246,0.4)]"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <Sparkles className="h-6 w-6 text-[#0F172A]" />
      </button>
      {hasOpened && <AskAI isOpen={isOpen} onClose={() => setIsOpen(false)} />}
    </>
  );
}
