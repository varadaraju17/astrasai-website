'use client';

import React, { useState } from 'react';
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus('idle');
    setErrorMsg('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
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
        const data = await res.json().catch(() => null);
        setErrorMsg(data?.error || '');
        setStatus('error');
      }
    } catch {
      setStatus('error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-4 py-3 text-sm rounded-xl bg-[#05070E] border border-white/[0.10] text-[#F5F7FB] placeholder-[#94A3B8]/70 focus:outline-none focus:border-[#3B82F6] transition-colors';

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
            <option key={s} value={s} className="bg-[#0B101C] text-[#F5F7FB]">
              {s}
            </option>
          ))}
        </select>
        <ChevronDown className="w-4 h-4 text-[#94A3B8] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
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
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Inquiry sent! Our team will reach out shortly.
        </div>
      )}
      {status === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs">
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
