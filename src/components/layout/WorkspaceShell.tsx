'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Bot,
  ChevronRight,
  Clock,
  CreditCard,
  Database,
  FileSearch,
  FileText,
  FlaskConical,
  FolderKanban,
  Gauge,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  MessageSquare,
  PenTool,
  PlayCircle,
  Shield,
  ShieldCheck,
  ShieldEllipsis,
  Sparkles,
  Table2,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import NavAuthButton from '@/components/features/auth/NavAuthButton';
import ThemeToggle from '@/components/layout/ThemeToggle';
import { WORKSPACE_NAV_GROUPS } from '@/data/workspaceNavData';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  projects: FolderKanban,
  'ai-chat': MessageSquare,
  'knowledge-hub': Database,
  'agent-studio': Bot,
  'workflow-studio': Workflow,
  'document-intelligence': FileSearch,
  automations: Clock,
  runs: PlayCircle,
  prompts: FileText,
  canvas: PenTool,
  research: BookOpen,
  spreadsheet: Table2,
  multilingual: Languages,
  shield: Shield,
  'shield-governance': ShieldEllipsis,
  'security-lab': ShieldCheck,
  playground: Sparkles,
  'evaluation-studio': Gauge,
  'model-lab': FlaskConical,
  observability: Activity,
  'team-management': Users,
  support: LifeBuoy,
  'portal-billing': CreditCard,
};

interface WorkspaceShellProps {
  activeId: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/**
 * Dedicated full-screen SaaS App Shell for Astras AI Workspace OS (/workspace/*).
 * Replaces marketing Navbar, Footer, and WhatsApp chrome with a Linear/Vercel-style
 * full-height left rail, compact 56px top app bar, single global theme toggle,
 * and a clear "Back to website" escape hatch.
 */
export function WorkspaceShell({ activeId, title, subtitle, children }: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);

  const navContent = (
    <nav aria-label="Enterprise Workspace Navigation" className="space-y-4">
      {WORKSPACE_NAV_GROUPS.map((group) => {
        const links = (
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = ICON_MAP[item.id] ?? ChevronRight;
              const isActive = item.id === activeId;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] ${
                      isActive
                        ? 'bg-[#0C7C92]/[0.12] font-semibold text-[#07212B] ring-1 ring-[#0C7C92]/20 dark:bg-[#18C4D8]/15 dark:text-white dark:ring-[#22D3EE]/30'
                        : 'text-[#33505C] hover:bg-[#07212B]/[0.05] hover:text-[#07212B] dark:text-[#BDD4DC] dark:hover:bg-white/[0.06] dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[#0C7C92] dark:text-[#22D3EE]'
                          : 'text-[#5A7A86] dark:text-[#7FA0AD]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        );

        if (group.id === 'studios' || group.id === 'developer') {
          return (
            <details
              key={group.id}
              open={group.items.some((item) => item.id === activeId)}
              className="group"
            >
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2.5 text-[12px] font-semibold text-[#33505C] transition-colors hover:bg-[#07212B]/[0.05] hover:text-[#07212B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:text-[#A9C4CE] dark:hover:bg-white/[0.06] dark:hover:text-white [&::-webkit-details-marker]:hidden">
                <span>{group.title}</span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[#5A7A86] transition-transform duration-150 group-open:rotate-90 dark:text-[#7FA0AD]"
                />
              </summary>
              <div className="mt-1">{links}</div>
            </details>
          );
        }

        return (
          <div key={group.id}>
            <p className="mb-1.5 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5A7A86] dark:text-[#7FA0AD]">
              {group.title}
            </p>
            {links}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="workspace-surface flex min-h-screen w-full bg-[#F2F6F8] text-[#07212B] transition-colors dark:bg-[#06161D] dark:text-[#E6F2F6]">
      {/* Fixed Full-Height Left OS Rail (Desktop) */}
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-dvh border-r border-[#07212B]/10 bg-white/95 dark:border-white/10 dark:bg-[#081C24]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#07212B]/10 px-4 dark:border-white/10">
          <Link
            href="/workspace"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
          >
            <span className="h-7 w-7 overflow-hidden rounded-lg bg-[#07212B] ring-1 ring-[#0C7C92]/30 shrink-0 dark:ring-[#22D3EE]/40">
              <Image
                src="/logo.webp"
                alt="Astras AI"
                width={28}
                height={28}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="text-[15px] font-extrabold tracking-[-0.03em] text-[#07212B] dark:text-[#ECF6F9]">
              Astras <span className="text-[#0C7C92] dark:text-[#22D3EE]">OS</span>
            </span>
          </Link>
          <span className="rounded-md border border-[#0C7C92]/20 bg-[#0C7C92]/[0.08] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0C7C92] dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/10 dark:text-[#67E8F9]">
            v4
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{navContent}</div>

        <div className="shrink-0 space-y-1 border-t border-[#07212B]/10 p-3 dark:border-white/10">
          <Link
            href="/tools"
            className="flex min-h-9 items-center justify-between rounded-lg px-2.5 text-xs font-medium text-[#33505C] transition-colors hover:bg-[#07212B]/[0.05] hover:text-[#07212B] dark:text-[#BDD4DC] dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <span>All 11 AI Studios</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#0C7C92] dark:text-[#22D3EE]" />
          </Link>
          <Link
            href="/"
            className="flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-[#4B6470] transition-colors hover:bg-[#07212B]/[0.05] hover:text-[#07212B] dark:text-[#9CBCC7] dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Website</span>
          </Link>
        </div>
      </aside>

      {/* Main OS Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Sticky Top App Bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#07212B]/10 bg-white/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8 dark:border-white/10 dark:bg-[#081C24]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              ref={mobileMenuButton}
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="workspace-mobile-nav"
              aria-label="Toggle workspace navigation"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#07212B]/15 bg-white text-[#07212B] lg:hidden dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#ECF6F9]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs sm:text-[13px]">
              <Link
                href="/workspace"
                className="hidden font-medium text-[#5A7A86] hover:text-[#07212B] sm:inline dark:text-[#8FB0BC] dark:hover:text-white"
              >
                Workspace
              </Link>
              <span className="hidden text-[#9BB2BC] sm:inline dark:text-[#4E6E7A]">/</span>
              <span className="truncate font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                {title}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/"
              className="hidden items-center gap-1 rounded-lg border border-[#07212B]/[0.12] bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#33505C] transition-colors hover:border-[#0C7C92]/40 hover:text-[#07212B] sm:inline-flex dark:border-white/10 dark:bg-[#0D2A36] dark:text-[#BDD4DC] dark:hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Site</span>
            </Link>
            <ThemeToggle />
            <div className="hidden sm:block">
              <NavAuthButton />
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            id="workspace-mobile-nav"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setMobileOpen(false);
                mobileMenuButton.current?.focus();
              }
            }}
            className="border-b border-[#07212B]/10 bg-white p-4 lg:hidden dark:border-white/10 dark:bg-[#081C24]"
          >
            {navContent}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#07212B]/10 pt-3 dark:border-white/10">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C7C92] dark:text-[#22D3EE]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Website
              </Link>
              <NavAuthButton onClick={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        {/* Full-Width App Canvas */}
        <div className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mb-6 space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-[#07212B] sm:text-[28px] dark:text-[#ECF6F9]">
              {title}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#46636F] dark:text-[#A9C2CA]">
              {subtitle}
            </p>
          </div>

          <div className="min-w-0 space-y-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
