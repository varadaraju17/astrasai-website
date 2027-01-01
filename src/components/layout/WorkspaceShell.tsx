'use client';

import React, { useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Activity,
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
  Moon,
  PenTool,
  PlayCircle,
  Shield,
  ShieldCheck,
  ShieldEllipsis,
  Sparkles,
  Sun,
  Table2,
  Users,
  Workflow,
  X,
} from 'lucide-react';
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

const THEME_KEY = 'astras-workspace-theme';
const themeListeners = new Set<() => void>();

function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function getThemeSnapshot(): boolean {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function WorkspaceShell({ activeId, title, subtitle, children }: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const darkMode = useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => false);

  function toggleTheme() {
    const next = !getThemeSnapshot();
    try {
      window.localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in private browsing.
    }
    themeListeners.forEach((listener) => listener());
  }

  const sidebarContent = (
    <nav aria-label="Enterprise Workspace Navigation" className="space-y-4">
      {WORKSPACE_NAV_GROUPS.map((group) => {
        const links = (
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = ICON_MAP[item.id] ?? ChevronRight;
              const isActive = item.id === activeId;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] ${
                      isActive
                        ? 'bg-[#0C7C92]/10 font-semibold text-[#07212B] dark:bg-[#18C4D8]/15 dark:text-white'
                        : 'text-[#2D4652] hover:bg-[#07212B]/5 hover:text-[#07212B] dark:text-[#C5DCE2] dark:hover:bg-white/5 dark:hover:text-white'
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0C7C92]" />
                    {item.label}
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
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium text-[#07212B] transition-colors hover:bg-[#07212B]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:text-[#EDF6F8] dark:hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                {group.title}
                <ChevronRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-150 group-open:rotate-90"
                />
              </summary>
              <div className="mt-1">{links}</div>
            </details>
          );
        }

        return (
          <div key={group.id}>
            <p className="mb-1 px-3 text-xs font-semibold text-[#4B6470] dark:text-[#8FB0BA]">
              {group.title}
            </p>
            {links}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div
      data-theme={darkMode ? 'dark' : 'light'}
      className={`workspace-surface min-h-screen bg-[#EFF5F7] pt-20 pb-16 text-[#07212B] transition-colors ${
        darkMode ? 'dark' : ''
      }`}
    >
      <div className="container-width">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-[#07212B]/10 pb-5 dark:border-white/10">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#07212B] sm:text-3xl dark:text-[#EDF6F8]">
              {title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#3A535E] dark:text-[#A9C2CA]">{subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={darkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white/80 px-3 py-2 text-xs font-medium text-[#07212B] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8] dark:hover:bg-[#143947]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              ref={mobileMenuButton}
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="workspace-mobile-nav"
              className="inline-flex items-center gap-2 rounded-xl border border-[#07212B]/15 bg-white/80 px-3 py-2 text-sm font-medium text-[#07212B] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] lg:hidden dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              Menu
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="workspace-mobile-nav"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setMobileOpen(false);
                mobileMenuButton.current?.focus();
              }
            }}
            className="mb-6 rounded-2xl border border-[#07212B]/10 bg-white/85 p-4 shadow-sm lg:hidden dark:border-white/10 dark:bg-[#0B222C]/90"
          >
            {sidebarContent}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 backdrop-blur dark:border-white/10 dark:bg-[#0B222C]/85">
              {sidebarContent}
            </div>
          </aside>
          <div className="min-w-0 space-y-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
