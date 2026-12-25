import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { syncChunksToFirestoreVectors, upsertRagWorkspace } from '@/lib/agent/rag/firestoreVectorStore';
import { scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
import { EMBEDDING_DIM } from '@/lib/agent/rag/vectorStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

const syncSchema = z.object({
  workspaceId: z.string().trim().max(80).optional(),
  workspaceName: z.string().trim().min(1).max(60),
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

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  const dailyLimit = user.role === 'admin' ? 40 : user.plan === 'pro' ? 20 : 5;
  const quota = await checkRateLimit(`rag-sync-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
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

  const flaggedCount = parsed.data.chunks.filter(
    (c) => !scanForPromptInjection(c.text).safe
  ).length;

  try {
    const ws = await upsertRagWorkspace({
      userId: user.uid,
      name: parsed.data.workspaceName,
      workspaceId: parsed.data.workspaceId,
    });

    const { syncedCount } = await syncChunksToFirestoreVectors({
      userId: user.uid,
      workspaceId: ws.id,
      docCount: parsed.data.docCount,
      chunks: parsed.data.chunks.map((c) => ({
        ...c,
        text: scanForPromptInjection(c.text).sanitizedText,
        aclTag: parsed.data.aclTag,
      })),
    });

    return NextResponse.json(
      {
        workspaceId: ws.id,
        workspaceName: ws.name,
        syncedCount,
        flaggedInjectionChunks: flaggedCount,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not sync your knowledge base to the cloud right now.' },
      { status: 503 }
    );
  }
}
