import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generateStudioImage } from '@/lib/agent/imageGenerator';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { logEvent } from '@/lib/observability/logger';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkAutoMaintenance, formatMaintenanceResponse } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 40;

const imageReqSchema = z.object({
  prompt: z.string().trim().min(4).max(600),
  aspect: z.enum(['1:1', '4:5', '9:16', '16:9']).optional().default('1:1'),
  style: z
    .enum([
      'auto',
      'logo',
      'poster',
      'photorealistic',
      'studio_product',
      'cinematic',
      '3d_render',
      'editorial',
      'illustration',
      'minimal_bg',
    ])
    .optional()
    .default('auto'),
  quality: z.enum(['hd', 'fast']).optional().default('hd'),
  enhancePrompt: z.boolean().optional().default(true),
  consent: z.literal(true),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  try {
    const settings = await getSystemSettings();
    if (settings.agentEnabled === false && !isAdmin) {
      return NextResponse.json(
        { error: 'AI Image Studio is currently paused. Poster Designer themes remain available.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const maintenance = await checkAutoMaintenance(['cloudflare']);
  if (maintenance.underMaintenance && !isAdmin) {
    return NextResponse.json(
      formatMaintenanceResponse(
        maintenance.retryAfter,
        maintenance.retryAfterIso,
        maintenance.message
      ),
      {
        status: 503,
        headers: { 'Retry-After': String(maintenance.retryAfter), 'X-Request-Id': requestId },
      }
    );
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = imageReqSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Describe your image (4–600 chars) and confirm processing consent.' },
      { status: 400 }
    );
  }

  const dailyLimit = isAdmin ? 30 : user.plan === 'pro' ? 15 : 5;
  const quota = await checkRateLimit(
    `img-day:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal
  );
  if (!quota.ok) {
    return rateLimitedResponse(
      'Daily AI image generation limit reached. Try again tomorrow or use Poster Designer themes.',
      quota.retryAfter
    );
  }

  const result = await generateStudioImage({
    prompt: parsed.data.prompt,
    aspect: parsed.data.aspect,
    style: parsed.data.style,
    quality: parsed.data.quality,
    enhancePrompt: parsed.data.enhancePrompt,
  });

  logEvent({
    event: 'image_generate',
    requestId,
    status: result.ok ? 'ok' : 'error',
    meta: {
      aspect: parsed.data.aspect,
      quality: parsed.data.quality,
      ...(result.ok
        ? { engine: result.internalProvider }
        : { cfErrorCode: result.cfErrorCode ?? 0 }),
    },
  });

  const db = getAdminDb();
  if (db) {
    void db
      .collection('usage_events')
      .add({
        userId: user.uid,
        tool: 'image_studio',
        provider: result.ok ? result.internalProvider : 'cf/image-error',
        ok: result.ok,
        aspect: parsed.data.aspect,
        style: parsed.data.style,
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch(() => {});
  }

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: { 'X-Request-Id': requestId } }
    );
  }

  return NextResponse.json(
    {
      dataUrl: result.dataUrl,
      usedPrompt: result.usedPrompt,
      aspect: parsed.data.aspect,
      style: parsed.data.style,
      width: result.width,
      height: result.height,
    },
    { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
  );
}
