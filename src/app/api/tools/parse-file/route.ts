import { estimateTokenCount } from '@/lib/agent/orchestrator/compaction';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { protectOutboundPrompt } from '@/lib/shield/egressGuard';
import { extractGeminiText } from '@/lib/ai/geminiText';
import { GEMINI_USAGE_FIELDS, readProviderUsage } from '@/lib/ai/telemetry';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getOptionalAuthUser } from '@/lib/auth/session';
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
import {
  checkAutoMaintenance,
  formatMaintenanceResponse,
  recordProviderTokens,
  reserveModelCall,
} from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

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

function hasOfficeMagicBytes(bytes: Uint8Array, lowerFilename: string): boolean {
  if (bytes.length < 4) return false;
  if (lowerFilename.endsWith('.pdf')) {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  }
  // .xlsx and .docx are ZIP archives starting with PK\x03\x04
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function hasImageMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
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

  // Check Content-Length BEFORE parsing multipart formData
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES + 200_000) {
    return payloadTooLargeResponse('File exceeds the 3.5 MB limit.');
  }

  try {
    const settings = await getSystemSettings();
    const anyFileSkillOn =
      settings.agentEnabled !== false &&
      (isSkillEnabled(settings, 'doc_studio') ||
        isSkillEnabled(settings, 'invoice_auditor') ||
        isSkillEnabled(settings, 'rag_sandbox'));
    if (!anyFileSkillOn) {
      const user = await getOptionalAuthUser(req);
      if (user?.role !== 'admin') {
        return NextResponse.json(
          { error: 'File import is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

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
  const lowerName = filename.toLowerCase();
  const mode = formData.get('mode') === 'invoice' ? 'invoice' : 'text';
  const consent = formData.get('consent') === 'true';
  const fileBytes = new Uint8Array(await entry.arrayBuffer());

  // 1) Server-side parsing for .xlsx, .docx, .pdf (in-memory only, authenticated)
  if (OFFICE_EXT_RE.test(filename)) {
    const officeAuth = await requireActiveUser(req);
    if (officeAuth.response) return officeAuth.response;

    if (!hasOfficeMagicBytes(fileBytes, lowerName)) {
      return NextResponse.json(
        { error: 'File contents do not match the declared PDF, DOCX, or XLSX format.' },
        { status: 400 }
      );
    }

    const quota = await checkRateLimit('parse-file', getClientIp(req), 15, 60, req.signal, {
      failClosed: true,
    });
    if (!quota.ok) {
      return rateLimitedResponse(
        'Too many file imports. Please wait a minute and try again.',
        quota.retryAfter
      );
    }

    const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
    const secret = process.env.FASTAPI_SHARED_SECRET?.trim() || '';
    if (!fastApiUrl || !secret) {
      return NextResponse.json(
        {
          error:
            'Document import backend is not configured yet. CSV, TXT, and MD files still work locally.',
        },
        { status: 503 }
      );
    }

    const upstreamForm = new FormData();
    upstreamForm.append(
      'file',
      new Blob([fileBytes], { type: entry.type || 'application/octet-stream' }),
      filename
    );

    const requestId = getRequestId(req);
    const startedAt = Date.now();
    const headers: Record<string, string> = {
      'X-Request-Id': requestId,
      'X-Internal-Secret': secret,
    };

    try {
      const upstream = await fetch(`${fastApiUrl}/parse-file`, {
        method: 'POST',
        headers,
        body: upstreamForm,
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(25_000)]),
      });
      logEvent({
        event: 'parse_file',
        requestId,
        status: upstream.ok ? 'ok' : 'error',
        latencyMs: Date.now() - startedAt,
        meta: { httpStatus: upstream.status },
      });
      if (!upstream.ok) {
        const payload = (await upstream.json().catch(() => null)) as { detail?: string } | null;
        return NextResponse.json(
          {
            error:
              payload?.detail ||
              'Could not read that document. Make sure it is not password-protected or corrupted.',
          },
          { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 }
        );
      }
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

      if (!payload?.text) {
        return NextResponse.json(
          {
            error:
              payload?.detail ||
              'Could not read that document. Make sure it is not password-protected or corrupted.',
          },
          { status: 502 }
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
  if (!hasImageMagicBytes(fileBytes, imageMime)) {
    return NextResponse.json(
      { error: 'Uploaded file contents do not match a valid PNG, JPG, or WebP image.' },
      { status: 400 }
    );
  }

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  if (!consent) {
    return NextResponse.json(
      { error: 'Please confirm AI processing consent before uploading an image.' },
      { status: 400 }
    );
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

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey || geminiKey === 'your_gemini_api_key_here') {
    return NextResponse.json(
      { error: 'Image text extraction is not configured yet.' },
      { status: 503 }
    );
  }

  const dailyLimit = isAdmin ? 50 : user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(
    `parse-img-day:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily image extraction limit reached.', quota.retryAfter);
  }

  const base64 = Buffer.from(fileBytes).toString('base64');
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

  const maxOutputTokens = 4096;
  const budget = await reserveModelCall('gemini', 'gemini-3.5-flash-lite', {
    signal: req.signal,
    estimatedTokens: estimateTokenCount(prompt) + maxOutputTokens,
  });
  if (!budget.ok) {
    if (budget.underMaintenance) {
      return NextResponse.json(formatMaintenanceResponse(budget.retryAfter, budget.retryAfterIso), {
        status: 503,
        headers: { 'Retry-After': String(budget.retryAfter) },
      });
    }
    return rateLimitedResponse(
      'Image extraction is temporarily busy. Please try again shortly.',
      budget.retryAfter
    );
  }
  try {
    const safePrompt = protectOutboundPrompt(prompt, {
      destinationId: 'gemini',
      blockHighRiskSecrets: false,
    }).sanitizedText;
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: safePrompt }, { inlineData: { mimeType: imageMime, data: base64 } }],
            },
          ],
          generationConfig: { maxOutputTokens, temperature: 0.1 },
        }),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(25_000)]),
      }
    );

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
    }
    const data = res.ok
      ? ((await res.json().catch(() => null)) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
          };
        } | null)
      : null;

    const extracted = stripCodeFences(extractGeminiText(data));
    const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);
    const totalTokens = usage?.totalTokens ?? 0;
    if (totalTokens > 0) {
      await recordProviderTokens('gemini', totalTokens, 'gemini-3.5-flash-lite').catch(() => {});
    }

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
          promptTokens: usage?.promptTokens ?? 0,
          completionTokens: usage?.completionTokens ?? 0,
          totalTokens,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!res.ok || !extracted) {
      return NextResponse.json(
        {
          error:
            'Could not extract readable text from that image. Try a clearer photo or screenshot.',
        },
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
