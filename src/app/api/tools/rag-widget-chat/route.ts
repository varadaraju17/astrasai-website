import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAnswerCitations } from '@/lib/agent/rag/citationVerifier';
import { searchFirestoreVectors } from '@/lib/agent/rag/firestoreVectorStore';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  getClientIp,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 25;

const widgetChatSchema = z.object({
  widgetId: z.string().trim().min(1).max(80),
  question: z.string().trim().min(2).max(400),
});

export async function POST(req: Request) {
  const ipLimit = await checkRateLimit('rag-widget-chat', getClientIp(req), 20, 60);
  if (!ipLimit.ok) {
    return rateLimitedResponse('Too many messages. Please wait a moment.', ipLimit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = widgetChatSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid message.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Assistant unavailable.' }, { status: 503 });

  const widgetDoc = await db.collection('rag_widgets').doc(parsed.data.widgetId).get();
  if (!widgetDoc.exists || widgetDoc.data()?.active === false) {
    return NextResponse.json({ error: 'Widget not found or inactive.' }, { status: 404 });
  }

  const widget = widgetDoc.data() || {};
  const allowedOrigins: string[] = Array.isArray(widget.allowedOrigins)
    ? widget.allowedOrigins.map(String)
    : [];
  const origin = req.headers.get('origin')?.trim().replace(/\/+$/, '') || '';
  if (allowedOrigins.length > 0 && origin) {
    const isSelf = origin.includes('astrasai.in') || origin.startsWith('http://localhost:');
    if (!isSelf && !allowedOrigins.includes(origin)) {
      return NextResponse.json({ error: 'Origin not permitted for this widget.' }, { status: 403 });
    }
  }

  const workspaceId = String(widget.workspaceId || '');
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json({ error: 'AI service not configured.' }, { status: 503 });
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return rateLimitedResponse('Assistant is temporarily busy. Please leave your contact details.', budget.retryAfter);
  }

  const sanitizedQuestion = redactPiiText(parsed.data.question).redactedText;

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
          content: { parts: [{ text: sanitizedQuestion }] },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    const embData = (await embRes.json().catch(() => null)) as {
      embedding?: { values?: number[] };
    } | null;
    const rawVec = embData?.embedding?.values;
    if (!embRes.ok || !rawVec || rawVec.length !== EMBEDDING_DIM) {
      return NextResponse.json({ error: 'Could not search knowledge base.' }, { status: 502 });
    }

    // Public widget ALWAYS enforces aclTag === 'public'
    const search = await searchFirestoreVectors({
      workspaceId,
      queryVector: l2Normalize(rawVec),
      aclTag: 'public',
      topK: 4,
    });

    if (search.needsIndex) {
      return NextResponse.json(
        {
          answer:
            'This assistant is still finishing setup. Please leave your contact details and our team will reply directly.',
          lowConfidence: true,
          sources: [],
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (search.hits.length === 0 || (search.hits[0]?.score ?? 0) < 35) {
      return NextResponse.json(
        {
          answer:
            "I couldn't find an exact answer in our published docs. Share your email or WhatsApp and a team member will help you right away.",
          lowConfidence: true,
          sources: [],
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const contextBlock = search.hits
      .map((h) => `[Source #${h.id}]\n${h.text}`)
      .join('\n\n---\n\n');
    const answerRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are a helpful customer support assistant. Answer strictly using the provided Sources. Cite [Source #N] inline. Keep replies concise and polite. If the answer is missing, invite the visitor to leave their contact info for a human follow-up.',
              },
            ],
          },
          contents: [
            { role: 'user', parts: [{ text: `Sources:\n${contextBlock}\n\nQuestion: ${sanitizedQuestion}` }] },
          ],
          generationConfig: { maxOutputTokens: 350, temperature: 0.15 },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const ansData = (await answerRes.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const answer =
      ansData?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim() || "I couldn't generate an answer right now. Please leave your contact details below.";

    const verification = verifyAnswerCitations(
      answer,
      search.hits.map((h) => ({ id: h.id, text: h.text }))
    );

    return NextResponse.json(
      {
        answer,
        lowConfidence: verification.status === 'warning',
        verification,
        sources: search.hits.map((h) => ({ id: h.id, label: h.label, score: h.score })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Assistant temporarily unavailable.' }, { status: 502 });
  }
}
