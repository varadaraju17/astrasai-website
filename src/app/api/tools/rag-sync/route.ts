import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  getRagWorkspaceById,
  isValidEmbeddingVector,
  type RagAclTag,
  syncChunksToFirestoreVectors,
  upsertRagWorkspace,
  WorkspaceLimitError,
  WorkspaceNotFoundError,
} from '@/lib/agent/rag/firestoreVectorStore';
import {
  resolveDocumentVersion,
  type VersionedDocumentRecord,
} from '@/lib/agent/rag/docVersioning';
import { redactPiiText, scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM } from '@/lib/agent/rag/vectorStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkAutoMaintenance, formatMaintenanceResponse } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';
export const maxDuration = 30;

const syncSchema = z.object({
  workspaceId: z.string().trim().max(80).optional(),
  enterpriseWorkspaceId: z.string().trim().min(1).max(80).optional(),
  workspaceName: z.string().trim().min(1).max(60),
  docKey: z.string().trim().min(1).max(80).optional(),
  rawContent: z.string().max(100_000).optional(),
  docCount: z.number().int().min(1).max(50),
  aclTag: z.enum(['public', 'sales', 'hr', 'internal']).default('public'),
  consent: z.literal(true),
  chunks: z
    .array(
      z.object({
        id: z.number().int().min(1).max(200),
        label: z.string().max(60),
        heading: z.string().max(120).optional().default(''),
        text: z.string().trim().min(1).max(1200),
        vector: z.array(z.number().finite()).length(EMBEDDING_DIM),
      })
    )
    .min(1)
    .max(60),
});

