'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Play,
  Plug,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react';
import { AGENT_TEMPLATES } from '@/lib/agent/orchestrator/templates';
import { agentConfigSchema, type OrchestratorRunResult } from '@/lib/agent/orchestrator/types';

interface McpToolRow {
  name: string;
  title: string;
  description: string;
  costTier: string;
  readOnly: boolean;
}

const TOOL_OPTIONS = [
  { id: 'search_supplied_text', label: 'Local BM25 Retriever (0 tokens)' },
  { id: 'extract_claim_evidence', label: 'Claim Evidence Kit (0 tokens)' },
  { id: 'audit_seo_html', label: 'Technical SEO Analyzer (0 tokens)' },
  { id: 'audit_invoice_csv', label: 'Invoice CSV Auditor (0 tokens)' },
];

export function AgentStudioView() {
  const initial = AGENT_TEMPLATES[0];
  const [selectedId, setSelectedId] = useState(initial.id);
  const [name, setName] = useState(initial.name);
  const [instructions, setInstructions] = useState(initial.instructions);
  const [tier, setTier] = useState<'low' | 'medium' | 'high'>(initial.defaultTier);
  const [allowedTools, setAllowedTools] = useState<string[]>(initial.allowedTools);
  const [maxSteps, setMaxSteps] = useState(initial.maxSteps);
  const [tokenBudget, setTokenBudget] = useState(initial.tokenBudget);
  const [requiresApproval, setRequiresApproval] = useState(initial.requiresApprovalForActions);
  const [confidentialOnly, setConfidentialOnly] = useState(initial.confidentialOnly);
  const [task, setTask] = useState(
    'Extract verifiable claims from the supplied text and summarize key business takeaways.'
  );
  const [suppliedText, setSuppliedText] = useState(
    'According to our 2026 internal pilot notes, automation reduced repetitive triage time by 35%. Confirm pricing SLA terms before publishing.'
  );
  const [suppliedUrl, setSuppliedUrl] = useState('');
  const [suppliedHtml, setSuppliedHtml] = useState('');
  const [suppliedCsv, setSuppliedCsv] = useState('');
  const [showToolInputs, setShowToolInputs] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OrchestratorRunResult | null>(null);
  const [error, setError] = useState('');
  const [mcpTools, setMcpTools] = useState<McpToolRow[]>([]);

  useEffect(() => {
    fetch('/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { result?: { tools?: McpToolRow[] } } | null) =>
        setMcpTools(d?.result?.tools ?? [])
      )
      .catch(() => {});
  }, []);

  function loadTemplate(id: string) {
    const tpl = AGENT_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setSelectedId(tpl.id);
    setName(tpl.name);
    setInstructions(tpl.instructions);
    setTier(tpl.defaultTier);
    setAllowedTools(tpl.allowedTools);
    setMaxSteps(tpl.maxSteps);
    setTokenBudget(tpl.tokenBudget);
    setRequiresApproval(tpl.requiresApprovalForActions);
    setConfidentialOnly(tpl.confidentialOnly);
    setImportStatus('');
    setResult(null);
    setError('');
  }

  function toggleTool(toolId: string) {
    setAllowedTools((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId]
    );
  }

  async function executeRun(approvalDecision?: 'approved' | 'rejected') {
    const trimmedUrl = suppliedUrl.trim();
    if (trimmedUrl) {
      try {
        const parsedUrl = new URL(trimmedUrl);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          setError('Supplied URL must use http:// or https://.');
          return;
        }
      } catch {
        setError('Supplied URL must be a valid http(s) URL.');
        return;
      }
    }
    setRunning(true);
    setError('');
    try {
      const endpoint =
        approvalDecision && result?.runId
          ? `/api/approvals/${result.runId}/decision`
          : '/api/orchestrator/run';
      const payload =
        approvalDecision && result?.runId
          ? {
              kind: 'orchestrator',
              decision: approvalDecision,
              task,
              agent: {
                name,
                instructions,
                tier,
                allowedTools,
                maxSteps,
                tokenBudget,
                requiresApprovalForActions: requiresApproval,
                confidentialOnly,
              },
            }
          : {
              task,
              suppliedText: suppliedText.trim() || undefined,
              suppliedUrl: trimmedUrl || undefined,
              suppliedHtml: suppliedHtml.trim() || undefined,
              suppliedCsv: suppliedCsv.trim() || undefined,
              agent: {
                name,
                instructions,
                tier,
                allowedTools,
                maxSteps,
                tokenBudget,
                requiresApprovalForActions: requiresApproval,
                confidentialOnly,
              },
            };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as OrchestratorRunResult & {
        error?: string;
      };
      if (!res.ok && !data.steps) {
        setError(data.error || `Run failed (HTTP ${res.status}).`);
        return;
      }
      setResult(data);
    } catch {
      setError('Unable to reach orchestrator endpoint.');
    } finally {
      setRunning(false);
    }
  }

  function exportConfig() {
    const cfg = {
      name,
      instructions,
      tier,
      allowedTools,
      maxSteps,
      tokenBudget,
      requiresApprovalForActions: requiresApproval,
      confidentialOnly,
    };
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astras-agent-${selectedId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 64_000) {
      setError('Agent config JSON must be 64 KB or smaller.');
      return;
    }
    setError('');
    setImportStatus('');
    try {
      const rawText = await file.text();
      const rawJson: unknown = JSON.parse(rawText);
      const parsed = agentConfigSchema.safeParse(rawJson);
      if (!parsed.success) {
        setError('Invalid agent config JSON schema. Export a config to see the required fields.');
        return;
      }
      const knownTools = new Set(TOOL_OPTIONS.map((t) => t.id));
      const validTools = parsed.data.allowedTools.filter((id) => knownTools.has(id));
      setName(parsed.data.name);
      setInstructions(parsed.data.instructions);
      setTier(parsed.data.tier);
      setAllowedTools(validTools);
      setMaxSteps(parsed.data.maxSteps);
      setTokenBudget(parsed.data.tokenBudget);
      setRequiresApproval(parsed.data.requiresApprovalForActions);
      setConfidentialOnly(parsed.data.confidentialOnly);
      setResult(null);
      setImportStatus(`Imported "${parsed.data.name}" from ${file.name}.`);
    } catch {
      setError('Could not parse JSON file.');
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Bot className="h-4 w-4 text-[#0C7C92]" />
          10 Enterprise Agent Templates (Least-Privilege Defaults)
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {AGENT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => loadTemplate(tpl.id)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                selectedId === tpl.id
                  ? 'border-[#0C7C92] bg-[#0C7C92]/5'
                  : 'border-[#07212B]/10 bg-[#F7FAFB] hover:border-[#0C7C92]/35'
              }`}
            >
              <p className="text-xs font-semibold text-[#07212B]">{tpl.name}</p>
              <p className="mt-1 line-clamp-2 text-[11px] text-[#4B6470]">{tpl.description}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#3A535E]">
            Agent Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Synthesis Tier (Free-Only)
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as 'low' | 'medium' | 'high')}
              className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
            >
              <option value="low">Low (fastest, smallest quota)</option>
              <option value="medium">Medium (balanced)</option>
              <option value="high">High (reasoning pool)</option>
            </select>
          </label>
        </div>

        <label className="block text-xs font-semibold text-[#3A535E]">
          System Instructions
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <div>
          <p className="text-xs font-semibold text-[#3A535E]">Allowed Tools (Least Privilege)</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TOOL_OPTIONS.map((t) => (
              <label
                key={t.id}
                className="flex items-center gap-2 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-2 text-xs text-[#07212B]"
              >
                <input
                  type="checkbox"
                  checked={allowedTools.includes(t.id)}
                  onChange={() => toggleTool(t.id)}
                  className="rounded border-[#07212B]/25 text-[#0C7C92]"
                />
                {t.label}
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#3A535E]">
            Max Steps: {maxSteps}
            <input
              type="range"
              min={1}
              max={4}
              value={maxSteps}
              onChange={(e) => setMaxSteps(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Token Budget: {tokenBudget}
            <input
              type="range"
              min={512}
              max={6000}
              step={256}
              value={tokenBudget}
              onChange={(e) => setTokenBudget(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={requiresApproval}
              onChange={(e) => setRequiresApproval(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            Human Approval Gate for External Actions
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={confidentialOnly}
              onChange={(e) => setConfidentialOnly(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            <ShieldAlert className="h-3.5 w-3.5 text-[#9A5B10]" />
            Confidential-Only Routing
          </label>
        </div>

        <label className="block text-xs font-semibold text-[#3A535E]">
          Task Prompt
          <textarea
            value={task}
            onChange={(e) => setTask(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <label className="block text-xs font-semibold text-[#3A535E]">
          Supplied Context / Document Text (Optional)
          <textarea
            value={suppliedText}
            onChange={(e) => setSuppliedText(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3">
          <button
            type="button"
            onClick={() => setShowToolInputs((prev) => !prev)}
            aria-expanded={showToolInputs}
            aria-controls="agent-tool-inputs"
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#07212B]"
          >
            <span>
              Optional Tool Inputs (SEO URL / HTML &amp; Invoice CSV)
              {(suppliedUrl.trim() || suppliedHtml.trim() || suppliedCsv.trim()) && (
                <span className="ml-2 rounded-full bg-[#0C7C92]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0C7C92]">
                  Active
                </span>
              )}
            </span>
            {showToolInputs ? (
              <ChevronUp className="h-4 w-4 text-[#4B6470]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#4B6470]" />
            )}
          </button>

          {showToolInputs && (
            <div id="agent-tool-inputs" className="mt-3 space-y-3">
              <label className="block text-xs font-semibold text-[#3A535E]">
                Supplied URL (for audit_seo_html)
                <input
                  type="url"
                  value={suppliedUrl}
                  onChange={(e) => setSuppliedUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#3A535E]">
                Supplied HTML (for audit_seo_html — requires Supplied URL)
                <textarea
                  value={suppliedHtml}
                  onChange={(e) => setSuppliedHtml(e.target.value)}
                  rows={3}
                  placeholder="<!doctype html><html><head><title>Example</title></head><body>...</body></html>"
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-xs text-[#07212B]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#3A535E]">
                Supplied CSV (for audit_invoice_csv)
                <textarea
                  value={suppliedCsv}
                  onChange={(e) => setSuppliedCsv(e.target.value)}
                  rows={3}
                  placeholder="invoice_id,vendor,amount,tax,total&#10;INV-101,Acme,1000,180,1180"
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-xs text-[#07212B]"
                />
              </label>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          aria-label="Import agent JSON configuration"
          onChange={(e) => void handleImportJson(e)}
          className="hidden"
        />

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6]"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={exportConfig}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Config
          </button>
          <button
            type="button"
            disabled={running || !task.trim()}
            onClick={() => void executeRun()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A677A] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? 'Executing...' : 'Run Bounded Agent'}
          </button>
        </div>
        {importStatus && <p className="text-xs text-[#0C7C92]">{importStatus}</p>}
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </section>

      {result && (
        <section className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#07212B]">
              Execution Trace ({result.status})
            </h2>
            <span className="text-xs font-semibold text-[#0C7C92]">
              Tokens: {result.totalTokensUsed} · Actual Cost:{' '}
              {result.actualCostUsd === null
                ? 'Untracked'
                : `$${result.actualCostUsd.toFixed(2)} (free-only policy)`}
            </span>
          </div>

          {result.status === 'awaiting_approval' && (
            <div className="rounded-xl border border-[#C97A1B]/30 bg-[#C97A1B]/10 p-4">
              <p className="text-sm font-semibold text-[#07212B]">Human Approval Required</p>
              <p className="mt-1 text-xs text-[#3A535E]">{result.answer}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void executeRun('approved')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve &amp; Continue
                </button>
                <button
                  type="button"
                  onClick={() => void executeRun('rejected')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          )}

          <ol className="space-y-2">
            {result.steps.map((s) => (
              <li
                key={s.step}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-2 text-xs"
              >
                <span>
                  <strong className="text-[#07212B]">
                    #{s.step} [{s.role}] {s.name}
                  </strong>{' '}
                  — <span className="text-[#3A535E]">{s.summary}</span>
                </span>
                <span className="font-mono text-[11px] text-[#0C7C92]">
                  {s.status} · {s.tokensUsed} tok · {s.latencyMs}ms
                </span>
              </li>
            ))}
          </ol>

          {result.status === 'completed' && (
            <div className="rounded-xl border border-[#07212B]/10 bg-white p-4">
              <p
                className={`text-xs font-semibold uppercase tracking-wide ${
                  result.verification?.status === 'verified'
                    ? 'text-[#0C7C92]'
                    : result.verification
                      ? 'text-amber-700'
                      : 'text-[#4B6470]'
                }`}
              >
                {result.verification?.status === 'verified'
                  ? 'Verified Output'
                  : result.verification
                    ? 'Needs Review'
                    : 'Unverified Output'}{' '}
                ({result.modelId})
              </p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#07212B]">
                {result.answer}
              </pre>
            </div>
          )}
        </section>
      )}

      <section id="mcp" className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Plug className="h-4 w-4 text-[#0C7C92]" />
          Stateless MCP Server (POST /api/mcp · Spec 2026-07-28)
        </div>
        <p className="mt-1 text-xs text-[#3A535E]">
          Zero-cost read-only tools exposed publicly via JSON-RPC 2.0 with Zod schema validation and
          no Redis session dependency.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {mcpTools.map((t) => (
            <div
              key={t.name}
              className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs"
            >
              <p className="font-mono font-semibold text-[#0C7C92]">{t.name}</p>
              <p className="mt-1 text-[#3A535E]">{t.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
