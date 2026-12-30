import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ShieldGovernancePanel from '@/components/features/shield/ShieldGovernancePanel';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Shield — Governance Console',
  description:
    'Manage versioned privacy consent, DPDP Rule 14 rights and erasure receipts, and Rule 7 72-hour breach response drills.',
  pathname: '/workspace/shield/governance',
});

export default function ShieldGovernancePage() {
  return (
    <div className="canvas-teal grid-blueprint min-h-[85vh] px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Workspace', href: '/workspace' },
          { name: 'Astras AI Shield', href: '/workspace/shield' },
          { name: 'Governance', href: '/workspace/shield/governance' },
        ]}
      />
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/workspace/shield"
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-[#67E8F9] hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Shield Overview
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#07212B] dark:text-[#ECF6F9] tracking-tight">
              Shield Governance Console
            </h1>
          </div>
        </div>
        <ShieldGovernancePanel />
      </div>
    </div>
  );
}
