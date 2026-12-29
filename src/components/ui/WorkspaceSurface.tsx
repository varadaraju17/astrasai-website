'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Loader2, Lock, X } from 'lucide-react';

export interface WorkspacePageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function WorkspacePageHeader({
  title,
  description,
  actions,
  className = '',
}: WorkspacePageHeaderProps) {
  return (
    <div
      className={`flex flex-col gap-3 border-b border-[#07212B]/10 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 ${className}`}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-[#07212B] dark:text-[#EDF6F8]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-[#4B6470] dark:text-[#A9C2CA]">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export interface WorkspaceTabItem<T extends string> {
  id: T;
  label: string;
  badge?: string | number;
}

export function WorkspaceTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  className = '',
}: {
  tabs: readonly WorkspaceTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#07212B]/10 bg-[#EDF4F6] p-1 dark:border-white/10 dark:bg-[#0D2A36] ${className}`}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] ${
              selected
                ? 'bg-white text-[#07212B] shadow-sm dark:bg-[#143947] dark:text-white'
                : 'text-[#4B6470] hover:text-[#07212B] dark:text-[#A9C2CA] dark:hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined ? (
              <span className="rounded-full bg-[#07212B]/5 px-1.5 py-0.5 text-[11px] font-normal text-[#4B6470] dark:bg-white/10 dark:text-[#C5DCE2]">
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function WorkspaceEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#07212B]/15 bg-white/70 px-6 py-10 text-center dark:border-white/15 dark:bg-[#0C2530]/70">
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EDF4F6] text-[#0C7C92] dark:bg-[#143947] dark:text-[#18C4D8]">
          {icon}
        </div>
      ) : null}
      <h2 className="text-base font-semibold text-[#07212B] dark:text-[#EDF6F8]">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-[#4B6470] dark:text-[#A9C2CA]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function WorkspaceDrawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <div
        className="absolute inset-0 bg-[#07212B]/30 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#07212B]/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0B222C]"
      >
        <div className="flex items-center justify-between border-b border-[#07212B]/10 px-4 py-3 dark:border-white/10">
          <h2 className="text-sm font-semibold text-[#07212B] dark:text-[#EDF6F8]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#4B6470] transition-colors hover:bg-[#EDF4F6] hover:text-[#07212B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:text-[#A9C2CA] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
}

/**
 * Shared auth-state banner distinguishing session verification ("Checking session…")
 * from signed-out ("Sign in required") so controls never flash misleadingly.
 */
export function AuthStatusNotice({
  loading,
  signedIn,
  nextHref,
  description = 'Sign in to run and save work in this studio.',
}: {
  loading: boolean;
  signedIn: boolean;
  nextHref: string;
  description?: string;
}) {
  if (signedIn) return null;

  if (loading) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-xl border border-[#07212B]/10 bg-white/80 px-3.5 py-2.5 text-xs text-[#4B6470] dark:border-white/10 dark:bg-[#0C2530]/80 dark:text-[#A9C2CA]"
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0C7C92] dark:text-[#18C4D8]" />
        <span>Checking session…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0C7C92]/20 bg-[#EDF4F6]/90 px-3.5 py-2.5 dark:border-[#18C4D8]/25 dark:bg-[#0D2A36]/90">
      <div className="flex min-w-0 items-center gap-2.5">
        <Lock className="h-4 w-4 shrink-0 text-[#0C7C92] dark:text-[#18C4D8]" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#07212B] dark:text-[#EDF6F8]">
            Sign in required
          </p>
          <p className="truncate text-[11px] text-[#4B6470] dark:text-[#A9C2CA]">{description}</p>
        </div>
      </div>
      <Link
        href={`/login?next=${encodeURIComponent(nextHref)}`}
        className="shrink-0 rounded-lg bg-[#07212B] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0C7C92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:bg-[#18C4D8] dark:text-[#07212B] dark:hover:bg-[#7BE5F2]"
      >
        Sign In
      </Link>
    </div>
  );
}
