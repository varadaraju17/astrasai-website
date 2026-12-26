import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_TTS_BYTES = 10 * 1024 * 1024; // 10 MB cap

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

async function readAudioWithLimit(
  body: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'voice_studio') && !isAdmin) {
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

  const dailyLimit = isAdmin ? 50 : user.plan === 'pro' ? 25 : 5;
  const quota = await checkRateLimit(
    `tts-day:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal
  );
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

  const requestId = getRequestId(req);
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

    if (!res.ok || !res.body) {
      return NextResponse.json(
        {
          error:
            res.status === 404
              ? 'MP3 export is temporarily unavailable. Instant browser playback works right now.'
              : 'MP3 synthesis failed. Try instant browser playback or shorten your text.',
        },
        { status: res.status === 404 ? 503 : 502 }
      );
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_TTS_BYTES) {
      await res.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: 'Generated audio exceeds the 10 MB limit. Try shorter text.' },
        { status: 413 }
      );
    }

    const bytes = await readAudioWithLimit(res.body, MAX_TTS_BYTES);
    if (!bytes) {
      return NextResponse.json(
        { error: 'Generated audio exceeded the 10 MB limit or failed to transfer.' },
        { status: 502 }
      );
    }

    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': 'attachment; filename="astras-voice.mp3"',
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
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
