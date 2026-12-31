import { z } from 'zod';

export type SaasPlanId = 'support' | 'knowledge' | 'automate' | 'enterprise';

export interface SaasPlanDefinition {
  id: SaasPlanId;
  name: string;
  target: string;
  startingPriceInr: number | null;
  priceLabel: string;
  features: string[];
  zeroCostDevMode: true;
}

export const SAAS_PLANS: readonly SaasPlanDefinition[] = [
  {
    id: 'support',
    name: 'Astras Support',
    target: 'Local businesses',
    startingPriceInr: 1499,
    priceLabel: '₹1,499/mo (illustrative)',
    features: ['Embeddable RAG widget', 'Unanswered inbox & FAQ gaps', 'Lead capture'],
    zeroCostDevMode: true,
  },
  {
    id: 'knowledge',
    name: 'Astras Knowledge',
    target: 'Small teams',
    startingPriceInr: 999,
    priceLabel: '₹999/mo (illustrative)',
    features: ['Shared Knowledge Hub', 'Citation verification', 'Evaluation suites'],
    zeroCostDevMode: true,
  },
  {
    id: 'automate',
    name: 'Astras Automate',
    target: 'Growing businesses',
    startingPriceInr: 2999,
    priceLabel: '₹2,999/mo (illustrative)',
    features: ['Agent Studio + HITL', 'Visual workflows', 'Scheduled automations'],
    zeroCostDevMode: true,
  },
  {
    id: 'enterprise',
    name: 'Astras Enterprise',
    target: 'Larger organizations',
    startingPriceInr: null,
    priceLabel: 'Custom',
    features: ['White-label client portal', 'Workspace RBAC & audit chain', 'AI Shield governance'],
    zeroCostDevMode: true,
  },
];

export const whiteLabelConfigSchema = z.object({
  brandName: z.string().trim().min(2).max(60),
  portalSlug: z
    .string()
    .trim()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, and hyphens only.'),
  primaryHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid #RRGGBB hex color.'),
  supportGreeting: z.string().trim().min(4).max(160),
  hidePoweredBy: z.boolean().default(false),
});

export type WhiteLabelConfig = z.infer<typeof whiteLabelConfigSchema>;

export const DEFAULT_WHITE_LABEL: WhiteLabelConfig = {
  brandName: 'Astras Client Portal',
  portalSlug: 'demo-client',
  primaryHex: '#0C7C92',
  supportGreeting: 'Welcome! Access your support assistant, reports, and FAQs here.',
  hidePoweredBy: false,
};

export function hasPlanEntitlement(
  planId: SaasPlanId,
  capability: 'support_widget' | 'eval_suite' | 'scheduled_workflows' | 'white_label'
): boolean {
  if (planId === 'enterprise') return true;
  if (capability === 'support_widget') return true;
  if (capability === 'eval_suite') return planId === 'knowledge' || planId === 'automate';
  if (capability === 'scheduled_workflows') return planId === 'automate';
  return false;
}
