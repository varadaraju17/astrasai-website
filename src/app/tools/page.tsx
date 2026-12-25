import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Bot, FileText, Gauge, Globe, Mic, Palette, Sparkles, Target } from 'lucide-react';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Lab — AI & ML Tools',
  description:
    'Explore Astras AI Lab: Live AI Website Preview, SEO grader, brand kit generator, proposal builder, and ML tools for startups and businesses.',
  pathname: '/tools',
});

const TOOLS = [
  {
    name: 'Unified AI Agent Hub',
    status: 'Live',
    href: '/agent',
    desc: 'One intelligent command workspace that routes every request to the right studio with transparent execution traces.',
    icon: Sparkles,
    accent: 'border-indigo-400/35 bg-indigo-500/10 text-indigo-300',
    linkText: 'text-indigo-300',
  },
  {
    name: 'Live AI Website Preview',
    status: 'Live',
    href: '/demo-preview',
    desc: 'Generate a responsive single-page HTML5 website concept with logo upload, brand reference import, and code export.',
    icon: Globe,
    accent: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-300',
    linkText: 'text-cyan-300',
  },
  {
    name: 'Technical SEO & Brand Snapshot',
    status: 'Ready',
    href: '/tools/seo-snapshot',
    desc: 'Run an instant technical SEO audit on any URL and check how leading AI assistants mention your brand.',
    icon: Gauge,
    accent: 'border-blue-400/35 bg-blue-500/10 text-blue-300',
    linkText: 'text-blue-300',
  },
  {
    name: 'Private Invoice & Spend Auditor',
    status: 'Ready',
    href: '/tools/invoice-auditor',
    desc: 'Audit expense CSVs right in your browser for duplicate charges, price spikes, and recurring spend — data never leaves your device.',
    icon: Target,
    accent: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300',
    linkText: 'text-emerald-300',
  },
  {
    name: 'Astras Document Studio',
    status: 'Ready',
    href: '/tools/doc-studio',
    desc: 'Transform notes, CSV files, or images into clean, watermark-free PDF, Excel, Word, PowerPoint, and Markdown files.',
    icon: FileText,
    accent: 'border-pink-400/35 bg-pink-500/10 text-pink-300',
    linkText: 'text-pink-300',
  },
  {
    name: 'Claim Evidence Kit',
    status: 'Ready',
    href: '/tools/claim-evidence',
    desc: 'Isolate verbatim checkable statements, framing signals, and direct verification links from articles or transcripts.',
    icon: Palette,
    accent: 'border-amber-400/35 bg-amber-500/10 text-amber-300',
    linkText: 'text-amber-300',
  },
  {
    name: 'Astras Voice Studio',
    status: 'Ready',
    href: '/tools/voice-studio',
    desc: 'Record or upload audio for clean transcripts and action items, or turn scripts into natural speech and downloadable MP3s.',
    icon: Mic,
    accent: 'border-violet-400/35 bg-violet-500/10 text-violet-300',
    linkText: 'text-violet-300',
  },
  {
    name: 'Custom RAG Chatbot Sandbox',
    status: 'Planned',
    href: '/services/ai-agents',
    desc: 'Upload your FAQs or product docs to test a grounded AI support agent before deploying it to your site or WhatsApp.',
    icon: Bot,
    accent: 'border-violet-400/35 bg-violet-500/10 text-violet-300',
    linkText: 'text-violet-300',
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
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-pink-400/50">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#090D18]/95 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2E8F0]">
              <Sparkles className="w-3 h-3 text-cyan-300" />
              Astras AI Lab
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            AI &amp; ML tools built for <span className="aurora-text">real business growth</span>
          </h1>
          <p className="text-base text-[#94A3B8] leading-relaxed">
            Sign in to access live AI workspaces, save your outputs, and explore new capabilities
            as they launch.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isLive = tool.status === 'Live';
            return (
              <Link
                key={tool.name}
                href={tool.href}
                className={`group relative rounded-[24px] overflow-hidden flex transition-all duration-300 hover:-translate-y-1 ${
                  isLive
                    ? 'p-[1.5px] bg-gradient-to-br from-cyan-400 via-indigo-500 to-pink-500 shadow-[0_20px_60px_rgba(99,102,241,0.22)]'
                    : 'border border-white/[0.09] hover:border-white/[0.2]'
                }`}
              >
                <div className="relative w-full rounded-[22.5px] bg-[#0B101C] p-6 flex flex-col justify-between gap-5">
                  {!isLive && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 left-0 right-0 h-px aurora-top-line opacity-30 group-hover:opacity-80 transition-opacity"
                    />
                  )}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${tool.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          isLive
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                            : tool.status === 'Coming Next'
                              ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                              : 'bg-white/[0.05] text-[#94A3B8] border border-white/[0.08]'
                        }`}
                      >
                        {tool.status}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="text-lg font-bold text-[#F8FAFC] group-hover:text-white transition-colors">
                        {tool.name}
                      </h2>
                      <p className="text-sm text-[#94A3B8] leading-relaxed">{tool.desc}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${tool.linkText}`}
                  >
                    {isLive ? 'Open Workspace' : tool.status === 'Ready' ? 'Open Studio' : 'Learn More'}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
