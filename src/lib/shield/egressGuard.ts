import { countCategories, detectEntities } from './engine';
import { applyRedaction } from './protection/redact';
import { HIGH_RISK_BLOCK_TYPES, SHIELD_DETECTOR_VERSION, type ShieldProfile } from './types';

export interface OutboundProtectionResult {
  allowed: boolean;
  sanitizedText: string;
  categories: Record<string, number>;
  blockedReason?: string;
  detectorVersion: string;
}

export interface DestinationPolicy {
  destinationId: string;
  profile: ShieldProfile;
  blockHighRiskSecrets: boolean;
  allowConfidential: boolean;
  notes: string;
}

const DESTINATION_POLICIES: Record<string, DestinationPolicy> = {
  groq: {
    destinationId: 'groq',
    profile: 'india-strict',
    blockHighRiskSecrets: false,
    allowConfidential: false,
    notes:
      'Free-tier Groq API — strict PII redaction before egress; not approved for confidential raw PII.',
  },
  gemini: {
    destinationId: 'gemini',
    profile: 'india-strict',
    blockHighRiskSecrets: false,
    allowConfidential: false,
    notes:
      'Free-tier Gemini API — strict PII redaction before egress; review paid-tier DPA before confidential data.',
  },
  openrouter: {
    destinationId: 'openrouter',
    profile: 'india-strict',
    blockHighRiskSecrets: false,
    allowConfidential: false,
    notes:
      'OpenRouter free route with data_collection: deny — strict PII redaction still enforced locally.',
  },
  cloudflare: {
    destinationId: 'cloudflare',
    profile: 'india-strict',
    blockHighRiskSecrets: false,
    allowConfidential: false,
    notes: 'Cloudflare Workers AI free tier — strict PII redaction before egress.',
  },
};

export function getDestinationPolicy(destinationId: string): DestinationPolicy {
  return (
    DESTINATION_POLICIES[destinationId.toLowerCase()] ?? {
      destinationId,
      profile: 'india-strict',
      blockHighRiskSecrets: true,
      allowConfidential: false,
      notes: 'Unknown destination — fail-closed strict redaction & secret blocking.',
    }
  );
}

/**
 * Protects outbound prompt text immediately before external provider transport.
 * Fail-closed: if detection throws unexpectedly, returns `allowed: false` instead of leaking raw input.
 */
export function protectOutboundPrompt(
  text: string,
  options: {
    destinationId?: string;
    profile?: ShieldProfile;
    blockHighRiskSecrets?: boolean;
    redactEmails?: boolean;
  } = {}
): OutboundProtectionResult {
  if (!text) {
    return {
      allowed: true,
      sanitizedText: '',
      categories: {},
      detectorVersion: SHIELD_DETECTOR_VERSION,
    };
  }
  const policy = getDestinationPolicy(options.destinationId ?? 'unknown');
  const profile = options.profile ?? policy.profile;
  const blockSecrets = options.blockHighRiskSecrets ?? policy.blockHighRiskSecrets;

  try {
    const detections = detectEntities(text, {
      profile,
      redactEmails: options.redactEmails ?? true,
    });
    const categories = countCategories(detections);
    if (blockSecrets && detections.some((d) => HIGH_RISK_BLOCK_TYPES.has(d.type))) {
      return {
        allowed: false,
        sanitizedText: '',
        categories,
        blockedReason: 'high_risk_secret_blocked',
        detectorVersion: SHIELD_DETECTOR_VERSION,
      };
    }
    const sanitizedText = detections.length > 0 ? applyRedaction(text, detections, 'typed') : text;
    return {
      allowed: true,
      sanitizedText,
      categories,
      detectorVersion: SHIELD_DETECTOR_VERSION,
    };
  } catch {
    return {
      allowed: false,
      sanitizedText: '',
      categories: {},
      blockedReason: 'shield_guard_error',
      detectorVersion: SHIELD_DETECTOR_VERSION,
    };
  }
}

/**
 * Redacts every message in an outbound chat array before external AI dispatch.
 */
export function protectOutboundMessages<T extends { role: string; content: string }>(
  messages: readonly T[],
  options: {
    destinationId?: string;
    profile?: ShieldProfile;
    redactEmails?: boolean;
  } = {}
): { allowed: boolean; messages: T[]; categories: Record<string, number>; blockedReason?: string } {
  const aggregate: Record<string, number> = {};
  const protectedMsgs: T[] = [];
  for (const msg of messages) {
    const res = protectOutboundPrompt(msg.content, options);
    if (!res.allowed) {
      return {
        allowed: false,
        messages: [],
        categories: res.categories,
        blockedReason: res.blockedReason,
      };
    }
    for (const [k, v] of Object.entries(res.categories)) {
      aggregate[k] = (aggregate[k] ?? 0) + v;
    }
    protectedMsgs.push({ ...msg, content: res.sanitizedText });
  }
  return { allowed: true, messages: protectedMsgs, categories: aggregate };
}
