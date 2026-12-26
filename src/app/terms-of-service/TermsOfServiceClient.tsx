'use client';

import React from 'react';

import { Scale, Globe, Mail } from 'lucide-react';

export default function TermsOfServiceClient() {
  return (
    <div className="min-h-screen text-slate-700 relative overflow-hidden font-sans selection:bg-sky-200 selection:text-sky-900">
      {/* Background Glows */}
      <div className="absolute top-0 left-0 w-[680px] h-[680px] bg-sky-400/10 rounded-full blur-[120px] -translate-x-1/3 -translate-y-1/3 pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[680px] h-[680px] bg-amber-400/10 rounded-full blur-[120px] translate-x-1/3 translate-y-1/3 pointer-events-none" />

      <div className="container max-w-4xl mx-auto px-4 py-24 relative z-10">
        <header className="mb-16 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.14em] mb-8">
            <Scale className="w-4 h-4 text-sky-600" />
            <span>Legal Agreements</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-[#07212B] mb-6 tracking-tight">
            Terms of{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">Service</span>
          </h1>
          <p className="text-slate-600 text-lg">
            Last Updated: December 24, 2026 | Website: astrasai.in
          </p>
        </header>

        <div className="prose-obsidian max-w-none space-y-10">
          {/* Section 1 */}
          <section className="porcelain-sky rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                01
              </span>
              Acceptance of Terms
            </h2>
            <p className="text-slate-700 leading-relaxed">
              By accessing or using <span className="text-sky-700 font-semibold">astrasai.in</span>{' '}
              (&quot;Website&quot;) and our AI-powered products, services, or solutions
              (&quot;Services&quot;), you agree to be bound by these Terms of Service. If you do not
              agree, please do not use our Services.
            </p>
          </section>

          {/* Section 2 */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200/80 text-xs font-mono font-bold">
                02
              </span>
              Eligibility
            </h2>
            <div className="space-y-4 text-slate-700">
              <p>You must be:</p>
              <ul className="list-none space-y-3 pl-4">
                <li className="flex items-start gap-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2.5" />
                  At least 18 years old
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2.5" />
                  Legally capable of entering into a binding contract under Indian law.
                </li>
              </ul>
              <p className="mt-4 pt-4 border-t border-slate-200/70 text-sm">
                If you use our Services on behalf of a business, you confirm that you have the
                authority to bind that business.
              </p>
            </div>
          </section>

          {/* Section 3 */}
          <section className="porcelain-amber rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200/80 text-xs font-mono font-bold">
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
                  className="flex items-center gap-3 p-3 bg-white/90 rounded-xl border border-slate-200/80"
                >
                  <div className="w-1.5 h-1.5 bg-amber-500 rounded-full" />
                  <span className="text-sm">{service}</span>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-slate-600 italic">
              We may update or modify our Services at any time without prior notice.
            </p>
          </section>

          {/* Section 4 */}
          <section className="porcelain-sky rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                04
              </span>
              User Obligations
            </h2>
            <p className="mb-4 text-rose-700 font-medium">You agree NOT to:</p>
            <ul className="grid md:grid-cols-2 gap-4">
              {[
                'Misuse or reverse-engineer our platform',
                'Upload harmful or malicious code',
                'Violate any applicable Indian laws',
                'Use our services for illegal, harmful, defamatory, or fraudulent purposes',
              ].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-slate-700 bg-rose-50/90 p-3 rounded-lg border border-rose-200/80"
                >
                  <span className="text-rose-500 font-bold">✕</span> {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 pt-4 border-t border-slate-200/70 text-sm">
              Accounts are authenticated through Firebase Auth (Google Sign-In or Email/Password)
              using secure HttpOnly session cookies. You are responsible for maintaining
              confidentiality of your login credentials and activity under your account. Free and
              Pro tiers are subject to daily usage quotas and cooldown limits, which Astras AI may
              adjust or temporarily pause to prevent abuse or manage upstream AI capacity.
            </p>
            <p className="mt-3 text-sm text-slate-600">
              <strong className="text-slate-900">AI-Generated Outputs:</strong> Live website
              previews, saved preview exports, and Astra AI chat responses are generated
              automatically for concept exploration only. Review all generated code and content
              before production use; do not submit confidential or regulated data in prompts.
            </p>
          </section>

          {/* Section 5 */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200/80 text-xs font-mono font-bold">
                05
              </span>
              Payments, Refunds & Billing
            </h2>
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-bold text-emerald-700 mb-2">Billing</h3>
                <ul className="list-disc pl-5 space-y-2 text-slate-600">
                  <li>All prices will be clearly communicated before project initiation.</li>
                  <li>Payments must be made as per mutually agreed invoices or proposals.</li>
                </ul>
              </div>
              <div className="p-4 bg-white/90 rounded-xl border border-emerald-200/70">
                <h3 className="text-lg font-bold text-emerald-700 mb-2">Refund Policy</h3>
                <ul className="space-y-2 text-slate-600">
                  <li className="flex gap-2">
                    <span className="text-emerald-600">•</span> Once the project development begins,
                    payments are non-refundable.
                  </li>
                  <li className="flex gap-2">
                    <span className="text-emerald-600">•</span> Refunds may be issued only for
                    services not delivered, subject to internal review.
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Section 6 - 7 */}
          <div className="grid md:grid-cols-2 gap-8">
            <section className="porcelain-amber rounded-3xl p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200/80 text-xs font-mono font-bold">
                  06
                </span>
                Intellectual Property Rights
              </h2>
              <ul className="space-y-3 text-sm text-slate-700">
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

            <section className="porcelain-sky rounded-3xl p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                  07
                </span>
                Third-Party Integrations
              </h2>
              <p className="text-sm text-slate-700 mb-3">
                Our services may integrate APIs, plugins, or tools from third parties (e.g., Google
                Cloud, OpenAI, payment gateways).
              </p>
              <p className="text-sm font-medium text-slate-600">We are not responsible for:</p>
              <p className="text-xs text-slate-500 mt-1">
                Availability • Pricing changes • Policy changes • Downtime or technical failures
                caused by third-party providers.
              </p>
            </section>
          </div>

          {/* Section 8 & 9 & 10 */}
          <section className="porcelain-mint rounded-3xl p-8 md:p-10">
            <div className="space-y-12">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                  <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100/90 text-emerald-700 border border-emerald-200/80 text-xs font-mono font-bold">
                    08
                  </span>
                  Limitation of Liability
                </h2>
                <p className="text-slate-700 mb-2">
                  To the maximum extent allowed under Indian law:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 text-sm">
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
                  <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/80 text-xs font-mono font-bold">
                      09
                    </span>
                    Indemnification
                  </h2>
                  <p className="text-sm text-slate-700">
                    You agree to indemnify and hold Astras AI harmless from any legal claims,
                    losses, or damages arising from your use of our Services or violation of these
                    Terms.
                  </p>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-3">
                    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200/80 text-xs font-mono font-bold">
                      10
                    </span>
                    Termination
                  </h2>
                  <ul className="text-sm text-slate-700 space-y-1">
                    <li>Astras AI may suspend or terminate your access if:</li>
                    <li className="text-rose-600">• You violate the Terms</li>
                    <li className="text-rose-600">• You misuse our platform</li>
                    <li className="text-rose-600">• Required by law</li>
                    <li className="mt-2 text-slate-600 italic">
                      You may stop using our Services or permanently delete your account and saved
                      previews anytime via{' '}
                      <span className="font-mono text-slate-900">/dashboard</span> (Profile &amp;
                      Settings → type <span className="font-mono text-slate-900">DELETE</span>).
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* Section 11 */}
          <section className="porcelain-amber rounded-3xl p-8 md:p-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200/80 text-xs font-mono font-bold">
                11
              </span>
              Governing Law & Jurisdiction
            </h2>
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <Globe className="w-12 h-12 text-amber-600/70 shrink-0" />
              <div>
                <p className="text-slate-700 mb-4">
                  These Terms shall be governed by Indian law, specifically:
                </p>
                <div className="flex flex-wrap gap-2 mb-6">
                  <span className="px-3 py-1 rounded-full bg-white/90 border border-amber-200/80 text-amber-800 text-xs font-medium">
                    Information Technology Act, 2000
                  </span>
                  <span className="px-3 py-1 rounded-full bg-white/90 border border-amber-200/80 text-amber-800 text-xs font-medium">
                    Consumer Protection Act, 2019
                  </span>
                </div>
                <p className="text-slate-700 font-medium">
                  All disputes shall be subject to the exclusive jurisdiction of the courts in
                  Bengaluru, Karnataka, India.
                </p>
              </div>
            </div>
          </section>

          {/* Contact Section */}
          <section className="porcelain-sky rounded-3xl p-8 md:p-10 text-center">
            <h2 className="text-2xl font-bold text-[#07212B] mb-6">Contact Information</h2>
            <p className="text-slate-600 mb-8">
              If you have questions regarding these Terms, contact:
            </p>
            <div className="flex flex-col md:flex-row justify-center gap-6">
              <a
                href="mailto:support@astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-white/90 hover:bg-white transition-colors border border-slate-200/80 hover:border-sky-300 shadow-sm group"
              >
                <Mail className="w-5 h-5 text-sky-600" />
                <span className="text-slate-900 group-hover:text-sky-700 transition-colors">
                  support@astrasai.in
                </span>
              </a>
              <a
                href="https://astrasai.in"
                className="flex items-center gap-3 px-6 py-4 rounded-xl bg-white/90 hover:bg-white transition-colors border border-slate-200/80 hover:border-emerald-300 shadow-sm group"
              >
                <Globe className="w-5 h-5 text-emerald-600" />
                <span className="text-slate-900 group-hover:text-emerald-700 transition-colors">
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
