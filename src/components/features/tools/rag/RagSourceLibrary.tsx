'use client';

import React, { useRef, useState } from 'react';
import {
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { RagChatThread, RagLibraryDoc } from '@/lib/agent/rag/localStore';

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
  threads: RagChatThread[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onDeleteThread: (threadId: string) => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86_400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86_400)}d ago`;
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
  threads,
  activeThreadId,
  onSelectThread,
  onNewChat,
  onDeleteThread,
}: RagSourceLibraryProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [railTab, setRailTab] = useState<'sources' | 'history'>('sources');
  const [urlInput, setUrlInput] = useState('');
  const [addingWs, setAddingWs] = useState(false);
  const [wsDraft, setWsDraft] = useState('');
  const [showPaste, setShowPaste] = useState(false);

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
    <aside className="rounded-2xl border border-[#07212B]/10 bg-white dark:border-white/10 dark:bg-[#0B232E] overflow-hidden flex flex-col lg:h-[calc(100vh-12rem)] lg:min-h-[600px] lg:max-h-[780px]">
      {/* Workspace Row */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#ECF6F9] truncate">
              Knowledge Base
            </h2>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-[#102F3D] dark:text-[#9CBCC7]">
              {activeWorkspace}
            </span>
          </div>
          <button
            type="button"
            onClick={onLoadSample}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400/50 hover:text-cyan-800 dark:border-white/10 dark:bg-[#102F3D] dark:text-[#CBE0E7] dark:hover:border-[#22D3EE]/40 dark:hover:text-[#67E8F9] transition-colors shrink-0"
          >
            Load Sample
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {workspaces.map((ws) => (
            <button
              key={ws}
              type="button"
              onClick={() => onSelectWorkspace(ws)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors shrink-0 ${
                ws === activeWorkspace
                  ? 'border-cyan-400/60 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/50 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9]'
                  : 'border-slate-200 bg-slate-50 text-[#475569] hover:text-[#0F172A] dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#9CBCC7] dark:hover:text-[#ECF6F9]'
              }`}
            >
              {ws}
            </button>
          ))}
          {addingWs ? (
            <div className="inline-flex items-center gap-1 shrink-0">
              <input
                type="text"
                id="rag-workspace-name"
                name="rag-workspace-name"
                value={wsDraft}
                onChange={(e) => setWsDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateWs();
                  if (e.key === 'Escape') setAddingWs(false);
                }}
                placeholder="Name"
                className="ent-input px-2 py-1 rounded-lg text-[11px] w-24 text-[#0F172A] dark:text-[#ECF6F9]"
                autoFocus
              />
              <button
                type="button"
                onClick={handleCreateWs}
                className="px-2 py-1 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-[10px] font-semibold"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingWs(true)}
              className="px-2 py-1 rounded-lg border border-dashed border-slate-300 text-[10px] font-medium text-[#475569] hover:text-cyan-800 hover:border-cyan-400/50 dark:border-white/20 dark:text-[#9CBCC7] dark:hover:text-[#67E8F9] transition-colors shrink-0"
            >
              + New
            </button>
          )}
        </div>

        {/* Rail Tab Switcher: Sources | History */}
        <div
          role="tablist"
          aria-label="Knowledge rail view"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 dark:bg-[#081E27] dark:border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={railTab === 'sources'}
            onClick={() => setRailTab('sources')}
            className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              railTab === 'sources'
                ? 'bg-white text-[#07212B] shadow-sm dark:bg-[#102F3D] dark:text-[#ECF6F9]'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#8FB0BC] dark:hover:text-[#ECF6F9]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Sources ({docs.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={railTab === 'history'}
            onClick={() => setRailTab('history')}
            className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              railTab === 'history'
                ? 'bg-white text-[#07212B] shadow-sm dark:bg-[#102F3D] dark:text-[#ECF6F9]'
                : 'text-slate-600 hover:text-slate-900 dark:text-[#8FB0BC] dark:hover:text-[#ECF6F9]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            History ({threads.length})
          </button>
        </div>
      </div>

      {railTab === 'sources' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
            className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:border-cyan-400/60 dark:border-white/20 dark:bg-[#0F2D3A]/80 dark:hover:border-[#22D3EE]/50 text-xs font-medium text-[#334155] dark:text-[#DCEBEF] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 text-cyan-700 dark:text-[#22D3EE] animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-cyan-700 dark:text-[#22D3EE]" />
            )}
            {importing ? 'Importing files…' : 'Upload PDF, Excel, Word, CSV, MD, Image'}
          </button>

          {/* URL Connector */}
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Globe className="w-3.5 h-3.5 text-[#64748B] dark:text-[#8FB0BC] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                id="rag-url-input"
                name="rag-url-input"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleUrlSubmit();
                  }
                }}
                placeholder="https://example.com/docs"
                className="ent-input w-full pl-8 pr-2.5 py-2 rounded-xl text-xs text-[#0F172A] dark:text-[#ECF6F9]"
              />
            </div>
            <button
              type="button"
              disabled={importingUrl || !urlInput.trim()}
              onClick={() => void handleUrlSubmit()}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-cyan-400/50 text-xs font-semibold text-cyan-800 dark:border-white/10 dark:bg-[#102F3D] dark:text-[#67E8F9] inline-flex items-center gap-1 disabled:opacity-45 shrink-0"
            >
              {importingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Add URL'}
            </button>
          </div>

          {/* Pending Image OCR */}
          {pendingImage && (
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-2.5">
              <div className="flex items-center gap-2.5">
                {pendingImageUrl ? (
                  <img
                    src={pendingImageUrl}
                    alt={pendingImage.name}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#0B232E] border border-slate-200 dark:border-white/15 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4 text-cyan-700 dark:text-[#22D3EE]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#0F172A] dark:text-[#ECF6F9] truncate">
                    {pendingImage.name}
                  </p>
                  <p className="text-[10px] text-[#475569] dark:text-[#9CBCC7]">
                    {(pendingImage.size / 1024).toFixed(0)} KB · Image OCR
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={onClearImage}
                  className="p-1.5 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-50 dark:text-[#9CBCC7] dark:hover:text-rose-300 dark:hover:bg-rose-500/15 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <label className="flex items-start gap-2 text-[11px] text-[#334155] dark:text-[#CBE0E7] cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={imageConsent}
                  onChange={(e) => onImageConsentChange(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-cyan-600"
                />
                <span>Agree to cloud AI processing to extract image text.</span>
              </label>
              <button
                type="button"
                disabled={importing || !imageConsent}
                onClick={onExtractImage}
                className="w-full py-2 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Extract &amp; Add
              </button>
            </div>
          )}

          {/* Collapsible Paste Note */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowPaste((prev) => !prev)}
              className="text-[11px] font-semibold text-cyan-700 hover:text-cyan-800 dark:text-[#67E8F9] dark:hover:text-[#A5F3FC] inline-flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" />
              {showPaste ? 'Hide note editor' : 'Paste raw text or FAQ note'}
            </button>
            {showPaste && (
              <div className="space-y-2">
                <textarea
                  id="rag-paste-note"
                  name="rag-paste-note"
                  rows={4}
                  placeholder="Paste FAQs, policies, or notes..."
                  value={pasteText}
                  onChange={(e) => onPasteTextChange(e.target.value)}
                  className="ent-input w-full px-3 py-2 rounded-xl text-xs font-mono text-[#0F172A] dark:text-[#ECF6F9] leading-relaxed"
                />
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => {
                    onAddPastedText();
                    setShowPaste(false);
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold disabled:opacity-40 transition-colors"
                >
                  Save Note to {activeWorkspace}
                </button>
              </div>
            )}
          </div>

          {/* Document List */}
          {docs.length === 0 ? (
            <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-white/10 px-4">
              <FileText className="w-5 h-5 mx-auto text-slate-400 dark:text-[#6C8E9B] mb-2" />
              <p className="text-xs font-medium text-[#334155] dark:text-[#CBE0E7]">
                No sources in {activeWorkspace}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#8FB0BC] mt-1">
                Upload a file, add a URL, or load the sample docs above.
              </p>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#9CBCC7]">
                <span>
                  Enabled ({enabledCount}/{docs.length})
                </span>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200 transition-colors"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-1.5">
                {docs.map((doc) => (
                  <div
                    key={doc.id}
                    className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
                      doc.enabled
                        ? 'border-cyan-200 bg-cyan-50/70 dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/10'
                        : 'border-slate-200 bg-slate-50 opacity-60 dark:border-white/10 dark:bg-[#0F2D3A]/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={doc.enabled}
                      onChange={() => onToggleDoc(doc.id)}
                      aria-label={`Toggle ${doc.name}`}
                      className="rounded border-slate-300 text-cyan-600 shrink-0"
                    />
                    {doc.format === 'url' ? (
                      <Globe className="w-3.5 h-3.5 text-cyan-700 dark:text-[#67E8F9] shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-cyan-700 dark:text-[#67E8F9] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#0F172A] dark:text-[#ECF6F9] truncate">
                        {doc.name}
                      </p>
                      <p className="text-[10px] font-mono text-[#475569] dark:text-[#9CBCC7]">
                        {doc.format.toUpperCase()} · {doc.text.length.toLocaleString()} chars
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${doc.name}`}
                      onClick={() => onRemoveDoc(doc.id)}
                      className="p-1 rounded-lg text-[#64748B] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8FB0BC] dark:hover:text-rose-300 dark:hover:bg-rose-500/15 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          <button
            type="button"
            onClick={onNewChat}
            className="w-full py-2.5 rounded-xl bg-[#07212B] text-white hover:bg-[#0A3140] dark:bg-[#22D3EE] dark:text-[#06161D] dark:hover:bg-[#67E8F9] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            New Chat
          </button>

          {threads.length === 0 ? (
            <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 dark:border-white/10 px-4">
              <History className="w-5 h-5 mx-auto text-slate-400 dark:text-[#6C8E9B] mb-2" />
              <p className="text-xs font-medium text-[#334155] dark:text-[#CBE0E7]">
                No saved conversations yet
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#8FB0BC] mt-1">
                Chats in {activeWorkspace} save automatically in this browser.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {threads.map((thread) => {
                const isActive = thread.id === activeThreadId;
                const userTurns = thread.messages.filter((m) => m.role === 'user').length;
                return (
                  <div
                    key={thread.id}
                    className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                      isActive
                        ? 'border-cyan-400/60 bg-cyan-50 dark:border-[#22D3EE]/45 dark:bg-[#22D3EE]/15'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-white/10 dark:bg-[#0F2D3A] dark:hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#ECF6F9] truncate">
                        {thread.title}
                      </p>
                      <p className="text-[10px] font-mono text-[#475569] dark:text-[#9CBCC7] mt-0.5">
                        {userTurns} {userTurns === 1 ? 'query' : 'queries'} ·{' '}
                        {formatRelativeTime(thread.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${thread.title}`}
                      onClick={() => onDeleteThread(thread.id)}
                      className="p-1 rounded-lg text-[#64748B] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8FB0BC] dark:hover:text-rose-300 dark:hover:bg-rose-500/15 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Slim Summary Footer */}
      <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#081E27] flex items-center justify-between text-[11px] font-mono text-[#475569] dark:text-[#9CBCC7]">
        <span>
          {enabledCount} doc{enabledCount === 1 ? '' : 's'} · {totalChunks} chunks
        </span>
        <span>{totalChars.toLocaleString()} chars</span>
      </div>
    </aside>
  );
}
