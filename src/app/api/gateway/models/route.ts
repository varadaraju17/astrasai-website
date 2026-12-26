import { NextResponse } from 'next/server';
import { listPublicGatewayModels } from '@/lib/ai/gateway/router';
import { isFreeOnlyMode } from '@/lib/security/providerBudget';

export async function GET() {
  return NextResponse.json(
    {
      freeOnlyMode: isFreeOnlyMode(),
      models: listPublicGatewayModels(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
