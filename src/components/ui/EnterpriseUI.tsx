import React from 'react';

export type StudioTone = 'sapphire' | 'cyan' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'violet';

const TONE_STYLES: Record<
  StudioTone,
  { vessel: string; icon: string; dot: string; pill: string; glow: string }
> = {
  sapphire: {
    vessel: 'from-blue-50 via-indigo-50/80 to-white border-blue-200/80',
    icon: 'text-blue-600',
    dot: 'bg-blue-600',
    pill: 'border-blue-200 bg-blue-50 text-blue-700',
    glow: 'shadow-[0_6px_18px_-8px_rgba(37,99,235,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  cyan: {
    vessel: 'from-cyan-50 via-sky-50/80 to-white border-cyan-200/80',
    icon: 'text-cyan-700',
    dot: 'bg-cyan-600',
    pill: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    glow: 'shadow-[0_6px_18px_-8px_rgba(8,145,178,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  indigo: {
    vessel: 'from-indigo-50 via-violet-50/80 to-white border-indigo-200/80',
    icon: 'text-indigo-600',
    dot: 'bg-indigo-600',
    pill: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    glow: 'shadow-[0_6px_18px_-8px_rgba(79,70,229,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  emerald: {
    vessel: 'from-emerald-50 via-teal-50/80 to-white border-emerald-200/80',
    icon: 'text-emerald-700',
    dot: 'bg-emerald-600',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    glow: 'shadow-[0_6px_18px_-8px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  amber: {
    vessel: 'from-amber-50 via-orange-50/80 to-white border-amber-200/80',
    icon: 'text-amber-700',
    dot: 'bg-amber-600',
    pill: 'border-amber-200 bg-amber-50 text-amber-800',
    glow: 'shadow-[0_6px_18px_-8px_rgba(217,119,6,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  rose: {
    vessel: 'from-rose-50 via-pink-50/80 to-white border-rose-200/80',
    icon: 'text-rose-700',
    dot: 'bg-rose-600',
    pill: 'border-rose-200 bg-rose-50 text-rose-800',
    glow: 'shadow-[0_6px_18px_-8px_rgba(225,29,72,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
  },
  violet: {
    vessel: 'from-violet-50 via-fuchsia-50/80 to-white border-violet-200/80',
    icon: 'text-violet-700',
    dot: 'bg-violet-600',
    pill: 'border-violet-200 bg-violet-50 text-violet-800',
    glow: 'shadow-[0_6px_18px_-8px_rgba(124,58,237,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]',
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
    size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 rounded-2xl'
        : 'w-10 h-10 rounded-xl';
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
            <linearGradient
              id="sm-agent"
              x1="2"
              y1="2"
              x2="26"
              y2="26"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#67E8F9" />
              <stop offset="0.5" stopColor="#818CF8" />
              <stop offset="1" stopColor="#F472B6" />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="4"
            width="20"
            height="20"
            rx="6"
            fill="url(#sm-agent)"
            fillOpacity="0.16"
            stroke="url(#sm-agent)"
            strokeWidth="1.5"
          />
          <path
            d="M14 7.5L15.8 12.2L20.5 14L15.8 15.8L14 20.5L12.2 15.8L7.5 14L12.2 12.2L14 7.5Z"
            fill="url(#sm-agent)"
          />
          <circle cx="20.5" cy="7.5" r="1.6" fill="#67E8F9" />
        </svg>
      );
    case 'builder':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-builder"
              x1="3"
              y1="4"
              x2="25"
              y2="24"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <rect
            x="3"
            y="5"
            width="22"
            height="18"
            rx="4"
            fill="url(#sm-builder)"
            fillOpacity="0.16"
            stroke="url(#sm-builder)"
            strokeWidth="1.5"
          />
          <path d="M3 10H25" stroke="url(#sm-builder)" strokeWidth="1.4" strokeOpacity="0.7" />
          <circle cx="6.5" cy="7.5" r="1" fill="#7DD3FC" />
          <circle cx="9.5" cy="7.5" r="1" fill="#A5B4FC" />
          <rect
            x="6.5"
            y="13"
            width="8"
            height="6.5"
            rx="1.5"
            fill="url(#sm-builder)"
            fillOpacity="0.45"
          />
          <rect x="16.5" y="13" width="5" height="2.6" rx="1" fill="#BAE6FD" fillOpacity="0.8" />
          <rect x="16.5" y="17" width="5" height="2.5" rx="1" fill="#818CF8" fillOpacity="0.65" />
        </svg>
      );
    case 'seo':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-seo"
              x1="3"
              y1="24"
              x2="24"
              y2="4"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#34D399" />
              <stop offset="1" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <circle
            cx="14"
            cy="14"
            r="10.5"
            fill="url(#sm-seo)"
            fillOpacity="0.14"
            stroke="url(#sm-seo)"
            strokeWidth="1.4"
            strokeOpacity="0.55"
          />
          <path
            d="M8.5 17.5L12 14L15 16L20 10.5"
            stroke="url(#sm-seo)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="10.5" r="2" fill="#6EE7B7" />
        </svg>
      );
    case 'docs':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-docs"
              x1="5"
              y1="3"
              x2="23"
              y2="25"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#F472B6" />
              <stop offset="1" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <rect
            x="5.5"
            y="4"
            width="14"
            height="19"
            rx="3"
            fill="url(#sm-docs)"
            fillOpacity="0.16"
            stroke="url(#sm-docs)"
            strokeWidth="1.5"
          />
          <rect x="9" y="8" width="7" height="1.8" rx="0.9" fill="#F9A8D4" />
          <rect x="9" y="12" width="7" height="1.6" rx="0.8" fill="#C4B5FD" fillOpacity="0.8" />
          <rect x="9" y="15.5" width="4.5" height="1.6" rx="0.8" fill="#C4B5FD" fillOpacity="0.6" />
          <circle
            cx="19.5"
            cy="19.5"
            r="4.5"
            fill="#0B101C"
            stroke="url(#sm-docs)"
            strokeWidth="1.5"
          />
          <path
            d="M18 19.5H21M19.5 18V21"
            stroke="#F9A8D4"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'invoice':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-inv"
              x1="4"
              y1="3"
              x2="24"
              y2="25"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#34D399" />
              <stop offset="1" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>
          <path
            d="M6 5.5C6 4.67 6.67 4 7.5 4H20.5C21.33 4 22 4.67 22 5.5V23.5L19 21.5L16 23.5L14 21.5L12 23.5L9 21.5L6 23.5V5.5Z"
            fill="url(#sm-inv)"
            fillOpacity="0.14"
            stroke="url(#sm-inv)"
            strokeWidth="1.4"
          />
          <path
            d="M10 9.5H18M10 13.5H14.5"
            stroke="#6EE7B7"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M15.5 16L17.5 18L20.5 14"
            stroke="#A7F3D0"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'voice':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-voice"
              x1="3"
              y1="6"
              x2="25"
              y2="22"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#A78BFA" />
              <stop offset="1" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="11"
            width="2.8"
            height="6"
            rx="1.4"
            fill="url(#sm-voice)"
            fillOpacity="0.65"
          />
          <rect x="8.6" y="7" width="2.8" height="14" rx="1.4" fill="url(#sm-voice)" />
          <rect x="13.2" y="4" width="2.8" height="20" rx="1.4" fill="#C4B5FD" />
          <rect x="17.8" y="8" width="2.8" height="12" rx="1.4" fill="url(#sm-voice)" />
          <rect
            x="22.4"
            y="11.5"
            width="2.8"
            height="5"
            rx="1.4"
            fill="#7DD3FC"
            fillOpacity="0.7"
          />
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
          <path
            d="M14 3.5L22.5 7V13.2C22.5 18.6 18.9 22.8 14 24.5C9.1 22.8 5.5 18.6 5.5 13.2V7L14 3.5Z"
            fill="url(#sm-ev)"
            fillOpacity="0.16"
            stroke="url(#sm-ev)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="13.3" cy="13.2" r="3.4" stroke="#FDE68A" strokeWidth="1.5" />
          <path d="M15.8 15.8L18.2 18.2" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'brand':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-brand"
              x1="3"
              y1="4"
              x2="25"
              y2="24"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#60A5FA" />
              <stop offset="1" stopColor="#A78BFA" />
            </linearGradient>
          </defs>
          <circle
            cx="14"
            cy="14"
            r="9.5"
            fill="url(#sm-brand)"
            fillOpacity="0.14"
            stroke="url(#sm-brand)"
            strokeWidth="1.4"
          />
          <ellipse
            cx="14"
            cy="14"
            rx="9.5"
            ry="4"
            stroke="#93C5FD"
            strokeWidth="1.2"
            strokeOpacity="0.7"
          />
          <circle cx="14" cy="14" r="2.6" fill="#C4B5FD" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient
              id="sm-rag"
              x1="3"
              y1="3"
              x2="25"
              y2="25"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#C084FC" />
              <stop offset="1" stopColor="#60A5FA" />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="6"
            width="9"
            height="7"
            rx="2"
            fill="url(#sm-rag)"
            fillOpacity="0.24"
            stroke="url(#sm-rag)"
            strokeWidth="1.4"
          />
          <rect
            x="15"
            y="15"
            width="9"
            height="7"
            rx="2"
            fill="url(#sm-rag)"
            fillOpacity="0.24"
            stroke="url(#sm-rag)"
            strokeWidth="1.4"
          />
          <path
            d="M13 9.5H19.5V15"
            stroke="#DDD6FE"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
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
    <div className={`porcelain-sky rounded-2xl overflow-hidden ${className}`}>
      <div className="border-b border-slate-200/80 bg-white/80 backdrop-blur-sm px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
          </div>
          <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-slate-900 truncate">{title}</span>
            {subtitle && (
              <span className="text-[11px] font-mono text-slate-500 hidden md:inline truncate">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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

export function EnterpriseEyebrow({ label, tone = 'cyan' }: { label: string; tone?: StudioTone }) {
  const s = TONE_STYLES[tone];
  return (
    <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-sky-300/80 via-emerald-300/80 to-amber-300/80 shadow-[0_2px_10px_-4px_rgba(14,165,233,0.2)]">
      <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-900">
        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
        {label}
      </span>
    </div>
  );
}
