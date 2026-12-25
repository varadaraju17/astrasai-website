'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { parseTextToDocument } from '@/lib/agent/skills/docStudio';
import type { DocDocument } from '@/lib/agent/types';
import { useAuth } from '@/components/features/auth/AuthContext';

const EXPORT_FORMATS: Array<{ id: 'csv' | 'md' | 'pdf' | 'xlsx' | 'docx' | 'pptx'; label: string }> = [
  { id: 'csv', label: 'CSV' },
  { id: 'md', label: 'Markdown' },
  { id: 'pdf', label: 'PDF' },
  { id: 'xlsx', label: 'Excel (.xlsx)' },
  { id: 'docx', label: 'Word (.docx)' },
  { id: 'pptx', label: 'PowerPoint (.pptx)' },
];

export default function DocStudioView() {
  const { profile } = useAuth();
  const [title, setTitle] = useState('Astras AI Report');
  const [text, setText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [consent, setConsent] = useState(false);
  const [doc, setDoc] = useState<DocDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  const handleImage = (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Only PNG, JPG, or WebP images are supported.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Image must be 3 MB or smaller (Vercel request limit).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleLocalParse = () => {
    setError('');
    if (!text.trim()) {
      setError('Paste CSV, TSV, or structured text to parse locally.');
      return;
    }
    setDoc(parseTextToDocument(text, title));
  };

  const handleAiExtract = async () => {
    setError('');
    if (!profile) {
      setError('Please sign in free to use AI extraction (local CSV/Markdown works without login).');
      return;
    }
    if (!consent) {
      setError('Please check the consent box before sending content to Gemini free tier.');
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
        setError(data?.error || 'Could not structure document.');
        return;
      }
      setDoc(data.document);
    } catch {
      setError('Network error during extraction. Local CSV/Markdown mode still works.');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: 'csv' | 'md' | 'pdf' | 'xlsx' | 'docx' | 'pptx') => {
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
      a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'document'}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300 mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />Local CSV/MD (0 Tokens) + Opt-In AI Extraction
          </span>
          <h2 className="text-2xl font-bold text-[#F5F7FB]">AI Document Studio</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Turn pasted text, CSV/TSV, or a small image (max 3 MB) into clean **PDF, Excel, Word,
            PowerPoint, CSV, or Markdown**. No files are stored in our database.
          </p>
        </div>

        <input
          type="text"
          maxLength={120}
          placeholder="Document title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB]"
        />

        <textarea
          rows={6}
          placeholder="Paste text, Markdown headings/bullets, or CSV/TSV rows..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl bg-[#05070E] border border-white/[0.12] text-xs font-mono text-[#F5F7FB]"
        />

        <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-white/[0.15] bg-[#05070E] text-xs text-[#CBD5E1] cursor-pointer hover:border-cyan-400/50">
          <ImagePlus className="w-4 h-4 text-cyan-300" />
          <span>{imageDataUrl ? 'Image attached (click to replace)' : 'Optional: attach PNG/JPG/WebP (max 3 MB)'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => handleImage(e.target.files?.[0])}
          />
        </label>

        <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 rounded border-white/20 bg-[#05070E] text-blue-500"
          />
          <span>
            Optional AI extraction consent: I agree to send this text/image to Gemini free tier
            (Google may use free-tier prompts for product improvement). Do not attach confidential IDs
            or passwords.
          </span>
        </label>

        {error && (
          <div role="alert" className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleLocalParse}
            className="aurora-btn px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <FileText className="w-4 h-4" />
            Parse Locally (0 Tokens)
          </button>
          <button
            type="button"
            onClick={() => void handleAiExtract()}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Structure with AI (Opt-In)
          </button>
        </div>
      </div>

      {doc && (
        <div className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="text-xl font-bold text-[#F5F7FB]">{doc.title}</h3>
            {doc.subtitle && <p className="text-xs text-[#94A3B8] mt-1">{doc.subtitle}</p>}
          </div>

          <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
            {doc.sections.map((sec, idx) => (
              <div key={`${sec.heading}-${idx}`} className="p-4 rounded-xl bg-[#05070E] border border-white/[0.08] space-y-2">
                <h4 className="text-sm font-semibold text-cyan-300">{sec.heading}</h4>
                {sec.paragraphs.map((p, i) => (
                  <p key={i} className="text-xs text-[#CBD5E1] leading-relaxed">{p}</p>
                ))}
                {sec.bullets.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-[#CBD5E1] space-y-1">
                    {sec.bullets.map((b, i) => <li key={i}>{b}</li>)}
                  </ul>
                )}
                {sec.table && (
                  <div className="overflow-x-auto pt-1">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.1] text-[#94A3B8]">
                          {sec.table.headers.map((h, i) => <th key={i} className="py-1.5 pr-3">{h}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] text-[#E2E8F0]">
                        {sec.table.rows.slice(0, 20).map((r, ri) => (
                          <tr key={ri}>
                            {r.map((c, ci) => <td key={ci} className="py-1.5 pr-3">{c}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
            {EXPORT_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => void handleExport(f.id)}
                className="px-3.5 py-2 rounded-xl border border-white/[0.12] bg-[#05070E] text-xs font-semibold text-[#E2E8F0] hover:border-cyan-400/50 inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                {exporting === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-cyan-300" />}
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
