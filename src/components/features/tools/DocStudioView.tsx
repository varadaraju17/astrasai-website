'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { documentToMarkdown, parseTextToDocument } from '@/lib/agent/skills/docStudio';
import type { DocDocument } from '@/lib/agent/types';
import { useAuth } from '@/components/features/auth/AuthContext';

type ExportFormat = 'pdf' | 'xlsx' | 'docx' | 'pptx' | 'csv' | 'md';

const EXPORT_FORMATS: Array<{
  id: ExportFormat;
  label: string;
  ext: string;
  icon: typeof FileText;
  accent: string;
}> = [
  { id: 'pdf', label: 'PDF', ext: '.pdf', icon: FileText, accent: 'text-rose-700' },
  { id: 'xlsx', label: 'Excel', ext: '.xlsx', icon: FileSpreadsheet, accent: 'text-emerald-700' },
  { id: 'docx', label: 'Word', ext: '.docx', icon: FileText, accent: 'text-blue-700' },
  { id: 'pptx', label: 'PowerPoint', ext: '.pptx', icon: Presentation, accent: 'text-amber-700' },
  { id: 'csv', label: 'CSV', ext: '.csv', icon: FileSpreadsheet, accent: 'text-cyan-700' },
  { id: 'md', label: 'Markdown', ext: '.md', icon: FileText, accent: 'text-sky-700' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface AttachedImageMeta {
  name: string;
  size: number;
  width?: number;
  height?: number;
}

export default function DocStudioView() {
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('Astras AI Report');
  const [text, setText] = useState('');
  const [activeTab, setActiveTab] = useState<'text' | 'image'>('image');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageMeta, setImageMeta] = useState<AttachedImageMeta | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [consent, setConsent] = useState(false);
  const [doc, setDoc] = useState<DocDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);
  const [error, setError] = useState('');

  const hasImage = Boolean(imageDataUrl);
  const hasText = Boolean(text.trim());

  const stats = useMemo(() => {
    if (!doc) return null;
    const tables = doc.sections.filter((s) => s.table && s.table.rows.length > 0).length;
    const bullets = doc.sections.reduce((acc, s) => acc + s.bullets.length, 0);
    return { sections: doc.sections.length, tables, bullets };
  }, [doc]);

  const attachImage = (file: File) => {
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 2_200_000) {
      setError('Please choose an image up to 2.2 MB so it stays within the upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setImageDataUrl(dataUrl);
      setImageMeta({ name: file.name, size: file.size });
      setActiveTab('image');

      const probe = new Image();
      probe.onload = () => {
        setImageMeta((prev) =>
          prev && prev.name === file.name
            ? { ...prev, width: probe.naturalWidth, height: probe.naturalHeight }
            : prev
        );
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const attachDataFile = async (file: File) => {
    setError('');
    if (file.size > 2 * 1024 * 1024) {
      setError('Please choose a text or spreadsheet file up to 2 MB.');
      return;
    }
    const content = await file.text();
    setText(content);
    setActiveTab('text');
    if (file.name && title === 'Astras AI Report') {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
    }
  };

  const handleIncomingFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type.startsWith('image/')) {
      attachImage(file);
      return;
    }
    if (/\.(csv|tsv|txt|md)$/i.test(file.name) || file.type.startsWith('text/')) {
      void attachDataFile(file);
      return;
    }
    setError('Supported files: PNG, JPG, WebP, CSV, TSV, TXT, or Markdown.');
  };

  const clearImage = () => {
    setImageDataUrl('');
    setImageMeta(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLocalParse = () => {
    setError('');
    if (!text.trim()) {
      setError('Paste text, Markdown, or CSV data — or use Extract with AI for images.');
      return;
    }
    setDoc(parseTextToDocument(text, title));
  };

  const handleAiExtract = async () => {
    setError('');
    if (!hasText && !hasImage) {
      setError('Add text or attach an image to extract structured content.');
      return;
    }
    if (!profile) {
      setError('Sign in to your Astras AI account to run AI document extraction.');
      return;
    }
    if (!consent) {
      setError('Please confirm AI processing consent before continuing.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/tools/doc-structure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || 'Astras AI Report',
          text: text.trim(),
          imageDataUrl,
          consentFreeTierAi: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        document?: DocDocument;
        error?: string;
      } | null;
      if (!res.ok || !data?.document) {
        setError(data?.error || 'Could not structure that document. Please try again.');
        return;
      }
      setDoc(data.document);
    } catch {
      setError('Connection error during extraction. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!doc) return;
    setError('');
    try {
      await navigator.clipboard.writeText(documentToMarkdown(doc));
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      setError('Could not copy Markdown to clipboard. Please copy it manually.');
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (!doc) return;
    setError('');
    setExporting(format);
    try {
      const res = await fetch('/api/tools/doc-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, document: doc }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error || `Could not export ${format.toUpperCase()}.`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${
        doc.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 40) || 'document'
      }.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(`Network error while exporting ${format.toUpperCase()}. Please try again.`);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Panel: Composer & Source Upload */}
      <section className="lg:col-span-5 rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            Private Workspace
          </span>
          <h2 className="text-xl font-bold text-[#0F172A]">Source Input</h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            Upload an image or paste structured data, then export clean PDF, Excel, Word, and
            PowerPoint files.
          </p>
        </div>

        {/* Document Title */}
        <div className="space-y-1.5">
          <label
            htmlFor="doc-title"
            className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#475569]"
          >
            Document Title
          </label>
          <input
            id="doc-title"
            type="text"
            maxLength={120}
            placeholder="Quarterly Summary"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="ent-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#0F172A] placeholder-slate-500/60"
          />
        </div>

        {/* Input Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-50 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('image')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'image'
                ? 'bg-slate-100 text-[#0F172A] border border-slate-200'
                : 'text-[#475569] hover:text-[#1E293B]'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5 text-cyan-700" />
            <span>Image</span>
            {hasImage && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('text')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'text'
                ? 'bg-slate-100 text-[#0F172A] border border-slate-200'
                : 'text-[#475569] hover:text-[#1E293B]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-sky-700" />
            <span>Text / CSV</span>
            {hasText && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,.csv,.tsv,.txt,.md"
          className="sr-only"
          onChange={(e) => handleIncomingFile(e.target.files?.[0])}
        />

        {/* Image Upload + Live Thumbnail Preview */}
        {activeTab === 'image' ? (
          <div className="space-y-3">
            {imageDataUrl ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                <div className="relative bg-white flex items-center justify-center p-4 min-h-[210px] max-h-[290px]">
                  <img
                    src={imageDataUrl}
                    alt={imageMeta?.name || 'Attached document preview'}
                    className="max-h-[250px] w-auto object-contain rounded-lg border border-slate-200"
                  />
                </div>
                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">
                      {imageMeta?.name || 'Attached image'}
                    </p>
                    <p className="text-[11px] text-[#475569] font-mono">
                      {imageMeta ? formatBytes(imageMeta.size) : ''}
                      {imageMeta?.width && imageMeta?.height
                        ? ` · ${imageMeta.width}×${imageMeta.height}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-[#334155] hover:text-[#0F172A] hover:border-cyan-200 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Replace
                    </button>
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={clearImage}
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleIncomingFile(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-2xl border border-dashed p-8 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-cyan-400 bg-cyan-50'
                    : 'border-slate-200 bg-slate-50 hover:border-cyan-400/50 hover:bg-white'
                }`}
              >
                <div className="w-11 h-11 rounded-2xl border border-cyan-200 bg-cyan-50 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5 text-cyan-700" />
                </div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Drop an image or click to browse
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  Invoices, receipts, whiteboards, or screenshots · PNG, JPG, WebP (up to 2.2 MB)
                </p>
              </div>
            )}

            <input
              type="text"
              maxLength={400}
              placeholder="Optional note or instruction (e.g., Extract line items into a table)"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <textarea
              rows={9}
              placeholder="Paste meeting notes, Markdown headings, or CSV/TSV rows..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6] leading-relaxed"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[11px] font-medium text-cyan-700 hover:text-cyan-800 inline-flex items-center gap-1.5"
            >
              <Upload className="w-3 h-3" />
              Import .csv, .tsv, .txt, or .md file
            </button>
          </div>
        )}

        {/* Privacy Consent */}
        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-[#334155] cursor-pointer leading-relaxed">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 bg-white text-blue-500"
          />
          <span>
            I agree to secure cloud AI processing to structure this document. Avoid uploading
            confidential IDs or passwords.
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Primary Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => void handleAiExtract()}
            disabled={loading || (!hasImage && !hasText)}
            className="flex-1 px-5 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{loading ? 'Extracting…' : 'Extract with AI'}</span>
          </button>
          <button
            type="button"
            onClick={handleLocalParse}
            disabled={!hasText}
            className="px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#1E293B] hover:border-cyan-400/50 hover:text-[#0F172A] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <FileText className="w-3.5 h-3.5 text-cyan-700" />
            <span>Quick Format</span>
          </button>
        </div>

        <p className="text-[11px] text-[#475569] text-center">
          Files are processed temporarily and never stored in our database.
        </p>
      </section>

      {/* Right Panel: Live Artifact Preview & Export Toolbar */}
      <section className="lg:col-span-7 rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-4 min-h-[480px] flex flex-col">
        {!doc ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-12 space-y-5">
            <div className="w-14 h-14 rounded-2xl border border-sky-200 bg-sky-50 flex items-center justify-center">
              <FileText className="w-7 h-7 text-sky-700" />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <h3 className="text-lg font-bold text-[#0F172A]">Structured Document Preview</h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Your organized headings, bullets, and tables will appear here ready for one-click
                export across six professional formats.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {EXPORT_FORMATS.map((f) => {
                const Icon = f.icon;
                return (
                  <span
                    key={f.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 text-[11px] font-medium text-[#334155]"
                  >
                    <Icon className={`w-3.5 h-3.5 ${f.accent}`} />
                    {f.label}
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Artifact Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                {imageDataUrl && (
                  <img
                    src={imageDataUrl}
                    alt="Source preview"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={doc.title}
                    onChange={(e) => setDoc({ ...doc, title: e.target.value })}
                    aria-label="Edit document title"
                    className="w-full bg-transparent text-xl font-bold text-[#0F172A] focus:outline-none focus:ring-1 focus:ring-blue-500/50 rounded-md px-1 -ml-1"
                  />
                  {doc.subtitle && <p className="text-xs text-[#475569] mt-0.5">{doc.subtitle}</p>}
                  {stats && (
                    <p className="text-[11px] text-[#475569] mt-1 font-mono">
                      {stats.sections} section{stats.sections === 1 ? '' : 's'}
                      {stats.bullets > 0 ? ` · ${stats.bullets} highlights` : ''}
                      {stats.tables > 0
                        ? ` · ${stats.tables} table${stats.tables === 1 ? '' : 's'}`
                        : ''}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedMd ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedMd ? 'Copied' : 'Copy MD'}
              </button>
            </div>

            {/* Structured Content */}
            <div className="space-y-4 flex-1 max-h-[460px] overflow-y-auto pr-1">
              {doc.sections.map((sec, idx) => (
                <article
                  key={`${sec.heading}-${idx}`}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <h4 className="text-sm font-semibold text-cyan-700">{sec.heading}</h4>
                  {sec.paragraphs.map((p, i) => (
                    <p key={i} className="text-sm text-[#334155] leading-relaxed">
                      {p}
                    </p>
                  ))}
                  {sec.bullets.length > 0 && (
                    <ul className="list-disc pl-5 text-sm text-[#334155] space-y-1">
                      {sec.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sec.table && (
                    <div className="overflow-x-auto pt-1">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[#475569]">
                            {sec.table.headers.map((h, i) => (
                              <th key={i} className="py-2 pr-3 font-semibold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-[#1E293B]">
                          {sec.table.rows.slice(0, 30).map((r, ri) => (
                            <tr key={ri}>
                              {r.map((c, ci) => (
                                <td key={ci} className="py-2 pr-3">
                                  {c}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </article>
              ))}
            </div>

            {/* Export Bar */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#475569]">
                Export Document
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {EXPORT_FORMATS.map((f) => {
                  const Icon = f.icon;
                  const isBusy = exporting === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={Boolean(exporting)}
                      onClick={() => void handleExport(f.id)}
                      className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#1E293B] hover:border-cyan-400/50 hover:bg-slate-100 inline-flex items-center justify-between gap-2 transition-colors disabled:opacity-45"
                    >
                      <span className="inline-flex items-center gap-2">
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-700" />
                        ) : (
                          <Icon className={`w-3.5 h-3.5 ${f.accent}`} />
                        )}
                        {f.label}
                      </span>
                      <Download className="w-3 h-3 text-[#475569]" />
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
