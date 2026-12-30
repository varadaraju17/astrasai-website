import { countCategories, detectEntities } from './engine';
import { maskForDisplay } from './protection/mask';
import { applyRedaction } from './protection/redact';
import {
  HIGH_RISK_BLOCK_TYPES,
  SHIELD_DETECTOR_VERSION,
  type ShieldOptions,
  type ShieldProfile,
  type ShieldResult,
} from './types';

export * from './types';
export { countCategories, detectEntities, resolveOverlaps } from './engine';
export { isValidGstinChecksum, isValidLuhn, isValidVerhoeff } from './detectors/checksums';
export { KNOWN_UPI_HANDLES } from './detectors/financial';
export { normalizeWithOffsets, mapSpanToOriginal } from './normalization/unicode';
export { applyRedaction } from './protection/redact';
export { maskForDisplay } from './protection/mask';
export {
  createStreamingShieldGuard,
  DEFAULT_STREAM_HOLDBACK_CHARS,
  type StreamingShieldGuard,
} from './protection/outputGuard';

export interface ShieldInstance {
  readonly version: string;
  readonly profile: ShieldProfile;
  detect(text: string, overrides?: ShieldOptions): ReturnType<typeof detectEntities>;
  redact(input: {
    text: string;
    purpose?: string;
    policyVersion?: string;
    blockHighRiskSecrets?: boolean;
    mode?: 'typed' | 'legacy';
  }): ShieldResult;
  mask(text: string): { maskedText: string; categories: Record<string, number> };
}

/**
 * Creates a reusable, zero-LLM, framework-independent Astras AI Shield engine instance.
 */
export function createShield(
  config: {
    profile?: ShieldProfile;
    policyVersion?: string;
    redactEmails?: boolean;
    redactIfsc?: boolean;
    redactIpv4?: boolean;
  } = {}
): ShieldInstance {
  const profile: ShieldProfile = config.profile ?? 'india-strict';
  const defaultPolicyVersion = config.policyVersion ?? 'dpdp-2026.1';
  const baseOpts: ShieldOptions = {
    profile,
    redactEmails: config.redactEmails,
    redactIfsc: config.redactIfsc,
    redactIpv4: config.redactIpv4,
  };

  return {
    version: SHIELD_DETECTOR_VERSION,
    profile,
    detect(text: string, overrides?: ShieldOptions) {
      return detectEntities(text, { ...baseOpts, ...overrides });
    },
    redact({
      text,
      policyVersion = defaultPolicyVersion,
      blockHighRiskSecrets = false,
      mode = 'typed',
    }) {
      const detections = detectEntities(text, baseOpts);
      const categories = countCategories(detections);
      const hasHighRisk = detections.some((d) => HIGH_RISK_BLOCK_TYPES.has(d.type));
      if (blockHighRiskSecrets && hasHighRisk) {
        return {
          status: 'blocked',
          protectedText: null,
          categories,
          detections,
          policyVersion,
          detectorVersion: SHIELD_DETECTOR_VERSION,
          warnings: ['Blocked high-risk credential/secret before external transmission.'],
        };
      }
      if (detections.length === 0) {
        return {
          status: 'unchanged',
          protectedText: text,
          categories: {},
          detections: [],
          policyVersion,
          detectorVersion: SHIELD_DETECTOR_VERSION,
          warnings: [],
        };
      }
      return {
        status: 'protected',
        protectedText: applyRedaction(text, detections, mode),
        categories,
        detections,
        policyVersion,
        detectorVersion: SHIELD_DETECTOR_VERSION,
        warnings: [],
      };
    },
    mask(text: string) {
      const detections = detectEntities(text, baseOpts);
      return {
        maskedText: maskForDisplay(text, detections),
        categories: countCategories(detections),
      };
    },
  };
}
