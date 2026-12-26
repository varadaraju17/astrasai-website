import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import type { AgentRunResponse, AgentTraceStep } from '@/lib/agent/types';
import { TIER_QUOTAS } from '@/data/quotas';
import { generateStudioImage } from '@/lib/agent/imageGenerator';
import {
  redactSensitivePromptText,
  runPolicyGuard,
  wrapWithNonceBoundary,
} from '@/lib/agent/policyGuard';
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
import { checkAutoMaintenance, formatMaintenanceResponse } from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket, reserveAiQuota } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 45;

const IMG_PROMPT_RE =
  /^(?:\/image\s+|(?:generate|create|make|draw|design)\s+(?:me\s+)?(?:an?\s+)?(?:[a-z]+\s+){0,2}(?:image|picture|photo|visual|illustration|backdrop|artwork|logo|icon|wordmark|emblem|poster|flyer|banner|thumbnail|graphic|wallpaper)(?:\s+of|\s+for)?\s+)(.+)$/i;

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
  const redactedText = redactSensitivePromptText(policy.sanitizedText);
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

  // Require login for protected model skills that do NOT have a local handoff card
  const HAS_HANDOFF_OR_LOCAL = new Set([
    'doc_studio',
    'invoice_auditor',
    'rag_sandbox',
    'voice_studio',
    'brand_snapshot',
    'website_builder',
  ]);
  if (skillMeta.requiresAuth && !user && !HAS_HANDOFF_OR_LOCAL.has(decision.skillId)) {
    return NextResponse.json(
      {
        error: `Please sign in to use ${skillMeta.name}.`,
        requiresAuth: true,
        skillId: decision.skillId,
      },
      { status: 401 }
    );
  }

  // Enforce consentFreeTierAi for skills marked requiresConsent
  const needsConsentCheck = (meta: typeof skillMeta) =>
    meta.requiresConsent && meta.usesModel && !parsed.data.consentFreeTierAi;

  const actorKey = user?.uid ?? getClientIp(req);
  const tierKey = user?.tier ?? 'guest';
  const tierQuota = TIER_QUOTAS[tierKey];
  const day = getUtcDayBucket();

  const skillDailyLimit = (meta: typeof skillMeta) => {
    if (user?.role === 'admin') return 500;
    if (meta.id === 'chat') return tierQuota.askPerDay;
    if (tierKey === 'pro') return meta.proDailyLimit;
    return meta.freeDailyLimit;
  };

  // Detect inline image generation request BEFORE any router LLM tokens are spent
  const imgPromptMatch = IMG_PROMPT_RE.exec(redactedText.trim());
  if (imgPromptMatch && imgPromptMatch[1].trim().length >= 3) {
    if (!user) {
      return NextResponse.json(
        {
          error: 'Please sign in to generate AI images directly inside chat.',
          requiresAuth: true,
          studioHref: '/tools/image-studio',
        },
        { status: 401 }
      );
    }
    const imgMaintenance = await checkAutoMaintenance(['cloudflare']);
    if (imgMaintenance.underMaintenance) {
      const payload = formatMaintenanceResponse(
        imgMaintenance.retryAfter,
        imgMaintenance.retryAfterIso,
        settings.maintenanceMessage || imgMaintenance.message
      );
      return NextResponse.json(payload, {
        status: 503,
        headers: { 'Retry-After': String(payload.retryAfter) },
      });
    }
    const imgLimit = user.role === 'admin' ? 30 : tierKey === 'pro' ? 15 : 5;
    const imgQuota = await checkRateLimit(
      `img-day:${day}`,
      user.uid,
      imgLimit,
      86_400,
      req.signal,
      { failClosed: true }
    );
    if (!imgQuota.ok) {
      return rateLimitedResponse('Daily AI image generation limit reached.', imgQuota.retryAfter);
    }
    const imgRes = await generateStudioImage({
      prompt: imgPromptMatch[1].trim(),
      aspect: '1:1',
      style: 'auto',
      quality: 'hd',
      enhancePrompt: true,
      signal: req.signal,
      requestId,
    });
    if (!imgRes.ok) {
      const headers: Record<string, string> = {};
      if (imgRes.retryAfter) headers['Retry-After'] = String(imgRes.retryAfter);
      return NextResponse.json(
        {
          error: imgRes.error,
          ...(imgRes.underMaintenance
            ? {
                underMaintenance: true,
                retryAfter: imgRes.retryAfter,
                retryAfterIso: imgRes.retryAfterIso,
              }
            : {}),
        },
        { status: imgRes.status, headers }
      );
    }
    trace.push({ step: 'Generated HD visual', status: 'ok' });

    const checked = validateCardPayload('image_card', {
      dataUrl: imgRes.dataUrl,
      prompt: imgPromptMatch[1].trim(),
      usedPrompt: imgRes.usedPrompt,
      width: imgRes.width,
      height: imgRes.height,
      studioHref: '/tools/marketing-studio',
    });
    if (!checked.ok) {
      return NextResponse.json(
        { error: 'Skill returned an invalid card payload.' },
        { status: 500 }
      );
    }
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user.uid,
          tool: 'agent:image_card',
          provider: imgRes.internalProvider,
          ok: true,
          createdAt: FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    }
    return NextResponse.json(
      {
        requestId,
        skillId: 'chat',
        cardType: 'image_card',
        data: checked.data,
        trace: trace.map((t) => ({ step: t.step, status: t.status, latencyMs: t.latencyMs })),
        meta: {
          provider: 'astras-ai',
          cached: false,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          policyStatus: policy.status,
          policyFlags: policy.flags,
          studioHref: '/tools/marketing-studio',
        },
      } satisfies AgentRunResponse,
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  // Unify chat quota/kill-switch with /api/ask BEFORE any LLM routing or execution
  if (decision.skillId === 'chat') {
    if (!settings.askEnabled && user?.role !== 'admin') {
      const msg =
        settings.maintenanceMessage ||
        'Astra AI chat is temporarily paused for maintenance. Email services@astrasai.in anytime.';
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    const maintenance = await checkAutoMaintenance(['groq', 'gemini', 'openrouter']);
    if (maintenance.underMaintenance) {
      const payload = formatMaintenanceResponse(
        maintenance.retryAfter,
        maintenance.retryAfterIso,
        settings.maintenanceMessage || maintenance.message
      );
      return NextResponse.json(payload, {
        status: 503,
        headers: { 'Retry-After': String(payload.retryAfter) },
      });
    }
    const askQuota = await reserveAiQuota(
      'ask',
      actorKey,
      {
        cooldown: tierQuota.askCooldownSeconds,
        daily: tierQuota.askPerDay,
        global: settings.askDailyLimit,
      },
      req.signal
    );
    if (!askQuota.ok) {
      if (askQuota.reason === 'unavailable') {
        return NextResponse.json(
          { error: 'The AI assistant is temporarily unavailable. Please try again shortly.' },
          { status: 503 }
        );
      }
      if (askQuota.reason === 'cooldown') {
        return rateLimitedResponse(
          'Please wait a moment before sending another message.',
          askQuota.retryAfter
        );
      }
      const message =
        askQuota.reason === 'global'
          ? 'Daily AI assistant capacity has been reached. Please email services@astrasai.in.'
          : user
            ? `Daily limit reached (${tierQuota.askPerDay} messages/day on ${tierQuota.label}).`
            : `Guest daily limit reached (${tierQuota.askPerDay} messages/day). Sign in free at /login for 30 messages/day and AI tools.`;
      return rateLimitedResponse(message, askQuota.retryAfter);
    }
  } else {
    if (needsConsentCheck(skillMeta) && !HAS_HANDOFF_OR_LOCAL.has(decision.skillId)) {
      return NextResponse.json(
        {
          error: `Please confirm AI processing consent before running ${skillMeta.name}.`,
          requiresConsent: true,
          skillId: decision.skillId,
          studioHref: skillMeta.studioHref,
        },
        { status: 400 }
      );
    }
    const rl = await checkRateLimit(
      `agent:${decision.skillId}:${day}`,
      actorKey,
      skillDailyLimit(skillMeta),
      86_400,
      req.signal,
      { failClosed: skillMeta.usesModel }
    );
    if (!rl.ok) {
      return rateLimitedResponse(`Daily limit reached for ${skillMeta.name}.`, rl.retryAfter);
    }
  }

  // Smart LLM intent fallback (ONLY for signed-in users when deterministic match defaulted to chat)
  if (
    decision.reason === 'default:chat' &&
    !parsed.data.skillId &&
    user &&
    redactedText.length >= 12
  ) {
    const smart = await classifyIntentWithLlm(redactedText, {
      signal: req.signal,
      requestId,
    });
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
        if (needsConsentCheck(targetMeta)) {
          trace.push({
            step: `Smart intent matched ${targetMeta.name} (consent needed)`,
            status: 'skipped',
          });
        } else {
          // Charge the target skill's own rate limit when smart routing switches away from chat
          const targetRl = await checkRateLimit(
            `agent:${smart.skillId}:${day}`,
            actorKey,
            skillDailyLimit(targetMeta),
            86_400,
            req.signal,
            { failClosed: targetMeta.usesModel }
          );
          if (!targetRl.ok) {
            return rateLimitedResponse(
              `Daily limit reached for ${targetMeta.name}.`,
              targetRl.retryAfter
            );
          }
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
            detail: `${Math.round(smart.confidence * 100)}% confidence`,
          });
        }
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
    internalProvider: string,
    tokens = routingTokens,
    sampleDisclaimer?: string
  ) => {
    const checked = validateCardPayload(cardType, rawData);
    if (!checked.ok) {
      return NextResponse.json(
        { error: 'Skill returned an invalid card payload.' },
        { status: 500 }
      );
    }

    // Minimal audit event ONLY — never raw user input/output
    const db = getAdminDb();
    if (db) {
      void db
        .collection('usage_events')
        .add({
          userId: user?.uid || 'guest',
          tool: `agent:${decision.skillId}`,
          provider: internalProvider,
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
      trace: trace.map((t) => ({
        step: t.step,
        status: t.status,
        latencyMs: t.latencyMs,
      })),
      meta: {
        provider: 'astras-ai',
        cached: false,
        promptTokens: tokens.prompt,
        completionTokens: tokens.completion,
        totalTokens: tokens.total,
        policyStatus: policy.status,
        policyFlags: policy.flags,
        studioHref: skillMeta.studioHref,
        ...(sampleDisclaimer ? { sampleDisclaimer } : {}),
      },
    };
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId },
    });
  };

  // Deterministic escape hatch for missing required parameters
  if (decision.missingFields && decision.missingFields.length > 0) {
    return respond(
      'missing_fields',
      {
        targetSkill: decision.skillId,
        message: `Share the details below or jump straight into ${skillMeta.name} for full customization.`,
        fields: decision.missingFields,
        studioHref: skillMeta.studioHref,
      },
      'astras-router'
    );
  }

  // Model-free / zero-token skills
  if (decision.skillId === 'fetch_url') {
    const urlStr = parsed.data.params?.url || decision.extractedUrl || decision.extractedText;
    const refUrl = normalizeReferenceUrl(urlStr);
    if (refUrl.invalid || !refUrl.url) {
      return NextResponse.json(
        { error: 'Please provide a valid public http(s) URL.' },
        { status: 400 }
      );
    }
    const fetched = await fetchReferenceSummary(refUrl.url, req.signal);
    if (!fetched.summary) {
      return NextResponse.json(
        { error: fetched.note || 'Could not read that URL.' },
        { status: 422 }
      );
    }
    trace.push({ step: 'Fetched public HTML', status: 'ok' });
    return respond('url_summary', { ...fetched.summary }, 'scraper-zero-token');
  }

  if (decision.skillId === 'seo_snapshot') {
    const urlStr = parsed.data.params?.url || decision.extractedUrl || decision.extractedText;
    const refUrl = normalizeReferenceUrl(urlStr);
    if (refUrl.invalid || !refUrl.url) {
      return NextResponse.json(
        { error: 'Please provide a valid public http(s) URL.' },
        { status: 400 }
      );
    }
    const fetched = await fetchPublicHtml(refUrl.url, req.signal);
    if (!fetched.html) {
      return NextResponse.json(
        { error: fetched.note || 'Could not fetch webpage.' },
        { status: 422 }
      );
    }
    const report = analyzeTechnicalSeo(fetched.html, fetched.finalUrl);
    trace.push({ step: 'Ran 10 deterministic SEO checks', status: 'ok' });
    return respond('seo_scorecard', { ...report }, 'deterministic-seo');
  }

  if (decision.skillId === 'claim_evidence') {
    const kit = buildClaimEvidenceKit(decision.extractedText, 'Agent input');
    trace.push({ step: 'Extracted exact quotes & links', status: 'ok' });
    return respond('claim_evidence', { ...kit }, 'deterministic-claims');
  }

  if (decision.skillId === 'brand_snapshot') {
    const brandName = (parsed.data.params?.brandName || decision.extractedText).trim().slice(0, 80);
    const industry = (parsed.data.params?.industry || '').trim().slice(0, 80);
    if (!brandName || brandName.length < 2) {
      return respond(
        'missing_fields',
        {
          targetSkill: 'brand_snapshot',
          message:
            'Enter your brand name and industry below, or open the full Brand Mention Snapshot studio.',
          fields: [
            {
              name: 'brandName',
              label: 'Brand Name',
              placeholder: 'e.g., Astras AI',
              required: true,
              inputType: 'text',
            },
            {
              name: 'industry',
              label: 'Industry / Category',
              placeholder: 'e.g., AI web development agency',
              required: true,
              inputType: 'text',
            },
          ],
          studioHref: '/tools/seo-snapshot#brand-snapshot',
        },
        'studio-handoff'
      );
    }

    const maintenance = await checkAutoMaintenance(['groq', 'gemini', 'openrouter']);
    if (maintenance.underMaintenance) {
      const payload = formatMaintenanceResponse(
        maintenance.retryAfter,
        maintenance.retryAfterIso,
        settings.maintenanceMessage || maintenance.message
      );
      return NextResponse.json(payload, {
        status: 503,
        headers: { 'Retry-After': String(payload.retryAfter) },
      });
    }

    const safeBrand = redactSensitivePromptText(brandName);
    const safeIndustry = redactSensitivePromptText(industry || 'technology & software services');
    const brandPrompt = [
      'Provide a concise, factual brand visibility snapshot for the business named inside the boundary.',
      'List 5 notable companies or platforms in its category serving India/global markets, using concise bullet points.',
      'Then note neutrally whether the brand appears in your response and suggest 2 practical SEO/AEO steps to improve AI citation visibility.',
      wrapWithNonceBoundary(`Brand: ${safeBrand}\nCategory: ${safeIndustry}`),
    ].join('\n\n');

    const snapshot = await astrasResponder(
      [{ role: 'user', content: brandPrompt }],
      requestId,
      'authenticated',
      AbortSignal.any([req.signal, AbortSignal.timeout(22_000)])
    );
    const mentioned = snapshot.text.toLowerCase().includes(safeBrand.toLowerCase());
    const disclaimer =
      'Single-run sampled response — AI outputs vary over time. Open the full studio for multi-model snapshots.';
    const content = `### AI Brand Snapshot: ${safeBrand}\n\n- **Category:** ${safeIndustry}\n- **Mentioned in sample:** ${mentioned ? 'Yes' : 'Not detected in this sample'}\n\n${snapshot.text}\n\n> *${disclaimer}*`;
    trace.push({ step: 'Generated brand mention sample', status: snapshot.ok ? 'ok' : 'fallback' });
    return respond(
      'markdown',
      { content },
      snapshot.provider,
      {
        prompt: routingTokens.prompt + Number(snapshot.usage?.promptTokens || 0),
        completion: routingTokens.completion + Number(snapshot.usage?.completionTokens || 0),
        total: routingTokens.total + Number(snapshot.usage?.totalTokens || 0),
      },
      disclaimer
    );
  }

  if (decision.skillId === 'doc_studio') {
    const trimmed = decision.extractedText.trim();
    const looksLikeData = trimmed.includes(',') || trimmed.includes('\n') || trimmed.length > 140;
    if (!looksLikeData) {
      return respond(
        'missing_fields',
        {
          targetSkill: 'doc_studio',
          message:
            'Open Document Studio to paste notes, upload images or CSVs, and export polished PDF, Excel, Word, and PowerPoint files.',
          fields: [],
          studioHref: '/tools/doc-studio',
        },
        'studio-handoff'
      );
    }
    const doc = parseTextToDocument(trimmed, 'Astras AI Document');
    trace.push({ step: 'Structured document ready', status: 'ok' });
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

  // Default live multi-turn AI answer inside the Agent Hub with full conversation memory
  const mode = user ? 'authenticated' : 'guest';
  const priorTurns = (parsed.data.history ?? []).slice(-8).map((h) => ({
    role: h.role,
    content: redactSensitivePromptText(h.content.slice(0, 1500)),
  }));
  const latestUserText = policy.flags.includes('prompt_injection_pattern')
    ? wrapWithNonceBoundary(redactedText)
    : redactedText;
  const answer = await astrasResponder(
    [...priorTurns, { role: 'user', content: latestUserText }],
    requestId,
    mode,
    AbortSignal.any([req.signal, AbortSignal.timeout(22_000)])
  );
  trace.push({
    step: 'Generated response',
    status: answer.ok ? 'ok' : 'fallback',
  });
  return respond('markdown', { content: answer.text }, answer.provider, {
    prompt: Number(answer.usage?.promptTokens || 0),
    completion: Number(answer.usage?.completionTokens || 0),
    total: Number(answer.usage?.totalTokens || 0),
  });
}
