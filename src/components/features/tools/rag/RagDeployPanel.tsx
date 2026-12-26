'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Globe,
  Loader2,
  MessageSquare,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import type { RagChunk } from '@/lib/agent/skills/ragEngine';
import { ensureChunkVectors } from '@/lib/agent/rag/vectorClient';

interface CloudWs {
  id: string;
  name: string;
  docCount: number;
  chunkCount: number;
}

interface WidgetRec {
  id: string;
  workspaceId: string;
  name: string;
  primaryColor: string;
  greeting: string;
}

interface LeadRec {
  id: string;
  name: string;
  email: string;
  phone: string;
  summary: string;
  createdAt: string;
}

interface RagDeployPanelProps {
  workspaceName: string;
  docCount: number;
  chunks: RagChunk[];
  consent: boolean;
}

export default function RagDeployPanel({
  workspaceName,
  docCount,
  chunks,
  consent,
}: RagDeployPanelProps) {
  const { profile } = useAuth();
  const [cloudWs, setCloudWs] = useState<CloudWs[]>([]);
  const [widgets, setWidgets] = useState<WidgetRec[]>([]);
  const [leads, setLeads] = useState<LeadRec[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState('');
  const [widgetName, setWidgetName] = useState(`${workspaceName} Support`);
  const [widgetColor, setWidgetColor] = useState('#3B82F6');
  const [allowedDomain, setAllowedDomain] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const [wsRes, wRes, lRes] = await Promise.all([
          fetch('/api/tools/rag-workspaces', { signal: controller.signal }),
          fetch('/api/tools/rag-widgets', { signal: controller.signal }),
          fetch('/api/tools/rag-leads', { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const failed = [wsRes, wRes, lRes].find((r) => !r.ok);
        const [wsData, wData, lData] = await Promise.all([
          wsRes.ok ? wsRes.json().catch(() => null) : null,
          wRes.ok ? wRes.json().catch(() => null) : null,
          lRes.ok ? lRes.json().catch(() => null) : null,
        ]);
        if (wsData?.workspaces) setCloudWs(wsData.workspaces as CloudWs[]);
        if (wData?.widgets) setWidgets(wData.widgets as WidgetRec[]);
        if (lData?.leads) setLeads(lData.leads as LeadRec[]);
        if (failed) {
          setStatus(
            failed.status === 401
              ? 'Please sign in again to manage cloud workspaces.'
              : 'Could not load all cloud deployment details right now.'
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setStatus('Network error while loading cloud workspaces.');
      }
    })();
    return () => controller.abort();
  }, [profile]);

  const handleCloudSync = async () => {
    setStatus('');
    if (!profile) {
      setStatus('Sign in to sync your knowledge base to the cloud.');
      return;
    }
    if (!consent) {
      setStatus('Switch to Smart AI and check consent on the left before syncing vectors.');
      return;
    }
    if (chunks.length === 0) {
      setStatus('Add at least one active document first.');
      return;
    }
    setSyncing(true);
    try {
      const { vectorsById, error } = await ensureChunkVectors(chunks.slice(0, 60));
      if (error || vectorsById.size === 0) {
        setStatus(error || 'Could not generate embeddings.');
        return;
      }
      const payloadChunks = chunks
        .slice(0, 60)
        .filter((c) => vectorsById.has(c.id))
        .map((c) => ({
          id: c.id,
          label: c.label,
          heading: c.heading || '',
          text: c.text.slice(0, 1200),
          vector: vectorsById.get(c.id)!,
        }));
      const res = await fetch('/api/tools/rag-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceName,
          docCount,
          aclTag: 'public',
          consent: true,
          chunks: payloadChunks,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        workspaceId?: string;
        workspaceName?: string;
        syncedCount?: number;
        error?: string;
      } | null;
      if (!res.ok || !data?.workspaceId) {
        setStatus(data?.error || 'Could not sync your knowledge base to the cloud.');
        return;
      }
      setCloudWs((prev) => [
        {
          id: data.workspaceId!,
          name: data.workspaceName || workspaceName,
          docCount,
          chunkCount: data.syncedCount || payloadChunks.length,
        },
        ...prev.filter((x) => x.id !== data.workspaceId),
      ]);
      setStatus(`Synced ${data.syncedCount} knowledge passages to the cloud.`);
    } catch {
      setStatus('Network error while syncing your knowledge base to the cloud.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateWidget = async () => {
    const targetWs = cloudWs[0]?.id;
    if (!targetWs) {
      setStatus('Sync a workspace to the cloud first.');
      return;
    }
    setCreating(true);
    setStatus('');
    try {
      const res = await fetch('/api/tools/rag-widgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: targetWs,
          name: widgetName.trim() || 'Support Widget',
          primaryColor: widgetColor,
          allowedOrigins: allowedDomain.trim() ? [allowedDomain.trim()] : [],
          active: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        widget?: WidgetRec;
        error?: string;
      } | null;
      if (!res.ok || !data?.widget) {
        setStatus(data?.error || 'Could not create widget.');
        return;
      }
      setWidgets((prev) => [data.widget!, ...prev]);
      setStatus('Widget created! Copy the 1-line script snippet below.');
    } catch {
      setStatus('Network error while creating widget. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const copySnippet = async (w: WidgetRec) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://astrasai.in';
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(w.primaryColor) ? w.primaryColor : '#0C7C92';
    const safeId = w.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const snippet = `<script src="${origin}/rag-widget.js" data-widget="${safeId}" data-color="${safeColor}" defer></script>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedId(w.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === w.id ? null : prev)), 1800);
    } catch {
      setStatus('Could not copy automatically. Please copy the snippet manually.');
    }
  };

  return (
    <div className="p-5 space-y-5 bg-white min-h-[540px]">
      {!profile && (
        <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800">
          Sign in to sync cloud workspaces, create embeddable chat widgets, and manage captured
          leads.
        </div>
      )}

      {/* Step 1: Cloud Knowledge Sync */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
              <CloudUpload className="w-4 h-4 text-cyan-700" />
              Cloud Knowledge Sync
            </h3>
            <p className="text-[11px] text-[#475569]">
              Publish active documents for live website widgets &amp; WhatsApp assistants (
              {cloudWs.length} synced workspace{cloudWs.length === 1 ? '' : 's'}).
            </p>
          </div>
          <button
            type="button"
            disabled={syncing || !profile}
            onClick={() => void handleCloudSync()}
            className="px-3.5 py-2 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            {syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            Sync to Cloud
          </button>
        </div>
        {status && <p className="text-[11px] text-cyan-800">{status}</p>}
      </div>

      {/* Step 2: Embeddable Website Widget */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
        <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
          <Globe className="w-4 h-4 text-sky-700" />
          Embeddable Website Widget
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_72px_1fr] gap-2">
          <input
            type="text"
            value={widgetName}
            onChange={(e) => setWidgetName(e.target.value)}
            placeholder="Widget title"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
          <input
            type="color"
            aria-label="Brand color"
            value={widgetColor}
            onChange={(e) => setWidgetColor(e.target.value)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 p-1 cursor-pointer"
          />
          <input
            type="url"
            value={allowedDomain}
            onChange={(e) => setAllowedDomain(e.target.value)}
            placeholder="https://client-site.com (optional)"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
        </div>
        <button
          type="button"
          disabled={creating || !profile || cloudWs.length === 0}
          onClick={() => void handleCreateWidget()}
          className="px-4 py-2 rounded-xl border border-cyan-200 bg-cyan-50 text-xs font-semibold text-cyan-800 hover:bg-cyan-500/25 disabled:opacity-45"
        >
          {creating ? 'Creating…' : '+ Create Embeddable Widget'}
        </button>

        {widgets.length > 0 && (
          <div className="space-y-2 pt-1">
            {widgets.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              >
                <span className="truncate font-medium text-[#0F172A] flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: w.primaryColor }}
                  />
                  {w.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copySnippet(w)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-[10px] font-semibold text-cyan-800 inline-flex items-center gap-1"
                  >
                    {copiedId === w.id ? (
                      <Check className="w-3 h-3 text-emerald-700" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === w.id ? 'Copied' : 'Copy Script'}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete widget"
                    onClick={async () => {
                      const res = await fetch(
                        `/api/tools/rag-widgets?id=${encodeURIComponent(w.id)}`,
                        {
                          method: 'DELETE',
                        }
                      );
                      if (res.ok) setWidgets((prev) => prev.filter((x) => x.id !== w.id));
                    }}
                    className="p-1 text-[#475569] hover:text-rose-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 3: WhatsApp Webhook + Leads Inbox */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
          <p className="text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
            WhatsApp Webhook Ready
          </p>
          <p className="text-[10px] font-mono text-cyan-700 break-all">
            /api/webhooks/whatsapp-rag
          </p>
          <p className="text-[10px] text-[#475569]">
            Connect your WhatsApp Business number in workspace settings to go live.
          </p>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
          <p className="text-[11px] font-bold text-[#0F172A] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-700" />
            Captured Leads ({leads.length})
          </p>
          {leads.length === 0 ? (
            <p className="text-[10px] text-[#475569]">
              Leads from widget handoffs appear here automatically.
            </p>
          ) : (
            <div className="max-h-24 overflow-y-auto space-y-1">
              {leads.slice(0, 5).map((l) => (
                <div key={l.id} className="text-[10px] text-[#334155] truncate">
                  <span className="font-semibold text-[#0F172A]">{l.name}</span> ·{' '}
                  {l.email || l.phone}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
