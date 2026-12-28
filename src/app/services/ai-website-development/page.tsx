import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import Image from 'next/image';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'AI Website Development Bangalore (From ₹15,000)',
  description:
    'Astras AI builds AI-powered websites in Bangalore starting from ₹15,000 (~$162 USD). Next.js 16, AI chatbots, SEO optimization, delivered in 1–4 weeks (6–10 weeks for Enterprise).',
  keywords: [
    'AI website development Bangalore',
    'AI website builder India',
    'Next.js development company Bangalore',
    'best website development company Bangalore',
    'custom website development India',
    'website development cost Bangalore',
    'AI chatbot website India',
  ],
  alternates: { canonical: `${domain}/services/ai-website-development` },
  openGraph: {
    title: 'AI Website Development Bangalore — Starting ₹15,000 | Astras AI',
    description:
      'Premium AI-powered websites built on Next.js 16. Chatbots, SEO, lightning speed. Delivered in 1–4 weeks from Bangalore.',
    url: `${domain}/services/ai-website-development`,
    locale: 'en_IN',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'AI Website Development — Astras AI',
      },
    ],
  },
};

const serviceSchema = {
  '@context': 'https://schema.org',
  '@type': 'Service',
  name: 'AI-Powered Website Development',
  description:
    'Astras AI builds intelligent, high-performance websites with AI chatbots, personalization engines, and SEO automation. Starting from ₹15,000. Delivered in 1–4 weeks from Bangalore, India.',
  provider: { '@type': 'Organization', name: 'Astras AI', url: domain },
  serviceType: 'Web Development',
  areaServed: [
    { '@type': 'Country', name: 'India' },
    { '@type': 'City', name: 'Bangalore' },
  ],
  url: `${domain}/services/ai-website-development`,
  offers: {
    '@type': 'Offer',
    availability: 'https://schema.org/InStock',
    priceCurrency: 'INR',
    priceSpecification: { '@type': 'PriceSpecification', minPrice: 15000, priceCurrency: 'INR' },
  },
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How much does AI website development cost in Bangalore?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Astras AI builds AI-powered websites starting from ₹15,000 for Starter sites, ₹45,000 for Business AI sites, and ₹1,20,000+ for Enterprise web applications. The cost depends on the number of pages, AI features required, and integrations needed.',
      },
    },
    {
      '@type': 'Question',
      name: 'How long does it take to build an AI website?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Starter websites take 1–2 weeks, Business AI websites take 3–4 weeks, and Enterprise web applications take 6–10 weeks. We provide weekly updates and a staging link for review.',
      },
    },
    {
      '@type': 'Question',
      name: 'What technology does Astras AI use for website development?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Astras AI builds websites on Next.js 16 (React 19 framework), which provides the best combination of performance, SEO, and AI integration capabilities. We use Tailwind CSS for design and deploy on Vercel or your preferred cloud provider.',
      },
    },
    {
      '@type': 'Question',
      name: 'Will my website rank on Google?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Every website we build includes full technical SEO: proper meta tags, schema markup, sitemap, robots.txt, Core Web Vitals optimization, and mobile responsiveness. We also offer ongoing SEO services to improve your Google rankings over time.',
      },
    },
  ],
};

export default function AIWebsiteDevelopmentPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Services', href: '/services' },
          { name: 'AI Website Development', href: '/services/ai-website-development' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(serviceSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
      />

      <div className="min-h-screen text-slate-900 relative overflow-hidden">
        {/* Ambient Aurora Porcelain glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
            filter: 'blur(60px)',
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
                  { label: 'AI Website Development' },
                ]}
              />

              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.16em]">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                Brahmastra AI · Web Platforms
              </div>

              <h1 className="font-bold tracking-[-0.035em] text-[#07212B] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
                AI-Powered{' '}
                <span className="font-editorial italic font-normal text-[#0C7C92]">
                  Web Development
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Intelligent, high-performance websites built on Next.js 16 with integrated AI
                chatbots, automated lead capture, and technical SEO precision. Starting from{' '}
                <span className="text-slate-900 font-semibold">₹15,000</span>, delivered in 1–4
                weeks.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href="/contact"
                  className="aurora-btn inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold"
                >
                  Get Free Quote <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-800 text-sm font-medium transition-colors shadow-sm"
                >
                  View Pricing
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl porcelain-sky overflow-hidden shadow-[0_22px_54px_-22px_rgba(15,23,42,0.18)]">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src="/services/web_dev_porcelain_v2.webp"
                    alt="AI Website Development"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-white/25 via-transparent to-transparent" />
                </div>
                <div className="p-5 grid grid-cols-3 gap-3 text-center border-t border-slate-200/70">
                  <div>
                    <div className="text-base font-bold text-slate-900">₹15K+</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                      Starting
                    </div>
                  </div>
                  <div className="border-x border-slate-200/70">
                    <div className="text-base font-bold text-sky-700">1–4 wks</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                      Timeline
                    </div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-emerald-700">Next.js 16</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider">Stack</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What We Build */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-200/70">
          <div className="max-w-7xl mx-auto">
            <div className="mb-12 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
                Capabilities
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold text-[#07212B] tracking-[-0.03em]">
                What We Build
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  title: 'Business Platforms',
                  desc: 'Convert traffic with professional, zero-delay websites loaded with integrated WhatsApp and automated form qualification systems.',
                  price: 'From ₹15,000',
                },
                {
                  title: 'AI Chatbot Interfaces',
                  desc: 'Train automated customer assistants qualified to address user queries, schedule appointments, and capture leads 24/7.',
                  price: 'From ₹25,000',
                },
                {
                  title: 'Full E-Commerce Suites',
                  desc: 'Modern catalogs optimized with smart recommendations, frictionless checkout, and dynamic discount triggers.',
                  price: 'From ₹60,000',
                },
                {
                  title: 'Custom Web Apps',
                  desc: 'Secure custom apps with advanced role structures, database syncs, payment splits, and clean administrative dashboards.',
                  price: 'From ₹1,20,000+',
                },
                {
                  title: 'CMS-Managed Hubs',
                  desc: 'High-performance headless WordPress or Sanity platforms engineered for rapid content uploads and seamless team management.',
                  price: 'From ₹20,000',
                },
                {
                  title: 'High-Converting Landers',
                  desc: 'Single pages engineered with strict A/B guidelines focused squarely on product conversion and lead capture.',
                  price: 'From ₹8,000',
                },
              ].map((item, idx) => {
                const cardVariant =
                  idx % 3 === 0
                    ? 'porcelain-sky'
                    : idx % 3 === 1
                      ? 'porcelain-mint'
                      : 'porcelain-amber';
                const pillTone =
                  idx % 3 === 0
                    ? 'bg-sky-100/90 text-sky-700 border-sky-200/80'
                    : idx % 3 === 1
                      ? 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80'
                      : 'bg-amber-100/90 text-amber-800 border-amber-200/80';
                const linkTone =
                  idx % 3 === 0
                    ? 'text-sky-700'
                    : idx % 3 === 1
                      ? 'text-emerald-700'
                      : 'text-amber-700';
                return (
                  <div
                    key={item.title}
                    className={`group flex flex-col justify-between p-7 rounded-2xl hover:-translate-y-0.5 ${cardVariant}`}
                  >
                    <div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold mb-4 ${pillTone}`}
                      >
                        {item.price}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 mb-3">{item.title}</h3>
                      <p className="text-slate-600 text-sm leading-relaxed mb-6">{item.desc}</p>
                    </div>
                    <div className="flex items-center justify-between pt-4 border-t border-slate-200/70">
                      <span className={`text-xs font-semibold font-mono ${linkTone}`}>
                        Web Build
                      </span>
                      <Link
                        href="/contact"
                        className={`text-xs font-semibold ${linkTone} flex items-center gap-1 transition-colors`}
                      >
                        Request{' '}
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Process */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-200/70">
          <div className="max-w-7xl mx-auto">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
              Delivery Process
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold text-[#07212B] tracking-[-0.03em] mb-12">
              From Kickoff to Launch
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  step: '01',
                  title: 'Discovery Sync',
                  desc: 'A dedicated call mapping goals, target keywords, and integrations.',
                },
                {
                  step: '02',
                  title: 'Tactical Design',
                  desc: 'High-fidelity Figma wireframes refined and approved before coding.',
                },
                {
                  step: '03',
                  title: 'Next.js Build',
                  desc: 'Deploying optimized React trees with crisp motion and AI workflows.',
                },
                {
                  step: '04',
                  title: 'Deploy & Audit',
                  desc: 'Core Web Vitals tuning, sitemap sync, and technical SEO launch.',
                },
              ].map((s, idx) => {
                const cardVariant =
                  idx % 3 === 0
                    ? 'porcelain-sky'
                    : idx % 3 === 1
                      ? 'porcelain-mint'
                      : 'porcelain-amber';
                const numTone =
                  idx % 3 === 0
                    ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                    : idx % 3 === 1
                      ? 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700'
                      : 'bg-amber-100/90 border-amber-200/80 text-amber-800';
                return (
                  <div
                    key={s.step}
                    className={`p-6 rounded-2xl hover:-translate-y-0.5 ${cardVariant}`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl border font-mono text-xs font-bold flex items-center justify-center mb-4 ${numTone}`}
                    >
                      {s.step}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">{s.title}</h3>
                    <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Tech Stack */}
        <section className="relative py-16 px-5 md:px-8 z-10 border-t border-slate-200/70">
          <div className="max-w-5xl mx-auto text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#07212B] tracking-tight mb-6">
              Technology Blueprint
            </h2>
            <div className="flex flex-wrap justify-center gap-2.5">
              {[
                'Next.js 16',
                'React 19',
                'TypeScript',
                'Tailwind CSS',
                'Framer Motion',
                'Groq & OpenAI',
                'Vercel Edge',
                'PostgreSQL',
                'Supabase',
                'Stripe & Razorpay',
              ].map((tech) => (
                <span
                  key={tech}
                  className="px-4 py-1.5 rounded-full border border-slate-200/90 bg-white/90 text-slate-700 text-xs font-medium shadow-sm"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-200/70">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-12">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
                FAQ
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]">
                Common Questions
              </h2>
            </div>
            <div className="space-y-3">
              {faqSchema.mainEntity.map((item, i) => (
                <details
                  key={i}
                  className={`group rounded-2xl overflow-hidden transition-colors ${
                    i % 3 === 0
                      ? 'porcelain-sky'
                      : i % 3 === 1
                        ? 'porcelain-mint'
                        : 'porcelain-amber'
                  }`}
                >
                  <summary className="flex items-center justify-between p-6 cursor-pointer list-none font-semibold text-slate-900">
                    <span className="pr-4 text-sm sm:text-base">{item.name}</span>
                    <ChevronDown className="w-4 h-4 text-sky-700 shrink-0 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="px-6 pb-6 text-slate-600 text-sm leading-relaxed border-t border-slate-200/70 pt-4">
                    {item.acceptedAnswer.text}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative py-20 px-5 md:px-8 z-10">
          <div className="max-w-3xl mx-auto text-center p-10 sm:p-14 rounded-3xl porcelain-sky">
            <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] mb-4">
              Ready to Launch Your Platform?
            </h2>
            <p className="text-slate-600 mb-8 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Book a free consultation. Receive a transparent timeline, technical architecture, and
              custom quote within 24 hours.
            </p>
            <Link
              href="/contact"
              className="aurora-btn inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold"
            >
              Start Project Development <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Starting ₹15,000
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" /> Delivered in 1–4 weeks
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" /> 30 days free support
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
