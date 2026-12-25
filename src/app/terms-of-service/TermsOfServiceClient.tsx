'use client';

import React from 'react';

import { Scale, Globe, Mail } from 'lucide-react';

export default function TermsOfServiceClient() {
  return (
    <div className="min-h-screen text-[#334155] relative overflow-hidden font-sans selection:bg-cyan-500/30 selection:text-cyan-700">
      {/* Background Glows */}
      <div className="absolute top-0 left-0 w-[800px] h-[800px] bg-[#3B82F6]/10 rounded-full blur-[120px] -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[800px] h-[800px] bg-[#3B82F6]/5 rounded-full blur-[120px] translate-x-1/2 translate-y-1/2 pointer-events-none" />

      <div className="container max-w-4xl mx-auto px-4 py-24 relative z-10">
        <header className="mb-16 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-sm font-medium backdrop-blur-md mb-8 shadow-[0_0_20px_rgba(0,240,255,0.2)]">
            <Scale className="w-4 h-4 text-[#2563EB]" />
            <span className="uppercase tracking-wider">Legal Agreements</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-[#0F172A] mb-6 tracking-tight drop-shadow-2xl">
            Terms of <span className="aurora-text">Service</span>
          </h1>
          <p className="text-[#475569] text-lg">
            Last Updated: December 24, 2026 | Website: astrasai.in
          </p>
        </header>

        <div className="prose-obsidian max-w-none space-y-12">
          {/* Section 1 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                01
              </span>
              Acceptance of Terms
            </h2>
            <p className="text-[#334155] leading-relaxed">
              By accessing or using <span className="text-[#2563EB] font-medium">astrasai.in</span>{' '}
              (&quot;Website&quot;) and our AI-powered products, services, or solutions
              (&quot;Services&quot;), you agree to be bound by these Terms of Service. If you do not
              agree, please do not use our Services.
            </p>
          </section>

          {/* Section 2 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                02
              </span>
              Eligibility
            </h2>
            <div className="space-y-4 text-[#334155]">
              <p>You must be:</p>
              <ul className="list-none space-y-3 pl-4">
                <li className="flex items-start gap-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 mt-2.5" />
                  At least 18 years old
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 mt-2.5" />
                  Legally capable of entering into a binding contract under Indian law.
                </li>
              </ul>
              <p className="mt-4 pt-4 border-t border-slate-900/[0.08] text-sm">
                If you use our Services on behalf of a business, you confirm that you have the
                authority to bind that business.
              </p>
            </div>
          </section>

          {/* Section 3 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                03
              </span>
              Services Provided
            </h2>
            <p className="mb-4">
              Astras AI offers AI-driven solutions including (but not limited to):
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              {[
                'AI-powered website development',
                'AI-powered applications',
                'Dynamic websites',
                'E-commerce websites',
                'Web applications & PWAs',
                'Headless CMS',
                'Custom software development',
                'Digital automation tools',
              ].map((service, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-3 bg-[#F3F5FA] rounded-xl border border-slate-900/[0.08]"
                >
                  <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full" />
                  <span className="text-sm">{service}</span>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-[#475569] italic">
              We may update or modify our Services at any time without prior notice.
            </p>
          </section>

          {/* Section 4 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                04
              </span>
              User Obligations
            </h2>
            <p className="mb-4 text-red-700">You agree NOT to:</p>
            <ul className="grid md:grid-cols-2 gap-4">
              {[
                'Misuse or reverse-engineer our platform',
                'Upload harmful or malicious code',
                'Violate any applicable Indian laws',
                'Use our services for illegal, harmful, defamatory, or fraudulent purposes',
              ].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-[#334155] bg-red-500/5 p-3 rounded-lg border border-red-500/10"
                >
                  <span className="text-red-700 font-bold">✕</span> {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 pt-4 border-t border-slate-900/[0.08] text-sm">
              Accounts are authenticated through Firebase Auth (Google Sign-In or Email/Password)
              using secure HttpOnly session cookies. You are responsible for maintaining
              confidentiality of your login credentials and activity under your account. Free and
              Pro tiers are subject to daily usage quotas and cooldown limits, which Astras AI may
              adjust or temporarily pause to prevent abuse or manage upstream AI capacity.
            </p>
            <p className="mt-3 text-sm text-[#475569]">
              <strong className="text-[#334155]">AI-Generated Outputs:</strong> Live website
              previews, saved preview exports, and Astra AI chat responses are generated
              automatically for concept exploration only. Review all generated code and content
              before production use; do not submit confidential or regulated data in prompts.
            </p>
          </section>

          {/* Section 5 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                05
              </span>
              Payments, Refunds & Billing
            </h2>
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-bold text-[#4F46E5] mb-2">Billing</h3>
                <ul className="list-disc pl-5 space-y-2 text-[#475569]">
                  <li>All prices will be clearly communicated before project initiation.</li>
                  <li>Payments must be made as per mutually agreed invoices or proposals.</li>
                </ul>
              </div>
              <div className="p-4 bg-cyan-900/10 rounded-xl border border-slate-900/[0.08]">
                <h3 className="text-lg font-bold text-[#4F46E5] mb-2">Refund Policy</h3>
                <ul className="space-y-2 text-[#475569]">
                  <li className="flex gap-2">
                    <span className="text-[#2563EB]">•</span> Once the project development begins,
                    payments are non-refundable.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[#2563EB]">•</span> Refunds may be issued only for
                    services not delivered, subject to internal review.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Section 6 - 8 (Grouped for grid) */}
          <div className="grid md:grid-cols-2 gap-8">
            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 hover:border-[#3B82F6]/30 transition-colors duration-300">
              <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                  06
                </span>
                Intellectual Property Rights
              </h2>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li>
                  All content, designs, AI models, code, and branding on the Website belong to
                  Astras AI.
                </li>
                <li>
                  You may not copy, redistribute, or resell our proprietary material without written
                  permission.
                </li>
                <li>
                  Any project delivered to clients becomes their property only after full payment.
                </li>
              </ul>
            </section>

            <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 hover:border-[#3B82F6]/30 transition-colors duration-300">
              <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                  07
                </span>
                Third-Party Integrations
              </h2>
              <p className="text-sm text-[#334155] mb-3">
                Our services may integrate APIs, plugins, or tools from third parties (e.g., Google
                Cloud, OpenAI, payment gateways).
              </p>
              <p className="text-sm font-medium text-[#475569]">We are not responsible for:</p>
              <p className="text-xs text-[#475569] mt-1">
                Availability • Pricing changes • Policy changes • Downtime or technical failures
                caused by third-party providers.
              </p>
            </section>
          </div>

          {/* Section 8 & 9 & 10 */}
          <section className="bg-[#F3F5FA] backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <div className="space-y-12">
              <div>
                <h2 className="text-2xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                  <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                    08
                  </span>
                  Limitation of Liability
                </h2>
                <p className="text-[#334155] mb-2">
                  To the maximum extent allowed under Indian law:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[#475569] text-sm">
                  <li>
                    Astras AI is not liable for any indirect, incidental, or consequential damages.
                  </li>
                  <li>We do not guarantee uninterrupted or error-free service.</li>
                  <li>
                    We are not liable for data loss, security breaches due to factors beyond our
                    control, or misuse of services by users.
                  </li>
                </ul>
              </div>
              <div className="grid md:grid-cols-2 gap-8">
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                      09
                    </span>
                    Indemnification
                  </h2>
                  <p className="text-sm text-[#334155]">
                    You agree to indemnify and hold Astras AI harmless from any legal claims,
                    losses, or damages arising from your use of our Services or violation of these
                    Terms.
                  </p>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0F172A] mb-4 flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                      10
                    </span>
                    Termination
                  </h2>
                  <ul className="text-sm text-[#334155] space-y-1">
                    <li>Astras AI may suspend or terminate your access if:</li>
                    <li className="text-red-700">• You violate the Terms</li>
                    <li className="text-red-700">• You misuse our platform</li>
                    <li className="text-red-700">• Required by law</li>
                    <li className="mt-2 text-[#475569] italic">
                      You may stop using our Services or permanently delete your account and saved
                      previews anytime via{' '}
                      <span className="font-mono text-[#334155]">/dashboard</span> (Profile &amp;
                      Settings → type <span className="font-mono text-[#334155]">DELETE</span>).
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* Section 11 */}
          <section className="bg-gradient-to-br from-purple-900/20 to-cyan-900/20 backdrop-blur-md border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 hover:border-[#3B82F6]/30 transition-colors duration-300">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-cyan-500/20 text-[#2563EB] text-sm font-mono">
                11
              </span>
              Governing Law & Jurisdiction
            </h2>
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <Globe className="w-12 h-12 text-[#2563EB] shrink-0 opacity-50" />
              <div>
                <p className="text-[#334155] mb-4">
                  These Terms shall be governed by Indian law, specifically:
                </p>
                <div className="flex flex-wrap gap-2 mb-6">
                  <span className="px-3 py-1 rounded-full bg-cyan-950/50 border border-[#3B82F6]/30 text-[#2563EB] text-xs">
                    Information Technology Act, 2000
                  </span>
                  <span className="px-3 py-1 rounded-full bg-cyan-950/50 border border-[#3B82F6]/30 text-[#2563EB] text-xs">
                    Consumer Protection Act, 2019
                  </span>
                </div>
                <p className="text-[#334155] font-medium">
                  All disputes shall be subject to the exclusive jurisdiction of the courts in
                  Bengaluru, Karnataka, India.
                </p>
              </div>
            </div>
          </section>

          {/* Contact Section */}
          <section className="bg-white border border-slate-900/[0.1] rounded-3xl p-8 md:p-10 text-center">
            <h2 className="text-2xl font-bold text-[#0F172A] mb-6">Contact Information</h2>
            <p className="text-[#475569] mb-8">
              If you have questions regarding these Terms, contact:
            </p>
            <div className="flex flex-col md:flex-row justify-center gap-6">
              <a
                href="mailto:support@astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-[#F3F5FA] hover:bg-slate-900/[0.05] transition-colors border border-slate-900/[0.08] hover:border-[#3B82F6]/30 group"
              >
                <Mail className="w-5 h-5 text-[#2563EB]" />
                <span className="text-[#0F172A] group-hover:text-[#2563EB] transition-colors">
                  support@astrasai.in
                </span>
              </a>
              <a
                href="https://astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-[#F3F5FA] hover:bg-slate-900/[0.05] transition-colors border border-slate-900/[0.08] hover:border-[#3B82F6]/30 group"
              >
                <Globe className="w-5 h-5 text-[#4F46E5]" />
                <span className="text-[#0F172A] group-hover:text-[#4F46E5] transition-colors">
                  astrasai.in
                </span>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
