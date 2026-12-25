import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docDocumentSchema } from '@/lib/agent/schemas';
import { requireActiveUser } from '@/lib/auth/authorize';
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
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 35;

// Keep comfortably beneath Vercel Functions' 4.5 MB default request limit
const MAX_BODY_BYTES = 3_500_000;
const SAFE_IMG_DATA_RE = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

const docStructureSchema = z.object({
  title: z.string().trim().max(120).optional().default('Structured Document'),
  text: z.string().trim().max(16_000).optional().default(''),
  imageDataUrl: z.string().max(3_200_000).optional().default(''),
  consentFreeTierAi: z.literal(true),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'doc_studio') && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'AI Document Structuring is currently paused. CSV/Markdown local mode remains available.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse('Request exceeds the 3.5 MB upload limit.')
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = docStructureSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Provide text or a PNG/JPG/WebP image and accept AI processing consent.' },
      { status: 400 }
    );
  }

  if (!parsed.data.text && !parsed.data.imageDataUrl) {
    return NextResponse.json({ error: 'Please paste text or upload an image.' }, { status: 400 });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey) {
    return NextResponse.json({ error: 'AI extraction is not configured yet.' }, { status: 503 });
  }

  const dailyLimit = user.role === 'admin' ? 50 : user.plan === 'pro' ? 30 : 5;
  const quota = await checkRateLimit(`doc-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily AI Document Studio limit reached.', quota.retryAfter);
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return rateLimitedResponse('AI extraction is temporarily at capacity. Please use Quick Format or try again later.', budget.retryAfter);
  }

  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are an executive document designer and data analyst. Transform the user input into a thorough, polished, boardroom-ready STRICT JSON document (no markdown fences, no commentary) matching this exact schema:
{"title":"Clear executive title","subtitle":"Concise 1-line summary or document type","sections":[{"heading":"Section title","paragraphs":["Clear, crisp executive prose preserving all key facts"],"bullets":["Concrete highlight, metric, or takeaway"],"table":{"headers":["Column"],"rows":[["Value"]]}}]}

Quality rules:
- Always include an "Executive Summary" section first with a sharp overview paragraph and key bullet highlights.
- When extracting from an image (logo, receipt, invoice, whiteboard, chart, screenshot), describe EVERY visible element, text label, color palette/branding details, layout observations, or exact line items with high precision — never return a vague 2-line summary.
- When tabular data, pricing, metrics, or structured attributes exist, represent them in clean "table" objects.
- Add a final "Recommended Next Steps" or "Key Observations" section with actionable bullets when helpful.
- Hint title: ${parsed.data.title}
${parsed.data.text ? `User Notes / Content:\n${parsed.data.text}` : 'Analyze the attached image thoroughly and extract all visible text, branding, metrics, and structure.'}`,
    },
  ];

  if (parsed.data.imageDataUrl) {
    const match = SAFE_IMG_DATA_RE.exec(parsed.data.imageDataUrl);
    if (!match) {
      return NextResponse.json(
        { error: 'Only base64 PNG, JPG, or WebP images are supported.' },
        { status: 400 }
      );
    }
    const mimeType = parsed.data.imageDataUrl.slice(5, parsed.data.imageDataUrl.indexOf(';'));
    parts.push({ inlineData: { mimeType, data: match[1] } });
  }

  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            maxOutputTokens: 4096,
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(25_000),
      }
    );

    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    } | null;

    const rawText =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim() ?? '';

    const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const parsedJson = jsonText ? (JSON.parse(jsonText) as unknown) : null;
    const validated = docDocumentSchema.safeParse(parsedJson);

    // Log token counts ONLY — never raw document text or image
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'doc_studio',
          provider: 'gemini-3.5-flash-lite',
          ok: res.ok && validated.success,
          promptTokens: Number(data?.usageMetadata?.promptTokenCount || 0),
          completionTokens: Number(data?.usageMetadata?.candidatesTokenCount || 0),
          totalTokens: Number(data?.usageMetadata?.totalTokenCount || 0),
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!res.ok || !validated.success) {
      return NextResponse.json(
        { error: 'Could not extract structured JSON from that input. Try clearer text or image.' },
        { status: 422 }
      );
    }

    return NextResponse.json(
      { document: validated.data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Document extraction failed or timed out. Local CSV/Markdown mode still works.' },
      { status: 502 }
    );
  }
}
