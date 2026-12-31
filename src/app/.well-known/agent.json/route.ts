import { NextResponse } from 'next/server';
import { listCapabilities } from '@/lib/ai/capabilityRegistry';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://astrasai.in').replace(/\/+$/, '');

export const runtime = 'nodejs';

/**
 * Public Agent2Agent (A2A) Protocol discovery card (`/.well-known/agent.json`, Concept #79).
 * Derived live from the single-source-of-truth capabilityRegistry — exposes ONLY safe public
 * capability metadata (zero secrets, zero internal URLs, zero tenant/user data).
 */
export async function GET() {
  const publicCapabilities = listCapabilities({ zeroCostOnly: true }).filter(
    (c) => !c.requiresAuth || c.exposeOverMcp
  );

  const card = {
    protocolVersion: '0.2',
    name: 'Astras AI Platform',
    description:
      'DPDP-aligned, zero-cost-guarded AI platform providing deterministic web/SEO analysis, grounded hybrid RAG, workflow automation, and local Indian PII protection.',
    url: SITE_URL,
    provider: {
      organization: 'Astras AI',
      url: SITE_URL,
    },
    version: '4.3.0',
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: true,
      mcpEndpoint: `${SITE_URL}/api/mcp`,
      privacyShield: {
        engine: 'astras-ai-shield',
        localZeroLlm: true,
        allowPaidInference: false,
      },
    },
    authentication: {
      schemes: ['bearer', 'cookie'],
      publicToolsAvailable: publicCapabilities.some((c) => !c.requiresAuth),
    },
    defaultInputModes: ['text/plain', 'application/json'],
    defaultOutputModes: ['text/plain', 'text/markdown', 'application/json'],
    skills: publicCapabilities.slice(0, 24).map((cap) => ({
      id: cap.id,
      name: cap.name,
      description: cap.description,
      tags: [...cap.tags],
      inputModes: ['text/plain', 'application/json'],
      outputModes: ['text/markdown', 'application/json'],
    })),
  };

  return NextResponse.json(card, {
    headers: {
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}
