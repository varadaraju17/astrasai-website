'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Send, UserRound } from 'lucide-react';
import RagAnswerContent from '@/components/features/tools/RagAnswerContent';

interface RagWidgetClientProps {
  widgetId: string;
  name: string;
  greeting: string;
  primaryColor: string;
}

interface WidgetMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function RagWidgetClient({
  widgetId,
  name,
  greeting,
  primaryColor,
}: RagWidgetClientProps) {
  const [messages, setMessages] = useState<WidgetMessage[]>([
    { id: 'welcome', role: 'assistant', content: greeting },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadSaved, setLeadSaved] = useState(false);
  const [leadError, setLeadError] = useState('');

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: q }]);
    setLoading(true);
    try {
      const res = await fetch('/api/tools/rag-widget-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widgetId, question: q }),
      });
      const data = (await res.json().catch(() => null)) as {
        answer?: string;
        lowConfidence?: boolean;
        error?: string;
      } | null;
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            data?.answer ||
            data?.error ||
            'Please leave your contact info below and our team will reply shortly.',
        },
      ]);
      if (data?.lowConfidence || !res.ok) setShowLeadForm(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'Connection issue — leave your contact details below and we will follow up.',
        },
      ]);
      setShowLeadForm(true);
    } finally {
      setLoading(false);
    }
  };

  const submitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError('');
    const summary = messages
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .slice(-3)
      .join(' | ');
    const res = await fetch('/api/tools/rag-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        widgetId,
        name: leadName,
        email: leadEmail,
        phone: leadPhone,
        summary: summary || 'Requested human follow-up',
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setLeadError(data?.error || 'Could not save details.');
      return;
    }
    setLeadSaved(true);
    setShowLeadForm(false);
  };

  return (
    <div className="h-[540px] max-w-md mx-auto flex flex-col bg-[#F8FAFC] text-[#0F172A] border border-slate-900/[0.1] rounded-2xl overflow-hidden">
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 text-[#0F172A]"
        style={{ background: `linear-gradient(135deg, ${primaryColor}, #1E293B)` }}
      >
        <div className="min-w-0">
          <p className="text-sm font-bold truncate">{name}</p>
          <p className="text-[11px] opacity-85">Instant AI Support</p>
        </div>
        <button
          type="button"
          onClick={() => setShowLeadForm((v) => !v)}
          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-black/25 hover:bg-black/40 inline-flex items-center gap-1"
        >
          <UserRound className="w-3 h-3" />
          Human Help
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex justify-end">
              <div
                className="max-w-[85%] px-3.5 py-2 rounded-2xl text-xs text-[#0F172A]"
                style={{ backgroundColor: primaryColor }}
              >
                {m.content}
              </div>
            </div>
          ) : (
            <div
              key={m.id}
              className="max-w-[92%] px-3.5 py-2.5 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA]"
            >
              <RagAnswerContent content={m.content} />
            </div>
          )
        )}

        {loading && (
          <p className="text-xs text-[#475569] inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Thinking…
          </p>
        )}

        {leadSaved && (
          <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Thanks! Our team received your request and will contact you soon.
          </div>
        )}

        {showLeadForm && !leadSaved && (
          <form
            onSubmit={(e) => void submitLead(e)}
            className="p-3 rounded-xl border border-slate-900/[0.1] bg-[#F3F5FA] space-y-2"
          >
            <p className="text-xs font-semibold text-[#0F172A]">Talk to our team</p>
            <input
              type="text"
              required
              placeholder="Your name"
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              className="ent-input w-full px-3 py-1.5 rounded-lg text-xs text-[#0F172A]"
            />
            <input
              type="email"
              placeholder="Email address"
              value={leadEmail}
              onChange={(e) => setLeadEmail(e.target.value)}
              className="ent-input w-full px-3 py-1.5 rounded-lg text-xs text-[#0F172A]"
            />
            <input
              type="tel"
              placeholder="WhatsApp / phone number"
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              className="ent-input w-full px-3 py-1.5 rounded-lg text-xs text-[#0F172A]"
            />
            {leadError && <p className="text-[11px] text-rose-700">{leadError}</p>}
            <button
              type="submit"
              className="w-full py-1.5 rounded-lg text-xs font-semibold text-[#0F172A]"
              style={{ backgroundColor: primaryColor }}
            >
              Send Request
            </button>
          </form>
        )}
      </div>

      <form
        onSubmit={(e) => void sendMessage(e)}
        className="p-3 border-t border-slate-900/[0.08] flex gap-2 bg-[#F8FAFC]"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          className="ent-input flex-1 px-3 py-2 rounded-xl text-xs text-[#0F172A]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="px-3.5 py-2 rounded-xl text-[#0F172A] disabled:opacity-45"
          style={{ backgroundColor: primaryColor }}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
