import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 30;

const ttsSchema = z.object({
  text: z.string().trim().min(1).max(1500),
  voice: z
    .enum([
      'en-IN-NeerjaNeural',
      'en-IN-PrabhatNeural',
      'en-US-AriaNeural',
      'en-US-GuyNeural',
      'en-GB-SoniaNeural',
    ])
    .optional()
    .default('en-IN-NeerjaNeural'),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'voice_studio') && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Voice MP3 synthesis is currently paused. Browser playback remains available.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const bodyResult = await readJsonWithLimit(req, 8 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = ttsSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter 1 to 1,500 characters and choose a supported voice.' },
      { status: 400 }
    );
  }

  const dailyLimit = user.role === 'admin' ? 50 : user.plan === 'pro' ? 25 : 5;
  const quota = await checkRateLimit(`tts-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily MP3 synthesis limit reached.', quota.retryAfter);
  }

  const fastApiUrl = (process.env.FASTAPI_URL || '').trim().replace(/\/+$/, '');
  const sharedSecret = (process.env.FASTAPI_SHARED_SECRET || '').trim();
  if (!fastApiUrl || !sharedSecret) {
    return NextResponse.json(
      { error: 'MP3 export service is not connected yet. Use instant browser playback above.' },
      { status: 503 }
    );
  }

  const requestId = req.headers.get('x-request-id')?.trim() || crypto.randomUUID();
  try {
    const res = await fetch(`${fastApiUrl}/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': sharedSecret,
        'X-Request-Id': requestId,
      },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(25_000),
    });

    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'voice_tts',
          provider: 'fastapi/edge-tts',
          ok: res.ok,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            res.status === 404
              ? 'MP3 export activates after the next backend release. Instant browser playback works right now.'
              : 'MP3 synthesis failed. Try instant browser playback or shorten your text.',
        },
        { status: res.status === 404 ? 503 : 502 }
      );
    }

    const bytes = await res.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': 'attachment; filename="astras-voice.mp3"',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'MP3 export service timed out. Instant browser playback remains available.' },
      { status: 502 }
    );
  }
}
