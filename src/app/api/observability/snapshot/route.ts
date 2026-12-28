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
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';

export async function GET(req: Request) {
  const auth = await requireActiveUser(req, 'admin');
  if ('response' in auth) return auth.response;

  if (isFirebaseAdminConfigured()) {
    try {
      const settings = await getSystemSettings();
      if (!isFeatureEnabled(settings, 'observability') && auth.user.role !== 'admin') {
        return NextResponse.json(
          { error: 'Observability is currently disabled behind a feature flag.' },
          { status: 503 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
    }
  }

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
