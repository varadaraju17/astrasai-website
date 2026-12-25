'use client';

import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Cpu,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { RagLibraryDoc } from '@/lib/agent/rag/localStore';

interface RagSourceLibraryProps {
  workspaces: string[];
  activeWorkspace: string;
  onSelectWorkspace: (ws: string) => void;
  onCreateWorkspace: (name: string) => void;
  docs: RagLibraryDoc[];
  totalChunks: number;
  importing: boolean;
  importingUrl: boolean;
  onImportFiles: (files: FileList | null) => void;
  onImportUrl: (url: string) => Promise<boolean>;
  onToggleDoc: (id: string) => void;
  onRemoveDoc: (id: string) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  pendingImage: File | null;
  pendingImageUrl: string;
  imageConsent: boolean;
  onImageConsentChange: (checked: boolean) => void;
  onExtractImage: () => void;
  onClearImage: () => void;
  pasteText: string;
  onPasteTextChange: (val: string) => void;
  onAddPastedText: () => void;
  useAi: boolean;
  onUseAiChange: (checked: boolean) => void;
  useVectors: boolean;
  onUseVectorsChange: (checked: boolean) => void;
  indexedVectorCount: number;
  indexingVectors: boolean;
  onBuildVectorIndex: () => void;
  consent: boolean;
  onConsentChange: (checked: boolean) => void;
}

