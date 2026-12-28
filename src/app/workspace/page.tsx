import Link from 'next/link';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { WORKSPACE_NAV_GROUPS } from '@/data/workspaceNavData';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Enterprise AI Workspace',
  description:
    'Unified Astras AI Enterprise OS workspace for multi-tenant RBAC, free-only LLM routing, Knowledge Hub, Document Intelligence, and platform roadmap.',
  pathname: '/workspace',
});

const STATUS_STYLE = {
  live: 'bg-[#0C7C92]/10 text-[#0C7C92]',
  beta: 'bg-[#C97A1B]/10 text-[#9A5B10]',
  planned: 'bg-[#07212B]/10 text-[#3A535E]',
} as const;

export default function WorkspacePage() {
  return (
    <WorkspaceShell
      activeId="overview"
      title="Enterprise Workspace Overview"
      subtitle="Multi-tenant foundation (Phase 1) with honest module readiness status and a strict free-only inference policy (ALLOW_PAID_INFERENCE=false)."
    >
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B6470]">
            Spend Policy
          </p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-semibold text-[#07212B]">
            Free-only policy (₹0 cap)
          </p>
          <p className="mt-1 text-xs text-[#3A535E]">
            ALLOW_PAID_INFERENCE defaults to false. Paid models are blocked server-side.
          </p>
        </div>
        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B6470]">
            Tenancy &amp; RBAC
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-[#07212B]">4-Role Model</p>
          <p className="mt-1 text-xs text-[#3A535E]">
            Owner, Admin, Editor, and Viewer enforced server-side via /api/workspaces.
          </p>
        </div>
        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B6470]">
            Audit Ledger
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-[#07212B]">SHA-256 Chain</p>
          <p className="mt-1 text-xs text-[#3A535E]">
            Tamper-evident hash-chained records verified via /audit endpoint.
          </p>
        </div>
      </section>

      {WORKSPACE_NAV_GROUPS.map((group) => (
        <section
          key={group.id}
          id={group.id}
          className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-semibold text-[#07212B]">{group.title}</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {group.items.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="group rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-4 transition-colors hover:border-[#0C7C92]/40 hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#07212B] group-hover:text-[#0C7C92]">
                    {item.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_STYLE[item.status]}`}
                  >
                    {item.status} · {item.phase}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#3A535E]">{item.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section
        id="module-status"
        className="rounded-2xl border border-[#0C7C92]/25 bg-[#0C7C92]/5 p-5 sm:p-6"
      >
        <h2 className="font-display text-base font-semibold text-[#07212B]">
          Current Module Readiness &amp; Scope
        </h2>
        <p className="mt-1 text-sm text-[#3A535E]">
          Every Phase 1–6 surface is labeled by its verified runtime maturity so no simulated or
          partial feature is presented as production-live:
        </p>
        <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#3A535E]">
          <li>
            <strong className="text-[#07212B]">Live:</strong> Overview, Knowledge Hub, Document
            Intelligence, Settings, and Usage &amp; Quotas.
          </li>
          <li>
            <strong className="text-[#07212B]">Beta:</strong> AI Playground, Agent Studio, Workflow
            Studio (outbound <code className="font-mono">http_request</code> blocked/unsupported;{' '}
            <code className="font-mono">notification</code> draft-only), AI Gateway, MCP
            Integrations (stateless read-only), Evaluation Studio, Security Lab, Observability, and
            Team Management.
          </li>
          <li>
            <strong className="text-[#07212B]">Calculator / Sim:</strong> Model Engineering Lab runs
            deterministic tokenizer and VRAM/FinOps math calculators plus a clearly labeled batching
            simulation (no live GPU cluster telemetry).
          </li>
        </ul>
      </section>
    </WorkspaceShell>
  );
}
