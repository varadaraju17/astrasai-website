import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  isValidEmbeddingVector,
  searchFirestoreVectors,
} from '@/lib/agent/rag/firestoreVectorStore';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import {
  checkAutoMaintenance,
  formatMaintenanceResponse,
  reserveProviderCall,
} from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const searchSchema = z.object({
  workspaceId: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine((id) => !id.includes('/')),
  query: z.string().trim().min(2).max(400),
  aclTag: z.enum(['public', 'sales', 'hr', 'internal']).optional(),
  topK: z.number().int().min(1).max(10).optional().default(5),
});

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
        { error: 'Cloud vector search is currently paused.' },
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

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = searchSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide workspaceId and query.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  const wsDoc = await db.collection('rag_workspaces').doc(parsed.data.workspaceId).get();
  if (!wsDoc.exists || wsDoc.data()?.deletionPending === true) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }
  const wsData = wsDoc.data();
  const linkedWorkspaceId = wsData?.enterpriseWorkspaceId;
  let isConfidential = false;
  if (linkedWorkspaceId) {
    const member =
      typeof linkedWorkspaceId === 'string' && !linkedWorkspaceId.includes('/')
        ? await getWorkspaceForMember(linkedWorkspaceId, user.uid, isAdmin)
        : null;
    if (!member) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    isConfidential = Boolean(member.workspace.quota?.confidentialOnly);
  } else if (wsData?.userId !== user.uid && !isAdmin) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const dailyLimit = isAdmin ? 200 : user.plan === 'pro' ? 100 : 25;
  const quota = await checkRateLimit(
    `rag-vsearch:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (quota.unavailable) {
    return NextResponse.json(
      { error: 'Cloud vector search quotas are temporarily unavailable.' },
      { status: 503 }
    );
  }
  if (!quota.ok) {
    return rateLimitedResponse('Daily cloud vector search limit reached.', quota.retryAfter);
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json({ error: 'Semantic search is not configured.' }, { status: 503 });
  }

  const budget = await reserveProviderCall('gemini', req.signal, 1, {
    model: EMBEDDING_MODEL_ID,
    isConfidential,
  });
  if (!budget.ok) {
    if (budget.reason === 'confidential_blocked') {
      return NextResponse.json(
        { error: 'Cloud vector search has no embedding model allowed for this workspace.' },
        { status: 503 }
      );
    }
    if (budget.underMaintenance) {
      return NextResponse.json(formatMaintenanceResponse(budget.retryAfter, budget.retryAfterIso), {
        status: 503,
        headers: { 'Retry-After': String(budget.retryAfter) },
      });
    }
    return rateLimitedResponse('Search temporarily at capacity.', budget.retryAfter);
  }

  const safeQuery = redactPiiText(parsed.data.query).redactedText;

  try {
    const embRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL_ID}:embedContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL_ID}`,
          taskType: 'RETRIEVAL_QUERY',
          outputDimensionality: EMBEDDING_DIM,
          content: { parts: [{ text: safeQuery }] },
        }),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(12_000)]),
      }
    );
    const embData = (await embRes.json().catch(() => null)) as {
      embedding?: { values?: number[] };
    } | null;
    const rawVec = embData?.embedding?.values;
    if (!embRes.ok || !isValidEmbeddingVector(rawVec)) {
      return NextResponse.json({ error: 'Could not embed search query.' }, { status: 502 });
    }

    req.signal.throwIfAborted();
    const rawActiveVersion = wsData?.activeVersion;
    const activeVersion =
      typeof rawActiveVersion === 'string' && rawActiveVersion ? rawActiveVersion : undefined;

    const result = await searchFirestoreVectors({
      workspaceId: parsed.data.workspaceId,
      queryVector: l2Normalize(rawVec),
      queryText: safeQuery,
      aclTag: parsed.data.aclTag,
      activeVersion,
      topK: parsed.data.topK,
    });

    if (result.needsIndex) {
      return NextResponse.json(
        {
          error: 'Cloud search index is still preparing. Please try again in a minute.',
          needsIndex: true,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ hits: result.hits }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Cloud vector search failed.' }, { status: 502 });
  }
}
