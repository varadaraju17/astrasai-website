import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { listPublicGatewayModels } from '@/lib/ai/gateway/router';
import {
  getProviderBudgetSnapshot,
  isDistributedBudgetConfigured,
  isFreeOnlyMode,
  isGlobalAiKillSwitchActive,
  resolveActualCostUsd,
  resolveCostStatus,
} from '@/lib/security/providerBudget';
import { getGatewayLatencySnapshot } from '@/lib/observability/metrics';
import { isQStashConfigured } from '@/lib/queue/qstash';

export async function GET(req: Request) {
  const auth = await requireActiveUser(req, 'admin');
  if ('response' in auth) return auth.response;

  try {
    const budgets = await getProviderBudgetSnapshot();
    const models = listPublicGatewayModels();
    return NextResponse.json(
      {
        capturedAt: new Date().toISOString(),
        freeOnlyMode: isFreeOnlyMode(),
        killSwitchActive: isGlobalAiKillSwitchActive(),
        distributedRedisConfigured: isDistributedBudgetConfigured(),
        qstashConfigured: isQStashConfigured(),
        actualCostUsd: resolveActualCostUsd(),
        costStatus: resolveCostStatus(),
        currency: 'USD',
        configuredProvidersCount: new Set(models.filter((m) => m.configured).map((m) => m.provider))
          .size,
        latency: getGatewayLatencySnapshot(),
        budgets,
        models,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to load observability snapshot.' }, { status: 500 });
  }
}
