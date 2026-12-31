'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Bot,
  FileText,
  GitBranch,
  MessageSquare,
  Sparkles,
  Database,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type { AgentMemoryRecord, ConversationRecord, ProjectRecord } from '@/lib/v4/foundation';
import {
  PROJECT_WORKSPACE_TABS,
  summarizeProjectResources,
  type ProjectTabId,
} from '@/lib/v5/projectWorkspace';

interface SavedAgentSummary {
  id: string;
  name: string;
  description?: string;
  version?: number;
}

interface SavedWorkflowSummary {
  id: string;
  name: string;
  description?: string;
  status?: string;
}

export function ProjectDetailView({ projectId }: { projectId: string }) {
  const { profile, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const requestedWorkspaceId = searchParams.get('workspaceId') || '';

  const [tab, setTab] = useState<ProjectTabId>('overview');
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [memories, setMemories] = useState<AgentMemoryRecord[]>([]);
  const [agents, setAgents] = useState<SavedAgentSummary[]>([]);
  const [workflows, setWorkflows] = useState<SavedWorkflowSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        let wsId = requestedWorkspaceId;
        if (!wsId) {
          const wsRes = await fetch('/api/workspaces', { cache: 'no-store' });
          if (wsRes.ok) {
            const wsData = (await wsRes.json()) as {
              workspaces?: Array<{ workspace: { id: string } }>;
            };
            wsId = wsData.workspaces?.[0]?.workspace.id ?? '';
          }
        }
        if (!wsId || !active) return;

        const qs = `workspaceId=${encodeURIComponent(wsId)}`;
        const [projRes, convRes, memRes, agentRes, wfRes] = await Promise.all([
          fetch(`/api/projects?${qs}`, { cache: 'no-store' }),
          fetch(`/api/conversations?${qs}&projectId=${encodeURIComponent(projectId)}`, {
            cache: 'no-store',
          }),
          fetch(`/api/memories?${qs}`, { cache: 'no-store' }),
          fetch(`/api/agents?${qs}`, { cache: 'no-store' }),
          fetch(`/api/workflows/defs?${qs}`, { cache: 'no-store' }),
        ]);

        if (!active) return;
        if (projRes.ok) {
          const d = (await projRes.json()) as { projects?: ProjectRecord[] };
          setProject((d.projects ?? []).find((p) => p.id === projectId) ?? null);
        }
        if (convRes.ok) {
          const d = (await convRes.json()) as { conversations?: ConversationRecord[] };
          setConversations(d.conversations ?? []);
        }
        if (memRes.ok) {
          const d = (await memRes.json()) as { memories?: AgentMemoryRecord[] };
          setMemories(d.memories ?? []);
        }
        if (agentRes.ok) {
          const d = (await agentRes.json()) as { agents?: SavedAgentSummary[] };
          setAgents(d.agents ?? []);
        }
        if (wfRes.ok) {
          const d = (await wfRes.json()) as { defs?: SavedWorkflowSummary[] };
          setWorkflows(d.defs ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile, projectId, requestedWorkspaceId]);

  const counts = useMemo(
    () =>
      summarizeProjectResources({
        conversations,
        projectId,
        memoriesCount: memories.length,
        agentsCount: agents.length,
        workflowsCount: workflows.length,
      }),
    [conversations, projectId, memories.length, agents.length, workflows.length]
  );

  if (authLoading || loading) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6 text-sm text-[#4A6B78]">
        Loading connected project context…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
        <div>
          <Link
            href="/workspace/projects"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C7C92] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All projects
          </Link>
          <h2 className="mt-1 text-lg font-bold text-[#07212B]">
            {project?.name ?? `Project ${projectId.slice(0, 8)}`}
          </h2>
          {project?.description && (
            <p className="mt-0.5 text-xs text-[#4A6B78]">{project.description}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/workspace/chat"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#096477]"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            Open AI Chat
          </Link>
          <Link
            href="/tools/rag-sandbox"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Knowledge Hub
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Project workspace sections"
        className="flex flex-wrap gap-2 border-b border-[#07212B]/10 pb-2"
      >
        {PROJECT_WORKSPACE_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-[#0C7C92] text-white'
                : 'border border-[#07212B]/15 bg-white text-[#07212B] hover:border-[#0C7C92]/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Conversations', value: counts.conversations, icon: MessageSquare },
            { label: 'Workspace memories', value: counts.knowledgeMemories, icon: Database },
            { label: 'Saved agents', value: counts.agents, icon: Bot },
            { label: 'Workflows', value: counts.workflows, icon: GitBranch },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
              >
                <div className="flex items-center justify-between text-xs text-[#4A6B78]">
                  <span>{stat.label}</span>
                  <Icon className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold text-[#07212B]">{stat.value}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'conversations' && (
        <div className="space-y-2.5">
          {conversations.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-6 text-xs text-[#4A6B78]">
              No conversations linked to this project yet. Open AI Chat and select this project.
            </p>
          ) : (
            conversations.map((conv) => (
              <Link
                key={conv.id}
                href="/workspace/chat"
                className="block rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 hover:border-[#0C7C92]/40"
              >
                <p className="text-sm font-semibold text-[#07212B]">{conv.title}</p>
                <p className="mt-1 text-xs text-[#4A6B78]">
                  {conv.messageCount} messages · Updated{' '}
                  {new Date(conv.updatedAt).toLocaleDateString()}
                </p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'knowledge' && (
        <div className="space-y-3">
          {memories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-6 text-xs text-[#4A6B78]">
              No consented workspace memories yet. Use Knowledge Hub to index documents or PDFs.
            </div>
          ) : (
            memories.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 text-xs text-[#07212B]"
              >
                {m.fact}
              </div>
            ))
          )}
          <Link
            href="/tools/rag-sandbox"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0C7C92] hover:underline"
          >
            Open Knowledge Hub (RAG Sandbox)
          </Link>
        </div>
      )}

      {tab === 'agents' && (
        <div className="space-y-2.5">
          {agents.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-6 text-xs text-[#4A6B78]">
              No saved agents in this workspace yet. Create one in Agent Studio.
            </p>
          ) : (
            agents.map((a) => (
              <Link
                key={a.id}
                href="/workspace/agents"
                className="block rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 hover:border-[#0C7C92]/40"
              >
                <p className="text-sm font-semibold text-[#07212B]">{a.name}</p>
                <p className="mt-1 text-xs text-[#4A6B78]">
                  {a.description || 'Configured AI agent.'}
                </p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'workflows' && (
        <div className="space-y-2.5">
          {workflows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-6 text-xs text-[#4A6B78]">
              No saved workflows yet. Build one in Workflow Studio.
            </p>
          ) : (
            workflows.map((wf) => (
              <Link
                key={wf.id}
                href="/workspace/workflows"
                className="block rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 hover:border-[#0C7C92]/40"
              >
                <p className="text-sm font-semibold text-[#07212B]">{wf.name}</p>
                <p className="mt-1 text-xs text-[#4A6B78]">
                  {wf.description || 'Saved DAG automation workflow.'}
                </p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: 'Doc Studio',
              href: '/tools/doc-studio',
              desc: 'Generate and export PDF, DOCX, XLSX, and PPTX artifacts.',
            },
            {
              title: 'Invoice Auditor',
              href: '/tools/invoice-auditor',
              desc: 'Extract line items and verify totals deterministically.',
            },
            {
              title: 'Claim Evidence',
              href: '/tools/claim-evidence',
              desc: 'Audit claims against source documents with citations.',
            },
          ].map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 hover:border-[#0C7C92]/40"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
                <FileText className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
                {tool.title}
              </div>
              <p className="mt-1 text-xs text-[#4A6B78]">{tool.desc}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0C7C92]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Open tool
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
