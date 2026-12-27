'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Activity,
  Bot,
  ChevronRight,
  Cpu,
  Database,
  FileSearch,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Menu,
  Moon,
  Plug,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { WORKSPACE_NAV_GROUPS, type WorkspaceNavStatus } from '@/data/workspaceNavData';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  playground: Sparkles,
  'agent-studio': Bot,
  'workflow-studio': Workflow,
  'knowledge-hub': Database,
  'document-intelligence': FileSearch,
  'ai-gateway': Cpu,
  'mcp-integrations': Plug,
  'evaluation-studio': Gauge,
  'model-lab': FlaskConical,
  'security-lab': ShieldCheck,
  observability: Activity,
  'team-management': Users,
  settings: Settings,
  'usage-quotas': Gauge,
};

function StatusBadge({ status }: { status: WorkspaceNavStatus }) {
  if (status === 'live') {
    return (
      <span className="rounded-full bg-[#0C7C92]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#0C7C92]">
        Live
      </span>
    );
  }
  if (status === 'beta') {
    return (
      <span className="rounded-full bg-[#C97A1B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#9A5B10]">
        Beta
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#07212B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#3A535E]">
      Plan
    </span>
  );
}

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
    <nav aria-label="Enterprise Workspace Navigation" className="space-y-6">
      {WORKSPACE_NAV_GROUPS.map((group) => (
        <div key={group.id}>
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4B6470]">
            {group.title}
          </p>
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
                    className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors ${
                      isActive
                        ? 'bg-[#0C7C92]/10 font-semibold text-[#07212B]'
                        : 'text-[#2D4652] hover:bg-[#07212B]/5 hover:text-[#07212B]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-[#0C7C92]" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <StatusBadge status={item.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div
      data-theme={darkMode ? 'dark' : 'light'}
      className="workspace-surface min-h-screen bg-[#EFF5F7] pt-20 pb-16 text-[#07212B] transition-colors"
    >
      <div className="container-width">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-[#07212B]/10 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0C7C92]">
              Astras AI Enterprise OS
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#07212B] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#3A535E]">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={darkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white/80 px-3 py-2 text-xs font-medium text-[#07212B]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="workspace-mobile-nav"
              className="inline-flex items-center gap-2 rounded-xl border border-[#07212B]/15 bg-white/80 px-3 py-2 text-sm font-medium text-[#07212B] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              Menu
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="workspace-mobile-nav"
            className="mb-6 rounded-2xl border border-[#07212B]/10 bg-white/85 p-4 shadow-sm lg:hidden"
          >
            {sidebarContent}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 backdrop-blur">
              {sidebarContent}
            </div>
          </aside>
          <div className="min-w-0 space-y-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
