import type { AgentSkillId } from '@/types';

export interface RouteDecision {
  skillId: AgentSkillId;
  reason: string;
  extractedUrl?: string;
  extractedText: string;
  missingFields?: Array<{
    name: string;
    label: string;
    placeholder: string;
    required: boolean;
    inputType: 'text' | 'url' | 'textarea';
  }>;
}

const SLASH_MAP: Array<[string, AgentSkillId]> = [
  ['/build', 'website_builder'],
  ['/fetch', 'fetch_url'],
  ['/seo', 'seo_snapshot'],
  ['/brand', 'brand_snapshot'],
  ['/audit', 'invoice_auditor'],
  ['/doc', 'doc_studio'],
  ['/verify', 'claim_evidence'],
  ['/voice', 'voice_studio'],
  ['/rag', 'rag_sandbox'],
  ['/ask', 'chat'],
];

const URL_EXTRACT_RE = /https?:\/\/[^\s<>"')]+/i;
const IMAGE_CREATE_RE =
  /^(?:\/image\s+|(?:generate|create|make|draw|design)\s+(?:me\s+)?(?:an?\s+)?(?:[a-z]+\s+){0,2}(?:image|picture|photo|visual|illustration|backdrop|artwork|logo|icon|wordmark|emblem|poster|flyer|banner|thumbnail|graphic|wallpaper)\b)/i;

/**
 * Deterministic zero-token router. Runs slash prefixes, explicit skill selection,
 * URL extraction, and keyword hints BEFORE any model call is ever attempted.
 */
export function routeDeterministically(
  rawMessage: string,
  explicitSkill?: AgentSkillId
): RouteDecision {
  const message = rawMessage.trim();
  const urlMatch = message.match(URL_EXTRACT_RE);
  const extractedUrl = urlMatch?.[0];

  if (explicitSkill) {
    return {
      skillId: explicitSkill,
      reason: 'explicit_skill',
      extractedUrl,
      extractedText: message,
    };
  }

  const lower = message.toLowerCase();
  for (const [prefix, skillId] of SLASH_MAP) {
    if (lower === prefix || lower.startsWith(`${prefix} `)) {
      const rest = message.slice(prefix.length).trim();
      const restUrl = rest.match(URL_EXTRACT_RE)?.[0];
      return {
        skillId,
        reason: `slash:${prefix}`,
        extractedUrl: restUrl,
        extractedText: rest || message,
      };
    }
  }

  // Image creation requests must beat seo_snapshot / doc_studio keyword hits (e.g. "poster PDF" or "SEO banner")
  if (IMAGE_CREATE_RE.test(message)) {
    return {
      skillId: 'chat',
      reason: 'inline_image_request',
      extractedUrl,
      extractedText: message,
    };
  }

  // Bare URL -> zero-token URL Info Fetch
  if (extractedUrl && message.replace(extractedUrl, '').trim().length < 6) {
    return {
      skillId: 'fetch_url',
      reason: 'bare_url',
      extractedUrl,
      extractedText: message,
    };
  }

  if (
    /\b(seo|meta\s+tag|audit\s+(?:my\s+)?(?:site|website|url)|lighthouse|canonical)\b/i.test(lower)
  ) {
    if (!extractedUrl) {
      return {
        skillId: 'seo_snapshot',
        reason: 'keyword:seo_missing_url',
        extractedText: message,
        missingFields: [
          {
            name: 'url',
            label: 'Website URL to audit',
            placeholder: 'https://example.com',
            required: true,
            inputType: 'url',
          },
        ],
      };
    }
    return { skillId: 'seo_snapshot', reason: 'keyword:seo', extractedUrl, extractedText: message };
  }

  if (
    /\b(invoice|duplicate\s+charge|overcharge|hidden\s+money|spend\s+audit|expense\s+csv)\b/i.test(
      lower
    )
  ) {
    return {
      skillId: 'invoice_auditor',
      reason: 'keyword:audit',
      extractedText: message,
      missingFields: [
        {
          name: 'csv',
          label: 'Open the Invoice Auditor Studio to process CSVs locally in your browser',
          placeholder: 'No financial rows are sent to our servers.',
          required: false,
          inputType: 'textarea',
        },
      ],
    };
  }

  if (/\b(fact[- ]?check|verify\s+claim|evidence\s+kit|rumor|truth\s+check)\b/i.test(lower)) {
    return { skillId: 'claim_evidence', reason: 'keyword:verify', extractedText: message };
  }

  if (/\b(pdf|excel|xlsx|word\s+doc|docx|pptx|powerpoint|convert\s+to\s+csv)\b/i.test(lower)) {
    return { skillId: 'doc_studio', reason: 'keyword:doc', extractedText: message };
  }

  if (
    /\b(transcribe|voice\s+to\s+text|speech\s+to\s+text|text\s+to\s+speech|tts|audio\s+summary|mp3\s+voice)\b/i.test(
      lower
    )
  ) {
    return { skillId: 'voice_studio', reason: 'keyword:voice', extractedText: message };
  }

  if (
    /\b(rag|knowledge\s+base|chat\s+with\s+(?:my\s+)?docs?|faq\s+bot|support\s+sandbox)\b/i.test(
      lower
    )
  ) {
    return { skillId: 'rag_sandbox', reason: 'keyword:rag', extractedText: message };
  }

  if (
    /\b(build|create|design|generate)\s+(?:me\s+)?(?:a\s+)?(?:[a-z]+\s+){0,2}(?:website|landing\s+page|homepage)\b/i.test(
      lower
    )
  ) {
    return {
      skillId: 'website_builder',
      reason: 'keyword:website_missing_fields',
      extractedUrl,
      extractedText: message,
      missingFields: [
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
    };
  }

  return { skillId: 'chat', reason: 'default:chat', extractedUrl, extractedText: message };
}
