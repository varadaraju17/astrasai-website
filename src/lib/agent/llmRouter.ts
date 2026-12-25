import { z } from 'zod';
import type { AgentSkillId } from '@/types';
import { reserveProviderCall } from '@/lib/security/providerBudget';

const intentSchema = z.object({
  skillId: z.enum([
    'chat',
    'fetch_url',
    'website_builder',
    'seo_snapshot',
    'invoice_auditor',
    'doc_studio',
    'brand_snapshot',
    'claim_evidence',
    'voice_studio',
    'rag_sandbox',
  ]),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(160),
});

export interface SmartRouteResult {
  skillId: AgentSkillId;
  confidence: number;
  reason: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

const ROUTING_SYSTEM_PROMPT = `Classify the user's request into ONE Astras AI skill. Return STRICT JSON only:
{"skillId":"chat|fetch_url|website_builder|seo_snapshot|invoice_auditor|doc_studio|brand_snapshot|claim_evidence|voice_studio","confidence":0.0,"reason":"short reason"}

Skills:
- seo_snapshot: audit a webpage's SEO, meta tags, headings, or technical score
- fetch_url: inspect/read content from a public website URL
- website_builder: design or build a landing page or website
- invoice_auditor: check invoices, receipts, expenses, duplicate charges, or spend spikes
- doc_studio: convert notes, text, CSV, or images into PDF, Excel, Word, or PowerPoint
- brand_snapshot: check whether AI assistants mention a brand or company
- claim_evidence: fact-check, verify quotes, or pull evidence links from a claim/transcript
- voice_studio: transcribe audio, convert voice to text, or turn text into speech/MP3
- rag_sandbox: upload FAQs/docs or test a grounded RAG chatbot
- chat: general questions, greetings, pricing, or anything ambiguous (confidence <= 0.6)`;

function parseJsonIntent(raw: string): z.infer<typeof intentSchema> | null {
  try {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const parsed = intentSchema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Lightweight (~150 token) LLM intent fallback called ONLY after deterministic
 * routing misses and auth + kill-switch + rate-limit checks have already passed.
 */
export async function classifyIntentWithLlm(message: string): Promise<SmartRouteResult | null> {
  const snippet = message.trim().slice(0, 600);
  if (snippet.length < 12) return null;

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    const budget = await reserveProviderCall('groq');
    if (budget.ok) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: [
              { role: 'system', content: ROUTING_SYSTEM_PROMPT },
              { role: 'user', content: snippet },
            ],
            max_tokens: 140,
            temperature: 0,
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(7_000),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            choices?: Array<{ message?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          } | null;
          const intent = parseJsonIntent(data?.choices?.[0]?.message?.content || '');
          if (intent) {
            return {
              ...intent,
              provider: 'groq/gpt-oss-20b',
              promptTokens: Number(data?.usage?.prompt_tokens || 0),
              completionTokens: Number(data?.usage?.completion_tokens || 0),
              totalTokens: Number(data?.usage?.total_tokens || 0),
            };
          }
        }
      } catch {
        // Fall through to Gemini fallback
      }
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
    const budget = await reserveProviderCall('gemini');
    if (budget.ok) {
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
                  parts: [{ text: `${ROUTING_SYSTEM_PROMPT}\n\nUser request:\n${snippet}` }],
                },
              ],
              generationConfig: {
                maxOutputTokens: 140,
                temperature: 0,
                responseMimeType: 'application/json',
              },
            }),
            signal: AbortSignal.timeout(7_000),
          }
        );
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            usageMetadata?: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
              totalTokenCount?: number;
            };
          } | null;
          const raw =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
              .join('') ?? '';
          const intent = parseJsonIntent(raw);
          if (intent) {
            return {
              ...intent,
              provider: 'gemini-3.5-flash-lite',
              promptTokens: Number(data?.usageMetadata?.promptTokenCount || 0),
              completionTokens: Number(data?.usageMetadata?.candidatesTokenCount || 0),
              totalTokens: Number(data?.usageMetadata?.totalTokenCount || 0),
            };
          }
        }
      } catch {
        // Return null and stay on deterministic fallback
      }
    }
  }

  return null;
}
