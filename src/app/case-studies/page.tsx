import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Globe, MapPin, Clock } from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { caseStudies, liveProjects } from '@/content/caseStudies';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Case Studies & Live Projects',
  description:
    "Explore Astras AI's live client websites and case studies. See how we've helped startups and enterprises in Bangalore and across India grow with AI.",
  keywords: [
    'Astras AI case studies',
    'AI agency results India',
    'AI website success stories',
    'AI agent ROI',
    'digital marketing case study Bangalore',
    'startup AI transformation',
  ],
  alternates: { canonical: `${domain}/case-studies` },
  openGraph: {
    title: 'Case Studies & Live Projects — Astras AI',
    description: 'Explore live websites and AI transformation stories built by Astras AI.',
    url: `${domain}/case-studies`,
    locale: 'en_IN',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Astras AI Case Studies & Live Projects',
      },
    ],
  },
};

export default function CaseStudiesPage() {
  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Astras AI Live Client Projects',
    itemListElement: liveProjects.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: p.name,
      url: p.url,
      description: p.summary,
    })),
  };

  return (
    <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Case Studies', href: '/case-studies' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListSchema) }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
          filter: 'blur(60px)',
        }}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Case Studies' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 text-emerald-700 text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Verified Outcomes
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#07212B]">
            Real Results for{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">
              Real Businesses
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            We don&apos;t just ship code — we deliver measurable business outcomes across India and
            global markets.
          </p>
        </div>

        {/* Verified Facts Ribbon */}
        <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl porcelain-sky gap-px bg-slate-200/80 overflow-hidden mb-20">
          {[
            { value: '2', label: 'Verified Live Client Sites' },
            { value: '11', label: 'Live AI Studios' },
            { value: '2025', label: 'Founded in Bengaluru' },
            { value: 'INR / USD', label: 'Transparent Pricing' },
          ].map(({ value, label }) => (
            <div key={label} className="text-center p-7 bg-white/95">
              <div className="text-3xl font-bold text-[#07212B] mb-1 tracking-tight">{value}</div>
              <div className="text-slate-600 text-xs">{label}</div>
            </div>
          ))}
        </div>

        {/* Featured Live Projects */}
        <section aria-labelledby="live-projects-heading" className="mb-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-2">
                01 · Production Showcase
              </p>
              <h2
                id="live-projects-heading"
                className="text-2xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]"
              >
                Featured Live Projects
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-sm">
              Explore live client websites built by Astras AI directly in your browser.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {liveProjects.map((project, idx) => (
              <article
                key={project.url}
                className={`group rounded-2xl overflow-hidden flex flex-col hover:-translate-y-0.5 ${
                  idx % 2 === 0 ? 'porcelain-sky' : 'porcelain-mint'
                }`}
              >
                <div className="p-7 sm:p-8 flex flex-col justify-between gap-6 flex-1">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        {project.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`px-3 py-1 rounded-full border text-[11px] font-mono font-semibold ${
                              idx % 2 === 0
                                ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                                : 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700'
                            }`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Live
                      </span>
                    </div>

                    <div>
                      <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-1.5">
                        {project.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-sky-600" /> {project.location}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-amber-600" /> {project.sector}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed">{project.summary}</p>

                    <ul className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70">
                      {project.highlights.map((item) => (
                        <li key={item} className="text-xs text-slate-700 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/70">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono text-slate-500">{project.displayUrl}</span>
                      <a
                        href={`#case-study-${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                        className="text-xs font-semibold text-sky-700 hover:underline"
                      >
                        Read breakdown ↓
                      </a>
                    </div>
                    <a
                      href={project.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-petrol inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold"
                    >
                      Visit Live Site <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Case Studies */}
        <div className="mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-2">
            02 · Client Outcomes
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]">
            Transformation Case Studies
          </h2>
        </div>
        <div className="space-y-8">
          {caseStudies.map((cs, i) => {
            const anchorId = cs.liveUrl
              ? `case-study-${cs.client
                  .split(' — ')[0]
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')}`
              : undefined;
            return (
              <article
                key={cs.client}
                id={anchorId}
                className={`scroll-mt-24 rounded-2xl overflow-hidden ${
                  i % 3 === 0 ? 'porcelain-sky' : i % 3 === 1 ? 'porcelain-mint' : 'porcelain-amber'
                }`}
              >
                <div className="p-7 sm:p-9 border-b border-slate-200/70 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {cs.tags.map((tag) => (
                        <span
                          key={tag}
                          className={`px-3 py-1 rounded-full border text-[11px] font-mono font-semibold ${
                            i % 3 === 0
                              ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                              : i % 3 === 1
                                ? 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700'
                                : 'bg-amber-100/90 border-amber-200/80 text-amber-800'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      {cs.client}
                    </h3>
                  </div>
                  <div className="flex flex-wrap md:flex-col gap-3 md:gap-1.5 text-xs text-slate-500 md:text-right shrink-0">
                    <span className="inline-flex md:justify-end items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-sky-600" /> {cs.industry}
                    </span>
                    {cs.liveUrl ? (
                      <span className="inline-flex md:justify-end items-center gap-1.5 font-mono text-emerald-700 font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Live Production Site
                      </span>
                    ) : cs.timeline ? (
                      <span className="inline-flex md:justify-end items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> Delivered in {cs.timeline}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="p-7 sm:p-9 space-y-8">
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-2.5">
                      <h3 className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-[0.18em]">
                        {cs.liveUrl ? 'Project Brief' : 'The Challenge'}
                      </h3>
                      <p className="text-sm text-slate-700 leading-relaxed">{cs.challenge}</p>
                    </div>
                    <div className="space-y-2.5">
                      <h3 className="text-[11px] font-mono font-semibold text-sky-700 uppercase tracking-[0.18em]">
                        Our Solution
                      </h3>
                      <p className="text-sm text-slate-700 leading-relaxed">{cs.solution}</p>
                    </div>
                  </div>

                  {cs.deliverables && cs.deliverables.length > 0 && (
                    <div className="pt-6 border-t border-slate-200/70 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-[11px] font-mono font-semibold text-emerald-700 uppercase tracking-[0.18em]">
                          Verified Scope &amp; Deliverables
                        </h3>
                        {cs.liveUrl && (
                          <a
                            href={cs.liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-petrol inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                          >
                            Visit {cs.displayUrl || 'Live Site'}{' '}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {cs.deliverables.map((item) => (
                          <div
                            key={item}
                            className="p-4 rounded-xl bg-white/90 border border-slate-200/80 shadow-sm flex items-start gap-2.5"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                            <span className="text-xs font-medium text-slate-800 leading-relaxed">
                              {item}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {cs.results && cs.results.length > 0 && (
                    <div className="pt-6 border-t border-slate-200/70">
                      <h3 className="text-[11px] font-mono font-semibold text-emerald-700 uppercase tracking-[0.18em] mb-4">
                        Measurable Results
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {cs.results.map((r) => (
                          <div
                            key={r.metric}
                            className="p-4 rounded-xl bg-white/90 border border-slate-200/80 shadow-sm"
                          >
                            <div className="text-[10px] font-mono text-slate-500 mb-2 uppercase tracking-wider">
                              {r.metric}
                            </div>
                            <div className="text-xs text-slate-500 mb-0.5">
                              Before: <span className="text-slate-700">{r.before}</span>
                            </div>
                            <div className="text-xs text-slate-500 mb-2">
                              After: <span className="text-slate-900 font-medium">{r.after}</span>
                            </div>
                            <div className="text-lg font-bold text-[#0C7C92]">{r.change}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* CTA */}
        <div className="mt-20 text-center p-10 sm:p-14 rounded-3xl porcelain-sky">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] mb-4">
            Ready to be our next success story?
          </h2>
          <p className="text-slate-600 mb-8 text-sm sm:text-base max-w-xl mx-auto">
            Book a free 30-minute consultation and let&apos;s map what&apos;s possible for your
            business.
          </p>
          <div className="flex flex-wrap gap-3.5 justify-center">
            <Link
              href="/contact"
              className="aurora-btn px-7 py-3.5 rounded-full font-semibold text-sm inline-flex items-center gap-2"
            >
              Start Your Project <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing"
              className="px-7 py-3.5 rounded-full border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-800 transition-colors font-medium text-sm shadow-sm"
            >
              View Pricing
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
