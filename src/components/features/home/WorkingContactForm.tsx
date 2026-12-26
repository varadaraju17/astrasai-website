'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, Loader2 } from 'lucide-react';
import { BRAND, CONTACT_SERVICES } from '@/data/siteData';

export function WorkingContactForm() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    companyName: '',
    service: CONTACT_SERVICES[0],
    message: '',
    website: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const submittingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSubmitting(true);
    setStatus('idle');
    setErrorMsg('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        signal: controller.signal,
      });
      if (res.ok) {
        setStatus('success');
        setForm({
          name: '',
          email: '',
          phone: '',
          companyName: '',
          service: CONTACT_SERVICES[0],
          message: '',
          website: '',
        });
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        const retryHeader = res.headers.get('Retry-After');
        const waitHint =
          res.status === 429 && retryHeader && Number.isFinite(Number(retryHeader))
            ? ` Please wait ${Number(retryHeader)}s and try again.`
            : '';
        setErrorMsg((data?.error || '') + waitHint);
        setStatus('error');
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setStatus('error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-4 py-3 text-base sm:text-sm rounded-xl bg-white/95 border border-slate-200/90 text-slate-900 placeholder:text-[#5B7883] focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200/60 transition-colors';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Leave this field empty</label>
        <input
          id="contact-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <input
          required
          aria-label="Full Name"
          placeholder="Full Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputClass}
        />
        <input
          required
          type="email"
          aria-label="Email Address"
          placeholder="Email Address"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className={inputClass}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <input
          aria-label="Phone Number"
          placeholder="Phone (+91)"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className={inputClass}
        />
        <input
          aria-label="Company Name"
          placeholder="Company (Optional)"
          value={form.companyName}
          onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          className={inputClass}
        />
      </div>
      <div className="relative">
        <select
          aria-label="Service Required"
          value={form.service}
          onChange={(e) => setForm({ ...form, service: e.target.value })}
          className={`${inputClass} appearance-none pr-10 cursor-pointer`}
        >
          {CONTACT_SERVICES.map((s) => (
            <option key={s} value={s} className="bg-white text-[#0F172A]">
              {s}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 text-[#475569] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
      </div>
      <textarea
        required
        rows={4}
        aria-label="Project Details"
        placeholder="Tell us about your project, goals, and ideal timeline..."
        value={form.message}
        onChange={(e) => setForm({ ...form, message: e.target.value })}
        className={`${inputClass} resize-none`}
      />

      <button
        type="submit"
        disabled={submitting}
        className="aurora-btn w-full py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" /> Sending...
          </>
        ) : (
          <>
            Send Message <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      {status === 'success' && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-medium"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          Inquiry sent! Our team will reach out shortly.
        </div>
      )}
      {status === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs">
          {errorMsg || 'Unable to send right now.'} Reach us directly at{' '}
          <a href={`mailto:${BRAND.email}`} className="underline font-semibold">
            {BRAND.email}
          </a>{' '}
          or WhatsApp.
        </div>
      )}
    </form>
  );
}
