'use client';

import React from 'react';

import { Lock, Eye, Shield, Server, Globe, Mail } from 'lucide-react';

export default function PrivacyPolicyClient() {
  return (
    <div className="min-h-screen text-[#334155] relative overflow-hidden font-sans selection:bg-cyan-500/30 selection:text-cyan-700">
      {/* Background Glows */}
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-[#3B82F6]/5 rounded-full blur-[120px] translate-x-1/2 -translate-y-1/2 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[800px] h-[800px] bg-[#3B82F6]/10 rounded-full blur-[120px] -translate-x-1/2 translate-y-1/2 pointer-events-none" />

      <div className="container max-w-4xl mx-auto px-4 py-24 relative z-10">
        <header className="mb-16 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-sm font-medium backdrop-blur-md mb-8 shadow-[0_0_20px_rgba(0,240,255,0.2)]">
            <Lock className="w-4 h-4 text-[#2563EB]" />
            <span className="uppercase tracking-wider">Data Protection</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-[#0F172A] mb-6 tracking-tight drop-shadow-2xl">
            Privacy <span className="aurora-text">Policy</span>
          </h1>
          <p className="text-[#475569] text-lg">
            Last Updated: December 24, 2026 | Website: astrasai.in
          </p>
          <div className="mt-8 p-4 bg-[#F3F5FA] border border-slate-900/[0.1] rounded-2xl backdrop-blur-sm max-w-2xl mx-auto text-sm text-[#475569]">
            Astras AI (“We”, “Us”, “Our”) is committed to protecting your privacy in compliance with
            the Information Technology (Reasonable Security Practices and Procedures) Rules, 2011
            and IT Act 2000 (Amended).
          </div>
        </header>

        <div className="prose-obsidian max-w-none space-y-12">
          {/* Section 1 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-purple-500/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/20 text-[#4F46E5] text-sm font-mono">
                01
              </span>
              Information We Collect
            </h2>

            <div className="space-y-8">
              <div>
                <h3 className="text-lg font-bold text-purple-700 mb-3 flex items-center gap-2">
                  <Eye className="w-4 h-4" /> 1.1 Personal Information
                </h3>
                <p className="text-sm text-[#475569] mb-3">We may collect:</p>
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
                      className="px-3 py-1 rounded-full bg-[#F3F5FA] border border-slate-900/[0.1] text-xs text-[#334155]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold text-purple-700 mb-3 flex items-center gap-2">
                  <Lock className="w-4 h-4" /> 1.2 Sensitive Personal Data (SPDI)
                </h3>
                <p className="text-sm text-[#475569] mb-3">Only if required (and with consent):</p>
                <div className="flex flex-wrap gap-2">
                  {['Financial information (UPI, bank details)', 'Passwords (encrypted)'].map(
                    (item, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full bg-[#3B82F6]/10 border border-purple-500/20 text-xs text-purple-700"
                      >
                        {item}
                      </span>
                    )
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold text-purple-700 mb-3 flex items-center gap-2">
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
                      className="px-3 py-1 rounded-full bg-[#F3F5FA] border border-slate-900/[0.1] text-xs text-[#334155]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-purple-500/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/20 text-[#4F46E5] text-sm font-mono">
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
                  className="flex items-center gap-3 p-3 bg-[#F3F5FA] rounded-xl border border-slate-900/[0.08]"
                >
                  <div className="w-1.5 h-1.5 bg-purple-500 rounded-full" />
                  <span className="text-sm text-[#334155]">{item}</span>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-[#475569] italic border-t border-slate-900/[0.08] pt-4">
              We do not sell or rent your personal data to third parties.
            </p>
          </section>

          {/* Section 3 & 4 */}
          <div className="grid md:grid-cols-2 gap-8">
            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 hover:border-purple-500/30 transition-colors duration-300">
              <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/20 text-[#4F46E5] text-sm font-mono">
                  03
                </span>
                Cookies & Tracking Tools
              </h2>
              <p className="text-sm text-[#475569] mb-3">We use cookies for:</p>
              <div className="flex flex-wrap gap-2 mb-4">
                {[
                  'Website functionality',
                  'Analytics',
                  'Preference storage',
                  'HttpOnly session cookie (__astras_session)',
                ].map((item, idx) => (
                  <span key={idx} className="px-2 py-1 rounded bg-[#F3F5FA] text-xs text-[#475569]">
                    {item}
                  </span>
                ))}
              </div>
              <p className="text-xs text-[#475569]">
                Signed-in sessions use a secure HttpOnly SameSite=Lax cookie (
                <code className="font-mono text-[#334155]">__astras_session</code>) verified via
                Firebase Auth so browser scripts cannot read your session token. You may disable
                cookies via your browser, but sign-in and dashboard features will not work properly.
              </p>
            </section>

            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 hover:border-purple-500/30 transition-colors duration-300">
              <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/20 text-[#4F46E5] text-sm font-mono">
                  04
                </span>
                Data Sharing & Disclosure
              </h2>
              <p className="text-sm text-[#475569] mb-3">We may share data with:</p>
              <ul className="space-y-2 mb-4">
                <li className="text-sm text-[#334155] flex gap-2">
                  <span className="text-[#2563EB]">•</span> Trusted infrastructure providers:
                  Firebase Auth &amp; Cloud Firestore (Mumbai, asia-south1), Vercel hosting, Google
                  Cloud Run, Upstash Redis (rate limiting), Sentry (error diagnostics, PII
                  disabled), and AI providers (Groq, Google Gemini, OpenRouter) to generate
                  requested outputs
                </li>
                <li className="text-sm text-[#334155] flex gap-2">
                  <span className="text-[#2563EB]">•</span> Legal authorities, when required by law
                </li>
              </ul>
              <p className="text-xs text-[#475569]">
                Do not enter confidential, financial, or sensitive personal data into AI chat or
                demo preview prompts. All providers are selected for reasonable security practices.
              </p>
            </section>
          </div>

          {/* Section 5 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-purple-500/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-500/20 text-[#4F46E5] text-sm font-mono">
                05
              </span>
              Data Storage & Security
            </h2>
            <div className="flex flex-col md:flex-row items-center gap-8">
              <Shield className="w-16 h-16 text-[#2563EB]/50" />
              <div className="flex-1">
                <p className="text-[#334155] mb-4">We use reasonable security measures including:</p>
                <div className="grid grid-cols-2 gap-4">
                  {['SSL encryption', 'Secure servers', 'Access controls', 'Regular audits'].map(
                    (item, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-sm text-purple-700">
                        <span className="w-1.5 h-1.5 bg-green-400 rounded-full" /> {item}
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
            <p className="mt-6 text-sm text-[#475569] text-center italic">
              While we follow industry practices, no online system is 100% secure.
            </p>
          </section>

          {/* Section 6 & 7 & 8 */}
          <div className="grid md:grid-cols-3 gap-6">
            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-6 hover:border-purple-500/30 transition-colors duration-300">
              <h2 className="text-lg font-bold text-[#0F172A] mb-4 flex items-center gap-2">
                <span className="text-[#4F46E5]">06.</span> Data Retention &amp; Saved Previews
              </h2>
              <p className="text-xs text-[#475569] mb-2">
                Account profiles, saved AI website previews, and minimal non-PII usage metadata
                (tool, provider, timestamp, status) are retained while your account is active.
              </p>
              <p className="text-xs text-purple-700">
                You can delete individual previews or permanently delete your entire account anytime
                from <span className="font-mono text-[#0F172A]">/dashboard</span> (Profile &amp;
                Settings → type <span className="font-mono text-[#0F172A]">DELETE</span>).
              </p>
            </section>

            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-6 hover:border-purple-500/30 transition-colors duration-300">
              <h2 className="text-lg font-bold text-[#0F172A] mb-4 flex items-center gap-2">
                <span className="text-[#4F46E5]">07.</span> Your Rights
              </h2>
              <ul className="text-xs text-[#475569] space-y-1 mb-3">
                <li>• View &amp; edit profile in /dashboard</li>
                <li>• Self-service account deletion (type DELETE)</li>
                <li>• Withdraw consent or request corrections</li>
              </ul>
              <a
                href="mailto:support@astrasai.in"
                className="text-xs text-[#4F46E5] hover:text-[#0F172A] transition-colors"
              >
                support@astrasai.in
              </a>
            </section>

            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-6 hover:border-purple-500/30 transition-colors duration-300">
              <h2 className="text-lg font-bold text-[#0F172A] mb-4 flex items-center gap-2">
                <span className="text-[#4F46E5]">08.</span> Children&apos;s Privacy
              </h2>
              <p className="text-xs text-[#475569]">
                Our services are NOT intended for children under 18. We do not knowingly collect
                their data.
              </p>
            </section>
          </div>

          {/* Section 9 & 10 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-purple-500/30 transition-colors duration-300">
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-2 flex items-center gap-3">
                  <span className="text-[#4F46E5]">09.</span> Third-Party Links
                </h2>
                <p className="text-sm text-[#475569]">
                  Our site may contain links to third-party websites. We are not responsible for
                  their privacy practices or content.
                </p>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-2 flex items-center gap-3">
                  <span className="text-[#4F46E5]">10.</span> Changes to This Policy
                </h2>
                <p className="text-sm text-[#475569]">
                  We may update this Policy occasionally. The latest version will always be
                  available on <span className="text-[#0F172A]">astrasai.in</span>.
                </p>
              </div>
            </div>
          </section>

          {/* Contact Section */}
          <section className="bg-white border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 text-center">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6">Contact Us</h2>
            <p className="text-[#475569] mb-8">If you have questions about this Privacy Policy:</p>
            <div className="flex flex-col md:flex-row justify-center gap-6">
              <a
                href="mailto:privacy@astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-[#F3F5FA] hover:bg-slate-900/[0.05] transition-colors border border-slate-900/[0.08] hover:border-purple-500/30 group"
              >
                <Mail className="w-5 h-5 text-[#4F46E5]" />
                <span className="text-[#0F172A] group-hover:text-[#4F46E5] transition-colors">
                  privacy@astrasai.in
                </span>
              </a>
              <div className="flex items-center gap-3 px-6 py-4 rounded-xl bg-[#F3F5FA] border border-slate-900/[0.08]">
                <Globe className="w-5 h-5 text-[#475569]" />
                <span className="text-[#475569]">Bengaluru, Karnataka, India</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
