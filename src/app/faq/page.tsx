import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'FAQ — Pricing, Timelines & AI Agency Questions',
  description:
    "Get answers to common questions about Astras AI — Bangalore's leading AI agency. Learn about pricing, timelines, services, AI agents, and how we can help your business.",
  keywords: [
    'Astras AI FAQ', 'AI agency questions', 'AI website cost India',
    'AI agent development questions', 'Astras AI pricing', 'AI services Bangalore FAQ',
  ],
  alternates: { canonical: `${domain}/faq` },
  openGraph: {
    title: 'FAQ — Astras AI | AI Agency Questions Answered',
    description:
      'Common questions about AI websites, apps, agents, and digital marketing services from Astras AI in Bangalore.',
    url: `${domain}/faq`,
    locale: 'en_IN',
  },
};

const faqs = [
  {
    q: 'What is Astras AI and what services do you offer?',
    a: "Astras AI is Bangalore's leading AI-powered technology agency. We offer AI-powered website development, mobile app development (Flutter & React Native), custom AI agent development, business automation, AI-enhanced digital marketing (SEO, SEM, SMM), startup MVP development, and personal services like academic project support and career mentorship.",
  },
  {
    q: 'How much does an AI website cost in Bangalore?',
    a: 'Astras AI builds Starter AI websites starting from ₹15,000 (1–2 weeks), Business AI websites with chatbot and advanced SEO at ₹45,000 (3–4 weeks), and Enterprise web platforms starting at ₹1,20,000+ (6–10 weeks). All websites are built on Next.js 14 and are fully responsive.',
  },
  {
    q: 'What is an AI agent and how can it help my business?',
    a: 'An AI agent is a software system that autonomously performs tasks like answering customer queries, qualifying leads, sending follow-up emails, and syncing data 24/7. Chatbots start at ₹25,000, Smart Agents at ₹75,000, and Full Automation at ₹2,00,000+ — reducing repetitive operational costs by up to 60%.',
  },
  {
    q: 'How long does it take to build an AI-powered website?',
    a: 'Starter websites take 1–2 weeks, Business AI websites take 3–4 weeks, and Enterprise web applications take 6–10 weeks. We provide weekly progress updates and a live staging environment throughout development.',
  },
  {
    q: 'How long does it take to build a mobile app?',
    a: 'Cross-platform mobile apps start at ₹50,000 and typically launch in 4–6 weeks for basic apps, 8–12 weeks for AI-powered apps, and 16–24 weeks for enterprise super apps covering both iOS and Android from one codebase.',
  },
  {
    q: 'Does Astras AI work with startups?',
    a: 'Yes. Our AI-accelerated Startup MVP service starts at ₹50,000 and delivers investor-ready prototypes in 3–6 weeks. We have helped 15+ startups launch and win their first customers.',
  },
  {
    q: 'Is Astras AI based in Bangalore?',
    a: 'Yes. Astras AI is headquartered in Bangalore, Karnataka, India, serving startups and enterprises globally across India, the US, UK, UAE, and Singapore.',
  },
  {
    q: 'What technologies does Astras AI use?',
    a: 'We build on Next.js 14, React, TypeScript, Tailwind CSS, Flutter, React Native, Python, LangChain, and modern cloud infrastructure—integrating Groq, OpenAI, Google Gemini, and Anthropic models depending on the use case.',
  },
  {
    q: 'Can Astras AI help with SEO and digital marketing?',
    a: 'Yes. Digital marketing and technical SEO plans start from ₹12,000/month (Growth ₹30,000/month, Dominance ₹75,000/month), typically showing measurable ranking lift within 60–90 days.',
  },
  {
    q: 'What is the difference between Brahmastra AI and Sudarshana Chakra?',
    a: 'Brahmastra AI is our business-grade suite (websites, mobile apps, AI agents, marketing, automation, custom software, SEO). Sudarshana Chakra is our individual suite (academic projects from ₹3,000, ATS profile makeovers from ₹3,000, and career mentorship from ₹2,500).',
  },
  {
    q: 'What payment methods does Astras AI accept?',
    a: 'We accept UPI (Google Pay, PhonePe, Paytm), bank transfers (NEFT/RTGS/IMPS), cards, and international wire transfers. Standard terms are 50% advance and 50% upon delivery, with EMI available for larger projects.',
  },
  {
    q: 'Do you offer post-launch support and maintenance?',
    a: 'Yes. All projects include 30 days of free post-launch support (up to 3–6 months on higher tiers). Optional ongoing maintenance starts at ₹5,000/month.',
  },
];

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
};

export default function FAQPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'FAQ', href: '/faq' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
      />

      <div className="min-h-screen text-[#F5F7FB] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] opacity-[0.17]"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
            filter: 'blur(80px)',
          }}
        />

        <div className="max-w-4xl mx-auto relative z-10">
          <div className="flex justify-center mb-6">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'FAQ' }]} />
          </div>

          <div className="text-center mb-16 space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#0B101C] text-[#93C5FD] text-xs font-mono uppercase tracking-[0.16em]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
              Knowledge Base
            </div>

            <h1 className="font-bold tracking-[-0.035em] text-[#F5F7FB] leading-[1.06] text-4xl sm:text-5xl lg:text-6xl">
              Frequently Asked{' '}
              <span className="aurora-text">
                Questions
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#94A3B8] max-w-2xl mx-auto leading-relaxed">
              Clear answers on pricing, timelines, technology, and how we deliver. Need a custom
              scope?{' '}
              <Link href="/contact" className="text-[#60A5FA] hover:underline">
                Contact us
              </Link>
              .
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map(({ q, a }, i) => (
              <details
                key={i}
                className="group border border-white/[0.08] rounded-2xl bg-[#0B101C] open:border-[#3B82F6]/45 transition-colors overflow-hidden"
              >
                <summary className="flex items-center justify-between p-6 cursor-pointer list-none font-semibold text-[#F5F7FB] text-sm sm:text-base">
                  <span className="pr-6">{q}</span>
                  <ChevronDown className="w-4 h-4 text-[#60A5FA] shrink-0 group-open:rotate-180 transition-transform duration-200" />
                </summary>
                <div className="px-6 pb-6 text-[#94A3B8] leading-relaxed border-t border-white/[0.06] pt-4 text-sm">
                  {a}
                </div>
              </details>
            ))}
          </div>

          <div className="mt-20 text-center p-10 sm:p-14 rounded-[28px] border border-white/[0.1] bg-[#0B101C] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F5F7FB] mb-3">
              Still Have Questions?
            </h2>
            <p className="text-[#94A3B8] mb-7 max-w-lg mx-auto text-sm sm:text-base">
              Our engineering team replies to project inquiries quickly with transparent guidance.
            </p>
            <div className="flex flex-wrap gap-3.5 justify-center">
              <Link
                href="/contact"
                className="aurora-btn px-7 py-3.5 text-sm font-semibold rounded-full inline-flex items-center gap-2"
              >
                Contact Us <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="https://wa.me/918197489255"
                target="_blank"
                rel="noopener noreferrer"
                className="px-7 py-3.5 border border-white/[0.14] bg-[#05070E] hover:border-[#60A5FA]/50 text-[#F5F7FB] text-sm font-medium rounded-full transition-colors"
              >
                WhatsApp Us
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
