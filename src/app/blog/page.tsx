import { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ArrowUpRight, BookOpen } from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Blog — AI Guides, Pricing & Tutorials',
  description:
    'The Astras AI blog — practical guides on AI websites, mobile apps, AI agents, digital marketing, and startup growth in India.',
  keywords: [
    'AI blog India',
    'AI agency blog Bangalore',
    'AI website tutorial India',
    'AI agent guide',
    'digital marketing AI blog',
    'startup AI India',
  ],
  alternates: { canonical: `${domain}/blog` },
  openGraph: {
    title: 'Blog — Astras AI | AI Insights & Guides',
    description:
      "Practical AI tutorials, guides, and pricing breakdowns from Bangalore's AI agency.",
    url: `${domain}/blog`,
    locale: 'en_IN',
    images: [{ url: `${domain}/opengraph-image`, width: 1200, height: 630, alt: 'Astras AI Blog' }],
  },
};

const posts = [
  {
    slug: 'ai-website-cost-india',
    title: 'How Much Does an AI Website Cost in India? (2026 Complete Guide)',
    excerpt:
      'A transparent breakdown of AI website development costs in India — from ₹15,000 (~$162 USD) Starter sites to ₹1,20,000+ (~$1,298+ USD) Enterprise platforms.',
    category: 'Web Development',
    readTime: '3 min read',
    date: 'May 30, 2026',
    image: '/services/web_dev_porcelain_v2.webp',
  },
  {
    slug: 'what-is-an-ai-agent',
    title: 'What is an AI Agent? How It Can Transform Your Business in 2026',
    excerpt:
      'A plain-English explanation of AI agents — what they are, how they work, and real examples of how Indian businesses are saving 10+ hours per week with custom AI automation.',
    category: 'AI Agents',
    readTime: '3 min read',
    date: 'May 28, 2026',
    image: '/services/ai_agents_porcelain_v2.webp',
  },
  {
    slug: 'best-ai-agencies-bangalore',
    title: 'How to Choose an AI Agency in Bangalore (2026 Buyer Guide)',
    excerpt:
      'A practical breakdown of the 3 types of AI development partners in Bangalore, typical budgets, and what to evaluate before hiring.',
    category: 'Industry',
    readTime: '3 min read',
    date: 'May 25, 2026',
    image: '/assets/3d/global_innovation.webp',
  },
  {
    slug: 'nextjs-vs-wordpress-ai-websites',
    title: 'Next.js vs WordPress for AI Websites: Which Should You Choose in 2026?',
    excerpt:
      'A technical and practical comparison of Next.js and WordPress for building AI-powered websites. Speed, SEO, cost, and maintenance — everything you need to decide.',
    category: 'Web Development',
    readTime: '3 min read',
    date: 'May 22, 2026',
    image: '/assets/3d/lightning_ux.webp',
  },
  {
    slug: 'startup-mvp-with-ai-30-days',
    title: 'How to Build a Startup MVP with AI in 30 Days (Step-by-Step)',
    excerpt:
      'The exact process Astras AI uses to take a startup from idea to investor-ready MVP in 30 days. Includes tech stack choices, common mistakes, and cost estimates.',
    category: 'Startups',
    readTime: '3 min read',
    date: 'May 18, 2026',
    image: '/services/ai_mvp_porcelain_v2.webp',
  },
  {
    slug: 'flutter-vs-react-native-ai-apps',
    title: 'Flutter vs React Native for AI Mobile Apps in 2026 — Which is Better?',
    excerpt:
      "A detailed technical comparison of Flutter and React Native for building AI-powered mobile apps. Performance benchmarks, AI library support, and Astras AI's recommendation.",
    category: 'Mobile Development',
    readTime: '3 min read',
    date: 'May 15, 2026',
    image: '/services/app_dev_porcelain_v2.webp',
  },
];

export default function BlogPage() {
  const featured = posts[0];
  const others = posts.slice(1);

  return (
    <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Blog', href: '/blog' },
        ]}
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
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Blog' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Insights &amp; Guides
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#07212B]">
            AI Insights &amp;{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">Expert Guides</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            Practical AI engineering guides, pricing breakdowns, and strategic playbooks curated by
            the Astras AI team.
          </p>
        </div>

        {/* Featured Article */}
        <Link
          href={`/blog/${featured.slug}`}
          className="group mb-12 rounded-3xl porcelain-sky overflow-hidden block hover:-translate-y-0.5"
        >
          <div className="grid lg:grid-cols-12">
            <div className="lg:col-span-6 relative min-h-[280px] overflow-hidden bg-slate-900">
              <Image
                src={featured.image}
                alt={featured.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover group-hover:scale-105 transition-transform duration-700"
              />
            </div>
            <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center gap-4">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                <span className="px-3 py-1 rounded-full bg-sky-100/90 border border-sky-200/80 text-sky-700 font-semibold">
                  Featured · {featured.category}
                </span>
                <span className="text-slate-500">{featured.readTime}</span>
                <span className="text-slate-500">{featured.date}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 group-hover:text-sky-700 transition-colors leading-snug tracking-tight">
                {featured.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {featured.excerpt}
              </p>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 pt-1">
                Read Article{' '}
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </div>
        </Link>

        {/* Article Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {others.map((post, idx) => {
            const cardVariant =
              idx % 3 === 0
                ? 'porcelain-sky'
                : idx % 3 === 1
                  ? 'porcelain-mint'
                  : 'porcelain-amber';
            const tagTone =
              idx % 3 === 0
                ? 'bg-sky-100/90 border-sky-200/80 text-sky-700'
                : idx % 3 === 1
                  ? 'bg-emerald-100/90 border-emerald-200/80 text-emerald-700'
                  : 'bg-amber-100/90 border-amber-200/80 text-amber-800';
            const linkTone =
              idx % 3 === 0
                ? 'text-sky-600'
                : idx % 3 === 1
                  ? 'text-emerald-600'
                  : 'text-amber-600';
            return (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className={`group flex flex-col rounded-2xl overflow-hidden hover:-translate-y-0.5 ${cardVariant}`}
              >
                <div className="relative aspect-[16/9.5] overflow-hidden border-b border-slate-200/70 bg-slate-900">
                  <Image
                    src={post.image}
                    alt={post.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <span
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border text-[10px] font-mono font-semibold shadow-sm ${tagTone}`}
                  >
                    {post.category}
                  </span>
                </div>

                <div className="p-6 flex flex-col flex-1 gap-3">
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-sky-700 transition-colors leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3 flex-1">
                    {post.excerpt}
                  </p>
                  <div className="pt-4 mt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>
                      {post.readTime} · {post.date}
                    </span>
                    <ArrowUpRight className={`w-4 h-4 ${linkTone}`} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Subscribe Callout */}
        <div className="mt-16 text-center p-8 rounded-2xl porcelain-mint max-w-2xl mx-auto">
          <p className="text-sm text-slate-600 flex items-center justify-center gap-2 flex-wrap">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>New engineering guides published regularly.</span>
            <a
              href="mailto:services@astrasai.in"
              className="text-emerald-700 hover:text-emerald-800 font-semibold underline underline-offset-4"
            >
              Contact us for topic requests
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
