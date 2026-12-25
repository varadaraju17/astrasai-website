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
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] opacity-[0.17]"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
          filter: 'blur(80px)',
        }}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Case Studies' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Verified Outcomes
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#0F172A]">
            Real Results for <span className="aurora-text">Real Businesses</span>
          </h1>

          <p className="text-base sm:text-lg text-[#475569] leading-relaxed">
            We don&apos;t just ship code — we deliver measurable business outcomes across India and
            global markets.
          </p>
        </div>

        {/* Stats Ribbon */}
        <div className="grid grid-cols-2 md:grid-cols-4 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] divide-x divide-y md:divide-y-0 divide-slate-900/[0.08] overflow-hidden mb-20">
          {[
            { value: '50+', label: 'Projects Delivered' },
            { value: '3×', label: 'Avg. Lead Increase' },
            { value: '60%', label: 'Avg. Cost Reduction' },
            { value: '4.9★', label: 'Client Rating' },
          ].map(({ value, label }) => (
            <div key={label} className="text-center p-7">
              <div className="text-3xl font-bold text-[#0F172A] mb-1 tracking-tight">{value}</div>
              <div className="text-[#475569] text-xs">{label}</div>
            </div>
          ))}
        </div>

        {/* Featured Live Projects */}
        <section aria-labelledby="live-projects-heading" className="mb-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-2">
                01 · Production Showcase
              </p>
              <h2
                id="live-projects-heading"
                className="text-2xl sm:text-4xl font-bold text-[#0F172A] tracking-[-0.03em]"
              >
                Featured Live Projects
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#475569] max-w-sm">
              Explore live client websites built by Astras AI directly in your browser.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {liveProjects.map((project) => (
              <article
                key={project.url}
                className="group rounded-[26px] border border-[#3B82F6]/30 bg-[#F3F5FA] p-7 sm:p-8 flex flex-col justify-between gap-6 hover:border-[#60A5FA]/60 transition-all shadow-[0_24px_70px_rgba(59,130,246,0.08)]"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      {project.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-3 py-1 rounded-full bg-[#3B82F6]/[0.12] border border-[#3B82F6]/30 text-[#4F46E5] text-[11px] font-mono"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Live
                    </span>
                  </div>

                  <div>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight mb-1.5">
                      {project.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#2563EB]" /> {project.location}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#2563EB]" /> {project.sector}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-[#334155] leading-relaxed">{project.summary}</p>

                  <ul className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-slate-900/[0.08]">
                    {project.highlights.map((item) => (
                      <li key={item} className="text-xs text-[#334155] flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-900/[0.08]">
                  <span className="text-xs font-mono text-[#475569]">{project.displayUrl}</span>
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="aurora-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold"
                  >
                    Visit Live Site <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Case Studies */}
        <div className="mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-2">
            02 · Client Outcomes
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A] tracking-[-0.03em]">
            Transformation Case Studies
          </h2>
        </div>
        <div className="space-y-8">
          {caseStudies.map((cs, i) => (
            <article
              key={i}
              className="border border-slate-900/[0.08] bg-[#F3F5FA] rounded-[26px] overflow-hidden hover:border-[#3B82F6]/45 transition-colors"
            >
              <div className="p-7 sm:p-9 border-b border-slate-900/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {cs.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 rounded-full bg-[#3B82F6]/10 border border-[#3B82F6]/25 text-[#4F46E5] text-[11px] font-mono"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                    {cs.client}
                  </h2>
                </div>
                <div className="flex flex-wrap md:flex-col gap-3 md:gap-1.5 text-xs text-[#475569] md:text-right shrink-0">
                  <span className="inline-flex md:justify-end items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#2563EB]" /> {cs.industry}
                  </span>
                  <span className="inline-flex md:justify-end items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#2563EB]" /> Delivered in {cs.timeline}
                  </span>
                </div>
              </div>

              <div className="p-7 sm:p-9 space-y-8">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-mono font-semibold text-[#475569] uppercase tracking-[0.18em]">
                      The Challenge
                    </h3>
                    <p className="text-sm text-[#334155] leading-relaxed">{cs.challenge}</p>
                  </div>
                  <div className="space-y-2.5">
                    <h3 className="text-[11px] font-mono font-semibold text-[#2563EB] uppercase tracking-[0.18em]">
                      Our Solution
                    </h3>
                    <p className="text-sm text-[#334155] leading-relaxed">{cs.solution}</p>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-900/[0.08]">
                  <h3 className="text-[11px] font-mono font-semibold text-[#4F46E5] uppercase tracking-[0.18em] mb-4">
                    Measurable Results
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {cs.results.map((r) => (
                      <div
                        key={r.metric}
                        className="p-4 rounded-xl bg-white/70 border border-slate-900/[0.08]"
                      >
                        <div className="text-[10px] font-mono text-[#475569] mb-2 uppercase tracking-wider">
                          {r.metric}
                        </div>
                        <div className="text-xs text-[#475569] mb-0.5">
                          Before: <span className="text-[#334155]">{r.before}</span>
                        </div>
                        <div className="text-xs text-[#475569] mb-2">
                          After: <span className="text-[#0F172A] font-medium">{r.after}</span>
                        </div>
                        <div className="text-lg font-bold text-[#2563EB]">{r.change}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-20 text-center p-10 sm:p-14 rounded-[28px] border border-slate-900/[0.1] bg-[#F3F5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#0F172A] mb-4">
            Ready to be our next success story?
          </h2>
          <p className="text-[#475569] mb-8 text-sm sm:text-base max-w-xl mx-auto">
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
              className="px-7 py-3.5 rounded-full border border-slate-900/[0.1] bg-white hover:border-[#60A5FA]/50 text-[#0F172A] transition-colors font-medium text-sm"
            >
              View Pricing
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
