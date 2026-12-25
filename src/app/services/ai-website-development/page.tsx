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
    'Astras AI builds AI-powered websites in Bangalore starting from ₹15,000 (~$162 USD). Next.js 14, AI chatbots, SEO optimization, delivered in 2–6 weeks.',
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
      'Premium AI-powered websites built on Next.js 14. Chatbots, SEO, lightning speed. Delivered in 2–6 weeks from Bangalore.',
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
    'Astras AI builds intelligent, high-performance websites with AI chatbots, personalization engines, and SEO automation. Starting from ₹15,000. Delivered in 2–6 weeks from Bangalore, India.',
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
        text: 'Astras AI builds AI-powered websites starting from ₹15,000 for basic sites up to ₹2,00,000+ for enterprise web applications. The cost depends on the number of pages, AI features required, and integrations needed.',
      },
    },
    {
      '@type': 'Question',
      name: 'How long does it take to build an AI website?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Standard business websites take 2–3 weeks. Web applications with AI chatbots, user authentication, and custom features take 4–8 weeks. We provide weekly updates and a staging link for review.',
      },
    },
    {
      '@type': 'Question',
      name: 'What technology does Astras AI use for website development?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Astras AI builds websites on Next.js 14 (React framework), which provides the best combination of performance, SEO, and AI integration capabilities. We use Tailwind CSS for design and deploy on Vercel or your preferred cloud provider.',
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
                  { label: 'AI Website Development' },
                ]}
              />

              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
                Brahmastra AI · Web Platforms
              </div>

              <h1 className="font-bold tracking-[-0.035em] text-[#0F172A] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
                AI-Powered <span className="aurora-text">Web Development</span>
              </h1>

              <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
                Intelligent, high-performance websites built on Next.js 14 with integrated AI
                chatbots, automated lead capture, and technical SEO precision. Starting from{' '}
                <span className="text-[#0F172A] font-semibold">₹15,000</span>, delivered in 2–6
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
                    src="/services/web_dev_3d.webp"
                    alt="AI Website Development"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover saturate-[0.82]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
                </div>
                <div className="p-5 grid grid-cols-3 gap-3 text-center border-t border-slate-900/[0.08]">
                  <div>
                    <div className="text-base font-bold text-[#0F172A]">₹15K+</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                      Starting
                    </div>
                  </div>
                  <div className="border-x border-slate-900/[0.08]">
                    <div className="text-base font-bold text-[#2563EB]">2–6 wks</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                      Timeline
                    </div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-[#4F46E5]">Next.js 14</div>
                    <div className="text-[10px] text-[#475569] uppercase tracking-wider">Stack</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* What We Build */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-7xl mx-auto">
            <div className="mb-12 max-w-2xl">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
                01 · Capabilities
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold text-[#0F172A] tracking-[-0.03em]">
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
                  price: 'From ₹35,000',
                },
                {
                  title: 'Full E-Commerce Suites',
                  desc: 'Modern catalogs optimized with smart recommendations, frictionless checkout, and dynamic discount triggers.',
                  price: 'From ₹60,000',
                },
                {
                  title: 'Custom Web Apps',
                  desc: 'Secure custom apps with advanced role structures, database syncs, payment splits, and clean administrative dashboards.',
                  price: 'From ₹1,20,000',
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
              ].map((item) => (
                <div
                  key={item.title}
                  className="group flex flex-col justify-between p-7 rounded-[22px] bg-[#F3F5FA] border border-slate-900/[0.08] hover:border-[#3B82F6]/45 transition-all duration-300"
                >
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A] mb-3">{item.title}</h3>
                    <p className="text-[#475569] text-sm leading-relaxed mb-6">{item.desc}</p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-slate-900/[0.08]">
                    <span className="text-[#2563EB] font-semibold text-sm">{item.price}</span>
                    <Link
                      href="/contact"
                      className="text-xs font-semibold text-[#334155] group-hover:text-[#2563EB] flex items-center gap-1 transition-colors"
                    >
                      Request <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Process */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-7xl mx-auto">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
              02 · Delivery Process
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold text-[#0F172A] tracking-[-0.03em] mb-12">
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
              ].map((s) => (
                <div
                  key={s.step}
                  className="p-6 rounded-[22px] border border-slate-900/[0.08] bg-[#F3F5FA]"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/35 text-[#2563EB] font-mono text-xs font-bold flex items-center justify-center mb-4">
                    {s.step}
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A] mb-2">{s.title}</h3>
                  <p className="text-[#475569] text-xs sm:text-sm leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tech Stack */}
        <section className="relative py-16 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-5xl mx-auto text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mb-6">
              Technology Blueprint
            </h2>
            <div className="flex flex-wrap justify-center gap-2.5">
              {[
                'Next.js 14',
                'React 18',
                'TypeScript',
                'Tailwind CSS',
                'Framer Motion',
                'Astras AI Models',
                'Vercel Edge',
                'PostgreSQL',
                'Supabase',
                'Stripe & Razorpay',
              ].map((tech) => (
                <span
                  key={tech}
                  className="px-4 py-1.5 rounded-full border border-slate-900/[0.1] bg-[#F3F5FA] text-[#334155] text-xs font-medium"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-12">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
                FAQ
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-[-0.03em]">
                Common Questions
              </h2>
            </div>
            <div className="space-y-3">
              {faqSchema.mainEntity.map((item, i) => (
                <details
                  key={i}
                  className="group border border-slate-900/[0.08] rounded-2xl bg-[#F3F5FA] overflow-hidden open:border-[#3B82F6]/45 transition-colors"
                >
                  <summary className="flex items-center justify-between p-6 cursor-pointer list-none font-semibold text-[#0F172A]">
                    <span className="pr-4 text-sm sm:text-base">{item.name}</span>
                    <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="px-6 pb-6 text-[#475569] text-sm leading-relaxed border-t border-slate-900/[0.08] pt-4">
                    {item.acceptedAnswer.text}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative py-20 px-5 md:px-8 z-10">
          <div className="max-w-3xl mx-auto text-center p-10 sm:p-14 rounded-[28px] border border-slate-900/[0.1] bg-[#F3F5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A] mb-4">
              Ready to Launch Your Platform?
            </h2>
            <p className="text-[#475569] mb-8 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Book a free consultation. Receive a transparent timeline, technical architecture, and
              custom quote within 24 hours.
            </p>
            <Link
              href="/contact"
              className="aurora-btn inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold"
            >
              Start Project Development <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-[#475569]">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Starting ₹15,000
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Delivered in 2–6 weeks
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
