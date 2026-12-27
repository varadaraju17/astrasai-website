'use client';

import '@xyflow/react/dist/style.css';
import React, { useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import { CheckCircle2, Download, Play, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { WORKFLOW_TEMPLATES } from '@/lib/workflows/templates';
import { validateWorkflowGraph } from '@/lib/workflows/validator';
import {
  WORKFLOW_NODE_TYPES,
  type NodeRunStatus,
  type WorkflowDefinition,
  type WorkflowNodeType,
  type WorkflowRunResult,
} from '@/lib/workflows/types';

function statusColor(status?: NodeRunStatus): string {
  if (status === 'ok') return '#0C7C92';
  if (status === 'recovered') return '#059669';
  if (status === 'awaiting_approval') return '#C97A1B';
  if (status === 'failed') return '#BE123C';
  return 'rgba(7, 33, 43, 0.22)';
}

export function WorkflowStudioView() {
  const [workflow, setWorkflow] = useState<WorkflowDefinition>(WORKFLOW_TEMPLATES[0]);
  const [inputText, setInputText] = useState(
    'According to our 2026 pilot, automated triage reduced response time by 35%. Refund policy is 7 business days.'
  );
  const [dryRunNoLlm, setDryRunNoLlm] = useState(true);
  const [newNodeType, setNewNodeType] = useState<WorkflowNodeType>('transform');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<WorkflowRunResult | null>(null);
  const [history, setHistory] = useState<WorkflowRunResult[]>([]);
  const [error, setError] = useState('');

  const validation = useMemo(() => validateWorkflowGraph(workflow), [workflow]);

  const statusMap = useMemo(() => {
    const map = new Map<string, NodeRunStatus>();
    for (const log of result?.nodeLogs ?? []) {
      map.set(log.nodeId, log.status);
    }
    return map;
  }, [result]);

  const flowNodes: Node[] = useMemo(
    () =>
      workflow.nodes.map((n) => {
        const st = statusMap.get(n.id);
        return {
          id: n.id,
          position: n.position,
          data: {
            label: `${n.data.label} (${n.type})${st ? ` · ${st}` : ''}`,
          },
          style: {
            background: '#FFFFFF',
            color: '#07212B',
            border: `2px solid ${statusColor(st)}`,
            borderRadius: 12,
            padding: 10,
            fontSize: 12,
            fontWeight: 600,
            minWidth: 160,
          },
        };
      }),
    [workflow.nodes, statusMap]
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      workflow.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: running,
        style: { stroke: '#0C7C92', strokeWidth: 2 },
      })),
    [workflow.edges, running]
  );

  function loadTemplate(id: string) {
    const tpl = WORKFLOW_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setWorkflow(tpl);
    setResult(null);
    setError('');
  }

  function addNode() {
    const nextIdx = workflow.nodes.length + 1;
    const id = `n${nextIdx}_${Date.now().toString(36).slice(-3)}`;
    setWorkflow((prev) => ({
      ...prev,
      nodes: [
        ...prev.nodes,
        {
          id,
          type: newNodeType,
          position: { x: 80 + (nextIdx % 5) * 190, y: 260 },
          data: {
            label: newNodeType.replaceAll('_', ' '),
            ...(newNodeType === 'loop' ? { maxIterations: 2 } : {}),
            ...(newNodeType === 'delay' ? { delayMs: 50 } : {}),
          },
        },
      ],
    }));
  }

  async function runWorkflow(approvalDecision?: 'approved' | 'rejected') {
    if (!validation.valid) {
      setError('Fix validation errors before running.');
      return;
    }
    setRunning(true);
    setError('');
    try {
      const endpoint =
        approvalDecision && result?.runId
          ? `/api/approvals/${result.runId}/decision`
          : '/api/workflows/run';
      const payload =
        approvalDecision && result?.runId
          ? {
              kind: 'workflow',
              decision: approvalDecision,
              workflow,
              dryRunNoLlm,
            }
          : {
              workflow,
              inputText,
              dryRunNoLlm,
              idempotencyKey: `wf_${workflow.id}_${Date.now()}`,
            };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as WorkflowRunResult & { error?: string };
      if (!res.ok && !data.nodeLogs) {
        setError(data.error || `Workflow run failed (HTTP ${res.status}).`);
        return;
      }
      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, 5));
    } catch {
      setError('Unable to reach workflow execution API.');
    } finally {
      setRunning(false);
    }
  }

  function exportWorkflow() {
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflow.id}-v${workflow.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
        {WORKFLOW_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => loadTemplate(tpl.id)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              workflow.id === tpl.id
                ? 'border-[#0C7C92] bg-[#0C7C92]/10 text-[#07212B]'
                : 'border-[#07212B]/15 bg-[#F7FAFB] text-[#3A535E] hover:border-[#0C7C92]/40'
            }`}
          >
            {tpl.name}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <select
            aria-label="Node type to add"
            value={newNodeType}
            onChange={(e) => setNewNodeType(e.target.value as WorkflowNodeType)}
            className="rounded-lg border border-[#07212B]/15 bg-white px-2 py-1.5 text-xs text-[#07212B]"
          >
            {WORKFLOW_NODE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addNode}
            className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Node
          </button>
        </div>
      </section>

      <section className="h-[360px] w-full overflow-hidden rounded-2xl border border-[#07212B]/10 bg-white">
        <ReactFlow nodes={flowNodes} edges={flowEdges} fitView>
          <Background color="rgba(7,33,43,0.08)" gap={20} />
          <Controls />
        </ReactFlow>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck className="h-4 w-4 text-[#0C7C92]" />
            <span className={validation.valid ? 'text-[#0C7C92]' : 'text-rose-700'}>
              {validation.valid
                ? `Valid DAG (${workflow.nodes.length} nodes · order: ${validation.executionOrder.join(' → ')})`
                : validation.errors.join(' ')}
            </span>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={dryRunNoLlm}
              onChange={(e) => setDryRunNoLlm(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            Dry-Run AI Nodes (0 LLM tokens)
          </label>
        </div>

        <label className="block text-xs font-semibold text-[#3A535E]">
          Workflow Input Payload
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={exportWorkflow}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs font-semibold text-[#07212B]"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            disabled={running || !validation.valid}
            onClick={() => void runWorkflow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A677A] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? 'Running...' : 'Run Workflow'}
          </button>
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </section>

      {result && (
        <section className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#07212B]">
              Run Trace ({result.status})
            </h2>
            <span className="text-xs font-semibold text-[#0C7C92]">
              Tokens: {result.totalTokensUsed} · Actual Cost: ₹0
            </span>
          </div>

          {result.status === 'awaiting_approval' && (
            <div className="rounded-xl border border-[#C97A1B]/30 bg-[#C97A1B]/10 p-4">
              <p className="text-sm font-semibold text-[#07212B]">Checkpoint: Approval Needed</p>
              <p className="mt-1 text-xs text-[#3A535E]">{result.finalOutput}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void runWorkflow('approved')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve &amp; Resume
                </button>
                <button
                  type="button"
                  onClick={() => void runWorkflow('rejected')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          )}

          <ol className="space-y-2">
            {result.nodeLogs.map((log) => (
              <li
                key={log.nodeId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-2 text-xs"
              >
                <span>
                  <strong>
                    [{log.type}] {log.label}
                  </strong>{' '}
                  — <span className="text-[#3A535E]">{log.error || log.outputPreview}</span>
                </span>
                <span className="font-mono text-[11px] text-[#0C7C92]">
                  {log.status} · try {log.attempts} · {log.latencyMs}ms
                </span>
              </li>
            ))}
          </ol>

          {result.status === 'completed' && (
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-xl border border-[#07212B]/10 bg-white p-3 font-sans text-xs text-[#07212B]">
              {result.finalOutput}
            </pre>
          )}
        </section>
      )}

      {history.length > 0 && (
        <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B6470]">
            Session Run History ({history.length})
          </p>
          <ul className="mt-2 space-y-1 text-xs text-[#3A535E]">
            {history.map((h) => (
              <li key={h.runId}>
                {h.workflowId} v{h.workflowVersion} · <strong>{h.status}</strong> ·{' '}
                {h.nodeLogs.length} node(s) · {h.totalTokensUsed} tok
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
