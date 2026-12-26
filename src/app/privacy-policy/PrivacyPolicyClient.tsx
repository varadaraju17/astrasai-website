'use client';

import React from 'react';

import { Lock, Eye, Shield, Server, Globe, Mail } from 'lucide-react';

export default function PrivacyPolicyClient() {
  return (
    <div className="min-h-screen text-slate-700 relative overflow-hidden font-sans selection:bg-sky-200 selection:text-sky-900">
      {/* Background Glows */}
      <div className="absolute top-0 right-0 w-[680px] h-[680px] bg-sky-400/10 rounded-full blur-[120px] translate-x-1/3 -translate-y-1/3 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[680px] h-[680px] bg-emerald-400/10 rounded-full blur-[120px] -translate-x-1/3 translate-y-1/3 pointer-events-none" />

      <div className="container max-w-4xl mx-auto px-4 py-24 relative z-10">
        <header className="mb-16 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.14em] mb-8">
            <Lock className="w-4 h-4 text-sky-600" />
            <span>Data Protection</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-[#07212B] mb-6 tracking-tight">
            Privacy <span className="font-editorial italic font-normal text-[#0C7C92]">Policy</span>
          </h1>
          <p className="text-slate-600 text-lg">
            Last Updated: December 24, 2026 | Website: astrasai.in
          </p>
          <div className="mt-8 p-4 porcelain-sky rounded-2xl max-w-2xl mx-auto text-sm text-slate-600">
            Astras AI (“We”, “Us”, “Our”) is committed to protecting your privacy in compliance with
            the Information Technology (Reasonable Security Practices and Procedures) Rules, 2011
            and IT Act 2000 (Amended).
          </div>
        </header>

        <div className="prose-obsidian max-w-none space-y-10">
          {/* Section 1 */}
          <section className="porcelain-sky rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                01
              </span>
              Information We Collect
            </h2>

            <div className="space-y-8">
              <div>
                <h3 className="text-lg font-bold text-sky-700 mb-3 flex items-center gap-2">
                  <Eye className="w-4 h-4" /> 1.1 Personal Information
                </h3>
                <p className="text-sm text-slate-600 mb-3">We may collect:</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Name',
                    'Email address',
                    'Phone / WhatsApp (optional)',
                    'Company / brand (optional)',
                    'Industry & role (optional)',
                    'IP address',
                    'Saved AI website previews',
                  ].map((item, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-full bg-white/90 border border-slate-200/80 text-xs text-slate-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold text-emerald-700 mb-3 flex items-center gap-2">
                  <Lock className="w-4 h-4" /> 1.2 Sensitive Personal Data (SPDI)
                </h3>
                <p className="text-sm text-slate-600 mb-3">Only if required (and with consent):</p>
                <div className="flex flex-wrap gap-2">
                  {['Financial information (UPI, bank details)', 'Passwords (encrypted)'].map(
                    (item, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-xs text-emerald-800"
                      >
                        {item}
                      </span>
                    )
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold text-amber-700 mb-3 flex items-center gap-2">
                  <Server className="w-4 h-4" /> 1.3 Non-Personal & Technical Data
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Browser type',
                    'Device type',
                    'Cookies & analytics data',
                    'Usage patterns',
                    'Location (approximate)',
                  ].map((item, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-full bg-white/90 border border-slate-200/80 text-xs text-slate-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200/80 text-xs font-mono font-bold">
                02
              </span>
              How We Use Your Information
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                'Provide and improve our AI services',
                'Communicate project updates & support',
                'Enhance user experience',
                'Process payments',
                'Ensure security and fraud prevention',
                'Comply with legal requirements in India',
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-3 bg-white/90 rounded-xl border border-slate-200/80"
                >
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                  <span className="text-sm text-slate-700">{item}</span>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-slate-600 italic border-t border-slate-200/70 pt-4">
              We do not sell or rent your personal data to third parties.
            </p>
          </section>

          {/* Section 3 & 4 */}
          <div className="grid md:grid-cols-2 gap-8">
            <section className="porcelain-amber rounded-3xl p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200/80 text-xs font-mono font-bold">
                  03
                </span>
                Cookies & Tracking Tools
              </h2>
              <p className="text-sm text-slate-600 mb-3">We use cookies for:</p>
              <div className="flex flex-wrap gap-2 mb-4">
                {[
                  'Website functionality',
                  'Analytics',
                  'Preference storage',
                  'HttpOnly session cookie (__astras_session)',
                ].map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded bg-white/90 border border-slate-200/70 text-xs text-slate-600"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-600">
                Signed-in sessions use a secure HttpOnly SameSite=Lax cookie (
                <code className="font-mono text-slate-900">__astras_session</code>) verified via
                Firebase Auth so browser scripts cannot read your session token. You may disable
                cookies via your browser, but sign-in and dashboard features will not work properly.
              </p>
            </section>

            <section className="porcelain-sky rounded-3xl p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                  04
                </span>
                Data Sharing & Disclosure
              </h2>
              <p className="text-sm text-slate-600 mb-3">We may share data with:</p>
              <ul className="space-y-2 mb-4">
                <li className="text-sm text-slate-700 flex gap-2">
                  <span className="text-sky-600">•</span> Trusted infrastructure providers: Firebase
                  Auth &amp; Cloud Firestore (Mumbai, asia-south1), Vercel hosting, Google Cloud
                  Run, Upstash Redis (rate limiting), Sentry (error diagnostics, PII disabled), and
                  AI providers (Groq, Google Gemini, OpenRouter) to generate requested outputs
                </li>
                <li className="text-sm text-slate-700 flex gap-2">
                  <span className="text-sky-600">•</span> Legal authorities, when required by law
                </li>
              </ul>
              <p className="text-xs text-slate-600">
                Do not enter confidential, financial, or sensitive personal data into AI chat or
                demo preview prompts. All providers are selected for reasonable security practices.
              </p>
            </section>
          </div>

          {/* Section 5 */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200/80 text-xs font-mono font-bold">
                05
              </span>
              Data Storage & Security
            </h2>
            <div className="flex flex-col md:flex-row items-center gap-8">
              <Shield className="w-16 h-16 text-emerald-600/70" />
              <div className="flex-1">
                <p className="text-slate-700 mb-4">
                  We use reasonable security measures including:
                </p>
                <div className="grid grid-cols-2 gap-4">
                  {['SSL encryption', 'Secure servers', 'Access controls', 'Regular audits'].map(
                    (item, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-sm text-emerald-800">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" /> {item}
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
            <p className="mt-6 text-sm text-slate-500 text-center italic">
              While we follow industry practices, no online system is 100% secure.
            </p>
          </section>

          {/* Section 6 & 7 & 8 */}
          <div className="grid md:grid-cols-3 gap-6">
            <section className="porcelain-sky rounded-3xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="text-sky-700 font-mono">06.</span> Data Retention &amp; Saved
                Previews
              </h2>
              <p className="text-xs text-slate-600 mb-2">
                Account profiles, saved AI website previews, and minimal non-PII usage metadata
                (tool, provider, timestamp, status) are retained while your account is active.
              </p>
              <p className="text-xs text-sky-800">
                You can delete individual previews or permanently delete your entire account anytime
                from <span className="font-mono text-slate-900">/dashboard</span> (Profile &amp;
                Settings → type <span className="font-mono text-slate-900">DELETE</span>).
              </p>
            </section>

            <section className="porcelain-mint rounded-3xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="text-emerald-700 font-mono">07.</span> Your Rights
              </h2>
              <ul className="text-xs text-slate-600 space-y-1 mb-3">
                <li>• View &amp; edit profile in /dashboard</li>
                <li>• Self-service account deletion (type DELETE)</li>
                <li>• Withdraw consent or request corrections</li>
              </ul>
              <a
                href="mailto:support@astrasai.in"
                className="text-xs font-semibold text-emerald-700 hover:underline transition-colors"
              >
                support@astrasai.in
              </a>
            </section>

            <section className="porcelain-amber rounded-3xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="text-amber-700 font-mono">08.</span> Children&apos;s Privacy
              </h2>
              <p className="text-xs text-slate-600">
                Our services are NOT intended for children under 18. We do not knowingly collect
                their data.
              </p>
            </section>
          </div>

          {/* Section 9 & 10 */}
          <section className="porcelain-sky rounded-3xl p-8 md:p-10">
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-3">
                  <span className="text-sky-700 font-mono">09.</span> Third-Party Links
                </h2>
                <p className="text-sm text-slate-600">
                  Our site may contain links to third-party websites. We are not responsible for
                  their privacy practices or content.
                </p>
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-3">
                  <span className="text-sky-700 font-mono">10.</span> Changes to This Policy
                </h2>
                <p className="text-sm text-slate-600">
                  We may update this Policy occasionally. The latest version will always be
                  available on <span className="text-slate-900 font-medium">astrasai.in</span>.
                </p>
              </div>
            </div>
          </section>

          {/* Contact Section */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10 text-center">
            <h2 className="text-2xl font-bold text-[#07212B] mb-6">Contact Us</h2>
            <p className="text-slate-600 mb-8">If you have questions about this Privacy Policy:</p>
            <div className="flex flex-col md:flex-row justify-center gap-6">
              <a
                href="mailto:privacy@astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-white/90 hover:bg-white transition-colors border border-slate-200/80 hover:border-sky-300 shadow-sm group"
              >
                <Mail className="w-5 h-5 text-sky-600" />
                <span className="text-slate-900 group-hover:text-sky-700 transition-colors">
                  privacy@astrasai.in
                </span>
              </a>
              <div className="flex items-center gap-3 px-6 py-4 rounded-xl bg-white/90 border border-slate-200/80 shadow-sm">
                <Globe className="w-5 h-5 text-slate-500" />
                <span className="text-slate-600">Bengaluru, Karnataka, India</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