export default function RagSourceLibrary({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  docs,
  totalChunks,
  importing,
  importingUrl,
  onImportFiles,
  onImportUrl,
  onToggleDoc,
  onRemoveDoc,
  onClearAll,
  onLoadSample,
  pendingImage,
  pendingImageUrl,
  imageConsent,
  onImageConsentChange,
  onExtractImage,
  onClearImage,
  pasteText,
  onPasteTextChange,
  onAddPastedText,
  useAi,
  onUseAiChange,
  useVectors,
  onUseVectorsChange,
  indexedVectorCount,
  indexingVectors,
  onBuildVectorIndex,
  consent,
  onConsentChange,
}: RagSourceLibraryProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [addingWs, setAddingWs] = useState(false);
  const [wsDraft, setWsDraft] = useState('');

  const enabledCount = docs.filter((d) => d.enabled).length;
  const totalChars = docs.filter((d) => d.enabled).reduce((s, d) => s + d.text.length, 0);

  const handleUrlSubmit = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed || importingUrl) return;
    const ok = await onImportUrl(trimmed);
    if (ok) setUrlInput('');
  };

  const handleCreateWs = () => {
    const clean = wsDraft.trim().slice(0, 24);
    if (!clean) return;
    onCreateWorkspace(clean);
    setWsDraft('');
    setAddingWs(false);
  };

  return (
    <section className="lg:col-span-5 ent-panel rounded-[26px] p-6 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-700 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Private Local Library
          </span>
          <h2 className="text-xl font-bold text-[#0F172A]">Knowledge Library</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Combine files and web pages privately across named workspaces.
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadSample}
          className="text-[11px] font-semibold px-3 py-1.5 rounded-lg ent-btn-secondary shrink-0"
        >
          Load Sample
        </button>
      </div>

      {/* Workspace Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {workspaces.map((ws) => (
          <button
            key={ws}
            type="button"
            onClick={() => onSelectWorkspace(ws)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
              ws === activeWorkspace
                ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-700'
                : 'border-slate-900/[0.08] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {ws}
          </button>
        ))}
        {addingWs ? (
          <div className="inline-flex items-center gap-1">
            <input
              type="text"
              value={wsDraft}
              onChange={(e) => setWsDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateWs();
                if (e.key === 'Escape') setAddingWs(false);
              }}
              placeholder="Workspace name"
              className="ent-input px-2 py-1 rounded-lg text-[11px] w-28 text-[#0F172A]"
              autoFocus
            />
            <button
              type="button"
              onClick={handleCreateWs}
              className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-semibold"
            >
              Add
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAddingWs(true)}
            className="px-2 py-1 rounded-lg border border-dashed border-slate-900/[0.14] text-[10px] font-medium text-[#475569] hover:text-cyan-700 hover:border-cyan-400/40 transition-colors"
          >
            + Workspace
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.xlsx,.docx,.pdf,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          onImportFiles(e.target.files);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
      />

      <button
        type="button"
        disabled={importing}
        onClick={() => fileInputRef.current?.click()}
        className="w-full px-4 py-2.5 rounded-xl border border-dashed border-slate-900/[0.14] bg-[#F8FAFC] hover:border-cyan-400/50 text-xs font-medium text-[#334155] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
      >
        {importing ? (
          <Loader2 className="w-3.5 h-3.5 text-cyan-700 animate-spin" />
        ) : (
          <Plus className="w-3.5 h-3.5 text-cyan-700" />
        )}
        {importing ? 'Importing documents...' : 'Add PDF, Excel, Word, CSV, TXT, MD, or Image'}
      </button>

      {/* URL Knowledge Connector */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Globe className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleUrlSubmit();
              }
            }}
            placeholder="https://example.com/faq"
            className="ent-input w-full pl-8 pr-3 py-2 rounded-xl text-xs text-[#0F172A] placeholder-[#64748B]/60"
          />
        </div>
        <button
          type="button"
          disabled={importingUrl || !urlInput.trim()}
          onClick={() => void handleUrlSubmit()}
          className="px-3 py-2 rounded-xl border border-slate-900/[0.1] bg-[#F3F5FA] hover:border-cyan-400/40 text-xs font-semibold text-cyan-700 inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
        >
          {importingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Add URL'}
        </button>
      </div>

      {pendingImage && (
        <div className="p-3 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] space-y-2.5">
          <div className="flex items-center gap-3">
            {pendingImageUrl ? (
              <img
                src={pendingImageUrl}
                alt={pendingImage.name}
                className="w-12 h-12 rounded-lg object-cover border border-slate-900/[0.1] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#F3F5FA] border border-slate-900/[0.1] flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5 text-cyan-700" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#0F172A] truncate">{pendingImage.name}</p>
              <p className="text-[11px] text-[#475569]">
                {(pendingImage.size / 1024).toFixed(0)} KB · Extract into library
              </p>
            </div>
            <button
              type="button"
              aria-label="Remove image"
              onClick={onClearImage}
              className="p-1.5 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <label className="flex items-start gap-2 text-[11px] text-[#334155] cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={imageConsent}
              onChange={(e) => onImageConsentChange(e.target.checked)}
              className="mt-0.5 rounded border-slate-900/[0.14] bg-[#F3F5FA] text-blue-500"
            />
            <span>
              I agree to secure cloud AI processing to extract text from this image. Avoid
              confidential IDs or passwords.
            </span>
          </label>
          <button
            type="button"
            disabled={importing || !imageConsent}
            onClick={onExtractImage}
            className="aurora-btn w-full py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Extract &amp; Add to Library
          </button>
        </div>
      )}

      {/* Multi-doc list */}
      {docs.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#475569]">
            <span>
              Active in {activeWorkspace} ({enabledCount}/{docs.length})
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-rose-700 hover:text-rose-700 transition-colors"
            >
              Clear workspace
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-colors ${
                  doc.enabled
                    ? 'border-cyan-400/25 bg-cyan-500/[0.06]'
                    : 'border-slate-900/[0.08] bg-[#F8FAFC] opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={doc.enabled}
                  onChange={() => onToggleDoc(doc.id)}
                  aria-label={`Toggle ${doc.name}`}
                  className="rounded border-slate-900/[0.14] bg-[#F3F5FA] text-blue-500 shrink-0"
                />
                {doc.format === 'url' ? (
                  <Globe className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#0F172A] truncate">{doc.name}</p>
                  <p className="text-[10px] font-mono text-[#475569]">
                    {doc.format.toUpperCase()} · {doc.text.length.toLocaleString()} chars
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${doc.name}`}
                  onClick={() => onRemoveDoc(doc.id)}
                  className="p-1 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick paste note */}
      <div className="space-y-2">
        <textarea
          rows={3}
          placeholder="Or paste FAQs, policies, or notes to add as a source..."
          value={pasteText}
          onChange={(e) => onPasteTextChange(e.target.value)}
          className="ent-input w-full px-3.5 py-2 rounded-xl text-xs font-mono text-[#0F172A] placeholder-[#64748B]/60 leading-relaxed"
        />
        {pasteText.trim() && (
          <button
            type="button"
            onClick={onAddPastedText}
            className="w-full py-1.5 rounded-xl border border-slate-900/[0.1] bg-[#F3F5FA] hover:border-cyan-400/40 text-xs font-semibold text-cyan-700 transition-colors"
          >
            + Add Pasted Note
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-slate-900/[0.08]">
        <span className="inline-flex items-center gap-1.5 text-[#334155]">
          <BookOpen className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
          {totalChunks} chunk{totalChunks === 1 ? '' : 's'}
        </span>
        <span className="text-[11px] font-mono text-[#475569]">
          {totalChars.toLocaleString()} chars
        </span>
      </div>

      {/* Clean 2-pill Mode Selector (replaces cluttered stacked checkboxes) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Answer mode"
            className="inline-flex rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              onClick={() => {
                onUseAiChange(false);
                onUseVectorsChange(false);
              }}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                !useAi && !useVectors
                  ? 'bg-slate-900/[0.05] text-[#0F172A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Cpu className="w-3 h-3" />
              Local Only
            </button>
            <button
              type="button"
              onClick={() => {
                onUseAiChange(true);
                onUseVectorsChange(true);
              }}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                useAi || useVectors
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              Smart AI
            </button>
          </div>

          {(useAi || useVectors) && totalChunks > 0 && (
            <button
              type="button"
              disabled={indexingVectors}
              onClick={onBuildVectorIndex}
              className="text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/20 disabled:opacity-50 shrink-0"
            >
              {indexingVectors
                ? 'Indexing…'
                : indexedVectorCount >= totalChunks
                  ? `Ready ${indexedVectorCount}/${totalChunks}`
                  : `Pre-index (${indexedVectorCount}/${totalChunks})`}
            </button>
          )}
        </div>

        {(useAi || useVectors) ? (
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-900/[0.08] bg-[#F8FAFC] text-[11px] text-[#334155] cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => onConsentChange(e.target.checked)}
              className="mt-0.5 rounded border-slate-900/[0.14] bg-[#F3F5FA] text-blue-500"
            />
            <span>
              I agree to secure cloud AI processing for relevant excerpts and questions. Avoid
              confidential secrets.
            </span>
          </label>
        ) : (
          <p className="text-[11px] text-[#475569] leading-relaxed">
            Runs 100% in your browser with exact table math and instant passage matching. Nothing
            leaves your device.
          </p>
        )}
      </div>
    </section>
  );
}
