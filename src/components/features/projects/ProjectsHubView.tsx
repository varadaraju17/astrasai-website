'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, FolderKanban, Lock, Plus, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type { ProjectRecord } from '@/lib/v4/foundation';
import { sortProjectsByUpdated } from '@/lib/v5/projectWorkspace';

interface WorkspaceOption {
  workspace: { id: string; name: string };
  role: string;
}

export function ProjectsHubView() {
  const { profile, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'workspace' | 'private'>('workspace');
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(
    async (workspaceId: string) => {
      if (!profile || !workspaceId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/projects?workspaceId=${encodeURIComponent(workspaceId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Could not load projects.');
        const data = (await res.json()) as { projects?: ProjectRecord[] };
        setProjects(sortProjectsByUpdated(data.projects ?? []));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load projects.');
      } finally {
        setLoading(false);
      }
    },
    [profile]
  );

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/workspaces', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { workspaces?: WorkspaceOption[] };
        const list = data.workspaces ?? [];
        setWorkspaces(list);
        const firstId = list[0]?.workspace.id ?? '';
        setSelectedWorkspaceId(firstId);
        if (firstId) await loadProjects(firstId);
      } catch {
        // Leave empty state cleanly
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile, loadProjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkspaceId || !name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: selectedWorkspaceId,
          name: name.trim(),
          description: description.trim(),
          visibility,
        }),
      });
      const data = (await res.json()) as { error?: string; project?: ProjectRecord };
      if (!res.ok) throw new Error(data.error ?? 'Could not create project.');
      setName('');
      setDescription('');
      setShowForm(false);
      await loadProjects(selectedWorkspaceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/projects?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not delete project.');
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete project.');
    }
  };

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/75 p-6 text-sm text-[#4A6B78]">
        Loading projects…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6">
        <h2 className="text-base font-semibold text-[#07212B]">
          Sign in to open Connected Projects
        </h2>
        <p className="mt-1 text-sm text-[#4A6B78]">
          Unify conversations, knowledge, AI agents, workflows, and generated documents per project.
        </p>
        <Link
          href="/workspace/chat"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096477]"
        >
          Open AI Chat
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <FolderKanban className="h-5 w-5 text-[#0C7C92]" aria-hidden="true" />
          <span className="text-sm font-semibold text-[#07212B]">
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
          </span>
          {workspaces.length > 0 && (
            <select
              aria-label="Select workspace"
              value={selectedWorkspaceId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedWorkspaceId(next);
                void loadProjects(next);
              }}
              className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            >
              {workspaces.map((ws) => (
                <option key={ws.workspace.id} value={ws.workspace.id}>
                  {ws.workspace.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          disabled={!selectedWorkspaceId}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#096477] disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New project
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-[#0C7C92]/30 bg-white/90 p-5"
        >
          <h2 className="text-sm font-semibold text-[#07212B]">Create connected project</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g., Client Website Launch)"
              className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            />
            <select
              aria-label="Project visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'workspace' | 'private')}
              className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            >
              <option value="workspace">Shared with workspace</option>
              <option value="private">Private</option>
            </select>
          </div>
          <textarea
            maxLength={300}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief scope or goal for this project…"
            className="w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs font-semibold text-[#07212B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-[#0C7C92] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#096477] disabled:opacity-60"
            >
              {creating ? 'Creating…' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6 text-sm text-[#4A6B78]">
          Loading workspace projects…
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-8 text-center">
          <p className="text-sm font-semibold text-[#07212B]">No projects yet</p>
          <p className="mt-1 text-xs text-[#4A6B78]">
            Create a project to connect chats, knowledge, agents, workflows, and documents in one
            workspace.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <div
              key={project.id}
              className="flex flex-col justify-between rounded-2xl border border-[#07212B]/10 bg-white/80 p-5 transition hover:border-[#0C7C92]/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#07212B]">{project.name}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF4F6] px-2 py-0.5 text-[10px] font-semibold text-[#07212B]">
                    {project.visibility === 'private' ? (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Users className="h-3 w-3" aria-hidden="true" />
                    )}
                    {project.visibility}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-[#4A6B78]">
                  {project.description || 'Connected AI project workspace.'}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#07212B]/10 pt-3">
                <Link
                  href={`/workspace/projects/${encodeURIComponent(project.id)}?workspaceId=${encodeURIComponent(project.workspaceId)}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C7C92] hover:underline"
                >
                  Open project
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  aria-label={`Delete ${project.name}`}
                  onClick={() => void handleDelete(project.id)}
                  className="rounded-lg p-1.5 text-[#4A6B78] hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
