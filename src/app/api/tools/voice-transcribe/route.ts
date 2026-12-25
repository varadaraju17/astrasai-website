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
} from '@/lib/security/http';
import { reserveProviderCall } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 40;

// Comfortably under Vercel Functions' 4.5 MB request body cap
const MAX_AUDIO_BYTES = 3_500_000;
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
]);

const summarySchema = z.object({
  summary: z.string().max(1500),
  actionItems: z.array(z.string().max(300)).max(10),
});

async function summarizeTranscript(
  transcript: string
): Promise<{ summary: string; actionItems: string[] } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!geminiKey) return null;
  const budget = await reserveProviderCall('gemini');
  if (!budget.ok) return null;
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
                {
                  text: `Summarize this transcript concisely and list concrete action items. Return STRICT JSON only:\n{"summary":"2-4 sentence summary","actionItems":["string"]}\n\nTranscript:\n${transcript.slice(0, 12_000)}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 600,
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const raw =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim() ?? '';
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const parsed = summarySchema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'voice_studio') && user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Voice Studio transcription is currently paused. Browser speech playback remains available.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_AUDIO_BYTES + 100_000) {
    return payloadTooLargeResponse('Please upload an audio clip up to 3.5 MB.');
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart audio upload.' }, { status: 400 });
  }

  if (form.get('consent') !== 'true') {
    return NextResponse.json(
      { error: 'Please confirm audio processing consent before transcribing.' },
      { status: 400 }
    );
  }

  const file = form.get('audio');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please attach or record an audio clip.' }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
    return payloadTooLargeResponse('Audio file must be between 1 B and 3.5 MB.');
  }
  const normalizedMime = file.type.split(';')[0].trim().toLowerCase();
  if (normalizedMime && !ALLOWED_AUDIO_TYPES.has(normalizedMime)) {
    return NextResponse.json(
      { error: 'Supported formats: MP3, WAV, M4A, WebM, or OGG.' },
      { status: 400 }
    );
  }

  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  if (!groqKey || groqKey === 'your_groq_api_key_here') {
    return NextResponse.json({ error: 'Transcription service is not configured yet.' }, { status: 503 });
  }

  const dailyLimit = user.role === 'admin' ? 50 : user.plan === 'pro' ? 25 : 5;
  const quota = await checkRateLimit(`voice-day:${getUtcDayBucket()}`, user.uid, dailyLimit, 86_400);
  if (!quota.ok) {
    return rateLimitedResponse('Daily Voice Studio limit reached.', quota.retryAfter);
  }

  const budget = await reserveProviderCall('groq');
  if (!budget.ok) {
    return rateLimitedResponse('Transcription is temporarily at capacity. Please try again later.', budget.retryAfter);
  }

  try {
    const upstream = new FormData();
    upstream.append('file', file, file.name || 'recording.webm');
    upstream.append('model', 'whisper-large-v3-turbo');
    upstream.append('response_format', 'json');

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: upstream,
      signal: AbortSignal.timeout(25_000),
    });

    const data = (await res.json().catch(() => null)) as { text?: string } | null;
    const transcript = typeof data?.text === 'string' ? data.text.trim() : '';

    // Log minimal metadata ONLY — never raw audio or transcript text
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'voice_studio',
          provider: 'groq/whisper-large-v3-turbo',
          ok: res.ok && Boolean(transcript),
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    if (!res.ok || !transcript) {
      return NextResponse.json(
        { error: 'Could not transcribe that audio clip. Try a clearer recording.' },
        { status: 502 }
      );
    }

    const includeSummary = form.get('includeSummary') === 'true';
    const summaryData = includeSummary ? await summarizeTranscript(transcript) : null;

    return NextResponse.json(
      {
        transcript,
        summary: summaryData?.summary ?? null,
        actionItems: summaryData?.actionItems ?? [],
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Transcription timed out. Please try a shorter clip.' },
      { status: 502 }
    );
  }
}
