import { z } from 'zod';

export const PROMPT_CATEGORIES = [
  'general',
  'support',
  'sales',
  'marketing',
  'engineering',
  'research',
  'documents',
] as const;

export type PromptCategory = (typeof PROMPT_CATEGORIES)[number];

export const promptTemplateSchema = z.object({
  title: z.string().trim().min(2).max(100),
  category: z.enum(PROMPT_CATEGORIES).default('general'),
  description: z.string().trim().max(260).default(''),
  body: z.string().trim().min(5).max(4_000),
  visibility: z.enum(['workspace', 'private']).default('workspace'),
  workspaceId: z.string().trim().min(1).max(80).optional(),
});

export type PromptTemplateInput = z.infer<typeof promptTemplateSchema>;

export interface PromptTemplateRecord {
  id: string;
  workspaceId: string | null;
  ownerUid: string;
  title: string;
  category: PromptCategory;
  description: string;
  body: string;
  visibility: 'workspace' | 'private';
  variables: string[];
  createdAt: string;
  updatedAt: string;
}

export const STARTER_PROMPTS: readonly Omit<
  PromptTemplateRecord,
  'workspaceId' | 'ownerUid' | 'createdAt' | 'updatedAt'
>[] = [
  {
    id: 'starter-support-reply',
    title: 'Empathetic Support Reply',
    category: 'support',
    description: 'Draft a concise, citation-safe customer reply with next steps.',
    body: 'Reply politely to this customer question about {{topic}} for {{business_name}}. Answer strictly from verified policy facts and invite them to reply if {{follow_up_channel}} is preferred.',
    visibility: 'workspace',
    variables: ['topic', 'business_name', 'follow_up_channel'],
  },
  {
    id: 'starter-seo-brief',
    title: 'Technical SEO Content Brief',
    category: 'marketing',
    description: 'Structured outline targeting search intent and internal links.',
    body: 'Create an SEO content brief for keyword "{{keyword}}" targeting {{audience}} in {{region}}. Include title tag, meta description, H2 outline, FAQ questions, and CTA.',
    visibility: 'workspace',
    variables: ['keyword', 'audience', 'region'],
  },
  {
    id: 'starter-sales-followup',
    title: 'Qualified Lead Follow-Up',
    category: 'sales',
    description: 'Short WhatsApp or email follow-up summarizing discovery notes.',
    body: 'Write a short follow-up message for {{lead_name}} interested in {{service}}. Reference {{pain_point}} and propose a 15-minute call.',
    visibility: 'workspace',
    variables: ['lead_name', 'service', 'pain_point'],
  },
];

export function extractTemplateVariables(template: string): string[] {
  const matches = template.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) ?? [];
  const seen = new Set<string>();
  const vars: string[] = [];
  for (const m of matches) {
    const key = m.replace(/^\{\{\s*|\s*\}\}$/g, '');
    if (!seen.has(key)) {
      seen.add(key);
      vars.push(key);
    }
  }
  return vars;
}

export function interpolatePromptTemplate(
  template: string,
  values: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const val = values[key];
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : match;
  });
}
