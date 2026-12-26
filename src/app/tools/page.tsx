import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Lab — Enterprise AI Workspaces',
  description:
    'Explore the Astras AI product suite: Unified AI Agent Hub, Live Website Builder, Document Studio, SEO & Brand Snapshot, Voice Studio, Invoice Auditor, and Claim Evidence Kit.',
  pathname: '/tools',
});

const TOOLS: Array<{
  name: string;
  category: string;
  status: 'Live' | 'Ready' | 'Planned';
  href: string;
  desc: string;
  kind: 'agent' | 'builder' | 'seo' | 'invoice' | 'docs' | 'evidence' | 'voice' | 'brand' | 'rag';
  preview: string[];
}> = [
  {
    name: 'Unified AI Agent Hub',
    category: 'Command Workspace',
    status: 'Live',
    href: '/agent',
    desc: 'One intelligent command center routing requests to the right workspace with structured cards and execution traces.',
    kind: 'agent',
    preview: ['Smart intent routing', 'Structured cards', 'Execution trace'],
  },
  {
    name: 'Live AI Website Builder',
    category: 'Design & Code',
    status: 'Live',
    href: '/demo-preview',
    desc: 'Generate responsive single-page HTML5 websites with logo upload, brand reference import, and instant export.',
    kind: 'builder',
    preview: ['Logo upload', 'Brand import', 'HTML5 export'],
  },
  {
    name: 'Astras Document Studio',
    category: 'Documents & Data',
    status: 'Ready',
    href: '/tools/doc-studio',
    desc: 'Transform notes, CSVs, or uploaded images into watermark-free PDF, Excel, Word, PowerPoint, and Markdown files.',
    kind: 'docs',
    preview: ['Image preview', 'PDF & XLSX', 'DOCX & PPTX'],
  },
  {
    name: 'AI Image Studio',
    category: 'Visual Creation',
    status: 'Ready',
    href: '/tools/image-studio',
    desc: 'Generate studio-quality ad visuals, product photography, and Story backdrops — then send straight to Poster Designer.',
    kind: 'brand',
    preview: ['Auto-enhance', '4 ratios', 'Poster handoff'],
  },
  {
    name: 'Creative & Marketing Studio',
    category: 'Growth & Design',
    status: 'Ready',
    href: '/tools/marketing-studio',
    desc: 'Design Instagram posters, feed ads, Stories, and banners — plus build campaigns, funnels, ad copy, and 30-day calendars.',
    kind: 'brand',
    preview: ['Poster designer', '30-day calendar', 'PDF & XLSX'],
  },
  {
    name: 'Technical SEO & Brand Snapshot',
    category: 'Growth Intelligence',
    status: 'Ready',
    href: '/tools/seo-snapshot',
    desc: 'Run a 10-check technical SEO audit with score diagnostics and inspect how leading AI assistants mention your brand.',
    kind: 'seo',
    preview: ['Score ring', '10 checks', 'AI visibility'],
  },
  {
    name: 'Astras Voice Studio',
    category: 'Audio Intelligence',
    status: 'Ready',
    href: '/tools/voice-studio',
    desc: 'Record or upload audio for clean transcripts and action items, or convert scripts into neural MP3 narration.',
    kind: 'voice',
    preview: ['Mic record', 'Summaries', 'Neural MP3'],
  },
  {
    name: 'Private Invoice & Spend Auditor',
    category: 'Finance Operations',
    status: 'Ready',
    href: '/tools/invoice-auditor',
    desc: 'Detect duplicate charges, price spikes, and recurring subscriptions privately inside your browser.',
    kind: 'invoice',
    preview: ['On-device only', 'Spike alerts', 'Inquiry draft'],
  },
  {
    name: 'Claim Evidence Kit',
    category: 'Research & Trust',
    status: 'Ready',
    href: '/tools/claim-evidence',
    desc: 'Isolate verbatim checkable statements, framing signals, and direct primary-source verification links.',
    kind: 'evidence',
    preview: ['Exact quotes', 'Risk framing', 'Source links'],
  },
  {
    name: 'URL Inspector',
    category: 'Web Intelligence',
    status: 'Live',
    href: '/tools/url-inspector',
    desc: 'Extract title, meta description, heading outline, navigation links, and brand hex colors from any public URL.',
    kind: 'brand',
    preview: ['SERP preview', 'Color palette', 'Nav outline'],
  },
  {
    name: 'Custom RAG Chatbot Sandbox',
    category: 'Enterprise Knowledge AI',
    status: 'Ready',
    href: '/tools/rag-sandbox',
    desc: 'Upload FAQs or product docs in your browser to test a grounded AI support agent with exact source citations.',
    kind: 'rag',
    preview: ['Private index', 'Source chunks', 'Citations'],
  },
];

export default function ToolsPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <EnterpriseEyebrow label="Astras Product Suite" tone="indigo" />
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#07212B] leading-[1.06]">
              Purpose-built AI workspaces for{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">modern</span> teams
            </h1>
            <p className="text-base text-[#385763] leading-relaxed">
              Launch any studio directly or orchestrate them together inside the unified Agent Hub.
            </p>
          </div>
          <Link
            href="/agent"
            className="aurora-btn px-6 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2 self-start lg:self-auto shrink-0"
          >
            <StudioMark kind="agent" className="w-4 h-4" />
            Open Agent Hub
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {TOOLS.map((tool, idx) => {
            const isLive = tool.status === 'Live';
            const cardVariant =
              idx % 3 === 0
                ? 'porcelain-sky'
                : idx % 3 === 1
                  ? 'porcelain-mint'
                  : 'porcelain-amber';
            const badgeStyle =
              idx % 3 === 0
                ? 'bg-sky-100/90 text-sky-700 border-sky-200/80'
                : idx % 3 === 1
                  ? 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80'
                  : 'bg-amber-100/90 text-amber-800 border-amber-200/80';
            const linkTone =
              idx % 3 === 0
                ? 'text-sky-600 group-hover:text-sky-700'
                : idx % 3 === 1
                  ? 'text-emerald-600 group-hover:text-emerald-700'
                  : 'text-amber-600 group-hover:text-amber-700';
            return (
              <Link
                key={tool.name}
                href={tool.href}
                className={`group relative rounded-2xl p-6 flex flex-col justify-between gap-5 hover:-translate-y-0.5 ${cardVariant}`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl border border-slate-200/80 bg-white shadow-sm flex items-center justify-center">
                      <StudioMark kind={tool.kind} className="w-6 h-6" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border ${badgeStyle}`}
                    >
                      {isLive && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                      {tool.status}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <p
                      className={`text-[10px] font-mono uppercase tracking-[0.14em] font-semibold ${linkTone}`}
                    >
                      {tool.category}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight">{tool.name}</h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{tool.desc}</p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tool.preview.map((chip) => (
                      <span
                        key={chip}
                        className="px-2 py-0.5 rounded-md border border-slate-200/80 bg-white/90 text-[10px] font-medium text-slate-700"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200/70 flex items-center justify-between">
                  <span className={`text-xs font-semibold ${linkTone}`}>
                    {isLive
                      ? 'Open Workspace'
                      : tool.status === 'Ready'
                        ? 'Open Studio'
                        : 'Learn More'}
                  </span>
                  <ArrowUpRight
                    className={`w-4 h-4 ${linkTone} group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform`}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
