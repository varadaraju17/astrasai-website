import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  workflowEdgeSchema,
  workflowNodeSchema,
  type WorkflowDefinition,
} from '@/lib/workflows/types';
import { validateWorkflowGraph } from '@/lib/workflows/validator';

export const WORKFLOW_DEFS_COLLECTION = 'workflow_defs';
export const WORKFLOW_RUNS_COLLECTION = 'workflow_runs';

export const WORKFLOW_TRIGGER_TYPES = ['manual', 'webhook', 'schedule'] as const;
export const WORKFLOW_DEF_STATUSES = ['active', 'archived'] as const;
export const WORKFLOW_RUN_STATUSES = [
  'queued',
  'running',
  'awaiting_approval',
  'completed',
  'cancelled',
  'failed',
] as const;

export const workflowTriggerTypeSchema = z.enum(WORKFLOW_TRIGGER_TYPES);
export const workflowDefStatusSchema = z.enum(WORKFLOW_DEF_STATUSES);
export const workflowRunStatusSchema = z.enum(WORKFLOW_RUN_STATUSES);

export type WorkflowTriggerType = z.infer<typeof workflowTriggerTypeSchema>;
export type WorkflowDefStatus = z.infer<typeof workflowDefStatusSchema>;
export type WorkflowRunStatus = z.infer<typeof workflowRunStatusSchema>;

export const workflowDefInputSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().default(''),
  version: z.number().int().min(1).max(10_000).optional().default(1),
  nodes: z.array(workflowNodeSchema).min(2).max(25),
  edges: z.array(workflowEdgeSchema).max(40),
  triggerType: workflowTriggerTypeSchema.optional().default('manual'),
  status: workflowDefStatusSchema.optional().default('active'),
});

