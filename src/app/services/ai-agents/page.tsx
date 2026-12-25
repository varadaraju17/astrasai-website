import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import Image from 'next/image';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import {
  ArrowRight,
  Cpu,
  MessageSquare,
  Bot,
  Calendar,
  Mail,
  Database,
  CheckCircle2,
} from 'lucide-react';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Custom AI Agent Development Bangalore',
  description:
    'Astras AI builds custom AI agents in Bangalore that automate customer support, lead qualification, and business workflows 24/7. Starting ₹25,000 (~$270 USD).',
  keywords: [
    'AI agent development Bangalore',
    'custom AI agent India',
    'WhatsApp AI chatbot Bangalore',
    'AI automation agency India',
    'LLM agent development company',
    'autonomous AI agents India',
  ],
  alternates: { canonical: `${domain}/services/ai-agents` },
  openGraph: {
    title: 'Custom AI Agent Development Bangalore | Astras AI',
    description:
      'Build autonomous AI agents that work 24/7. Customer support, lead qualification, workflow automation. Starting ₹25,000.',
    url: `${domain}/services/ai-agents`,
    locale: 'en_IN',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Custom AI Agent Development — Astras AI',
      },
    ],
  },
};

const serviceSchema = {
  '@context': 'https://schema.org',
  '@type': 'Service',
  name: 'Custom AI Agent Development',
  description:
    'Astras AI builds custom AI agents that automate customer support, lead qualification, and business workflows 24/7.',
  provider: { '@type': 'Organization', name: 'Astras AI', url: domain },
  serviceType: 'AI Development',
  areaServed: [{ '@type': 'Country', name: 'India' }],
  url: `${domain}/services/ai-agents`,
  offers: {
    '@type': 'Offer',
    priceCurrency: 'INR',
    priceSpecification: { '@type': 'PriceSpecification', minPrice: 25000, priceCurrency: 'INR' },
  },
};

export default function AIAgentsPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Services', href: '/services' },
          { name: 'AI Agents', href: '/services/ai-agents' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(serviceSchema) }}
      />
      <div className="min-h-screen text-[#0F172A] relative overflow-hidden">
        {/* Ambient sapphire glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[560px] opacity-[0.18]"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
            filter: 'blur(80px)',
          }}
        />

        {/* Hero */}
        <section className="relative pt-32 pb-20 px-5 md:px-8 z-10">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <Breadcrumb
                items={[
                  { label: 'Home', href: '/' },
                  { label: 'Services', href: '/services' },
                  { label: 'AI Agents' },
                ]}
              />

              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
                Brahmastra AI · Autonomous Workforce
              </div>

              <h1 className="font-bold tracking-[-0.035em] text-[#0F172A] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
                Autonomous <span className="aurora-text">AI Agents</span>
              </h1>

              <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
                Deploy dedicated, round-the-clock digital workforces trained on your unique
                knowledge bases. Automate up to 80% of client support and qualification channels.
                Starting from <span className="text-[#0F172A] font-semibold">₹25,000</span>.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href="/contact"
                  className="aurora-btn inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold"
                >
                  Get Free Demo <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-slate-900/[0.1] bg-[#F3F5FA] hover:border-[#60A5FA]/50 text-[#0F172A] text-sm font-medium transition-colors"
                >
                  View Pricing
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] overflow-hidden shadow-[0_30px_90px_rgba(15,23,42,0.08)]">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src="/services/ai_agents.webp"
                    alt="Autonomous AI Agents"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover saturate-[0.82]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
                </div>
                <div className="p-5 grid grid-cols-3 gap-3 text-center border-t border-slate-900/[0.08]">
                  <div>
                    <div className="text-base font-bold text-[#0F172A]">80%</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                      Auto Resolved
                    </div>
                  </div>
                  <div className="border-x border-slate-900/[0.08]">
                    <div className="text-base font-bold text-[#2563EB]">24/7</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                      Active
                    </div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-[#4F46E5]">60%</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                      Cost Cut
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Agent Types */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-7xl mx-auto">
            <div className="mb-12 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
                01 · Capabilities
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold text-[#0F172A] tracking-[-0.03em]">
                Types of AI Agents We Build
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  icon: MessageSquare,
                  title: 'WhatsApp AI Agents',
                  desc: 'Engage customers instantly, pre-qualify leads, and capture contact information directly on WhatsApp Business 24/7.',
                },
                {
                  icon: Bot,
                  title: 'Sovereign Sales Bots',
                  desc: 'Interact with site visitors live, resolve purchase doubts, outline options, and drive bookings automatically.',
                },
                {
                  icon: Cpu,
                  title: 'Auto Support Agents',
                  desc: 'Instantly resolve up to 80% of support requests using grounded knowledge bases and dynamic prompt routing.',
                },
                {
                  icon: Calendar,
                  title: 'Appointment Co-pilots',
                  desc: 'Manage booking flows, send automatic confirmation sheets, coordinate schedules, and reduce no-shows by 70%.',
                },
                {
                  icon: Database,
                  title: 'Structured Data Extraction',
                  desc: 'Read invoices, parse complex documents, and automatically update CRM records with 99.9% precision.',
                },
                {
                  icon: Mail,
                  title: 'Dynamic Outreach Workers',
                  desc: 'Deliver highly targeted, personalized follow-up campaigns and customer nurture flows at scale.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="group flex flex-col justify-between p-7 rounded-[22px] bg-[#F3F5FA] border border-slate-900/[0.08] hover:border-[#3B82F6]/45 transition-all duration-300"
                >
                  <div>
                    <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 text-[#2563EB] mb-5">
                      <item.icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#0F172A] mb-2.5">{item.title}</h3>
                    <p className="text-[#475569] text-sm leading-relaxed mb-6">{item.desc}</p>
                  </div>
                  <div className="flex items-center justify-end pt-4 border-t border-slate-900/[0.08]">
                    <Link
                      href="/contact"
                      className="text-xs font-semibold text-[#334155] group-hover:text-[#2563EB] flex items-center gap-1 transition-colors"
                    >
                      Integrate <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Impact Stats */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-6xl mx-auto">
            <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] divide-x divide-y md:divide-y-0 divide-slate-900/[0.08] overflow-hidden">
              {[
                { value: '80%', label: 'Automatic Issue Resolution' },
                { value: '24/7', label: 'Continuous Operation' },
                { value: '60%', label: 'Support Overhead Cut' },
                { value: '3×', label: 'Lead Capture Lift' },
              ].map(({ value, label }) => (
                <div key={label} className="text-center p-8">
                  <div className="text-3xl sm:text-4xl font-bold text-[#0F172A] mb-2 tracking-tight">
                    {value}
                  </div>
                  <div className="text-[#475569] text-xs leading-snug">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative py-20 px-5 md:px-8 z-10">
          <div className="max-w-3xl mx-auto text-center p-10 sm:p-14 rounded-[28px] border border-slate-900/[0.1] bg-[#F3F5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A] mb-4">
              Experience Intelligent AI Automation
            </h2>
            <p className="text-[#475569] mb-8 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Unlock maximum operational throughput. Get a tailored, functioning prototype agent
              built for your channel.
            </p>
            <Link
              href="/contact"
              className="aurora-btn inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold"
            >
              Initiate Prototype Demo <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-[#475569]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Free demo
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Custom knowledge base
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> 30 days free support
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
