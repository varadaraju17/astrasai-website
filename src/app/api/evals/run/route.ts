import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { chunkKnowledgeText } from '@/lib/agent/skills/ragEngine';
import { runGoldenEvaluation } from '@/lib/agent/rag/evalRunner';
import { runRedTeamSuite } from '@/lib/security/redTeam';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';

import { qualityEvalCaseSchema, runQualityEvaluationSuite } from '@/lib/v5/evalQuality';

const evalRunSchema = z.object({
  mode: z.enum(['rag', 'security', 'both', 'quality']).default('both'),
  documentText: z.string().max(50_000).optional(),
  cases: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        question: z.string().min(2).max(400),
        expectedTerms: z.array(z.string().min(1).max(80)).max(10),
      })
    )
    .max(20)
    .optional(),
  qualityCases: z.array(qualityEvalCaseSchema).max(25).optional(),
  candidateAnswers: z
    .record(
      z.string().min(1).max(60),
      z.object({
        answer: z.string().max(4_000),
        citedSourceIds: z.array(z.string().max(120)).max(10).optional(),
        abstained: z.boolean().optional(),
      })
    )
    .optional(),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  if (isFirebaseAdminConfigured()) {
    try {
      const settings = await getSystemSettings();
      if (!isFeatureEnabled(settings, 'eval_studio') && auth.user.role !== 'admin') {
        return NextResponse.json(
          { error: 'Evaluation Studio is currently disabled behind a feature flag.' },
          { status: 503 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
    }
  }

  const limit = await checkRateLimit('evals-run', auth.user.uid, 20, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many evaluation requests. Please slow down.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 64_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = evalRunSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid evaluation payload.' }, { status: 400 });
  }

  const ragReport =
    parsed.data.mode === 'rag' || parsed.data.mode === 'both'
      ? runGoldenEvaluation(
          chunkKnowledgeText(parsed.data.documentText || ''),
          parsed.data.cases ?? [],
          5
        )
      : undefined;

  const securityReport =
    parsed.data.mode === 'security' || parsed.data.mode === 'both' ? runRedTeamSuite() : undefined;

  const qualityReport =
    parsed.data.qualityCases && parsed.data.qualityCases.length > 0
      ? runQualityEvaluationSuite(parsed.data.qualityCases, parsed.data.candidateAnswers ?? {})
      : undefined;

  return NextResponse.json(
    {
      tokensUsed: 0,
      ragReport,
      securityReport,
      qualityReport,
      evaluatedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
