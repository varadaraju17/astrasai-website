import React from 'react';

export type StudioTone = 'sapphire' | 'cyan' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';

const TONE_STYLES: Record<
  StudioTone,
  { vessel: string; icon: string; dot: string; pill: string; glow: string }
> = {
  sapphire: {
    vessel: 'from-blue-500/25 via-indigo-500/15 to-slate-900/80 border-blue-400/35',
    icon: 'text-blue-300',
    dot: 'bg-blue-400',
    pill: 'border-blue-400/30 bg-blue-500/10 text-blue-200',
    glow: 'shadow-[0_0_24px_rgba(59,130,246,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  cyan: {
    vessel: 'from-cyan-500/25 via-sky-500/15 to-slate-900/80 border-cyan-400/35',
    icon: 'text-cyan-200',
    dot: 'bg-cyan-400',
    pill: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
    glow: 'shadow-[0_0_24px_rgba(34,211,238,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  indigo: {
    vessel: 'from-indigo-500/25 via-violet-500/15 to-slate-900/80 border-indigo-400/35',
    icon: 'text-indigo-200',
    dot: 'bg-indigo-400',
    pill: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200',
    glow: 'shadow-[0_0_24px_rgba(99,102,241,0.24),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  emerald: {
    vessel: 'from-emerald-500/25 via-teal-500/15 to-slate-900/80 border-emerald-400/35',
    icon: 'text-emerald-200',
    dot: 'bg-emerald-400',
    pill: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
    glow: 'shadow-[0_0_24px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  amber: {
    vessel: 'from-amber-500/25 via-orange-500/15 to-slate-900/80 border-amber-400/35',
    icon: 'text-amber-200',
    dot: 'bg-amber-400',
    pill: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
    glow: 'shadow-[0_0_24px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  rose: {
    vessel: 'from-rose-500/25 via-pink-500/15 to-slate-900/80 border-rose-400/35',
    icon: 'text-rose-200',
    dot: 'bg-rose-400',
    pill: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
    glow: 'shadow-[0_0_24px_rgba(244,63,94,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
  violet: {
    vessel: 'from-violet-500/25 via-fuchsia-500/15 to-slate-900/80 border-violet-400/35',
    icon: 'text-violet-200',
    dot: 'bg-violet-400',
    pill: 'border-violet-400/30 bg-violet-500/10 text-violet-200',
    glow: 'shadow-[0_0_24px_rgba(168,85,247,0.24),inset_0_1px_0_rgba(255,255,255,0.22)]',
  },
};

export function IconVessel({
  children,
  tone = 'indigo',
  size = 'md',
  className = '',
}: {
  children: React.ReactNode;
  tone?: StudioTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const s = TONE_STYLES[tone];
  const dims =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-12 h-12 rounded-2xl' : 'w-10 h-10 rounded-xl';
  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br border ${dims} ${s.vessel} ${s.glow} ${s.icon} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Bespoke multi-layer vector product emblems for flagship Astras AI studios.
 * Gives every product workspace a recognizable brand mark rather than a bare outline icon.
 */
export function StudioMark({
  kind,
  className = 'w-6 h-6',
}: {
  kind: 'agent' | 'builder' | 'seo' | 'invoice' | 'docs' | 'voice' | 'evidence' | 'brand' | 'rag';
  className?: string;
}) {
  switch (kind) {
    case 'agent':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-agent" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
              <stop stopColor="#67E8F9" />
              <stop offset="0.5" stopColor="#818CF8" />
              <stop offset="1" stopColor="#F472B6" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="20" height="20" rx="6" fill="url(#sm-agent)" fillOpacity="0.16" stroke="url(#sm-agent)" strokeWidth="1.5" />
          <path d="M14 7.5L15.8 12.2L20.5 14L15.8 15.8L14 20.5L12.2 15.8L7.5 14L12.2 12.2L14 7.5Z" fill="url(#sm-agent)" />
          <circle cx="20.5" cy="7.5" r="1.6" fill="#67E8F9" />
        </svg>
      );
    case 'builder':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-builder" x1="3" y1="4" x2="25" y2="24" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <rect x="3" y="5" width="22" height="18" rx="4" fill="url(#sm-builder)" fillOpacity="0.16" stroke="url(#sm-builder)" strokeWidth="1.5" />
          <path d="M3 10H25" stroke="url(#sm-builder)" strokeWidth="1.4" strokeOpacity="0.7" />
          <circle cx="6.5" cy="7.5" r="1" fill="#7DD3FC" />
          <circle cx="9.5" cy="7.5" r="1" fill="#A5B4FC" />
          <rect x="6.5" y="13" width="8" height="6.5" rx="1.5" fill="url(#sm-builder)" fillOpacity="0.45" />
          <rect x="16.5" y="13" width="5" height="2.6" rx="1" fill="#BAE6FD" fillOpacity="0.8" />
          <rect x="16.5" y="17" width="5" height="2.5" rx="1" fill="#818CF8" fillOpacity="0.65" />
        </svg>
      );
    case 'seo':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-seo" x1="3" y1="24" x2="24" y2="4" gradientUnits="userSpaceOnUse">
              <stop stopColor="#34D399" />
              <stop offset="1" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <circle cx="14" cy="14" r="10.5" fill="url(#sm-seo)" fillOpacity="0.14" stroke="url(#sm-seo)" strokeWidth="1.4" strokeOpacity="0.55" />
          <path d="M8.5 17.5L12 14L15 16L20 10.5" stroke="url(#sm-seo)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="10.5" r="2" fill="#6EE7B7" />
        </svg>
      );
    case 'docs':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-docs" x1="5" y1="3" x2="23" y2="25" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F472B6" />
              <stop offset="1" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <rect x="5.5" y="4" width="14" height="19" rx="3" fill="url(#sm-docs)" fillOpacity="0.16" stroke="url(#sm-docs)" strokeWidth="1.5" />
          <rect x="9" y="8" width="7" height="1.8" rx="0.9" fill="#F9A8D4" />
          <rect x="9" y="12" width="7" height="1.6" rx="0.8" fill="#C4B5FD" fillOpacity="0.8" />
          <rect x="9" y="15.5" width="4.5" height="1.6" rx="0.8" fill="#C4B5FD" fillOpacity="0.6" />
          <circle cx="19.5" cy="19.5" r="4.5" fill="#0B101C" stroke="url(#sm-docs)" strokeWidth="1.5" />
          <path d="M18 19.5H21M19.5 18V21" stroke="#F9A8D4" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'invoice':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-inv" x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
              <stop stopColor="#34D399" />
              <stop offset="1" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>
          <path d="M6 5.5C6 4.67 6.67 4 7.5 4H20.5C21.33 4 22 4.67 22 5.5V23.5L19 21.5L16 23.5L14 21.5L12 23.5L9 21.5L6 23.5V5.5Z" fill="url(#sm-inv)" fillOpacity="0.14" stroke="url(#sm-inv)" strokeWidth="1.4" />
          <path d="M10 9.5H18M10 13.5H14.5" stroke="#6EE7B7" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M15.5 16L17.5 18L20.5 14" stroke="#A7F3D0" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'voice':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-voice" x1="3" y1="6" x2="25" y2="22" gradientUnits="userSpaceOnUse">
              <stop stopColor="#A78BFA" />
              <stop offset="1" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <rect x="4" y="11" width="2.8" height="6" rx="1.4" fill="url(#sm-voice)" fillOpacity="0.65" />
          <rect x="8.6" y="7" width="2.8" height="14" rx="1.4" fill="url(#sm-voice)" />
          <rect x="13.2" y="4" width="2.8" height="20" rx="1.4" fill="#C4B5FD" />
          <rect x="17.8" y="8" width="2.8" height="12" rx="1.4" fill="url(#sm-voice)" />
          <rect x="22.4" y="11.5" width="2.8" height="5" rx="1.4" fill="#7DD3FC" fillOpacity="0.7" />
        </svg>
      );
    case 'evidence':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-ev" x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FBBF24" />
              <stop offset="1" stopColor="#F97316" />
            </linearGradient>
          </defs>
          <path d="M14 3.5L22.5 7V13.2C22.5 18.6 18.9 22.8 14 24.5C9.1 22.8 5.5 18.6 5.5 13.2V7L14 3.5Z" fill="url(#sm-ev)" fillOpacity="0.16" stroke="url(#sm-ev)" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="13.3" cy="13.2" r="3.4" stroke="#FDE68A" strokeWidth="1.5" />
          <path d="M15.8 15.8L18.2 18.2" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'brand':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-brand" x1="3" y1="4" x2="25" y2="24" gradientUnits="userSpaceOnUse">
              <stop stopColor="#60A5FA" />
              <stop offset="1" stopColor="#A78BFA" />
            </linearGradient>
          </defs>
          <circle cx="14" cy="14" r="9.5" fill="url(#sm-brand)" fillOpacity="0.14" stroke="url(#sm-brand)" strokeWidth="1.4" />
          <ellipse cx="14" cy="14" rx="9.5" ry="4" stroke="#93C5FD" strokeWidth="1.2" strokeOpacity="0.7" />
          <circle cx="14" cy="14" r="2.6" fill="#C4B5FD" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sm-rag" x1="3" y1="3" x2="25" y2="25" gradientUnits="userSpaceOnUse">
              <stop stopColor="#C084FC" />
              <stop offset="1" stopColor="#60A5FA" />
            </linearGradient>
          </defs>
          <rect x="4" y="6" width="9" height="7" rx="2" fill="url(#sm-rag)" fillOpacity="0.24" stroke="url(#sm-rag)" strokeWidth="1.4" />
          <rect x="15" y="15" width="9" height="7" rx="2" fill="url(#sm-rag)" fillOpacity="0.24" stroke="url(#sm-rag)" strokeWidth="1.4" />
          <path d="M13 9.5H19.5V15" stroke="#DDD6FE" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function WindowChrome({
  title,
  subtitle,
  badge,
  rightSlot,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`ent-panel rounded-[22px] overflow-hidden ${className}`}>
      <div className="ent-window-bar px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.14]" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.1]" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/[0.08]" />
          </div>
          <div className="h-3.5 w-px bg-white/[0.1] hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-[#E2E8F0] truncate">{title}</span>
            {subtitle && (
              <span className="text-[11px] font-mono text-[#94A3B8] hidden md:inline truncate">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {badge}
            </span>
          )}
          {rightSlot}
        </div>
      </div>
      {children}
    </div>
  );
}

export function EnterpriseEyebrow({
  label,
  tone = 'cyan',
}: {
  label: string;
  tone?: StudioTone;
}) {
  const s = TONE_STYLES[tone];
  return (
    <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/45 via-indigo-400/45 to-fuchsia-400/45">
      <span className="inline-flex items-center gap-2 rounded-full bg-[#070B16]/95 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2E8F0]">
        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
        {label}
      </span>
    </div>
  );
}