function sanitizeLabelText(raw: string, maxLen: number): string {
  return raw
    .replace(/[\r\n[\]\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox') && !isAdmin) {
      return NextResponse.json(
        { error: 'Cloud knowledge sync is currently paused.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const maintenance = await checkAutoMaintenance(['gemini']);
  if (maintenance.underMaintenance && !isAdmin) {
    return NextResponse.json(
      formatMaintenanceResponse(
        maintenance.retryAfter,
        maintenance.retryAfterIso,
        maintenance.message
      ),
      { status: 503, headers: { 'Retry-After': String(maintenance.retryAfter) } }
    );
  }

  const dailyLimit = isAdmin ? 40 : user.plan === 'pro' ? 20 : 5;
  const quota = await checkRateLimit(
    `rag-sync-day:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily cloud vector sync limit reached.', quota.retryAfter);
  }

  // Note: 60 chunks * 768 floats is ~1.1 MB JSON — safely under 3 MB cap
  const body = await readJsonWithLimit(req, 3_000_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse('Sync payload is too large. Keep cloud sync under 60 chunks.')
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = syncSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Confirm consent and provide embedded chunks (768 dims) to sync.' },
      { status: 400 }
    );
  }

  // Reject zero, NaN, or Infinity vectors explicitly
  for (const chunk of parsed.data.chunks) {
    if (!isValidEmbeddingVector(chunk.vector)) {
      return NextResponse.json(
        { error: 'One or more chunk embeddings are invalid (zero or non-finite vector).' },
        { status: 400 }
      );
    }
  }

  let flaggedCount = 0;
  let redactedCount = 0;
  const preparedChunks = parsed.data.chunks.map((c) => {
    const labelScan = scanForPromptInjection(c.label);
    const headingScan = scanForPromptInjection(c.heading);
    const textScan = scanForPromptInjection(c.text);
    const isUnsafe = !labelScan.safe || !headingScan.safe || !textScan.safe;
    if (isUnsafe) flaggedCount += 1;

    const cleanLabel = redactPiiText(sanitizeLabelText(labelScan.sanitizedText, 60));
    const cleanHeading = redactPiiText(sanitizeLabelText(headingScan.sanitizedText, 120));
    const cleanText = redactPiiText(textScan.sanitizedText);
    redactedCount +=
      cleanLabel.redactionCount + cleanHeading.redactionCount + cleanText.redactionCount;

    const aclTag: RagAclTag = isUnsafe ? 'quarantined' : parsed.data.aclTag;
    return {
      id: c.id,
      label: cleanLabel.redactedText || `Source #${c.id}`,
      heading: cleanHeading.redactedText,
      text: cleanText.redactedText,
      aclTag,
      vector: l2Normalize(c.vector),
    };
  });

  try {
    let linkedEntId = parsed.data.enterpriseWorkspaceId;
    let derivedOrgId: string | undefined;
    let allowLinkedWorkspaceMember = false;

    if (parsed.data.workspaceId) {
      const existing = await getRagWorkspaceById(parsed.data.workspaceId);
      if (existing?.enterpriseWorkspaceId) {
        if (linkedEntId && linkedEntId !== existing.enterpriseWorkspaceId) {
          return NextResponse.json(
            { error: 'Cannot re-link a knowledge base to another workspace.' },
            { status: 403 }
          );
        }
        linkedEntId = existing.enterpriseWorkspaceId;
      }
    }

    if (linkedEntId) {
      const summary = await getWorkspaceForMember(linkedEntId, user.uid, isAdmin);
      if (!summary) {
        return NextResponse.json({ error: 'Enterprise workspace not found.' }, { status: 404 });
      }
      if (!isRoleAtLeast(summary.role, 'editor')) {
        return NextResponse.json(
          { error: 'Workspace viewers cannot sync knowledge bases.' },
          { status: 403 }
        );
      }
      derivedOrgId = summary.workspace.orgId;
      allowLinkedWorkspaceMember = true;
    }

    const maxWorkspaces = parsed.data.workspaceId
      ? undefined
      : isAdmin
        ? 50
        : user.plan === 'pro'
          ? 15
          : 3;

    const ws = await upsertRagWorkspace({
      userId: user.uid,
      name: parsed.data.workspaceName,
      workspaceId: parsed.data.workspaceId,
      enterpriseWorkspaceId: linkedEntId,
      orgId: derivedOrgId,
      allowLinkedWorkspaceMember,
      isAdmin,
      maxWorkspaces,
    });

    const { syncedCount } = await syncChunksToFirestoreVectors({
      userId: user.uid,
      workspaceId: ws.id,
      docCount: parsed.data.docCount,
      isAdmin,
      allowLinkedWorkspaceMember,
      chunks: preparedChunks,
    });

    const existingVersionRecords: VersionedDocumentRecord[] = [];
    const docKey = parsed.data.docKey ?? parsed.data.workspaceName;
    const versionContent =
      parsed.data.rawContent ?? preparedChunks.map((c) => `${c.heading}\n${c.text}`).join('\n');
    const versionOutcome = resolveDocumentVersion(existingVersionRecords, docKey, versionContent);

    if (linkedEntId && derivedOrgId) {
      void appendWorkspaceAuditLog({
        orgId: derivedOrgId,
        workspaceId: linkedEntId,
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: 'rag.workspace.synced',
        target: ws.id,
        details: `Synced ${syncedCount} chunks across ${parsed.data.docCount} docs (v${versionOutcome.record.version}, quarantined: ${flaggedCount}).`,
      });
    }

    return NextResponse.json(
      {
        workspaceId: ws.id,
        workspaceName: ws.name,
        syncedCount,
        flaggedInjectionChunks: flaggedCount,
        quarantinedChunks: flaggedCount,
        redactedPiiCount: redactedCount,
        versionInfo: {
          docKey: versionOutcome.record.docKey,
          version: versionOutcome.record.version,
          contentHash: versionOutcome.record.contentHash,
          duplicate: versionOutcome.duplicate,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof WorkspaceLimitError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof WorkspaceNotFoundError) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Could not sync your knowledge base to the cloud right now.' },
      { status: 503 }
    );
  }
}
