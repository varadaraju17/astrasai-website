import { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import {
  Brain,
  Shield,
  Zap,
  MapPin,
  Target,
  Calendar,
  Award,
  ArrowRight,
  Linkedin,
} from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: "About Us — Bangalore's AI Innovation Studio",
  description:
    'Learn about Astras AI — an elite AI innovation studio based in Bangalore. We build intelligent websites, mobile apps, AI agents, and automation solutions that help businesses grow exponentially.',
  keywords: [
    'about Astras AI',
    'AI company Bangalore',
    'AI innovation studio India',
    'best AI agency India',
    'technology company Bangalore',
    'AI development team India',
    'elite software company Bangalore',
  ],
  alternates: { canonical: `${domain}/about` },
  openGraph: {
    title: "About Astras AI — Bangalore's AI Innovation Studio",
    description:
      'We are Astras AI — building the intelligent digital future for startups and enterprises. Human-centric AI, enterprise-grade security, and infinite scalability.',
    url: `${domain}/about`,
    locale: 'en_IN',
    alternateLocale: 'en_US',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: "About Astras AI — Bangalore's AI Innovation Studio",
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "About Astras AI — Bangalore's AI Innovation Studio",
    description: 'Meet the studio building intelligent websites, apps, and AI agents in Bangalore.',
    images: [`${domain}/opengraph-image`],
  },
};

