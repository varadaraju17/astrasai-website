import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Database, MessageSquare, Workflow } from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { WorkspaceHomeDashboard } from '@/components/features/workspace/WorkspaceHomeDashboard';
import { WORKSPACE_NAV_GROUPS } from '@/data/workspaceNavData';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Enterprise AI Workspace',
  description:
    'Work with AI chat, your knowledge base, agents, and workflows in the Astras AI workspace.',
  pathname: '/workspace',
});

const LINKS = [
  {
    href: '/tools/rag-sandbox',
    title: 'Search your knowledge',
    description: 'Find answers with citations from your documents.',
    icon: Database,
  },
  {
    href: '/workspace/workflows',
    title: 'Build a workflow',
    description: 'Connect steps and preview a run before using it.',
    icon: Workflow,
  },
];

export default function WorkspacePage() {
  return (
    <WorkspaceShell
      activeId="overview"
      title="Workspace overview"
      subtitle="Go straight to chat, your knowledge base, and workflows."
    >
      <section className="rounded-2xl border border-[#0C7C92]/20 bg-[#EDF4F6] p-6 sm:p-8">
        <MessageSquare aria-hidden="true" className="h-6 w-6 text-[#0C7C92]" />
        <h2 className="mt-4 font-display text-2xl font-semibold text-[#07212B] sm:text-3xl">
          Start in AI Chat
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#3A535E]">
          Ask a question, plan a task with Astras Brain, or return to a saved conversation.
        </p>
        <Link
          href="/workspace/chat"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0C7C92] px-4 text-sm font-semibold text-white hover:bg-[#096878]"
        >
          Open AI Chat <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </section>

      <ul aria-label="Workspace shortcuts" className="grid gap-3 sm:grid-cols-2">
        {LINKS.map(({ href, title, description, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex h-full items-start gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 hover:border-[#0C7C92]/40 sm:p-5"
            >
              <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#0C7C92]" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[#07212B]">{title}</span>
                <span className="mt-1 block text-sm leading-snug text-[#3A535E]">
                  {description}
                </span>
              </span>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0C7C92]" />
            </Link>
          </li>
        ))}
      </ul>

      <WorkspaceHomeDashboard />

      <section
        id="module-status"
        className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 sm:p-5"
      >
        <details className="group">
          <summary className="cursor-pointer font-semibold text-[#07212B]">
            Current module readiness
          </summary>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#3A535E]">
            Workflow notifications are draft-only and outbound HTTP actions are disabled. Model Lab
            includes calculators and simulations. AI tools use the free-only routing policy.
          </p>
          {WORKSPACE_NAV_GROUPS.map((group) => (
            <div key={group.id} id={group.id} className="mt-4 border-t border-[#07212B]/10 pt-3">
              <h3 className="text-sm font-semibold text-[#07212B]">{group.title}</h3>
              <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">
                {group.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 border-b border-[#07212B]/5"
                  >
                    <Link href={item.href} className="py-2 text-sm text-[#07212B] hover:underline">
                      {item.label}
                    </Link>
                    <span className="text-xs text-[#3A535E]">{item.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      </section>
    </WorkspaceShell>
  );
}
