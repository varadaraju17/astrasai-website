import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { fetchPublicHtml } from '@/lib/demo/referenceExtractor';
import { normalizeReferenceUrl } from '@/lib/demo/urlSafety';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isFeatureEnabled, isSkillEnabled } from '@/lib/system/settings';
import { findCapabilitiesForIntent } from '@/lib/ai/capabilityRegistry';
import { startSpan } from '@/lib/observability/tracing';
import { decomposeMultiIntentGoal } from '@/lib/v4/brain';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';
export const maxDuration = 30;

const brainRequestSchema = z.object({
  goal: z.string().trim().min(3).max(4_000),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  execute: z.boolean().default(false),
  suppliedText: z.string().max(40_000).optional(),
  suppliedUrl: z.string().url().max(500).optional(),
  suppliedCsv: z.string().max(60_000).optional(),
});

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  const span = startSpan('api.brain.post', {
    parent: req.headers.get('traceparent'),
    kind: 'SERVER',
    attributes: { requestId, route: '/api/brain' },
  });
  const traceHeaders = {
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
    traceparent: span.traceparent,
  };

  if (!isAllowedOrigin(req)) {
    span.end('ERROR', 'forbidden_origin');
    return forbiddenOriginResponse();
  }
  const auth = await requireActiveUser(req);
  if ('response' in auth) {
    span.end('ERROR', 'unauthorized');
    return auth.response;
  }

  const isAdmin = auth.user.role === 'admin';
  let seoEnabled = false;
  try {
    const settings = await getSystemSettings();
    seoEnabled = isAdmin || isSkillEnabled(settings, 'seo_snapshot');
    if (!isFeatureEnabled(settings, 'agent_studio') && !isAdmin) {
      span.end('ERROR', 'feature_disabled');
      return NextResponse.json(
        { error: 'Astras Brain is currently disabled behind a feature flag.' },
        { status: 503 }
      );
    }
  } catch {
    span.end('ERROR', 'settings_unavailable');
    return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
  }

  const body = await readJsonWithLimit(req, 160_000);
  if (!body.ok) {
    span.end('ERROR', body.reason === 'too_large' ? 'payload_too_large' : 'invalid_json');
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = brainRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    span.end('ERROR', 'invalid_request');
    return NextResponse.json({ error: 'Invalid Brain request.' }, { status: 400 });
  }

  let forceConfidential = false;
  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(parsed.data.workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      span.end('ERROR', 'workspace_not_found');
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, parsed.data.execute ? 'editor' : 'viewer')) {
      span.end('ERROR', 'forbidden_role');
      return NextResponse.json(
        { error: 'Insufficient workspace role for this Brain operation.' },
        { status: 403 }
      );
    }
    forceConfidential = summary.workspace.quota.confidentialOnly;
  }

  const input = parsed.data;
  const inlineUrls = [...new Set(input.goal.match(/https?:\/\/[^\s<>"“”]+/gi) ?? [])];
  const suppliedUrl = input.suppliedUrl ?? (inlineUrls.length === 1 ? inlineUrls[0] : undefined);
  const { primary: plan, subIntents } = decomposeMultiIntentGoal(input.goal, {
    hasUrl: Boolean(suppliedUrl),
    hasCsv: Boolean(input.suppliedCsv),
    hasText: Boolean(input.suppliedText),
  });
  const clarificationQuestions = [...plan.clarificationQuestions];
  const csvText = input.suppliedCsv || input.suppliedText;
  if (subIntents.length > 1) {
    clarificationQuestions.push(
      'Which task should Astras Brain run first? Send that task on its own.'
    );
  }
  if (plan.intent === 'seo_audit' && !suppliedUrl && inlineUrls.length > 1) {
    clarificationQuestions.push('Which one of the supplied website URLs should I inspect?');
  }
  if (plan.intent === 'rag_qa' && !input.suppliedText) {
    clarificationQuestions.push(
      'Paste the relevant source text or open the Knowledge Hub to search your saved sources.'
    );
  }
  const needsClarification = clarificationQuestions.length > 0 || plan.needsClarification;

  span.setAttribute('brain.intent', plan.intent);
  span.setAttribute('brain.mode', !input.execute || needsClarification ? 'plan' : 'executed');

  if (!input.execute || needsClarification) {
    const capabilities = findCapabilitiesForIntent(plan.intent.replace(/_/g, ' '), 5).map(
      ({ id, kind, name, href, costTier, requiresApproval }) => ({
        id,
        kind,
        name,
        href,
        costTier,
        requiresApproval,
      })
    );
    span.end('OK');
    return NextResponse.json(
      {
        mode: 'plan',
        plan: { ...plan, needsClarification, clarificationQuestions },
        subIntents,
        capabilities,
      },
      { headers: traceHeaders }
    );
  }

  const dailyLimit = isAdmin ? 100 : auth.user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(
    `brain-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    span.end('ERROR', 'rate_limited');
    return rateLimitedResponse('Daily Brain execution limit reached.', quota.retryAfter);
  }

  let suppliedHtml: string | undefined;
  let finalUrl = suppliedUrl;
  if (plan.intent === 'seo_audit') {
    if (!seoEnabled) {
      span.end('ERROR', 'seo_paused');
      return NextResponse.json(
        { error: 'Technical SEO Checker is currently paused.' },
        { status: 503 }
      );
    }
    const normalized = normalizeReferenceUrl(suppliedUrl ?? '');
    if (normalized.invalid || !normalized.url) {
      span.end('ERROR', 'invalid_url');
      return NextResponse.json(
        { error: 'Provide a public HTTP or HTTPS website URL.' },
        { status: 400 }
      );
    }
    const fetched = await fetchPublicHtml(normalized.url, req.signal);
    if (!fetched.html || !fetched.html.trim()) {
      span.end('ERROR', 'fetch_failed');
      return NextResponse.json(
        { error: fetched.note || 'Could not inspect the website.' },
        { status: 422 }
      );
    }
    suppliedHtml = fetched.html.slice(0, 200_000);
    finalUrl = fetched.finalUrl;
  }

  const result = await runOrchestratedTask({
    requestId,
    userId: auth.user.uid,
    workspaceId: parsed.data.workspaceId,
    task: parsed.data.goal,
    agent: {
      name: plan.selectedTemplate.name,
      instructions: plan.selectedTemplate.instructions,
      tier: plan.selectedTemplate.defaultTier,
      allowedTools: plan.recommendedTools,
      maxSteps: plan.selectedTemplate.maxSteps,
      tokenBudget: plan.selectedTemplate.tokenBudget,
      requiresApprovalForActions: plan.selectedTemplate.requiresApprovalForActions,
      confidentialOnly: plan.selectedTemplate.confidentialOnly || forceConfidential,
    },
    suppliedText: input.suppliedText,
    suppliedHtml,
    suppliedUrl: finalUrl,
    suppliedCsv: plan.intent === 'invoice_audit' ? csvText : input.suppliedCsv,
    signal: req.signal,
  });

  span.end('OK');
  return NextResponse.json(
    {
      mode: 'executed',
      plan,
      result,
    },
    { headers: traceHeaders }
  );
}