export default function AboutPage() {
  const stats = [
    { value: '2024', label: 'Founding Year', icon: Calendar },
    { value: '50+', label: 'Projects Delivered', icon: Award },
    { value: '15+', label: 'Startups Launched', icon: Zap },
    { value: '99.9%', label: 'System Uptime', icon: Shield },
  ];

  const pillars = [
    {
      title: 'Human-Centric AI',
      desc: "AI shouldn't replace humans; it should amplify them. We design intuitive, explainable AI workflows that seamlessly integrate into your daily business processes.",
      image: '/assets/3d/neural_intelligence.webp',
      icon: Brain,
      tag: '01 · Philosophy',
    },
    {
      title: 'Sovereign Security',
      desc: 'In the age of LLMs, your data is your competitive moat. We implement absolute 256-bit encryption and zero-trust architectures so your proprietary data stays strictly yours.',
      image: '/assets/3d/secure_protocols.webp',
      icon: Shield,
      tag: '02 · Security',
    },
    {
      title: 'Infinite Scalability',
      desc: 'Built on modern cloud-native architectures that automatically scale from your first user to millions of concurrent sessions without slowdowns.',
      image: '/assets/3d/infinite_scalability.webp',
      icon: Zap,
      tag: '03 · Architecture',
    },
  ];

  return (
    <div className="min-h-screen text-[#F5F7FB] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'About', href: '/about' },
        ]}
      />
      {/* Ambient sapphire spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] opacity-[0.17]"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
          filter: 'blur(80px)',
        }}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Header */}
        <div className="max-w-4xl mx-auto text-center mb-16 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'About' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#0B101C] text-[#93C5FD] text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Our Story
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#F5F7FB]">
            Architects of the <span className="aurora-text">Intelligent Future</span>
          </h1>

          <p className="text-base sm:text-lg text-[#94A3B8] max-w-2xl mx-auto leading-relaxed">
            Based in Bangalore, India, Astras AI is an elite technology partner and AI innovation
            studio building websites, mobile apps, and autonomous agents for global growth.
          </p>
        </div>

        {/* Hairline Stats Ribbon */}
        <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl border border-white/[0.08] bg-[#0B101C] divide-x divide-y md:divide-y-0 divide-white/[0.07] overflow-hidden mb-24">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="p-7 flex flex-col items-center text-center">
                <div className="p-2.5 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 mb-4">
                  <Icon className="w-4 h-4 text-[#60A5FA]" />
                </div>
                <div className="text-3xl font-bold text-[#F5F7FB] tracking-tight mb-1">
                  {stat.value}
                </div>
                <div className="text-[#94A3B8] text-xs">{stat.label}</div>
              </div>
            );
          })}
        </div>

        {/* Story & Mission Split */}
        <div className="grid lg:grid-cols-12 gap-10 items-stretch mb-24 pt-16 border-t border-white/[0.07]">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-[#60A5FA] text-xs font-mono uppercase tracking-[0.18em]">
              <MapPin className="w-3.5 h-3.5" /> Bangalore, India
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#F5F7FB] tracking-[-0.03em]">
              Our Story
            </h2>
            <div className="space-y-4 text-[#94A3B8] leading-relaxed text-sm sm:text-base">
              <p>
                Astras AI was founded in <strong className="text-[#F5F7FB]">2024</strong> in the
                heart of Bangalore. Our name draws inspiration from the Sanskrit term{' '}
                <em className="text-[#CBD5E1]">&ldquo;Astras&rdquo;</em> — powerful,
                precision-guided weapons. In the modern digital landscape, the ultimate advantage is
                intelligence.
              </p>
              <p>
                We saw traditional development models were too slow, static, and expensive. Startups
                and businesses were investing in legacy software destined to fall behind in a world
                powered by generative AI and autonomous systems.
              </p>
              <p>
                We built Astras AI to combine deep engineering craft with modern AI orchestration—
                delivering production-grade platforms, automated workflows, and search-dominant
                websites that produce measurable commercial impact.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[26px] border border-white/[0.09] bg-[#0B101C] p-8 sm:p-9 flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="space-y-5">
              <div className="w-11 h-11 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center text-[#60A5FA]">
                <Target className="w-5 h-5" />
              </div>
              <h3 className="text-2xl font-bold text-[#F5F7FB]">Our Mission</h3>
              <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
                To equip ambitious startups and established enterprises with custom, high-velocity
                AI platforms that automate routine work, capture organic demand, and multiply
                bottom-line revenue.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-white/[0.07] space-y-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#60A5FA] mb-1.5">
                  Founder
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F7FB]">Varadaraju</div>
                    <div className="text-xs text-[#94A3B8]">Founder, Astras AI</div>
                  </div>
                  <a
                    href="https://www.linkedin.com/in/varadarajuny"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/[0.1] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:text-[#60A5FA] hover:border-[#3B82F6]/40 transition-colors"
                  >
                    <Linkedin className="w-3.5 h-3.5 text-[#60A5FA]" />
                    LinkedIn
                  </a>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#60A5FA] mb-1.5">
                  Location &amp; Reach
                </div>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Headquartered in Bangalore, Karnataka. Serving clients globally across India, US,
                  UK, UAE, and Singapore.
                </p>
                <a
                  href="https://share.google/xgJVew2nPfiOp9K49"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-2 text-xs font-medium text-[#60A5FA] hover:underline"
                >
                  View Google Business Profile →
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Core Pillars */}
        <div className="mb-24 pt-16 border-t border-white/[0.07]">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#60A5FA] mb-3">
              Principles
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold text-[#F5F7FB] tracking-[-0.03em]">
              Our Core Pillars
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="group rounded-[24px] border border-white/[0.08] bg-[#0B101C] hover:border-[#3B82F6]/45 overflow-hidden flex flex-col transition-all duration-300"
                >
                  <div className="relative aspect-[16/10] overflow-hidden border-b border-white/[0.06]">
                    <Image
                      src={pillar.image}
                      alt={pillar.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover saturate-[0.78] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B101C] via-transparent to-transparent" />
                    <span className="absolute top-3 left-3 text-[10px] font-mono px-2.5 py-1 rounded-full bg-[#05070E]/80 backdrop-blur-md border border-white/10 text-[#93C5FD]">
                      {pillar.tag}
                    </span>
                  </div>
                  <div className="p-6 flex flex-col flex-1 gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center text-[#60A5FA]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#F5F7FB]">{pillar.title}</h3>
                    <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed flex-1">
                      {pillar.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div className="text-center p-10 sm:p-14 rounded-[28px] border border-white/[0.1] bg-[#0B101C] max-w-4xl mx-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#F5F7FB] mb-4">
            Let&apos;s Build Your Digital Moat
          </h2>
          <p className="text-[#94A3B8] max-w-xl mx-auto mb-8 text-sm sm:text-base leading-relaxed">
            Partner with Bangalore&apos;s AI innovation studio. Book a free 30-minute system
            assessment today.
          </p>
          <div className="flex flex-wrap gap-3.5 justify-center">
            <Link
              href="/contact"
              className="aurora-btn px-7 py-3.5 text-sm font-semibold rounded-full inline-flex items-center gap-2"
            >
              Start Project <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/services"
              className="px-7 py-3.5 border border-white/[0.14] bg-[#05070E] hover:border-[#60A5FA]/50 text-[#F5F7FB] text-sm font-medium rounded-full transition-colors"
            >
              Explore Services
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