export const workflowDefRecordSchema = z.object({
  id: z.string().trim().min(1).max(80),
  workspaceId: z.string().trim().min(1).max(80).nullable(),
  ownerUid: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300),
  version: z.number().int().min(1).max(10_000),
  nodes: z.array(workflowNodeSchema).min(2).max(25),
  edges: z.array(workflowEdgeSchema).max(40),
  triggerType: workflowTriggerTypeSchema,
  status: workflowDefStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const workflowRunRecordSchema = z.object({
  id: z.string().trim().min(1).max(80),
  workflowId: z.string().trim().min(1).max(80),
  workspaceId: z.string().trim().min(1).max(80).nullable(),
  ownerUid: z.string().trim().min(1).max(128),
  status: workflowRunStatusSchema,
  completedNodeIds: z.array(z.string().trim().min(1).max(60)).max(25),
  currentStep: z.number().int().min(0).max(1_000),
  checkpointState: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const workflowRunPatchSchema = z.object({
  runId: z.string().trim().min(1).max(80),
  action: z.enum(['cancel', 'resume']),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  completedNodeIds: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  currentStep: z.number().int().min(0).max(1_000).optional(),
  checkpointState: z.record(z.string(), z.unknown()).nullable().optional(),
  reason: z.string().trim().max(240).optional(),
  nextStatus: z.enum(['running', 'completed']).optional(),
});

export type WorkflowDefInput = z.infer<typeof workflowDefInputSchema>;
export type WorkflowDefRecord = z.infer<typeof workflowDefRecordSchema>;
export type WorkflowRunRecord = z.infer<typeof workflowRunRecordSchema>;
export type WorkflowRunPatch = z.infer<typeof workflowRunPatchSchema>;

export interface ParallelBatchPlan {
  valid: boolean;
  batches: string[][];
  errors: string[];
}

const TEMPLATE_TIMESTAMP = '2026-12-28T00:00:00.000Z';

export const WORKFLOW_TEMPLATES: readonly WorkflowDefRecord[] = [
  {
    id: 'tpl-technical-seo-audit',
    workspaceId: null,
    ownerUid: 'system',
    name: 'Technical SEO Audit',
    description:
      'Runs parallel zero-cost HTML SEO inspection and claim-evidence extraction before compiling a structured audit scorecard.',
    version: 1,
    triggerType: 'manual',
    status: 'active',
    createdAt: TEMPLATE_TIMESTAMP,
    updatedAt: TEMPLATE_TIMESTAMP,
    nodes: [
      { id: 'n1', type: 'start', position: { x: 40, y: 140 }, data: { label: 'Start' } },
      {
        id: 'n2',
        type: 'user_input',
        position: { x: 220, y: 140 },
        data: { label: 'Target HTML & Claims' },
      },
      {
        id: 'n3',
        type: 'mcp_tool',
        position: { x: 440, y: 60 },
        data: {
          label: 'HTML SEO Inspector',
          toolId: 'audit_seo_html',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n4',
        type: 'mcp_tool',
        position: { x: 440, y: 220 },
        data: {
          label: 'Claim Evidence Check',
          toolId: 'extract_claim_evidence',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n5',
        type: 'transform',
        position: { x: 680, y: 140 },
        data: {
          label: 'Compile SEO Scorecard',
          template: 'Technical SEO Audit ({{chars}} chars):\n{{prev}}',
        },
      },
      {
        id: 'n6',
        type: 'output',
        position: { x: 900, y: 140 },
        data: { label: 'Technical SEO Report' },
      },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e2-4', source: 'n2', target: 'n4' },
      { id: 'e3-5', source: 'n3', target: 'n5' },
      { id: 'e4-5', source: 'n4', target: 'n5' },
      { id: 'e5-6', source: 'n5', target: 'n6' },
    ],
  },
  {
    id: 'tpl-invoice-gst-reconciliation',
    workspaceId: null,
    ownerUid: 'system',
    name: 'Invoice GST Reconciliation',
    description:
      'Audits invoice CSV line items and GST totals deterministically, flags mismatches, and enforces HITL finance approval.',
    version: 1,
    triggerType: 'webhook',
    status: 'active',
    createdAt: TEMPLATE_TIMESTAMP,
    updatedAt: TEMPLATE_TIMESTAMP,
    nodes: [
      { id: 'n1', type: 'start', position: { x: 40, y: 140 }, data: { label: 'Start' } },
      {
        id: 'n2',
        type: 'user_input',
        position: { x: 220, y: 140 },
        data: { label: 'Invoice CSV Payload' },
      },
      {
        id: 'n3',
        type: 'mcp_tool',
        position: { x: 430, y: 140 },
        data: {
          label: 'GST & Math Auditor',
          toolId: 'audit_invoice_csv',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n4',
        type: 'conditional',
        position: { x: 640, y: 140 },
        data: { label: 'Check Mismatches', conditionContains: 'mismatch' },
      },
      {
        id: 'n5',
        type: 'human_approval',
        position: { x: 850, y: 140 },
        data: {
          label: 'Finance Sign-Off',
          approvalMessage: 'Approve GST reconciliation adjustments and ledger export?',
        },
      },
      {
        id: 'n6',
        type: 'output',
        position: { x: 1060, y: 140 },
        data: { label: 'Reconciliation Ledger' },
      },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e3-4', source: 'n3', target: 'n4' },
      { id: 'e4-5', source: 'n4', target: 'n5' },
      { id: 'e5-6', source: 'n5', target: 'n6' },
    ],
  },
  {
    id: 'tpl-grounded-knowledge-qa',
    workspaceId: null,
    ownerUid: 'system',
    name: 'Grounded Knowledge Q&A',
    description:
      'Combines zero-token BM25 retrieval and keyword evidence scanning in parallel before free-only grounded synthesis.',
    version: 1,
    triggerType: 'manual',
    status: 'active',
    createdAt: TEMPLATE_TIMESTAMP,
    updatedAt: TEMPLATE_TIMESTAMP,
    nodes: [
      { id: 'n1', type: 'start', position: { x: 40, y: 140 }, data: { label: 'Start' } },
      {
        id: 'n2',
        type: 'user_input',
        position: { x: 220, y: 140 },
        data: { label: 'Question & Corpus' },
      },
      {
        id: 'n3',
        type: 'knowledge_retrieval',
        position: { x: 440, y: 60 },
        data: { label: 'BM25 Retrieval' },
      },
      {
        id: 'n4',
        type: 'mcp_tool',
        position: { x: 440, y: 220 },
        data: {
          label: 'Keyword Evidence Scan',
          toolId: 'search_supplied_text',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n5',
        type: 'ai_model',
        position: { x: 670, y: 140 },
        data: {
          label: 'Free-Only Grounded Synthesis',
          tier: 'low',
          prompt: 'Answer strictly from retrieved evidence and cite supporting facts.',
        },
      },
      {
        id: 'n6',
        type: 'mcp_tool',
        position: { x: 890, y: 140 },
        data: {
          label: 'Verify Claim Grounding',
          toolId: 'extract_claim_evidence',
        },
      },
      {
        id: 'n7',
        type: 'output',
        position: { x: 1100, y: 140 },
        data: { label: 'Grounded Answer' },
      },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e2-4', source: 'n2', target: 'n4' },
      { id: 'e3-5', source: 'n3', target: 'n5' },
      { id: 'e4-5', source: 'n4', target: 'n5' },
      { id: 'e5-6', source: 'n5', target: 'n6' },
      { id: 'e6-7', source: 'n6', target: 'n7' },
    ],
  },
  {
    id: 'tpl-lead-brief-sales-proposal',
    workspaceId: null,
    ownerUid: 'system',
    name: 'Lead Brief & Sales Proposal',
    description:
      'Extracts key requirements from lead notes, drafts a free-tier B2B proposal, and requires account approval before send.',
    version: 1,
    triggerType: 'schedule',
    status: 'active',
    createdAt: TEMPLATE_TIMESTAMP,
    updatedAt: TEMPLATE_TIMESTAMP,
    nodes: [
      { id: 'n1', type: 'start', position: { x: 40, y: 140 }, data: { label: 'Start' } },
      {
        id: 'n2',
        type: 'user_input',
        position: { x: 220, y: 140 },
        data: { label: 'Lead Brief Notes' },
      },
      {
        id: 'n3',
        type: 'mcp_tool',
        position: { x: 430, y: 140 },
        data: {
          label: 'Extract Lead Signals',
          toolId: 'search_supplied_text',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n4',
        type: 'ai_model',
        position: { x: 640, y: 140 },
        data: {
          label: 'Draft Free-Tier Proposal',
          tier: 'low',
          prompt: 'Draft a concise enterprise proposal addressing scope, timeline, and SLA.',
        },
      },
      {
        id: 'n5',
        type: 'human_approval',
        position: { x: 860, y: 140 },
        data: {
          label: 'Account Executive Review',
          approvalMessage: 'Approve sales proposal before external sharing?',
        },
      },
      {
        id: 'n6',
        type: 'output',
        position: { x: 1080, y: 140 },
        data: { label: 'Approved Proposal' },
      },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e3-4', source: 'n3', target: 'n4' },
      { id: 'e4-5', source: 'n4', target: 'n5' },
      { id: 'e5-6', source: 'n5', target: 'n6' },
    ],
  },
];

/**
 * Groups workflow DAG nodes into deterministic topological execution waves
 * so independent parallel branches execute together, while detecting cycles.
 */
export function planParallelWorkflowBatches(
  workflow: Pick<WorkflowDefinition, 'nodes' | 'edges'>
): ParallelBatchPlan {
  const errors: string[] = [];
  const nodeIds = new Set<string>();

  for (const node of workflow.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id: ${node.id}`);
    }
    nodeIds.add(node.id);
  }

  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  for (const id of Array.from(nodeIds)) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  const seenEdges = new Set<string>();
  for (const edge of workflow.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      errors.push(`Edge "${edge.id}" references a missing node.`);
      continue;
    }
    if (edge.source === edge.target) {
      errors.push(`Self-loop detected on node "${edge.source}".`);
      continue;
    }
    const edgeKey = `${edge.source}=>${edge.target}`;
    if (seenEdges.has(edgeKey)) continue;
    seenEdges.add(edgeKey);
    adjacency.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  if (errors.length > 0) {
    return { valid: false, batches: [], errors };
  }

  let currentWave: string[] = [];
  inDegree.forEach((deg, id) => {
    if (deg === 0) currentWave.push(id);
  });
  currentWave.sort();

  const batches: string[][] = [];
  let visitedCount = 0;

  while (currentWave.length > 0) {
    batches.push(currentWave);
    visitedCount += currentWave.length;

    const nextWaveSet = new Set<string>();
    for (const nodeId of currentWave) {
      for (const neighbor of adjacency.get(nodeId) ?? []) {
        const nextDeg = (inDegree.get(neighbor) ?? 0) - 1;
        inDegree.set(neighbor, nextDeg);
        if (nextDeg === 0) {
          nextWaveSet.add(neighbor);
        }
      }
    }
    currentWave = Array.from(nextWaveSet).sort();
  }

  if (visitedCount !== nodeIds.size) {
    return {
      valid: false,
      batches: [],
      errors: ['Workflow graph contains a cycle and cannot be scheduled.'],
    };
  }

  return { valid: true, batches, errors: [] };
}

/**
 * Fail-closed readiness check for QStash webhook/scheduled workflow triggers.
 */
export function isQstashConfigured(): boolean {
  const token = process.env.QSTASH_TOKEN?.trim() || '';
  const signingKey = process.env.QSTASH_CURRENT_SIGNING_KEY?.trim() || '';
  if (!token || token.toLowerCase().startsWith('your_')) return false;
  if (!signingKey || signingKey.toLowerCase().startsWith('your_')) return false;
  return true;
}

function toIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date(0).toISOString();
}

export async function createWorkflowDef(params: {
  ownerUid: string;
  workspaceId?: string;
  input: WorkflowDefInput;
}): Promise<WorkflowDefRecord> {
  const nowIso = new Date().toISOString();
  const id = crypto.randomUUID();
  const candidate: WorkflowDefinition = {
    id,
    name: params.input.name,
    version: params.input.version,
    description: params.input.description,
    nodes: params.input.nodes,
    edges: params.input.edges,
  };

  const validation = validateWorkflowGraph(candidate);
  if (!validation.valid) {
    throw new Error(validation.errors[0] || 'Invalid workflow graph.');
  }
  const batchPlan = planParallelWorkflowBatches(candidate);
  if (!batchPlan.valid) {
    throw new Error(batchPlan.errors[0] || 'Workflow graph contains a cycle.');
  }

  const record: WorkflowDefRecord = {
    id,
    workspaceId: params.workspaceId ?? null,
    ownerUid: params.ownerUid,
    name: params.input.name,
    description: params.input.description,
    version: params.input.version,
    nodes: params.input.nodes,
    edges: params.input.edges,
    triggerType: params.input.triggerType,
    status: params.input.status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const db = getAdminDb();
  if (db) {
    await db
      .collection(WORKFLOW_DEFS_COLLECTION)
      .doc(id)
      .set({
        ...record,
        createdAtServer: FieldValue.serverTimestamp(),
        updatedAtServer: FieldValue.serverTimestamp(),
      });
  }
  return record;
}

export async function listWorkflowDefs(params: {
  ownerUid: string;
  workspaceId?: string;
  limit?: number;
}): Promise<WorkflowDefRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  const cap = Math.min(50, Math.max(1, params.limit ?? 25));
  const query = params.workspaceId
    ? db
        .collection(WORKFLOW_DEFS_COLLECTION)
        .where('workspaceId', '==', params.workspaceId)
        .limit(cap)
    : db
        .collection(WORKFLOW_DEFS_COLLECTION)
        .where('ownerUid', '==', params.ownerUid)
        .where('workspaceId', '==', null)
        .limit(cap);

  const snap = await query.get();
  return snap.docs
    .map((doc) => doc.data() as WorkflowDefRecord)
    .sort((a, b) => toIso(b.updatedAt).localeCompare(toIso(a.updatedAt)));
}

export async function getWorkflowDefById(workflowId: string): Promise<WorkflowDefRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection(WORKFLOW_DEFS_COLLECTION).doc(workflowId).get();
  return snap.exists ? (snap.data() as WorkflowDefRecord) : null;
}

export function buildDeterministicWorkflowRunId(params: {
  ownerUid: string;
  workspaceId?: string;
  workflowId: string;
  idempotencyKey: string;
}): string {
  const hash = crypto
    .createHash('sha256')
    .update(
      `astras:wfrun:${params.ownerUid}:${params.workspaceId ?? 'personal'}:${params.workflowId}:${params.idempotencyKey}`
    )
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function createWorkflowRun(params: {
  workflowId: string;
  ownerUid: string;
  workspaceId?: string;
  id?: string;
  idempotencyKey?: string;
  status?: WorkflowRunStatus;
  completedNodeIds?: string[];
  currentStep?: number;
  checkpointState?: Record<string, unknown> | null;
}): Promise<WorkflowRunRecord & { deduplicated?: boolean }> {
  const nowIso = new Date().toISOString();
  const id =
    params.id ??
    (params.idempotencyKey
      ? buildDeterministicWorkflowRunId({
          ownerUid: params.ownerUid,
          workspaceId: params.workspaceId,
          workflowId: params.workflowId,
          idempotencyKey: params.idempotencyKey,
        })
      : crypto.randomUUID());
  const record: WorkflowRunRecord = {
    id,
    workflowId: params.workflowId,
    workspaceId: params.workspaceId ?? null,
    ownerUid: params.ownerUid,
    status: params.status ?? 'queued',
    completedNodeIds: params.completedNodeIds ?? [],
    currentStep: params.currentStep ?? 0,
    checkpointState: params.checkpointState ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const db = getAdminDb();
  if (db) {
    const ref = db.collection(WORKFLOW_RUNS_COLLECTION).doc(id);
    if (params.idempotencyKey || params.id) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          return { ...(snap.data() as WorkflowRunRecord), deduplicated: true };
        }
        tx.set(ref, {
          ...record,
          createdAtServer: FieldValue.serverTimestamp(),
          updatedAtServer: FieldValue.serverTimestamp(),
        });
        return { ...record, deduplicated: false };
      });
    }
    await ref.set({
      ...record,
      createdAtServer: FieldValue.serverTimestamp(),
      updatedAtServer: FieldValue.serverTimestamp(),
    });
  }
  return { ...record, deduplicated: false };
}

export type FinalizeWorkflowRunResult =
  | { ok: true; run: WorkflowRunRecord; conflict?: false }
  | { ok: false; reason: 'not_found' | 'cancelled' | 'unavailable'; run?: WorkflowRunRecord };

/**
 * Atomically persists an authoritative worker execution or approval outcome onto `workflow_runs/{runId}`.
 * Never overwrites a `cancelled` run so cancellation stays strictly terminal against late workers/approvals.
 */
export async function finalizeWorkflowRunRecord(params: {
  runId: string;
  status: WorkflowRunStatus;
  completedNodeIds: string[];
  currentStep: number;
  checkpointPatch: Record<string, unknown>;
  cronRecoverable?: boolean;
  refuseIfTerminal?: boolean;
}): Promise<FinalizeWorkflowRunResult> {
  const db = getAdminDb();
  if (!db) return { ok: false, reason: 'unavailable' };

  const ref = db.collection(WORKFLOW_RUNS_COLLECTION).doc(params.runId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: false, reason: 'not_found' } as const;
    const current = snap.data() as WorkflowRunRecord;
    if (current.status === 'cancelled') {
      return { ok: false, reason: 'cancelled', run: current } as const;
    }
    const nowIso = new Date().toISOString();
    const updated: WorkflowRunRecord = {
      ...current,
      status: params.status,
      completedNodeIds: params.completedNodeIds,
      currentStep: params.currentStep,
      checkpointState: {
        ...(current.checkpointState ?? {}),
        ...params.checkpointPatch,
      },
      updatedAt: nowIso,
    };
    tx.update(ref, {
      status: updated.status,
      completedNodeIds: updated.completedNodeIds,
      currentStep: updated.currentStep,
      checkpointState: updated.checkpointState,
      ...(typeof params.cronRecoverable === 'boolean'
        ? { cronRecoverable: params.cronRecoverable }
        : {}),
      updatedAt: updated.updatedAt,
      updatedAtServer: FieldValue.serverTimestamp(),
    });
    return { ok: true, run: updated } as const;
  });
}

export async function listWorkflowRuns(params: {
  ownerUid: string;
  workspaceId?: string;
  workflowId?: string;
  limit?: number;
}): Promise<WorkflowRunRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  const cap = Math.min(100, Math.max(1, params.limit ?? 50));
  const query = params.workspaceId
    ? db
        .collection(WORKFLOW_RUNS_COLLECTION)
        .where('workspaceId', '==', params.workspaceId)
        .limit(cap)
    : db
        .collection(WORKFLOW_RUNS_COLLECTION)
        .where('ownerUid', '==', params.ownerUid)
        .where('workspaceId', '==', null)
        .limit(cap);

  const snap = await query.get();
  return snap.docs
    .map((doc) => doc.data() as WorkflowRunRecord)
    .filter((run) => (!params.workflowId ? true : run.workflowId === params.workflowId))
    .sort((a, b) => toIso(b.updatedAt).localeCompare(toIso(a.updatedAt)));
}

export async function getWorkflowRunById(runId: string): Promise<WorkflowRunRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection(WORKFLOW_RUNS_COLLECTION).doc(runId).get();
  return snap.exists ? (snap.data() as WorkflowRunRecord) : null;
}

export type UpdateWorkflowRunResult =
  | { ok: true; run: WorkflowRunRecord }
  | { ok: false; reason: 'not_found' | 'invalid_transition' | 'unavailable' };

/**
 * Atomically cancels or resumes a persisted workflow run in Firestore.
 */
export async function updateWorkflowRunStatus(params: {
  runId: string;
  action: 'cancel' | 'resume';
  actorUid: string;
  completedNodeIds?: string[];
  currentStep?: number;
  checkpointState?: Record<string, unknown> | null;
  reason?: string;
  nextStatus?: 'running' | 'completed';
}): Promise<UpdateWorkflowRunResult> {
  const db = getAdminDb();
  if (!db) return { ok: false, reason: 'unavailable' };

  const ref = db.collection(WORKFLOW_RUNS_COLLECTION).doc(params.runId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      return { ok: false, reason: 'not_found' } as const;
    }

    const current = snap.data() as WorkflowRunRecord;
    const nowIso = new Date().toISOString();

    if (params.action === 'cancel') {
      if (
        current.status !== 'queued' &&
        current.status !== 'running' &&
        current.status !== 'awaiting_approval'
      ) {
        return { ok: false, reason: 'invalid_transition' } as const;
      }
      const nextCheckpoint: Record<string, unknown> = {
        ...(current.checkpointState ?? {}),
        cancelledBy: params.actorUid,
        cancelledAt: nowIso,
        ...(params.reason ? { cancelReason: params.reason } : {}),
      };
      const updated: WorkflowRunRecord = {
        ...current,
        status: 'cancelled',
        checkpointState: nextCheckpoint,
        updatedAt: nowIso,
      };
      tx.update(ref, {
        status: updated.status,
        checkpointState: updated.checkpointState,
        updatedAt: updated.updatedAt,
        updatedAtServer: FieldValue.serverTimestamp(),
      });
      return { ok: true, run: updated } as const;
    }

    if (current.status !== 'awaiting_approval') {
      return { ok: false, reason: 'invalid_transition' } as const;
    }

    const resumedStatus = params.nextStatus ?? 'running';
    const nextCheckpoint: Record<string, unknown> | null =
      params.checkpointState !== undefined
        ? params.checkpointState
        : {
            ...(current.checkpointState ?? {}),
            resumedBy: params.actorUid,
            resumedAt: nowIso,
          };

    const updated: WorkflowRunRecord = {
      ...current,
      status: resumedStatus,
      completedNodeIds: params.completedNodeIds ?? current.completedNodeIds,
      currentStep: params.currentStep ?? current.currentStep,
      checkpointState: nextCheckpoint,
      updatedAt: nowIso,
    };
    tx.update(ref, {
      status: updated.status,
      completedNodeIds: updated.completedNodeIds,
      currentStep: updated.currentStep,
      checkpointState: updated.checkpointState,
      updatedAt: updated.updatedAt,
      updatedAtServer: FieldValue.serverTimestamp(),
    });
    return { ok: true, run: updated } as const;
  });
}
