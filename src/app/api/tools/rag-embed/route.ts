import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 25;

const embedSchema = z.object({
  texts: z.array(z.string().trim().min(1).max(1200)).min(1).max(24),
  taskType: z.enum(['RETRIEVAL_DOCUMENT', 'RETRIEVAL_QUERY']).default('RETRIEVAL_DOCUMENT'),
  consent: z.literal(true),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox') && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Smart semantic indexing is currently paused. Instant local search remains active.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const bodyResult = await readJsonWithLimit(req, 36 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = embedSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Provide 1 to 24 texts (max 1,200 chars each) and confirm AI processing consent.' },
      { status: 400 }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json(
      { error: 'Smart semantic indexing is not configured yet. Instant local search remains active.' },
      { status: 503 }
    );
  }

  const dailyLimit = user.role === 'admin' ? 120 : user.plan === 'pro' ? 60 : 20;
  const quota = await checkRateLimit(`rag-embed-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily semantic indexing limit reached.', quota.retryAfter);
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return rateLimitedResponse(
      'Semantic search is temporarily at capacity. Instant local search still works right away.',
      budget.retryAfter
    );
  }

  const requests = parsed.data.texts.map((text) => ({
    model: `models/${EMBEDDING_MODEL_ID}`,
    taskType: parsed.data.taskType,
    outputDimensionality: EMBEDDING_DIM,
    content: { parts: [{ text }] },
  }));

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL_ID}:batchEmbedContents`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({ requests }),
        signal: AbortSignal.timeout(20_000),
      }
    );

    const data = (await res.json().catch(() => null)) as {
      embeddings?: Array<{ values?: number[] }>;
    } | null;

    const rawVectors = data?.embeddings?.map((e) => e.values ?? []) ?? [];
    const valid =
      res.ok &&
      rawVectors.length === parsed.data.texts.length &&
      rawVectors.every((v) => v.length === EMBEDDING_DIM);

    // Log counts ONLY — never raw text or embedding vectors
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'rag_embed',
          provider: EMBEDDING_MODEL_ID,
          ok: valid,
          batchCount: parsed.data.texts.length,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!valid) {
      return NextResponse.json(
        { error: 'Could not index semantic search right now. Using instant local search instead.' },
        { status: 502 }
      );
    }

    // Required L2 normalization for gemini-embedding-001 when dim < 3072
    const vectors = rawVectors.map((vec) => l2Normalize(vec));
    return NextResponse.json(
      { dim: EMBEDDING_DIM, vectors },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Indexing timed out. Instant local search remains active.' },
      { status: 502 }
    );
  }
}
