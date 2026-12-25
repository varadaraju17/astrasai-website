import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { searchFirestoreVectors } from '@/lib/agent/rag/firestoreVectorStore';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const searchSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80),
  query: z.string().trim().min(2).max(400),
  aclTag: z.enum(['public', 'sales', 'hr', 'internal']).optional(),
  topK: z.number().int().min(1).max(10).optional().default(5),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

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

  // Enforce workspace ownership before querying vectors
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  const wsDoc = await db.collection('rag_workspaces').doc(parsed.data.workspaceId).get();
  if (!wsDoc.exists || (wsDoc.data()?.userId !== user.uid && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const quota = await checkRateLimit(`rag-vsearch:${getUtcDayBucket()}`, user.uid, 120, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily cloud vector search limit reached.', quota.retryAfter);
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json({ error: 'Embeddings API not configured.' }, { status: 503 });
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return rateLimitedResponse('Search temporarily at capacity.', budget.retryAfter);
  }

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
          content: { parts: [{ text: parsed.data.query }] },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    const embData = (await embRes.json().catch(() => null)) as {
      embedding?: { values?: number[] };
    } | null;
    const rawVec = embData?.embedding?.values;
    if (!embRes.ok || !rawVec || rawVec.length !== EMBEDDING_DIM) {
      return NextResponse.json({ error: 'Could not embed search query.' }, { status: 502 });
    }

    const result = await searchFirestoreVectors({
      workspaceId: parsed.data.workspaceId,
      queryVector: l2Normalize(rawVec),
      aclTag: parsed.data.aclTag,
      topK: parsed.data.topK,
    });

    if (result.needsIndex) {
      return NextResponse.json(
        {
          error:
            'Cloud search index is still preparing. Please try again in a minute.',
          needsIndex: true,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { hits: result.hits },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Cloud vector search failed.' }, { status: 502 });
  }
}
