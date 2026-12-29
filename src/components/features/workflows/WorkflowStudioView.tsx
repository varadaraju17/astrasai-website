'use client';

import '@xyflow/react/dist/style.css';
import React, { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import {
  addEdge,
  Background,
  Controls,
  ReactFlow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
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
  if (status === 'skipped') return '#64748B';
  if (status === 'failed') return '#BE123C';
  return 'rgba(7, 33, 43, 0.22)';
}

function fallbackHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function computeWorkflowIdempotencyKey(
  workflow: WorkflowDefinition,
  inputText: string,
  dryRunNoLlm: boolean
): Promise<string> {
  const canonical = JSON.stringify({
    id: workflow.id,
    v: workflow.version,
    nodes: workflow.nodes,
    edges: workflow.edges,
    inputText,
    dryRunNoLlm,
  });
  let digest = '';
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    try {
      const bytes = new TextEncoder().encode(canonical);
      const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      digest = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
    } catch {
      digest = fallbackHash(canonical);
    }
  } else {
    digest = fallbackHash(canonical);
  }
  const safeId = workflow.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || 'wf';
  return `wf_${safeId}_v${workflow.version}_${digest}`.slice(0, 80);
}

export function WorkflowStudioView() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [workflow, setWorkflow] = useState<WorkflowDefinition>(WORKFLOW_TEMPLATES[0]);
  const [inputText, setInputText] = useState(
    'According to our 2026 pilot, automated triage reduced response time by 35%. Refund policy is 7 business days.'
  );
  const [dryRunNoLlm, setDryRunNoLlm] = useState(true);
  const [newNodeType, setNewNodeType] = useState<WorkflowNodeType>('transform');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeIds, setSelectedEdgeIds] = useState<string[]>([]);
  const [measuredById, setMeasuredById] = useState<Record<string, Node['measured']>>({});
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
          measured: measuredById[n.id],
          selected: selectedNodeIds.includes(n.id),
          data: {
            label: `${n.data.label} (${n.type})${st ? ` · ${st}` : ''}`,
          },
          style: {
            background: 'var(--ent-surface-1, #FFFFFF)',
            color: 'var(--ent-node-ink, #07212B)',
            border: `2px solid ${statusColor(st)}`,
            borderRadius: 12,
            padding: 10,
            fontSize: 12,
            fontWeight: 600,
            minWidth: 160,
          },
        };
      }),
    [workflow.nodes, statusMap, selectedNodeIds, measuredById]
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      workflow.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        labelStyle: { fill: '#07212B', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: '#EFF5F7', fillOpacity: 0.92 },
        selected: selectedEdgeIds.includes(e.id),
        animated: running,
        style: { stroke: '#0C7C92', strokeWidth: 2 },
      })),
    [workflow.edges, running, selectedEdgeIds]
  );

  const selectedNode = useMemo(
    () =>
      selectedNodeIds.length === 1
        ? (workflow.nodes.find((n) => n.id === selectedNodeIds[0]) ?? null)
        : null,
    [workflow.nodes, selectedNodeIds]
  );

  const updateSelectedNodeData = (
    patch: Partial<{
      label: string;
      prompt: string;
      template: string;
      conditionContains: string;
    }>
  ) => {
    if (!selectedNode) return;
    setWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === selectedNode.id ? { ...n, data: { ...n.data, ...patch } } : n
      ),
    }));
  };

  const onNodesChange: OnNodesChange<Node> = useCallback(
    (changes: NodeChangeset<Node>) => {
      const nextNodes = changes.applyTo(flowNodes);
      setMeasuredById((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const n of nextNodes) {
          if (
            n.measured &&
            (prev[n.id]?.width !== n.measured.width || prev[n.id]?.height !== n.measured.height)
          ) {
            next[n.id] = n.measured;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setSelectedNodeIds(nextNodes.filter((n) => Boolean(n.selected)).map((n) => n.id));
      const posById = new Map(nextNodes.map((n) => [n.id, n.position]));
      const survivingIds = new Set(nextNodes.map((n) => n.id));
      setWorkflow((prev) => ({
        ...prev,
        nodes: prev.nodes
          .filter((n) => survivingIds.has(n.id))
          .map((n) => ({
            ...n,
            position: posById.get(n.id) ?? n.position,
          })),
        edges: prev.edges.filter((e) => survivingIds.has(e.source) && survivingIds.has(e.target)),
      }));
    },
    [flowNodes]
  );

  const onEdgesChange: OnEdgesChange<Edge> = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      const nextEdges = changes.applyTo(flowEdges);
      setSelectedEdgeIds(nextEdges.filter((e) => Boolean(e.selected)).map((e) => e.id));
      const survivingEdgeIds = new Set(nextEdges.map((e) => e.id));
      setWorkflow((prev) => ({
        ...prev,
        edges: prev.edges.filter((e) => survivingEdgeIds.has(e.id)),
      }));
    },
    [flowEdges]
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const nextEdges = addEdge(connection, flowEdges);
      setWorkflow((prev) => {
        const existingById = new Map(prev.edges.map((e) => [e.id, e]));
        return {
          ...prev,
          edges: nextEdges.map((e) => {
            const existing = existingById.get(e.id);
            if (existing) return existing;
            return {
              id: e.id.slice(0, 80),
              source: e.source,
              target: e.target,
              ...(typeof e.label === 'string' ? { label: e.label } : {}),
            };
          }),
        };
      });
    },
    [flowEdges]
  );

  function loadTemplate(id: string) {
    const tpl = WORKFLOW_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setWorkflow(tpl);
    setSelectedNodeIds([]);
    setSelectedEdgeIds([]);
    setResult(null);
    setError('');
  }

  function addNode() {
    if (newNodeType === 'http_request') return;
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
      const isApproval = Boolean(approvalDecision && result?.runId);
      const endpoint = isApproval
        ? `/api/approvals/${result?.runId}/decision`
        : '/api/workflows/run';
      const idempotencyKey = isApproval
        ? undefined
        : await computeWorkflowIdempotencyKey(workflow, inputText, dryRunNoLlm);
      const payload = isApproval
        ? {
            kind: 'workflow',
            decision: approvalDecision,
            checkpointNodeId: result?.checkpointNodeId,
            workflow,
            dryRunNoLlm,
          }
        : {
            workflow,
            inputText,
            dryRunNoLlm,
            idempotencyKey,
          };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as WorkflowRunResult & { error?: string };
      if (!res.ok && !Array.isArray(data.nodeLogs) && !data.finalOutput) {
        setError(data.error || `Workflow run failed (HTTP ${res.status}).`);
        return;
      }
      if (!res.ok && data.error) {
        setError(data.error);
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
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#07212B]/10 bg-white/85 p-4 dark:border-white/10 dark:bg-[#0B222C]/85">
        {WORKFLOW_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => loadTemplate(tpl.id)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] ${
              workflow.id === tpl.id
                ? 'border-[#0C7C92] bg-[#0C7C92]/10 text-[#07212B] dark:bg-[#18C4D8]/15 dark:text-white'
                : 'border-[#07212B]/15 bg-[#F7FAFB] text-[#3A535E] hover:border-[#0C7C92]/40 dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#C5DCE2]'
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
            className="rounded-lg border border-[#07212B]/15 bg-white px-2 py-1.5 text-xs text-[#07212B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8]"
          >
            {WORKFLOW_NODE_TYPES.map((t) => {
              const isUnsupported = t === 'http_request';
              const isDraftOnly = t === 'notification';
              const optionLabel = isUnsupported
                ? `${t} (Unsupported)`
                : isDraftOnly
                  ? `${t} (Draft-only)`
                  : t;
              return (
                <option key={t} value={t} disabled={isUnsupported}>
                  {optionLabel}
                </option>
              );
            })}
          </select>
          <button
            type="button"
            onClick={addNode}
            className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#07212B] transition-colors hover:bg-[#EDF4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8] dark:hover:bg-[#143947]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Node
          </button>
        </div>
      </section>

      <section className="h-[360px] min-h-[360px] w-full overflow-hidden rounded-2xl border border-[#07212B]/10 bg-white dark:border-white/10 dark:bg-[#0B222C]">
        {mounted ? (
          <ReactFlow
            key={workflow.id}
            nodes={flowNodes}
            edges={flowEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={(instance) => {
              requestAnimationFrame(() => {
                void instance.fitView({ padding: 0.16, duration: 0 });
              });
            }}
            deleteKeyCode={['Backspace', 'Delete']}
            fitView
            fitViewOptions={{ padding: 0.16 }}
            minZoom={0.25}
          >
            <Background color="rgba(7,33,43,0.08)" gap={20} />
            <Controls />
          </ReactFlow>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-[#3A535E]">
            Loading workflow canvas…
          </div>
        )}
      </section>

      {selectedNode && (
        <section className="rounded-2xl border border-[#0C7C92]/25 bg-[#EDF4F6]/60 p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0C7C92]">
            Edit Selected Node · {selectedNode.id} ({selectedNode.type})
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#3A535E]">
              Label
              <input
                type="text"
                maxLength={80}
                value={selectedNode.data.label}
                onChange={(e) => updateSelectedNodeData({ label: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B]"
              />
            </label>
            {selectedNode.type === 'conditional' && (
              <label className="block text-xs font-semibold text-[#3A535E]">
                Condition Contains
                <input
                  type="text"
                  maxLength={120}
                  value={selectedNode.data.conditionContains ?? ''}
                  onChange={(e) => updateSelectedNodeData({ conditionContains: e.target.value })}
                  placeholder="e.g. refund"
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B]"
                />
              </label>
            )}
            {(selectedNode.type === 'ai_model' || selectedNode.type === 'agent') && (
              <label className="block text-xs font-semibold text-[#3A535E]">
                Prompt
                <input
                  type="text"
                  maxLength={2000}
                  value={selectedNode.data.prompt ?? ''}
                  onChange={(e) => updateSelectedNodeData({ prompt: e.target.value })}
                  placeholder="Instructions for this node..."
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B]"
                />
              </label>
            )}
            {(selectedNode.type === 'transform' ||
              selectedNode.type === 'notification' ||
              selectedNode.type === 'output') && (
              <label className="block text-xs font-semibold text-[#3A535E]">
                Template
                <input
                  type="text"
                  maxLength={500}
                  value={selectedNode.data.template ?? ''}
                  onChange={(e) => updateSelectedNodeData({ template: e.target.value })}
                  placeholder="e.g. Summary: {{input}}"
                  className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B]"
                />
              </label>
            )}
          </div>
        </section>
      )}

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
              Run Trace ({result.status}
              {result.deduplicated ? ' · deduplicated' : ''})
            </h2>
            <span className="text-xs font-semibold text-[#0C7C92]">
              Tokens: {result.totalTokensUsed} · Actual Cost:{' '}
              {result.actualCostUsd === null
                ? 'Untracked'
                : `$${result.actualCostUsd.toFixed(2)} (${result.costStatus === 'policy_free_only' ? 'free-only policy' : (result.costStatus ?? 'unverified')})`}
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

          {result.status !== 'awaiting_approval' && result.finalOutput && (
            <pre
              className={`max-h-60 overflow-auto whitespace-pre-wrap rounded-xl border p-3 font-sans text-xs ${
                result.status === 'failed' || result.conflict
                  ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                  : 'border-[#07212B]/10 bg-white text-[#07212B]'
              }`}
            >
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
