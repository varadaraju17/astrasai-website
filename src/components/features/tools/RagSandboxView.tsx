'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileText,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  chunkKnowledgeText,
  retrieveTopChunks,
  type RankedRagChunk,
} from '@/lib/agent/skills/ragEngine';
import { StudioMark, WindowChrome } from '@/components/ui/EnterpriseUI';

const SAMPLE_DOCS = `Pricing & Delivery
Standard AI websites launch in 2 to 4 weeks. Starter builds begin at ₹15,000, Growth builds at ₹35,000, and custom enterprise web platforms are scoped individually. Payment terms are 50% advance and 50% upon final delivery.

Support & Maintenance
Every launch includes 30 days of post-launch bug-fix support. Optional monthly care plans cover security updates, uptime checks, analytics reporting, and content updates.

AI Agents & WhatsApp Automation
Custom AI agents integrate with website chat widgets and WhatsApp Business API. Agents can answer FAQs from approved company documents, capture qualified leads, and hand off complex conversations to human staff.`;

interface RagMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'grounded-ai' | 'extractive';
  sources?: RankedRagChunk[];
}

export default function RagSandboxView() {
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docsText, setDocsText] = useState('');
  const [question, setQuestion] = useState('');
  const [useAi, setUseAi] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<RagMessage[]>([]);

  const chunks = useMemo(() => chunkKnowledgeText(docsText), [docsText]);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > 200 * 1024) {
      setError('Please upload a text, Markdown, or CSV document up to 200 KB.');
      return;
    }
    const text = await file.text();
    setDocsText(text);
    setMessages([]);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || loading) return;
    setError('');

    if (chunks.length === 0) {
      setError('Add FAQs or product documentation on the left first.');
      return;
    }

    const topChunks = retrieveTopChunks(chunks, q, 4);
    const userMsg: RagMessage = { id: `u-${Date.now()}`, role: 'user', content: q };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');

    if (topChunks.length === 0) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content:
            'No matching passages were found in your uploaded knowledge base. Try adding more detail or rephrasing your question.',
          mode: 'extractive',
          sources: [],
        },
      ]);
      return;
    }

    if (!useAi) {
      const top = topChunks[0];
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: `Most relevant passage [${top.label}]:\n\n${top.text}`,
          mode: 'extractive',
          sources: topChunks,
        },
      ]);
      return;
    }

    if (!profile) {
      setError('Sign in to generate AI-synthesized answers. Instant passage retrieval works without sign-in.');
      return;
    }
    if (!consent) {
      setError('Please confirm AI processing consent before sending retrieved passages.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/tools/rag-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          chunks: topChunks.map(({ id, label, text }) => ({ id, label, text })),
          consent: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        answer?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.answer) {
        setError(data?.error || 'Could not generate an AI answer. Showing top source passage instead.');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: `[${topChunks[0].label}]\n\n${topChunks[0].text}`,
            mode: 'extractive',
            sources: topChunks,
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer || '',
          mode: 'grounded-ai',
          sources: topChunks,
        },
      ]);
    } catch {
      setError('Connection error while querying the RAG assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Knowledge Base */}
      <section className="lg:col-span-5 ent-panel rounded-[26px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300 mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Browser-Indexed
            </span>
            <h2 className="text-xl font-bold text-[#F8FAFC]">Knowledge Base</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Indexed locally in memory. Nothing is saved to our database.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDocsText(SAMPLE_DOCS);
              setMessages([]);
            }}
            className="text-[11px] font-semibold px-3 py-1.5 rounded-lg ent-btn-secondary shrink-0"
          >
            Load Sample
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.csv,text/plain,text/markdown"
          className="sr-only"
          onChange={(e) => void handleUpload(e.target.files?.[0])}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full px-4 py-2.5 rounded-xl border border-dashed border-white/[0.16] bg-[#050812] hover:border-cyan-400/50 text-xs font-medium text-[#CBD5E1] inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-cyan-300" />
          Import .txt, .md, or .csv (up to 200 KB)
        </button>

        <textarea
          rows={9}
          placeholder="Paste company FAQs, product manuals, policies, or onboarding notes..."
          value={docsText}
          onChange={(e) => setDocsText(e.target.value)}
          className="ent-input w-full px-3.5 py-3 rounded-xl text-xs font-mono text-[#F8FAFC] placeholder-[#94A3B8]/60 leading-relaxed"
        />

        <div className="flex items-center justify-between text-xs pt-1 border-t border-white/[0.07]">
          <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
            <BookOpen className="w-3.5 h-3.5 text-indigo-300" />
            {chunks.length} indexed chunk{chunks.length === 1 ? '' : 's'}
          </span>
          <span className="text-[11px] font-mono text-[#94A3B8]">
            {docsText.length.toLocaleString()} chars
          </span>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={useAi}
            onChange={(e) => setUseAi(e.target.checked)}
            className="rounded border-white/20 bg-[#05070E] text-blue-500"
          />
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
            Synthesize grounded answers with AI
          </span>
        </label>

        {useAi && (
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-white/[0.08] bg-[#050812] text-[11px] text-[#CBD5E1] cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-white/20 bg-[#0B101C] text-blue-500"
            />
            <span>
              I agree to send only the top retrieved excerpts and my question to Groq or Google
              Gemini. Avoid confidential secrets.
            </span>
          </label>
        )}
      </section>

      {/* Right: Grounded Chat Sandbox */}
      <div className="lg:col-span-7">
        <WindowChrome
          title="Grounded RAG Sandbox"
          subtitle={useAi ? 'AI Synthesis + Citations' : 'Instant Passage Retrieval'}
          badge={chunks.length > 0 ? `${chunks.length} Sources` : 'Empty'}
        >
          <div className="flex flex-col min-h-[500px] bg-[#070B15]/80">
            <div className="flex-1 p-5 space-y-4 max-h-[420px] overflow-y-auto">
              {messages.length === 0 ? (
                <div className="h-full py-12 flex flex-col items-center justify-center text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl border border-white/[0.1] bg-[#050812] flex items-center justify-center">
                    <StudioMark kind="rag" className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">Test your knowledge agent</h3>
                  <p className="text-xs text-[#94A3B8] max-w-sm leading-relaxed">
                    Load the sample docs or paste your own FAQs on the left, then ask questions like
                    &ldquo;What are the payment terms?&rdquo;
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                          : 'ent-well text-[#E2E8F0]'
                      }`}
                    >
                      {m.content}
                    </div>
                    {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                      <details className="max-w-[90%] text-[11px] text-[#94A3B8]">
                        <summary className="cursor-pointer hover:text-cyan-200 inline-flex items-center gap-1.5">
                          <FileText className="w-3 h-3 text-cyan-300" />
                          View {m.sources.length} retrieved source chunk
                          {m.sources.length === 1 ? '' : 's'}
                        </summary>
                        <div className="mt-2 space-y-2">
                          {m.sources.map((src) => (
                            <div
                              key={src.id}
                              className="p-2.5 rounded-xl border border-white/[0.08] bg-[#050812] space-y-1"
                            >
                              <div className="flex items-center justify-between font-mono text-[10px]">
                                <span className="text-cyan-300 font-semibold">{src.label}</span>
                                <span className="text-emerald-300">{src.score}% match</span>
                              </div>
                              <p className="text-[11px] text-[#CBD5E1] leading-snug">{src.text}</p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => void handleAsk(e)}
              className="p-4 border-t border-white/[0.08] space-y-2.5 bg-[#050812]/70"
            >
              {error && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              <div className="flex gap-2.5">
                <input
                  type="text"
                  placeholder="Ask a question grounded in your documents..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="ent-input flex-1 px-4 py-3 rounded-xl text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60"
                />
                <button
                  type="submit"
                  disabled={loading || !question.trim()}
                  className="aurora-btn px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Ask
                </button>
              </div>
            </form>
          </div>
        </WindowChrome>
      </div>
    </div>
  );
}
