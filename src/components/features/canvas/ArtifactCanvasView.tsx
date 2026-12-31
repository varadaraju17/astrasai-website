'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Redo2, Save, Undo2 } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  computeLineDiffSummary,
  createCanvasState,
  getActiveCanvasContent,
  pushCanvasVersion,
  redoCanvas,
  restoreCanvasVersion,
  undoCanvas,
  type CanvasVersion,
} from '@/lib/v51/artifactCanvas';

const INITIAL_DRAFT = `# Product Launch Brief

## Goal
Ship the customer support assistant with verified citations and FAQ gap tracking.

## Next Actions
- Upload verified policy FAQs to Knowledge Hub
- Review unanswered inquiries weekly
`;

export function ArtifactCanvasView() {
  const { profile, loading: authLoading } = useAuth();
  const [state, setState] = useState(() => createCanvasState(INITIAL_DRAFT));
  const [draft, setDraft] = useState(INITIAL_DRAFT);
  const [label, setLabel] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/canvas?docKey=default', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { snapshots?: CanvasVersion[] };
        if (active && data.snapshots && data.snapshots.length > 0) {
          const versions = data.snapshots;
          setState({ versions, cursor: versions.length - 1 });
          setDraft(versions[versions.length - 1].content);
        }
      } catch {
        // Keep local draft active
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  const activeContent = getActiveCanvasContent(state);
  const diff = useMemo(() => computeLineDiffSummary(activeContent, draft), [activeContent, draft]);

  const handleSave = async () => {
    const versionLabel = label.trim() || `Revision ${state.versions.length + 1}`;
    setLabel('');
    setStatusNote(null);

    if (!profile) {
      setState((prev) => pushCanvasVersion(prev, draft, versionLabel));
      setStatusNote('Saved locally. Sign in to sync snapshots to Firestore.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/canvas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docKey: 'default', label: versionLabel, content: draft }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        snapshot?: CanvasVersion;
      };
      if (!res.ok || !data.snapshot) {
        throw new Error(data.error ?? 'Could not persist snapshot.');
      }
      setState((prev) => {
        const versions = [...prev.versions.slice(0, prev.cursor + 1), data.snapshot!].slice(-30);
        return { versions, cursor: versions.length - 1 };
      });
      setStatusNote('Snapshot synced to Firestore.');
    } catch (err) {
      setState((prev) => pushCanvasVersion(prev, draft, versionLabel));
      setStatusNote(
        err instanceof Error
          ? `Saved locally (${err.message})`
          : 'Saved locally (cloud sync unavailable).'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = () => {
    const next = undoCanvas(state);
    setState(next);
    setDraft(getActiveCanvasContent(next));
  };

  const handleRedo = () => {
    const next = redoCanvas(state);
    setState(next);
    setDraft(getActiveCanvasContent(next));
  };

  const handleRestore = (versionId: string) => {
    const next = restoreCanvasVersion(state, versionId);
    setState(next);
    setDraft(getActiveCanvasContent(next));
  };

  const handleDownload = () => {
    const blob = new Blob([draft], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astras-artifact.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#07212B]/10 bg-white/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={state.cursor <= 0}
            onClick={handleUndo}
            className="inline-flex items-center gap-1 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] disabled:opacity-50"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </button>
          <button
            type="button"
            disabled={state.cursor >= state.versions.length - 1}
            onClick={handleRedo}
            className="inline-flex items-center gap-1 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] disabled:opacity-50"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Redo
          </button>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label…"
            className="w-40 rounded-xl border border-[#07212B]/15 px-2.5 py-1.5 text-xs text-[#07212B]"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save version'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#4A6B78]">
            +{diff.added} / -{diff.removed} lines
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            .md
          </button>
        </div>
      </div>

      {statusNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
          {statusNote}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <textarea
          rows={16}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Artifact editor"
          className="rounded-2xl border border-[#07212B]/10 bg-white/90 p-4 font-mono text-xs text-[#07212B] lg:col-span-2"
        />

        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
          <h2 className="text-sm font-semibold text-[#07212B]">Version history</h2>
          <ul className="mt-3 space-y-2 text-xs">
            {state.versions.map((v, idx) => (
              <li
                key={v.id}
                className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                  idx === state.cursor ? 'bg-[#EDF4F6] font-semibold' : 'bg-white'
                }`}
              >
                <span className="text-[#07212B]">{v.label}</span>
                {idx !== state.cursor && (
                  <button
                    type="button"
                    onClick={() => handleRestore(v.id)}
                    className="text-[11px] font-semibold text-[#0C7C92] hover:underline"
                  >
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
