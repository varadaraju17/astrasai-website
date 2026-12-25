import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
} from '@/lib/security/http';
import { logEvent } from '@/lib/observability/logger';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_FILE_BYTES = 3_500_000;
const OFFICE_EXT_RE = /\.(xlsx|docx|pdf)$/i;
const IMAGE_MIME_MAP: Record<string, string> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/webp': 'image/webp',
};

function detectImageMime(file: File): string | null {
  const byType = IMAGE_MIME_MAP[file.type.toLowerCase()];
  if (byType) return byType;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return null;
}

function stripCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:csv|text|markdown)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart upload.' }, { status: 400 });
  }

  const entry = formData.get('file');
  if (!(entry instanceof File)) {
    return NextResponse.json({ error: 'No file was attached.' }, { status: 400 });
  }

  if (entry.size === 0) {
    return NextResponse.json({ error: 'The uploaded file is empty.' }, { status: 400 });
  }
  if (entry.size > MAX_FILE_BYTES) {
    return payloadTooLargeResponse('File exceeds the 3.5 MB limit.');
  }

  const filename = (entry.name || 'upload').trim().slice(0, 120);
  const mode = formData.get('mode') === 'invoice' ? 'invoice' : 'text';
  const consent = formData.get('consent') === 'true';

  // 1) Zero-AI server-side parsing for .xlsx, .docx, .pdf (in-memory only on FastAPI)
  if (OFFICE_EXT_RE.test(filename)) {
    const quota = await checkRateLimit('parse-file', getClientIp(req), 15, 60);
    if (!quota.ok) {
      return rateLimitedResponse('Too many file imports. Please wait a minute and try again.', quota.retryAfter);
    }

    const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
    if (!fastApiUrl) {
      return NextResponse.json(
        { error: 'Document import backend is not configured yet. CSV, TXT, and MD files still work locally.' },
        { status: 503 }
      );
    }

    const upstreamForm = new FormData();
    upstreamForm.append('file', entry, filename);

    const requestId = getRequestId(req);
    const startedAt = Date.now();
    const headers: Record<string, string> = { 'X-Request-Id': requestId };
    const secret = process.env.FASTAPI_SHARED_SECRET?.trim() || '';
    if (secret) headers['X-Internal-Secret'] = secret;

    try {
      const upstream = await fetch(`${fastApiUrl}/parse-file`, {
        method: 'POST',
        headers,
        body: upstreamForm,
        signal: AbortSignal.timeout(25_000),
      });
      logEvent({
        event: 'parse_file',
        requestId,
        status: upstream.ok ? 'ok' : 'error',
        latencyMs: Date.now() - startedAt,
        meta: { httpStatus: upstream.status },
      });
      const payload = (await upstream.json().catch(() => null)) as {
        detail?: string;
        format?: string;
        text?: string;
        csvText?: string;
        rowCount?: number;
        pageCount?: number;
        truncated?: boolean;
        filename?: string;
      } | null;

      if (!upstream.ok || !payload?.text) {
        return NextResponse.json(
          { error: payload?.detail || 'Could not read that document. Make sure it is not password-protected or corrupted.' },
          { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 }
        );
      }

      return NextResponse.json(
        {
          filename: payload.filename || filename,
          format: payload.format || 'doc',
          text: payload.text,
          csvText: payload.csvText || '',
          rowCount: payload.rowCount,
          pageCount: payload.pageCount,
          truncated: Boolean(payload.truncated),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    } catch {
      return NextResponse.json(
        { error: 'Document import timed out. Please try a smaller file or CSV format.' },
        { status: 502 }
      );
    }
  }

  // 2) Consent-gated multimodal OCR for PNG / JPG / WebP images
  const imageMime = detectImageMime(entry);
  if (!imageMime) {
    return NextResponse.json(
      { error: 'Supported formats: .xlsx, .docx, .pdf, .png, .jpg, and .webp.' },
      { status: 400 }
    );
  }

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  if (!consent) {
    return NextResponse.json(
      { error: 'Please confirm AI processing consent before uploading an image.' },
      { status: 400 }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json({ error: 'Image text extraction is not configured yet.' }, { status: 503 });
  }

  const dailyLimit = user.role === 'admin' ? 50 : user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(`parse-img-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily image extraction limit reached.', quota.retryAfter);
  }

  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) {
    return rateLimitedResponse('Image extraction is temporarily busy. Please try again shortly.', budget.retryAfter);
  }

  const base64 = Buffer.from(await entry.arrayBuffer()).toString('base64');
  const prompt =
    mode === 'invoice'
      ? `Extract every visible invoice, receipt, or expense line item from this image as STRICT RFC-4180 CSV with NO markdown fences and NO commentary.
Use this exact header row:
Date,Vendor,InvoiceNo,Description,Amount,Currency
Rules:
- Put each billed line item on its own row (if only a single grand total is visible, output one row for the invoice total).
- Amount must be a plain positive number with decimals (no currency symbol or commas inside Amount).
- Currency should be a 3-letter ISO code like INR, USD, EUR, or GBP when visible (leave blank if unclear).
- Use empty fields if Date or InvoiceNo is not visible. Do not invent values.`
      : `Transcribe all visible text, headings, bullet points, labels, and tables from this image clearly and accurately as plain readable text.
Rules:
- Preserve original wording, numbers, and table rows using clean spacing or pipe separators (|).
- Return ONLY the extracted text with no introductory commentary or markdown code fences.`;

  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: imageMime, data: base64 } },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 4096, temperature: 0.1 },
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

    const extracted = stripCodeFences(
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('') ?? ''
    );

    // Log token counts ONLY — never raw image or extracted content
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'file_parser_vision',
          provider: 'gemini-3.5-flash-lite',
          ok: res.ok && Boolean(extracted),
          promptTokens: Number(data?.usageMetadata?.promptTokenCount || 0),
          completionTokens: Number(data?.usageMetadata?.candidatesTokenCount || 0),
          totalTokens: Number(data?.usageMetadata?.totalTokenCount || 0),
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!res.ok || !extracted) {
      return NextResponse.json(
        { error: 'Could not extract readable text from that image. Try a clearer photo or screenshot.' },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        filename,
        format: 'image',
        text: extracted,
        csvText: mode === 'invoice' ? extracted : '',
        truncated: false,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Image extraction timed out. Please try again with a smaller or clearer image.' },
      { status: 502 }
    );
  }
}
