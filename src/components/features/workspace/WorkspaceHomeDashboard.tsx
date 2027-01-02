'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, MessageSquare, RotateCcw, Sparkles, Users } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { WORKSPACE_GOALS, WORKSPACE_QUICK_LINKS } from '@/data/workspaceGoalsData';

const GOAL_STORAGE_KEY = 'astras-workspace-goal';
const goalListeners = new Set<() => void>();

function subscribeGoal(listener: () => void): () => void {
  goalListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === GOAL_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    goalListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function getGoalSnapshot(): string {
  try {
    return window.localStorage.getItem(GOAL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

interface RecentWorkspaceRow {
  workspace: { id: string; name: string };
  role: string;
}

interface RecentConversationRow {
  id: string;
  title: string;
  updatedAt?: string;
}

export function WorkspaceHomeDashboard() {
  const { profile, loading: authLoading } = useAuth();
  const selectedGoalId = useSyncExternalStore(subscribeGoal, getGoalSnapshot, () => '');
  const [workspaces, setWorkspaces] = useState<RecentWorkspaceRow[]>([]);
  const [conversations, setConversations] = useState<RecentConversationRow[]>([]);
  const [activityLoaded, setActivityLoaded] = useState(false);

  const selectedGoal = WORKSPACE_GOALS.find((g) => g.id === selectedGoalId) ?? null;

  function chooseGoal(goalId: string) {
    try {
      if (goalId) {
        window.localStorage.setItem(GOAL_STORAGE_KEY, goalId);
      } else {
        window.localStorage.removeItem(GOAL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted browsing contexts.
    }
    goalListeners.forEach((listener) => listener());
  }

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    Promise.all([
      fetch('/api/workspaces', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { workspaces: [] }))
        .catch(() => ({ workspaces: [] })),
      fetch('/api/conversations', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { conversations: [] }))
        .catch(() => ({ conversations: [] })),
    ])
      .then(
        ([wsData, convData]: [
          { workspaces?: RecentWorkspaceRow[] },
          { conversations?: RecentConversationRow[] },
        ]) => {
          if (!active) return;
          setWorkspaces(Array.isArray(wsData.workspaces) ? wsData.workspaces.slice(0, 3) : []);
          setConversations(
            Array.isArray(convData.conversations) ? convData.conversations.slice(0, 4) : []
          );
          setActivityLoaded(true);
        }
      )
      .catch(() => {
        if (active) setActivityLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="onboarding-goal-heading"
        className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5 sm:p-6 dark:border-white/10 dark:bg-[#0D2A35]/80"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="onboarding-goal-heading"
              className="flex items-center gap-2 font-display text-lg font-semibold text-[#07212B] dark:text-white"
            >
              <Sparkles aria-hidden="true" className="h-4 w-4 text-[#0C7C92] dark:text-[#18C4D8]" />
              {selectedGoal ? 'Your guided first step' : 'What do you want to accomplish?'}
            </h2>
            <p className="mt-1 text-xs text-[#3A535E] dark:text-[#B9D3DA]">
              {selectedGoal
                ? 'Saved locally in your browser — switch anytime.'
                : 'Choose a goal for a direct zero-cost starting workflow.'}
            </p>
          </div>
          {selectedGoal && (
            <button
              type="button"
              onClick={() => chooseGoal('')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#07212B]/15 bg-white px-3 text-xs font-medium text-[#07212B] hover:bg-[#EDF4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/15 dark:bg-[#07212B] dark:text-white"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              Switch goal
            </button>
          )}
        </div>

        {selectedGoal ? (
          <div className="mt-4 rounded-xl border border-[#0C7C92]/25 bg-[#EDF4F6] p-4 dark:border-[#18C4D8]/30 dark:bg-[#07212B]/70">
            <div className="flex items-start gap-3">
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-[#0C7C92] dark:text-[#18C4D8]"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[#07212B] dark:text-white">{selectedGoal.title}</p>
                <p className="mt-1 text-sm text-[#3A535E] dark:text-[#C5DCE2]">
                  {selectedGoal.firstTask}
                </p>
                <Link
                  href={selectedGoal.href}
                  className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 text-xs font-semibold text-white hover:bg-[#096878] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
                >
                  {selectedGoal.ctaLabel}
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {WORKSPACE_GOALS.map((goal) => (
              <button
                key={goal.id}
                type="button"
                onClick={() => chooseGoal(goal.id)}
                className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3.5 text-left transition-colors hover:border-[#0C7C92]/40 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/10 dark:bg-[#07212B]/60 dark:hover:border-[#18C4D8]/40"
              >
                <p className="text-sm font-semibold text-[#07212B] dark:text-white">{goal.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#3A535E] dark:text-[#B9D3DA]">
                  {goal.description}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Quick workspace tools" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {WORKSPACE_QUICK_LINKS.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="rounded-xl border border-[#07212B]/10 bg-white/80 p-3.5 transition-colors hover:border-[#0C7C92]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/10 dark:bg-[#0D2A35]/80"
          >
            <p className="text-sm font-semibold text-[#07212B] dark:text-white">{item.label}</p>
            <p className="mt-0.5 text-xs text-[#3A535E] dark:text-[#B9D3DA]">{item.hint}</p>
          </Link>
        ))}
      </section>

      {profile && (
        <section
          aria-labelledby="recent-activity-heading"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 dark:border-white/10 dark:bg-[#0D2A35]/80">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="recent-activity-heading"
                className="flex items-center gap-2 text-sm font-semibold text-[#07212B] dark:text-white"
              >
                <MessageSquare
                  aria-hidden="true"
                  className="h-4 w-4 text-[#0C7C92] dark:text-[#18C4D8]"
                />
                Recent conversations
              </h2>
              <Link
                href="/workspace/chat"
                className="text-xs font-medium text-[#0C7C92] hover:underline dark:text-[#18C4D8]"
              >
                View all
              </Link>
            </div>
            {!activityLoaded ? (
              <p className="mt-3 text-xs text-[#4B6470] dark:text-[#B9D3DA]">
                Loading conversations…
              </p>
            ) : conversations.length === 0 ? (
              <p className="mt-3 text-xs text-[#4B6470] dark:text-[#B9D3DA]">
                No saved conversations yet — start one in AI Chat.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {conversations.map((conv) => (
                  <li key={conv.id}>
                    <Link
                      href="/workspace/chat"
                      className="block truncate rounded-lg border border-[#07212B]/5 bg-[#F7FAFB] px-3 py-2 text-xs font-medium text-[#07212B] hover:border-[#0C7C92]/30 dark:border-white/10 dark:bg-[#07212B]/60 dark:text-white"
                    >
                      {conv.title || 'Untitled conversation'}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 dark:border-white/10 dark:bg-[#0D2A35]/80">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#07212B] dark:text-white">
                <Users aria-hidden="true" className="h-4 w-4 text-[#0C7C92] dark:text-[#18C4D8]" />
                Your workspaces
              </h2>
              <Link
                href="/workspace/team"
                className="text-xs font-medium text-[#0C7C92] hover:underline dark:text-[#18C4D8]"
              >
                Manage
              </Link>
            </div>
            {!activityLoaded ? (
              <p className="mt-3 text-xs text-[#4B6470] dark:text-[#B9D3DA]">Loading workspaces…</p>
            ) : workspaces.length === 0 ? (
              <p className="mt-3 text-xs text-[#4B6470] dark:text-[#B9D3DA]">
                No team workspaces yet — create one in Team &amp; access.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {workspaces.map((row) => (
                  <li
                    key={row.workspace.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#07212B]/5 bg-[#F7FAFB] px-3 py-2 text-xs dark:border-white/10 dark:bg-[#07212B]/60"
                  >
                    <span className="truncate font-medium text-[#07212B] dark:text-white">
                      {row.workspace.name}
                    </span>
                    <span className="shrink-0 uppercase text-[#4B6470] dark:text-[#B9D3DA]">
                      {row.role}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
