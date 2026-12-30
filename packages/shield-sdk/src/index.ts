/**
 * @astrasai/shield — Framework-independent pure TypeScript entrypoint.
 * Zero runtime dependencies. Zero network calls. Zero LLM tokens.
 * Does NOT import Next.js, React, Firebase, or Redis.
 */
export {
  createShield,
  detectEntities,
  resolveOverlaps,
  countCategories,
  applyRedaction,
  maskForDisplay,
  createStreamingShieldGuard,
  DEFAULT_STREAM_HOLDBACK_CHARS,
  isValidGstinChecksum,
  isValidLuhn,
  isValidVerhoeff,
  KNOWN_UPI_HANDLES,
  normalizeWithOffsets,
  mapSpanToOriginal,
  SHIELD_DETECTOR_VERSION,
  ENTITY_PRIORITY,
  HIGH_RISK_BLOCK_TYPES,
  type ShieldInstance,
  type ShieldProfile,
  type ShieldOptions,
  type ShieldEntityType,
  type ShieldResult,
  type ShieldPolicyContext,
  type ProtectionAction,
  type Detection,
  type NormalizedText,
  type StreamingShieldGuard,
} from '../../../src/lib/shield/index';
