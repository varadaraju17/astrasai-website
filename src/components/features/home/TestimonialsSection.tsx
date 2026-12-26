import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Globe, MapPin } from 'lucide-react';
import { SOCIAL_LINKS } from '@/data/siteData';
import { liveProjects } from '@/content/caseStudies';

export default function TestimonialsSection() {
  return (
    <section className="relative z-10 border-t border-slate-200/80 py-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-3">
              Verified Live Client Work
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-[#07212B]">
              Shipped for{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">
                Real Businesses
              </span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 self-start md:self-auto">
            <a
              href={SOCIAL_LINKS.googleBusinessProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-emerald-700 hover:text-slate-900 inline-flex items-center gap-1 transition-colors"
            >
              Google Reviews <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <Link
              href="/case-studies"
              className="text-xs font-semibold text-sky-700 hover:text-slate-900 inline-flex items-center gap-1 transition-colors"
            >
              Explore Case Studies <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Verified Live Client Spotlights */}
        <div className="grid md:grid-cols-2 gap-5">
          {liveProjects.map((project, idx) => {
            const cardVariant = idx % 2 === 0 ? 'porcelain-sky' : 'porcelain-mint';
            const pillTone =
              idx % 2 === 0
                ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                : 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700';
            const anchorId = `case-study-${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
            return (
              <article
                key={project.url}
                className={`group p-7 rounded-2xl flex flex-col justify-between gap-5 hover:-translate-y-0.5 ${cardVariant}`}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold ${pillTone}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Live Client Project
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {project.displayUrl}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                      {project.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-600" />
                        {project.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5 text-amber-600" />
                        {project.sector}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{project.summary}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {project.highlights.map((item) => (
                      <span
                        key={item}
                        className="px-2.5 py-1 rounded-md bg-white/90 border border-slate-200/80 text-[11px] font-medium text-slate-700"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href={`/case-studies#${anchorId}`}
                    className="text-xs font-semibold text-sky-700 hover:text-slate-900 transition-colors"
                  >
                    View case study →
                  </Link>
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-petrol inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Visit Live Site <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
