import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

const gatewayChatSchema = z.object({
  prompt: z.string().trim().min(1).max(6_000),
  systemPrompt: z.string().trim().max(2_000).optional(),
  preferredModelId: z.string().trim().max(80).optional(),
  tier: z.enum(['low', 'medium', 'high']).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  topP: z.number().min(0.05).max(1).optional(),
  maxTokens: z.number().int().min(64).max(2_048).optional(),
  jsonMode: z.boolean().optional().default(false),
  isConfidential: z.boolean().optional().default(false),
  workspaceId: z
    .string()
    .trim()
    .max(80)
    .regex(/^[\w-]+$/)
    .optional(),
});

export async function POST(req: Request): Promise<Response> {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth && auth.response) return auth.response;

  const isAdmin = auth.user.role === 'admin';
  try {
    const settings = await getSystemSettings();
    if (!isFeatureEnabled(settings, 'playground') && !isAdmin) {
      return NextResponse.json(
        { error: 'AI Playground is currently disabled behind a feature flag.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
  }

  const dailyLimit = isAdmin ? 200 : auth.user.plan === 'pro' ? 60 : 15;
  const quota = await checkRateLimit(
    `gw-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily AI Playground quota reached.', quota.retryAfter);
  }

  const body = await readJsonWithLimit(req, 16_384);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = gatewayChatSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid playground request.' }, { status: 400 });
  }

  const { workspaceId, ...chat } = parsed.data;
  let isConfidential = chat.isConfidential;
  if (workspaceId) {
    const summary = await getWorkspaceForMember(workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json({ error: 'Workspace editor role required.' }, { status: 403 });
    }
    isConfidential ||= Boolean(summary.workspace.quota?.confidentialOnly);
  }

  const safePrompt = redactPiiText(parsed.data.prompt).redactedText;
  const safeSystem = parsed.data.systemPrompt
    ? redactPiiText(parsed.data.systemPrompt).redactedText
    : undefined;

  const result = await executeGatewayChat({
    ...chat,
    prompt: safePrompt,
    systemPrompt: safeSystem,
    isConfidential,
    requestId: getRequestId(req),
    signal: req.signal,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error ?? 'Inference unavailable.',
        actualCostUsd: result.actualCostUsd ?? null,
      },
      { status: result.status ?? 503 }
    );
  }

  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
