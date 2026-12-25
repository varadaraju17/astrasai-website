import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { ArrowRight, Sparkles, CheckCircle2, Zap } from 'lucide-react';
import { serviceConfigs, serviceImages } from '@/content/servicePages';

const domain = 'https://astrasai.in';

export async function generateStaticParams() {
  return serviceConfigs.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const config = serviceConfigs.find((s) => s.slug === slug);
  if (!config) return {};
  return {
    title: config.pageTitle,
    description: config.description,
    keywords: config.keywords,
    alternates: { canonical: `${domain}/services/${config.slug}` },
    openGraph: {
      title: `${config.pageTitle} | Astras AI`,
      description: config.description,
      url: `${domain}/services/${config.slug}`,
      locale: 'en_IN',
      images: [{ url: `${domain}/opengraph-image`, width: 1200, height: 630, alt: config.title }],
    },
  };
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = serviceConfigs.find((s) => s.slug === slug);
  if (!config) notFound();

  const heroImage = serviceImages[config.slug] || '/holographic_neural_hub.webp';

  const serviceSchema = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: config.title,
    description: config.description,
    provider: { '@type': 'Organization', name: 'Astras AI', url: domain },
    url: `${domain}/services/${config.slug}`,
    areaServed: { '@type': 'Country', name: 'India' },
  };

  return (
    <div className="min-h-screen text-[#0F172A] relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Services', href: '/services' },
          { name: config.title, href: `/services/${config.slug}` },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(serviceSchema) }}
      />
      {/* Ambient sapphire spotlight */}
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
                { label: config.title },
              ]}
            />

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{config.tagline}</span>
            </div>

            <h1 className="font-bold tracking-[-0.035em] text-[#0F172A] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
              {config.title}
            </h1>

            <p className="speakable text-base sm:text-lg text-[#475569] leading-relaxed max-w-2xl">
              {config.description.split('.')[0]}. Starting from{' '}
              <span className="text-[#0F172A] font-semibold">{config.startingPrice}</span>.
              Completed within {config.timeline}.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/contact"
                className="aurora-btn inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold"
              >
                Get Free Quote
                <ArrowRight className="w-4 h-4" />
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
                  src={heroImage}
                  alt={config.title}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover saturate-[0.82]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
              </div>
              <div className="p-5 grid grid-cols-2 gap-3 text-center border-t border-slate-900/[0.08]">
                <div>
                  <div className="text-base font-bold text-[#0F172A]">{config.startingPrice}</div>
                  <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                    Starting From
                  </div>
                </div>
                <div className="border-l border-slate-900/[0.08]">
                  <div className="text-base font-bold text-[#2563EB]">{config.timeline}</div>
                  <div className="text-[10px] text-[#475569] uppercase tracking-wider">
                    Timeline
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What We Offer */}
      <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
        <div className="max-w-7xl mx-auto">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
              01 · Capabilities
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold text-[#0F172A] tracking-[-0.03em]">
              What We Offer
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {config.what.map((w) => (
              <div
                key={w.title}
                className="group flex flex-col justify-between p-7 rounded-[22px] bg-[#F3F5FA] border border-slate-900/[0.08] hover:border-[#3B82F6]/45 transition-all duration-300"
              >
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A] mb-3">{w.title}</h3>
                  <p className="text-[#475569] text-sm leading-relaxed mb-6">{w.desc}</p>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-slate-900/[0.08]">
                  <span className="text-[#2563EB] font-semibold text-sm">{w.price}</span>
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

      {/* Stats */}
      <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-900/[0.08]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
              02 · Track Record
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-[-0.03em]">
              Proven Milestones
            </h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] divide-x divide-y md:divide-y-0 divide-slate-900/[0.08] overflow-hidden">
            {config.stats.map(({ value, label }) => (
              <div key={label} className="p-7 flex flex-col items-center text-center">
                <div className="p-2.5 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 mb-4">
                  <Zap className="w-4 h-4 text-[#2563EB]" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-1 tracking-tight">
                  {value}
                </div>
                <div className="text-[#475569] text-xs">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 px-5 md:px-8 z-10">
        <div className="max-w-3xl mx-auto text-center p-10 sm:p-14 rounded-[28px] border border-slate-900/[0.1] bg-[#F3F5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A] mb-4">
            Ready to Get Started?
          </h2>
          <p className="text-[#475569] mb-8 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
            Get a free 30-minute consultation. We&apos;ll discuss your specific needs and provide a
            custom quote within 24 hours.
          </p>
          <Link
            href="/contact"
            className="aurora-btn inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold"
          >
            Book Free Consultation <ArrowRight className="w-4 h-4" />
          </Link>
          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-[#475569]">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Free consultation
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> Custom quote in 24hrs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> No hidden fees
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" /> 30-day support
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
