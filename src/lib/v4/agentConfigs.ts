import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { getRegisteredTool } from '@/lib/agent/tools/registry';
import { getAdminDb } from '@/lib/firebase/admin';

export const AGENT_CONFIGS_COLLECTION = 'agent_configs';

export const savedAgentInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional().default(''),
  instructions: z.string().trim().min(5).max(2_000),
  tier: z.enum(['low', 'medium', 'high']).default('medium'),
  allowedTools: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  maxSteps: z.number().int().min(1).max(6).default(3),
  tokenBudget: z.number().int().min(256).max(6_000).default(2_500),
  requiresApprovalForActions: z.boolean().default(true),
  confidentialOnly: z.boolean().default(false),
});

export interface SavedAgentConfigRecord {
  id: string;
  workspaceId: string | null;
  ownerUid: string;
  name: string;
  description: string;
  instructions: string;
  tier: 'low' | 'medium' | 'high';
  allowedTools: string[];
  maxSteps: number;
  tokenBudget: number;
  requiresApprovalForActions: boolean;
  confidentialOnly: boolean;
  version: number;
  status: 'active' | 'archived';
  lifecycleStatus?: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
}

export function validateAllowedToolIds(toolIds: readonly string[]): {
  ok: boolean;
  unknownTools: string[];
} {
  const unknownTools = toolIds.filter((id) => getRegisteredTool(id) === null);
  return { ok: unknownTools.length === 0, unknownTools };
}

export function exportAgentConfigJson(record: SavedAgentConfigRecord): string {
  return JSON.stringify(
    {
      schema: 'astras.agent.v4',
      name: record.name,
      description: record.description,
      instructions: record.instructions,
      tier: record.tier,
      allowedTools: record.allowedTools,
      maxSteps: record.maxSteps,
      tokenBudget: record.tokenBudget,
      requiresApprovalForActions: record.requiresApprovalForActions,
      confidentialOnly: record.confidentialOnly,
      version: record.version,
    },
    null,
    2
  );
}

export function parseImportedAgentConfig(
  rawJson: string
): { ok: true; data: z.infer<typeof savedAgentInputSchema> } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid agent JSON.' };
  }
  const parsed = savedAgentInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: 'Agent JSON failed schema validation.' };
  }
  const toolsCheck = validateAllowedToolIds(parsed.data.allowedTools);
  if (!toolsCheck.ok) {
    return {
      ok: false,
      error: `Unknown tool IDs: ${toolsCheck.unknownTools.join(', ')}`,
    };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Creates a clean draft copy of a saved agent configuration for a new owner.
 */
export function duplicateAgentConfig(
  record: SavedAgentConfigRecord,
  newOwnerUid: string
): SavedAgentConfigRecord {
  const now = new Date().toISOString();
  const baseName = record.name.trim();
  const copyName = (baseName.endsWith('(Copy)') ? baseName : `${baseName} (Copy)`).slice(0, 80);

  return {
    id: crypto.randomUUID(),
    workspaceId: record.workspaceId,
    ownerUid: newOwnerUid.trim() || record.ownerUid,
    name: copyName,
    description: record.description,
    instructions: record.instructions,
    tier: record.tier,
    allowedTools: [...record.allowedTools],
    maxSteps: record.maxSteps,
    tokenBudget: record.tokenBudget,
    requiresApprovalForActions: record.requiresApprovalForActions,
    confidentialOnly: record.confidentialOnly,
    version: 1,
    status: 'active',
    lifecycleStatus: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Filters saved agent configurations by case-insensitive multi-token search
 * across name, description, instructions, tier, lifecycleStatus, and allowed tools.
 */
export function searchAgentConfigs(
  records: readonly SavedAgentConfigRecord[],
  query: string
): SavedAgentConfigRecord[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [...records];
  }

  return records.filter((record) => {
    const haystack = [
      record.name,
      record.description,
      record.instructions,
      record.tier,
      record.status,
      record.lifecycleStatus ?? '',
      ...record.allowedTools,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export async function createSavedAgentConfig(params: {
  ownerUid: string;
  workspaceId?: string;
  input: z.infer<typeof savedAgentInputSchema>;
}): Promise<SavedAgentConfigRecord> {
  const toolsCheck = validateAllowedToolIds(params.input.allowedTools);
  if (!toolsCheck.ok) {
    throw new Error(`Unknown tool IDs: ${toolsCheck.unknownTools.join(', ')}`);
  }

  const nowIso = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: SavedAgentConfigRecord = {
    id,
    workspaceId: params.workspaceId ?? null,
    ownerUid: params.ownerUid,
    name: params.input.name,
    description: params.input.description,
    instructions: params.input.instructions,
    tier: params.input.tier,
    allowedTools: params.input.allowedTools,
    maxSteps: params.input.maxSteps,
    tokenBudget: params.input.tokenBudget,
    requiresApprovalForActions: params.input.requiresApprovalForActions,
    confidentialOnly: params.input.confidentialOnly,
    version: 1,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const db = getAdminDb();
  if (db) {
    await db
      .collection(AGENT_CONFIGS_COLLECTION)
      .doc(id)
      .set({
        ...record,
        createdAtServer: FieldValue.serverTimestamp(),
        updatedAtServer: FieldValue.serverTimestamp(),
      });
  }
  return record;
}

export async function listSavedAgentConfigs(params: {
  ownerUid: string;
  workspaceId?: string;
  limit?: number;
}): Promise<SavedAgentConfigRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  const cap = Math.min(50, Math.max(1, params.limit ?? 25));
  const query = params.workspaceId
    ? db
        .collection(AGENT_CONFIGS_COLLECTION)
        .where('workspaceId', '==', params.workspaceId)
        .limit(cap)
    : db
        .collection(AGENT_CONFIGS_COLLECTION)
        .where('ownerUid', '==', params.ownerUid)
        .where('workspaceId', '==', null)
        .limit(cap);

  const snap = await query.get();
  return snap.docs.map((d) => d.data() as SavedAgentConfigRecord);
}

export async function bumpSavedAgentVersion(params: {
  agentId: string;
  actorUid: string;
  workspaceId?: string;
  patch: Partial<z.infer<typeof savedAgentInputSchema>>;
}): Promise<SavedAgentConfigRecord | null> {
  if (params.patch.allowedTools) {
    const toolsCheck = validateAllowedToolIds(params.patch.allowedTools);
    if (!toolsCheck.ok) {
      throw new Error(`Unknown tool IDs: ${toolsCheck.unknownTools.join(', ')}`);
    }
  }

  const db = getAdminDb();
  if (!db) return null;
  const ref = db.collection(AGENT_CONFIGS_COLLECTION).doc(params.agentId);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const current = snap.data() as SavedAgentConfigRecord;
    if (params.workspaceId && current.workspaceId !== params.workspaceId) return null;
    if (!params.workspaceId && current.ownerUid !== params.actorUid) return null;

    const updated: SavedAgentConfigRecord = {
      ...current,
      ...params.patch,
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    };
    tx.update(ref, {
      ...params.patch,
      version: updated.version,
      updatedAt: updated.updatedAt,
      updatedAtServer: FieldValue.serverTimestamp(),
    });
    return updated;
  });
}
