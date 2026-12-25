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
    image: '/services/web_dev_3d.webp',
  },
  {
    slug: 'what-is-an-ai-agent',
    title: 'What is an AI Agent? How It Can Transform Your Business in 2026',
    excerpt:
      'A plain-English explanation of AI agents — what they are, how they work, and real examples of how Indian businesses are saving 10+ hours per week with custom AI automation.',
    category: 'AI Agents',
    readTime: '3 min read',
    date: 'May 28, 2026',
    image: '/services/ai_agents.webp',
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
    image: '/services/ai_mvp.webp',
  },
  {
    slug: 'flutter-vs-react-native-ai-apps',
    title: 'Flutter vs React Native for AI Mobile Apps in 2026 — Which is Better?',
    excerpt:
      "A detailed technical comparison of Flutter and React Native for building AI-powered mobile apps. Performance benchmarks, AI library support, and Astras AI's recommendation.",
    category: 'Mobile Development',
    readTime: '3 min read',
    date: 'May 15, 2026',
    image: '/services/app_dev_3d.webp',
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
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Blog' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Insights &amp; Guides
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#0F172A]">
            AI Insights &amp; <span className="aurora-text">Expert Guides</span>
          </h1>

          <p className="text-base sm:text-lg text-[#475569] leading-relaxed">
            Practical AI engineering guides, pricing breakdowns, and strategic playbooks curated by
            the Astras AI team.
          </p>
        </div>

        {/* Featured Article */}
        <Link
          href={`/blog/${featured.slug}`}
          className="group mb-12 grid lg:grid-cols-12 rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] hover:border-[#3B82F6]/50 overflow-hidden transition-all duration-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
        >
          <div className="lg:col-span-6 relative min-h-[280px] overflow-hidden bg-white">
            <Image
              src={featured.image}
              alt={featured.title}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover saturate-[0.8] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#F3F5FA] hidden lg:block" />
          </div>
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center gap-5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="px-3 py-1 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/30 text-[#4F46E5]">
                Featured · {featured.category}
              </span>
              <span className="text-[#475569]">{featured.readTime}</span>
              <span className="text-[#475569]">{featured.date}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] group-hover:text-[#4F46E5] transition-colors leading-snug tracking-tight">
              {featured.title}
            </h2>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              {featured.excerpt}
            </p>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] pt-1">
              Read Article{' '}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </div>
        </Link>

        {/* Article Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {others.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group flex flex-col rounded-[22px] border border-slate-900/[0.08] bg-[#F3F5FA] hover:border-[#3B82F6]/45 overflow-hidden transition-all duration-300"
            >
              <div className="relative aspect-[16/9.5] overflow-hidden border-b border-slate-900/[0.08] bg-white">
                <Image
                  src={post.image}
                  alt={post.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover saturate-[0.76] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/80 backdrop-blur-md border border-slate-900/[0.1] text-[10px] font-mono text-[#4F46E5]">
                  {post.category}
                </span>
              </div>

              <div className="p-6 flex flex-col flex-1 gap-3">
                <h3 className="text-lg font-bold text-[#0F172A] group-hover:text-[#4F46E5] transition-colors leading-snug">
                  {post.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed line-clamp-3 flex-1">
                  {post.excerpt}
                </p>
                <div className="pt-4 mt-2 border-t border-slate-900/[0.08] flex items-center justify-between text-[11px] font-mono text-[#475569]">
                  <span>
                    {post.readTime} · {post.date}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#2563EB]" />
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Subscribe Callout */}
        <div className="mt-16 text-center p-8 rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] max-w-2xl mx-auto">
          <p className="text-sm text-[#475569] flex items-center justify-center gap-2 flex-wrap">
            <BookOpen className="w-4 h-4 text-[#2563EB]" />
            <span>New engineering guides published regularly.</span>
            <a
              href="mailto:services@astrasai.in"
              className="text-[#2563EB] hover:text-[#4F46E5] font-semibold underline underline-offset-4"
            >
              Contact us for topic requests
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
