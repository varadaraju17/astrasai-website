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
      {/* Ambient Aurora Porcelain spotlight */}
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
                { label: config.title },
              ]}
            />

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 dark:border-[#22D3EE]/35 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9] text-xs font-mono uppercase tracking-[0.16em]">
              <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-[#22D3EE]" />
              <span>{config.tagline}</span>
            </div>

            <h1 className="font-bold tracking-[-0.035em] text-[#07212B] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
              {config.title}
            </h1>

            <p className="speakable text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              {config.description.split('.')[0]}. Starting from{' '}
              <span className="text-slate-900 font-semibold">{config.startingPrice}</span>.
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
                  src={heroImage}
                  alt={config.title}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white/25 via-transparent to-transparent" />
              </div>
              <div className="p-5 grid grid-cols-2 gap-3 text-center border-t border-slate-200/70">
                <div>
                  <div className="text-base font-bold text-slate-900">{config.startingPrice}</div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                    Starting From
                  </div>
                </div>
                <div className="border-l border-slate-200/70">
                  <div className="text-base font-bold text-sky-700">{config.timeline}</div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                    Timeline
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What We Offer */}
      <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-200/70">
        <div className="max-w-7xl mx-auto">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
              Capabilities
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold text-[#07212B] tracking-[-0.03em]">
              What We Offer
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {config.what.map((w, idx) => {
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
                  key={w.title}
                  className={`group flex flex-col justify-between p-7 rounded-2xl hover:-translate-y-0.5 ${cardVariant}`}
                >
                  <div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold mb-4 ${pillTone}`}
                    >
                      {w.price}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 mb-3">{w.title}</h3>
                    <p className="text-slate-600 text-sm leading-relaxed mb-6">{w.desc}</p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200/70">
                    <span className="text-xs font-mono text-slate-500">Scope</span>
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

      {/* Stats */}
      <section className="relative py-20 px-5 md:px-8 z-10 border-t border-slate-200/70">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
              Delivery Parameters
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]">
              Scope &amp; Timeline
            </h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl porcelain-sky divide-x divide-y md:divide-y-0 divide-slate-200/70 overflow-hidden">
            {config.stats.map(({ value, label }, idx) => (
              <div key={label} className="p-7 flex flex-col items-center text-center">
                <div
                  className={`p-2.5 rounded-xl border mb-4 ${
                    idx % 3 === 0
                      ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                      : idx % 3 === 1
                        ? 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700'
                        : 'bg-amber-100/90 border-amber-200/80 text-amber-700'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-[#07212B] mb-1 tracking-tight">
                  {value}
                </div>
                <div className="text-slate-600 text-xs">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 px-5 md:px-8 z-10">
        <div className="max-w-3xl mx-auto text-center p-10 sm:p-14 rounded-3xl porcelain-sky">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] mb-4">
            Ready to Get Started?
          </h2>
          <p className="text-slate-600 mb-8 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
            Get a free 30-minute consultation. We&apos;ll discuss your specific needs and provide a
            custom quote within 24 hours.
          </p>
          <Link
            href="/contact"
            className="aurora-btn inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold"
          >
            Book Free Consultation <ArrowRight className="w-4 h-4" />
          </Link>
          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Free consultation
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" /> Custom quote in 24hrs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" /> No hidden fees
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" /> 30-day support
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
