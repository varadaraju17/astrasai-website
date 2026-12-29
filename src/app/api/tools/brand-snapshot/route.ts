import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { estimateTokenCount } from '@/lib/agent/orchestrator/compaction';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { extractGeminiText } from '@/lib/ai/geminiText';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import type { BrandMentionSample } from '@/lib/agent/types';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import {
  checkAutoMaintenance,
  formatMaintenanceResponse,
  recordProviderTokens,
  reserveModelCall,
} from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 35;
const SAMPLE_MAX_TOKENS = 700;

const brandSnapshotSchema = z.object({
  brandName: z.string().trim().min(2).max(80),
  industry: z.string().trim().min(2).max(80),
  region: z.string().trim().max(60).optional().default('India'),
  consentFreeTierAi: z.literal(true),
});

function sanitizePromptField(raw: string): string {
  return raw
    .replace(/[\r\n\u0000-\u001F\u007F<>[\]{}`"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isBrandMentioned(excerpt: string, brandName: string): boolean {
  const escaped = escapeRegExp(brandName.trim());
  if (!escaped) return false;
  const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
  return re.test(excerpt);
}

const POSITIVE_CUE_RE =
  /\b(?:leader|leading|popular|trusted|best|top|renowned|innovative|strong|widely|recommended|known\s+for|specializ(?:es|ing)|flagship|premier)\b/i;

const NEGATION_OR_NEGATIVE_CUE_RE =
  /\b(?:not|never|no\s+longer|rarely|hardly|isn't|aren't|doesn't|don't|poor|worst|avoid|scam|lawsuit|complaint|complaints|criticiz(?:ed|es)|negative|unreliable|weak)\b/i;

function classifyMentionSentiment(
  excerpt: string,
  brandName: string,
  mentioned: boolean
): 'positive' | 'neutral' | 'absent' {
  if (!mentioned) return 'absent';
  const idx = excerpt.toLowerCase().indexOf(brandName.toLowerCase());
  const window =
    idx >= 0 ? excerpt.slice(Math.max(0, idx - 60), idx + brandName.length + 140) : excerpt;
  if (NEGATION_OR_NEGATIVE_CUE_RE.test(window)) return 'neutral';
  return POSITIVE_CUE_RE.test(window) ? 'positive' : 'neutral';
}

async function queryGeminiSample(
  prompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<BrandMentionSample | null> {
  if (signal.aborted) return null;
  const budget = await reserveModelCall('gemini', 'gemini-3.5-flash-lite', {
    signal,
    estimatedTokens: estimateTokenCount(prompt) + SAMPLE_MAX_TOKENS,
  });
  if (!budget.ok || signal.aborted) return null;
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: SAMPLE_MAX_TOKENS, temperature: 0.35 },
        }),
        signal,
      }
    );
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return null;
    }
    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      usageMetadata?: unknown;
    } | null;
    const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);
    const totalTokens = usage?.totalTokens ?? 0;
    if (totalTokens > 0) {
      await recordProviderTokens('gemini', totalTokens, 'gemini-3.5-flash-lite').catch(() => {});
    }
    const text = extractGeminiText(data).trim();
    if (!text) return null;
    return {
      provider: 'AI Assistant A',
      modelNote: 'Live sampled response',
      prompt,
      mentioned: false,
      sentiment: 'absent',
      excerpt: text.slice(0, 1400),
    };
  } catch {
    return null;
  }
}

async function queryGroqSample(
  prompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<BrandMentionSample | null> {
  if (signal.aborted) return null;
  const budget = await reserveModelCall('groq', 'openai/gpt-oss-20b', {
    signal,
    estimatedTokens: estimateTokenCount(prompt) + SAMPLE_MAX_TOKENS,
  });
  if (!budget.ok || signal.aborted) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: SAMPLE_MAX_TOKENS,
        temperature: 0.35,
      }),
      signal,
    });
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return null;
    }
    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: unknown;
    } | null;
    const totalTokens = readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS)?.totalTokens ?? 0;
    if (totalTokens > 0) {
      await recordProviderTokens('groq', totalTokens, 'openai/gpt-oss-20b').catch(() => {});
    }
    const text = data?.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) return null;
    return {
      provider: 'AI Assistant B',
      modelNote: 'Live sampled response',
      prompt,
      mentioned: false,
      sentiment: 'absent',
      excerpt: text.slice(0, 1400),
    };
  } catch {
    return null;
  }
}

async function queryOpenRouterSample(
  prompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<BrandMentionSample | null> {
  if (signal.aborted) return null;
  const budget = await reserveModelCall('openrouter', 'openrouter/free', {
    signal,
    estimatedTokens: estimateTokenCount(prompt) + SAMPLE_MAX_TOKENS,
  });
  if (!budget.ok || signal.aborted) return null;
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://astrasai.in',
        'X-Title': 'Astras AI Brand Mention Snapshot',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: SAMPLE_MAX_TOKENS,
        temperature: 0.35,
        provider: { data_collection: 'deny' },
      }),
      signal,
    });
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return null;
    }
    const data = (await res.json().catch(() => null)) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: unknown;
    } | null;
    const totalTokens = readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS)?.totalTokens ?? 0;
    if (totalTokens > 0) {
      await recordProviderTokens('openrouter', totalTokens, 'openrouter/free').catch(() => {});
    }
    const text = data?.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) return null;
    return {
      provider: 'AI Assistant C',
      modelNote: 'Live sampled response',
      prompt,
      mentioned: false,
      sentiment: 'absent',
      excerpt: text.slice(0, 1400),
    };
  } catch {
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
    if (!isSkillEnabled(settings, 'brand_snapshot') && !isAdmin) {
      return NextResponse.json(
        { error: 'AI Brand Mention Snapshot is currently paused by the administrator.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const maintenance = await checkAutoMaintenance(['gemini', 'groq', 'openrouter']);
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

  const bodyResult = await readJsonWithLimit(req, 4 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = brandSnapshotSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Brand name, category, and AI processing consent are required.' },
      { status: 400 }
    );
  }

  const brandName = redactPiiText(sanitizePromptField(parsed.data.brandName)).redactedText;
  const industry = redactPiiText(sanitizePromptField(parsed.data.industry)).redactedText;
  const region = redactPiiText(sanitizePromptField(parsed.data.region) || 'India').redactedText;
  if (brandName.length < 2 || industry.length < 2) {
    return NextResponse.json({ error: 'Enter a valid brand name and industry.' }, { status: 400 });
  }

  const dailyLimit = isAdmin ? 50 : user.plan === 'pro' ? 15 : 3;
  const quota = await checkRateLimit(
    `brand-day:${getUtcDayBucket()}`,
    user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (quota.unavailable) {
    return NextResponse.json(
      { error: 'Brand snapshot quotas are temporarily unavailable.' },
      { status: 503 }
    );
  }
  if (!quota.ok) {
    return rateLimitedResponse('Daily AI Brand Mention Snapshot limit reached.', quota.retryAfter);
  }

  const prompt = `List 5 notable "${industry}" companies or platforms serving "${region}". For each item, use one concise bullet formatted as "**Company Name** — one crisp sentence describing what they specialize in." Complete every sentence cleanly.`;

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() || '';

  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(15_000)]);
  const results = await Promise.all([
    geminiKey ? queryGeminiSample(prompt, geminiKey, signal) : Promise.resolve(null),
    groqKey ? queryGroqSample(prompt, groqKey, signal) : Promise.resolve(null),
    openRouterKey ? queryOpenRouterSample(prompt, openRouterKey, signal) : Promise.resolve(null),
  ]);

  const samples = results
    .filter((item): item is BrandMentionSample => Boolean(item))
    .map((sample) => {
      const mentioned = isBrandMentioned(sample.excerpt, brandName);
      return {
        ...sample,
        mentioned,
        sentiment: classifyMentionSentiment(sample.excerpt, brandName, mentioned),
      };
    });

  // Record minimal metadata only — never raw prompts or responses
  const db = getAdminDb();
  if (db) {
    void db
      .collection('usage_events')
      .add({
        userId: user.uid,
        tool: 'brand_snapshot',
        provider: samples.map((s) => s.provider).join(',') || 'none',
        ok: samples.length > 0,
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch(() => {});
  }

  if (samples.length === 0) {
    return NextResponse.json(
      { error: 'AI assistants are temporarily busy. Please try again shortly.' },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      brandName,
      mentionCount: samples.filter((s) => s.mentioned).length,
      sampleCount: samples.length,
      samples,
      disclaimer:
        'Single-run sampled responses — outputs vary over time, mentions are not verified rankings, and sentiment is estimated heuristically with basic negation checks from the surrounding excerpt.',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
