import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import type { AgentRunResponse, AgentTraceStep } from '@/lib/agent/types';
import { runPolicyGuard } from '@/lib/agent/policyGuard';
import { getSkillMeta } from '@/lib/agent/registry';
import { classifyIntentWithLlm } from '@/lib/agent/llmRouter';
import { routeDeterministically } from '@/lib/agent/router';
import { agentRunRequestSchema, validateCardPayload } from '@/lib/agent/schemas';
import { buildClaimEvidenceKit } from '@/lib/agent/skills/claimEvidence';
import { parseTextToDocument } from '@/lib/agent/skills/docStudio';
import { analyzeTechnicalSeo } from '@/lib/agent/skills/seoChecks';
import { astrasResponder } from '@/lib/ai/responder';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { fetchPublicHtml, fetchReferenceSummary } from '@/lib/demo/referenceExtractor';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 35;

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const bodyResult = await readJsonWithLimit(req, 32 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = agentRunRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid agent request.' },
      { status: 400 }
    );
  }

  const user = await getOptionalAuthUser(req);
  if (user?.disabled) {
    return NextResponse.json(
      { error: 'This account has been suspended. Please contact services@astrasai.in.' },
      { status: 403 }
    );
  }

  const trace: AgentTraceStep[] = [];
  const policy = runPolicyGuard(parsed.data.message);
  trace.push({
    step: 'Policy guard',
    status: policy.status === 'passed' ? 'ok' : 'fallback',
    detail:
      policy.flags.length > 0 ? `Flags: ${policy.flags.join(', ')}` : 'Passed pre-flight checks',
  });

  // Deterministic 0-token router BEFORE any auth/model calls
  let decision = routeDeterministically(policy.sanitizedText, parsed.data.skillId);
  let skillMeta = getSkillMeta(decision.skillId);
  let routingTokens = { prompt: 0, completion: 0, total: 0 };
  let routingProvider = 'deterministic-router';
  trace.push({
    step: `Routed to ${skillMeta.name}`,
    status: 'ok',
    detail: decision.reason,
  });

  // Enforce global kill switch & per-skill default-OFF gate BEFORE any model call
  let settings: Awaited<ReturnType<typeof getSystemSettings>>;
  try {
    settings = await getSystemSettings();
    if (!isSkillEnabled(settings, decision.skillId) && user?.role !== 'admin') {
      return NextResponse.json(
        {
          error: `${skillMeta.name} is currently paused by the administrator.`,
          skillId: decision.skillId,
          studioHref: skillMeta.studioHref,
        },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Agent settings unavailable.' }, { status: 503 });
  }

  // Require login BEFORE any protected skill runs
  if (skillMeta.requiresAuth && !user) {
    return NextResponse.json(
      {
        error: `Please sign in to use ${skillMeta.name}.`,
        requiresAuth: true,
        skillId: decision.skillId,
      },
      { status: 401 }
    );
  }

  // Rate limit per actor BEFORE any LLM routing or execution
  const actorKey = user?.uid ?? getClientIp(req);
  const day = getUtcDayBucket();
  const limitVal =
    user?.role === 'admin'
      ? 500
      : user?.plan === 'pro'
        ? skillMeta.proDailyLimit
        : skillMeta.freeDailyLimit;
  const rl = await checkRateLimit(`agent:${decision.skillId}:${day}`, actorKey, limitVal, 86_400);
  if (!rl.ok) {
    return rateLimitedResponse(`Daily limit reached for ${skillMeta.name}.`, rl.retryAfter);
  }

  // Smart LLM intent fallback (ONLY for signed-in users when deterministic match defaulted to chat)
  if (
    decision.reason === 'default:chat' &&
    !parsed.data.skillId &&
    user &&
    policy.sanitizedText.length >= 12
  ) {
    const smart = await classifyIntentWithLlm(policy.sanitizedText);
    if (smart && smart.skillId !== 'chat' && smart.confidence >= 0.65) {
      const targetMeta = getSkillMeta(smart.skillId);
      const targetAllowed = isSkillEnabled(settings, smart.skillId) || user.role === 'admin';
      routingTokens = {
        prompt: smart.promptTokens,
        completion: smart.completionTokens,
        total: smart.totalTokens,
      };
      routingProvider = smart.provider;
      if (targetAllowed) {
        decision = {
          skillId: smart.skillId,
          reason: `smart_intent:${smart.reason}`,
          extractedUrl: decision.extractedUrl,
          extractedText: decision.extractedText,
        };
        skillMeta = targetMeta;
        trace.push({
          step: `Smart intent routed to ${targetMeta.name}`,
          status: 'ok',
          detail: `${Math.round(smart.confidence * 100)}% confidence · ${smart.provider}`,
        });
      } else {
        trace.push({
          step: `Smart intent matched ${targetMeta.name} (paused)`,
          status: 'skipped',
          detail: 'Skill is currently paused',
        });
      }
    }
  }

  const respond = (
    cardType: AgentRunResponse['cardType'],
    rawData: Record<string, unknown>,
    provider: string,
    tokens = routingTokens
  ) => {
    const checked = validateCardPayload(cardType, rawData);
    if (!checked.ok) {
      return NextResponse.json({ error: 'Skill returned an invalid card payload.' }, { status: 500 });
    }

    // Minimal audit event ONLY — never raw user input/output
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user?.uid || 'guest',
          tool: `agent:${decision.skillId}`,
          provider,
          ok: true,
          promptTokens: tokens.prompt,
          completionTokens: tokens.completion,
          totalTokens: tokens.total,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }

    const body: AgentRunResponse = {
      requestId,
      skillId: decision.skillId,
      cardType,
      data: checked.data,
      trace,
      meta: {
        provider,
        cached: false,
        promptTokens: tokens.prompt,
        completionTokens: tokens.completion,
        totalTokens: tokens.total,
        policyStatus: policy.status,
        policyFlags: policy.flags,
        studioHref: skillMeta.studioHref,
      },
    };
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId },
    });
  };

  // Deterministic escape hatch for missing required parameters (0 tokens wasted!)
  if (decision.missingFields && decision.missingFields.length > 0) {
    return respond(
      'missing_fields',
      {
        targetSkill: decision.skillId,
        message: `To run ${skillMeta.name} accurately without wasting quota, please provide the details below or open the dedicated Studio.`,
        fields: decision.missingFields,
        studioHref: skillMeta.studioHref,
      },
      'deterministic-router'
    );
  }

  // Model-free / zero-token skills
  if (decision.skillId === 'fetch_url') {
    const urlStr = parsed.data.params?.url || decision.extractedUrl || decision.extractedText;
    const refUrl = normalizeReferenceUrl(urlStr);
    if (refUrl.invalid || !refUrl.url) {
      return NextResponse.json({ error: 'Please provide a valid public http(s) URL.' }, { status: 400 });
    }
    const fetched = await fetchReferenceSummary(refUrl.url);
    if (!fetched.summary) {
      return NextResponse.json(
        { error: fetched.note || 'Could not read that URL.' },
        { status: 422 }
      );
    }
    trace.push({ step: 'Fetched public HTML', status: 'ok', detail: 'DNS-pinned SSRF-safe scraper' });
    return respond('url_summary', { ...fetched.summary }, 'scraper-zero-token');
  }

  if (decision.skillId === 'seo_snapshot') {
    const urlStr = parsed.data.params?.url || decision.extractedUrl || decision.extractedText;
    const refUrl = normalizeReferenceUrl(urlStr);
    if (refUrl.invalid || !refUrl.url) {
      return NextResponse.json({ error: 'Please provide a valid public http(s) URL.' }, { status: 400 });
    }
    const fetched = await fetchPublicHtml(refUrl.url);
    if (!fetched.html) {
      return NextResponse.json({ error: fetched.note || 'Could not fetch webpage.' }, { status: 422 });
    }
    const report = analyzeTechnicalSeo(fetched.html, fetched.finalUrl);
    trace.push({ step: 'Ran 10 deterministic SEO checks', status: 'ok', detail: `Score ${report.totalScore}/100` });
    return respond('seo_scorecard', { ...report }, 'deterministic-seo');
  }

  if (decision.skillId === 'claim_evidence') {
    const kit = buildClaimEvidenceKit(decision.extractedText, 'Agent input');
    trace.push({ step: 'Extracted exact quotes & links', status: 'ok', detail: `${kit.claims.length} claims` });
    return respond('claim_evidence', { ...kit }, 'deterministic-claims');
  }

  if (decision.skillId === 'doc_studio') {
    const doc = parseTextToDocument(decision.extractedText, 'Astras AI Document');
    trace.push({ step: 'Parsed locally into structured document', status: 'ok', detail: '0 LLM tokens' });
    return respond('doc_preview', { ...doc }, 'local-doc-parser');
  }

  if (decision.skillId === 'invoice_auditor') {
    return respond(
      'missing_fields',
      {
        targetSkill: 'invoice_auditor',
        message:
          'For maximum privacy, Invoice & Spend Auditor runs 100% locally inside your browser — zero financial rows ever leave your device.',
        fields: [],
        studioHref: '/tools/invoice-auditor',
      },
      'local-only-privacy'
    );
  }

  if (decision.skillId === 'rag_sandbox') {
    return respond(
      'missing_fields',
      {
        targetSkill: 'rag_sandbox',
        message:
          'Open the Custom RAG Chatbot Sandbox to upload FAQs or product docs privately in your browser and test grounded Q&A with exact source citations.',
        fields: [],
        studioHref: '/tools/rag-sandbox',
      },
      routingProvider
    );
  }

  if (decision.skillId === 'voice_studio') {
    return respond(
      'missing_fields',
      {
        targetSkill: 'voice_studio',
        message:
          'Open Voice Studio to upload or record audio for transcription & summary, or convert scripts into natural speech.',
        fields: [],
        studioHref: '/tools/voice-studio',
      },
      routingProvider
    );
  }

  if (decision.skillId === 'website_builder') {
    return respond(
      'missing_fields',
      {
        targetSkill: 'website_builder',
        message:
          'Open the Live AI Website Builder Studio to add your logo, pick colors, Fetch Info from an existing URL, and generate your HTML5 preview.',
        fields: [
          {
            name: 'businessName',
            label: 'Business Name',
            placeholder: 'e.g., Horizon Architecture',
            required: true,
            inputType: 'text',
          },
          {
            name: 'industry',
            label: 'Industry',
            placeholder: 'e.g., Dental Clinic, SaaS, Cafe',
            required: true,
            inputType: 'text',
          },
        ],
        studioHref: '/demo-preview',
      },
      'studio-handoff'
    );
  }

  // Default live AI answer directly inside the Agent Hub (no dead "use the chat bubble" redirect!)
  const mode = user ? 'authenticated' : 'guest';
  const answer = await astrasResponder(
    [{ role: 'user', content: policy.sanitizedText }],
    requestId,
    mode,
    AbortSignal.timeout(22_000)
  );
  trace.push({
    step: 'Generated AI response',
    status: answer.ok ? 'ok' : 'fallback',
    detail: answer.provider,
  });
  return respond(
    'markdown',
    { content: answer.text },
    answer.provider,
    {
      prompt: Number(answer.usage?.promptTokens || 0),
      completion: Number(answer.usage?.completionTokens || 0),
      total: Number(answer.usage?.totalTokens || 0),
    }
  );
}
