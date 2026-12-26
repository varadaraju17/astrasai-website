import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { BRAND } from '@/data/siteData';
import { blogPosts } from '@/content/blogPosts';
import { Sparkles } from 'lucide-react';

const domain = 'https://astrasai.in';

export async function generateStaticParams() {
  return Object.keys(blogPosts).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = Object.hasOwn(blogPosts, slug) ? blogPosts[slug] : undefined;
  if (!post) return {};

  return {
    title: post.seoTitle,
    description: post.excerpt,
    keywords: post.keywords,
    alternates: { canonical: `${domain}/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url: `${domain}/blog/${post.slug}`,
      locale: 'en_IN',
      type: 'article',
      publishedTime: post.dateIso,
      modifiedTime: post.dateIso,
      authors: [BRAND.founderLinkedIn],
      images: [{ url: `${domain}/opengraph-image`, width: 1200, height: 630, alt: post.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: [`${domain}/opengraph-image`],
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = Object.hasOwn(blogPosts, slug) ? blogPosts[slug] : undefined;
  if (!post) notFound();

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    author: {
      '@type': 'Person',
      name: BRAND.founderName,
      url: BRAND.founderLinkedIn,
      sameAs: [BRAND.founderLinkedIn],
    },
    publisher: {
      '@type': 'Organization',
      name: 'Astras AI',
      url: domain,
      logo: { '@type': 'ImageObject', url: `${domain}/logo.webp` },
    },
    datePublished: post.dateIso,
    dateModified: post.dateIso,
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${domain}/blog/${post.slug}` },
    image: `${domain}/opengraph-image`,
  };

  const faqSchema = post.faq
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: post.faq.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      }
    : null;

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Blog', href: '/blog' },
          { name: post.title, href: `/blog/${post.slug}` },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
        />
      )}

      <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
            filter: 'blur(60px)',
          }}
        />

        <div className="max-w-3xl mx-auto relative z-10">
          {/* Breadcrumbs */}
          <div className="flex justify-start mb-6">
            <Breadcrumb
              items={[
                { label: 'Home', href: '/' },
                { label: 'Blog', href: '/blog' },
                { label: post.title },
              ]}
            />
          </div>

          {/* Header */}
          <div className="mb-12">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-wider mb-6">
              <Sparkles className="w-3 h-3 text-sky-600" />
              {post.category}
            </span>
            <h1 className="font-bold tracking-[-0.03em] text-[#07212B] leading-tight mb-6 text-3xl sm:text-4xl md:text-5xl">
              {post.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-slate-500 text-xs font-mono uppercase tracking-wider mb-8">
              <a
                href={BRAND.founderLinkedIn}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-700 font-semibold hover:text-sky-700 transition-colors"
              >
                By {BRAND.founderName}
              </a>
              <span>·</span>
              <span>{post.date}</span>
              <span>·</span>
              <span>{post.readTime}</span>
            </div>
            <p className="text-base sm:text-lg text-slate-700 leading-relaxed border-l-2 border-[#0C7C92] pl-5">
              {post.excerpt}
            </p>
          </div>

          {/* Body Content */}
          <div
            className="prose-obsidian max-w-none my-12"
            dangerouslySetInnerHTML={{ __html: post.contentHtml }}
          />

          {/* Frequently Asked Questions */}
          {post.faq && post.faq.length > 0 && (
            <div className="mt-20 space-y-3">
              <h3 className="text-2xl sm:text-3xl font-bold text-[#07212B] mb-6 tracking-tight">
                Frequently Asked Questions
              </h3>
              {post.faq.map((faq, i) => (
                <details
                  key={i}
                  className={`group rounded-2xl overflow-hidden ${
                    i % 3 === 0
                      ? 'porcelain-sky'
                      : i % 3 === 1
                        ? 'porcelain-mint'
                        : 'porcelain-amber'
                  }`}
                >
                  <summary className="flex items-center justify-between p-6 cursor-pointer list-none font-semibold text-slate-900 text-sm sm:text-base">
                    <span className="pr-6">{faq.question}</span>
                    <span className="text-sky-700 text-xl shrink-0 group-open:rotate-45 transition-transform duration-200 select-none">
                      +
                    </span>
                  </summary>
                  <div className="px-6 pb-6 text-slate-600 leading-relaxed border-t border-slate-200/70 pt-4 text-sm">
                    {faq.answer}
                  </div>
                </details>
              ))}
            </div>
          )}

          {/* CTA Box */}
          <div className="mt-20 p-10 rounded-3xl porcelain-sky text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#07212B] mb-3">
              Get a Free Quote for Your Project
            </h2>
            <p className="text-slate-600 mb-7 max-w-lg mx-auto text-sm sm:text-base">
              Tell us what you need and we&apos;ll give you an exact quote within 24 hours — no
              vague estimates.
            </p>
            <Link
              href="/contact"
              className="aurora-btn inline-block px-7 py-3.5 font-semibold rounded-full text-sm"
            >
              Get Free Quote →
            </Link>
          </div>

          {/* Related Articles */}
          <div className="mt-16 pt-10 border-t border-slate-200/70">
            <h3 className="text-xl font-bold text-[#07212B] mb-6 tracking-tight">
              Related Articles
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(blogPosts)
                .filter((p) => p.slug !== post.slug)
                .slice(0, 2)
                .map((related, idx) => (
                  <Link
                    key={related.slug}
                    href={`/blog/${related.slug}`}
                    className={`group p-6 rounded-2xl block hover:-translate-y-0.5 ${
                      idx % 2 === 0 ? 'porcelain-mint' : 'porcelain-amber'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider font-semibold block mb-2 ${
                        idx % 2 === 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {related.category}
                    </span>
                    <p className="text-slate-900 group-hover:text-sky-700 transition-colors font-semibold text-sm leading-snug">
                      {related.title} →
                    </p>
                  </Link>
                ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
