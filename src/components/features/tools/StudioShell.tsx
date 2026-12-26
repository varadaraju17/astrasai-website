import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { StudioMark } from '@/components/ui/EnterpriseUI';

export interface StudioShellProps {
  title: string;
  kind: 'agent' | 'builder' | 'seo' | 'invoice' | 'docs' | 'voice' | 'evidence' | 'brand' | 'rag';
  badge?: string;
  badgeTone?: 'emerald' | 'zinc' | 'blue';
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  /** Set true when the child handles its own internal split scrolling (e.g. Image/Chat canvas). */
  flush?: boolean;
}

const BADGE_CLASSES: Record<NonNullable<StudioShellProps['badgeTone']>, string> = {
  emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  blue: 'bg-[#0C7C92]/10 border-[#0C7C92]/25 text-[#0C7C92]',
  zinc: 'bg-[#EFF5F7] border-[#07212B]/15 text-[#385763]',
};

const DOT_CLASSES: Record<NonNullable<StudioShellProps['badgeTone']>, string> = {
  emerald: 'bg-emerald-500',
  blue: 'bg-[#18C4D8]',
  zinc: 'bg-[#C97A1B]',
};

export default function StudioShell({
  title,
  kind,
  badge,
  badgeTone = 'emerald',
  subtitle,
  rightSlot,
  children,
  flush = false,
}: StudioShellProps) {
  return (
    <div className="h-[100dvh] pt-[60px] flex flex-col canvas-teal overflow-hidden">
      {/* Crisp 48px Aurora Porcelain workspace bar */}
      <div className="h-12 px-4 sm:px-5 border-b border-slate-200/80 porcelain-sidebar flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/tools"
            className="text-xs font-medium text-[#466570] hover:text-[#07212B] inline-flex items-center gap-1.5 shrink-0 transition-colors"
            aria-label="Back to AI Tools"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI Tools</span>
          </Link>
          <span className="h-4 w-px bg-[#07212B]/15 shrink-0" aria-hidden="true" />
          <div className="flex items-center gap-2 min-w-0">
            <StudioMark kind={kind} className="w-4 h-4 shrink-0" />
            <h1 className="text-[13px] font-bold text-[#07212B] truncate">{title}</h1>
            {subtitle && (
              <span className="hidden lg:inline text-[12px] text-[#5B7883] truncate">
                · {subtitle}
              </span>
            )}
          </div>
          {badge && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-mono font-medium shrink-0 ${BADGE_CLASSES[badgeTone]}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${DOT_CLASSES[badgeTone]}`} />
              {badge}
            </span>
          )}
        </div>
        {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
      </div>

      {/* Single-screen body */}
      {flush ? (
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5">{children}</div>
        </div>
      )}
    </div>
  );
}
