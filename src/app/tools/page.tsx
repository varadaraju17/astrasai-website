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
  accent: string;
  preview: string[];
}> = [
  {
    name: 'Unified AI Agent Hub',
    category: 'Command Workspace',
    status: 'Live',
    href: '/agent',
    desc: 'One intelligent command center routing requests to the right workspace with structured cards and execution traces.',
    kind: 'agent',
    accent: 'text-indigo-700',
    preview: ['Smart intent routing', 'Structured cards', 'Execution trace'],
  },
  {
    name: 'Live AI Website Builder',
    category: 'Design & Code',
    status: 'Live',
    href: '/demo-preview',
    desc: 'Generate responsive single-page HTML5 websites with logo upload, brand reference import, and instant export.',
    kind: 'builder',
    accent: 'text-cyan-700',
    preview: ['Logo upload', 'Brand import', 'HTML5 export'],
  },
  {
    name: 'Astras Document Studio',
    category: 'Documents & Data',
    status: 'Ready',
    href: '/tools/doc-studio',
    desc: 'Transform notes, CSVs, or uploaded images into watermark-free PDF, Excel, Word, PowerPoint, and Markdown files.',
    kind: 'docs',
    accent: 'text-pink-700',
    preview: ['Image preview', 'PDF & XLSX', 'DOCX & PPTX'],
  },
  {
    name: 'AI Image Studio',
    category: 'Visual Creation',
    status: 'Ready',
    href: '/tools/image-studio',
    desc: 'Generate studio-quality ad visuals, product photography, and Story backdrops — then send straight to Poster Designer.',
    kind: 'brand',
    accent: 'text-indigo-700',
    preview: ['Auto-enhance', '4 ratios', 'Poster handoff'],
  },
  {
    name: 'Creative & Marketing Studio',
    category: 'Growth & Design',
    status: 'Ready',
    href: '/tools/marketing-studio',
    desc: 'Design Instagram posters, feed ads, Stories, and banners — plus build campaigns, funnels, ad copy, and 30-day calendars.',
    kind: 'brand',
    accent: 'text-cyan-700',
    preview: ['Poster designer', '30-day calendar', 'PDF & XLSX'],
  },
  {
    name: 'Technical SEO & Brand Snapshot',
    category: 'Growth Intelligence',
    status: 'Ready',
    href: '/tools/seo-snapshot',
    desc: 'Run a 10-check technical SEO audit with score diagnostics and inspect how leading AI assistants mention your brand.',
    kind: 'seo',
    accent: 'text-emerald-700',
    preview: ['Score ring', '10 checks', 'AI visibility'],
  },
  {
    name: 'Astras Voice Studio',
    category: 'Audio Intelligence',
    status: 'Ready',
    href: '/tools/voice-studio',
    desc: 'Record or upload audio for clean transcripts and action items, or convert scripts into neural MP3 narration.',
    kind: 'voice',
    accent: 'text-violet-700',
    preview: ['Mic record', 'Summaries', 'Neural MP3'],
  },
  {
    name: 'Private Invoice & Spend Auditor',
    category: 'Finance Operations',
    status: 'Ready',
    href: '/tools/invoice-auditor',
    desc: 'Detect duplicate charges, price spikes, and recurring subscriptions privately inside your browser.',
    kind: 'invoice',
    accent: 'text-emerald-700',
    preview: ['On-device only', 'Spike alerts', 'Inquiry draft'],
  },
  {
    name: 'Claim Evidence Kit',
    category: 'Research & Trust',
    status: 'Ready',
    href: '/tools/claim-evidence',
    desc: 'Isolate verbatim checkable statements, framing signals, and direct primary-source verification links.',
    kind: 'evidence',
    accent: 'text-amber-700',
    preview: ['Exact quotes', 'Risk framing', 'Source links'],
  },
  {
    name: 'URL Inspector',
    category: 'Web Intelligence',
    status: 'Live',
    href: '/tools/url-inspector',
    desc: 'Extract title, meta description, heading outline, navigation links, and brand hex colors from any public URL.',
    kind: 'brand',
    accent: 'text-cyan-700',
    preview: ['SERP preview', 'Color palette', 'Nav outline'],
  },
  {
    name: 'Custom RAG Chatbot Sandbox',
    category: 'Enterprise Knowledge AI',
    status: 'Ready',
    href: '/tools/rag-sandbox',
    desc: 'Upload FAQs or product docs in your browser to test a grounded AI support agent with exact source citations.',
    kind: 'rag',
    accent: 'text-blue-700',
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
            <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A] leading-[1.06]">
              Purpose-built AI workspaces for <span className="aurora-text">modern teams</span>
            </h1>
            <p className="text-base text-[#475569] leading-relaxed">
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
          {TOOLS.map((tool) => {
            const isLive = tool.status === 'Live';
            return (
              <Link
                key={tool.name}
                href={tool.href}
                className={`group relative rounded-[24px] overflow-hidden flex transition-all duration-300 hover:-translate-y-1 ${
                  isLive
                    ? 'p-[1.5px] aurora-card-frame shadow-[0_24px_65px_-16px_rgba(79,70,229,0.3)]'
                    : 'ent-panel-interactive'
                }`}
              >
                <div
                  className={`relative w-full p-6 flex flex-col justify-between gap-5 ${
                    isLive ? 'rounded-[22.5px] bg-[#F8FAFC]' : ''
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-12 h-12 rounded-2xl border border-slate-900/[0.1] bg-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center group-hover:scale-105 transition-transform">
                        <StudioMark kind={tool.kind} className="w-7 h-7" />
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.08em] ${
                          isLive
                            ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-400/30'
                            : tool.status === 'Ready'
                              ? 'bg-blue-500/15 text-blue-700 border border-blue-400/25'
                              : 'bg-slate-900/[0.03] text-[#475569] border border-slate-900/[0.08]'
                        }`}
                      >
                        {isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                        {tool.status}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#475569]">
                        {tool.category}
                      </p>
                      <h2 className="text-lg font-bold text-[#0F172A] group-hover:text-[#0F172A] tracking-tight">
                        {tool.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{tool.desc}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tool.preview.map((chip) => (
                        <span
                          key={chip}
                          className="px-2 py-0.5 rounded-md border border-slate-900/[0.08] bg-white/80 text-[10px] font-medium text-[#334155]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-900/[0.08] flex items-center justify-between">
                    <span className={`text-xs font-semibold ${tool.accent}`}>
                      {isLive ? 'Open Workspace' : tool.status === 'Ready' ? 'Open Studio' : 'Learn More'}
                    </span>
                    <ArrowUpRight className={`w-4 h-4 ${tool.accent} group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform`} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
