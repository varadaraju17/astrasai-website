export const SHIELD_DETECTOR_VERSION = '1.0.0';

export type ShieldProfile = 'india-strict' | 'india-balanced' | 'legacy-compat';

export type ProtectionAction = 'allow' | 'redact' | 'block' | 'local_only';

export type ShieldEntityType =
  | 'private_key'
  | 'jwt'
  | 'api_key'
  | 'otp_pin'
  | 'password'
  | 'aadhaar'
  | 'gstin'
  | 'pan'
  | 'card_number'
  | 'upi'
  | 'bank_account'
  | 'ssn'
  | 'phone'
  | 'email'
  | 'ifsc'
  | 'passport'
  | 'voter_id'
  | 'ipv4';

export interface Detection {
  type: ShieldEntityType;
  /** Inclusive UTF-16 offset in the original unmodified string. */
  start: number;
  /** Exclusive UTF-16 offset in the original unmodified string. */
  end: number;
  /** Calibrated heuristic confidence in [0, 1], not statistical certainty. */
  confidence: number;
  ruleId: string;
  reasons: readonly string[];
}

export interface ShieldOptions {
  profile?: ShieldProfile;
  redactEmails?: boolean;
  redactIfsc?: boolean;
  redactIpv4?: boolean;
  strictInvalidLabels?: boolean;
}

export interface ShieldPolicyContext {
  tenantId: string;
  purposeId: string;
  destinationId: string;
  policyVersion: string;
  profile?: ShieldProfile;
}

export interface ShieldResult {
  status: 'protected' | 'unchanged' | 'blocked' | 'needs_review';
  protectedText: string | null;
  categories: Record<string, number>;
  detections: Detection[];
  policyVersion: string;
  detectorVersion: string;
  warnings: string[];
}

export interface NormalizedText {
  text: string;
  /** Maps each UTF-16 index in `text` to its inclusive start offset in the original string. */
  origStarts: number[];
  /** Maps each UTF-16 index in `text` to its exclusive end offset in the original string. */
  origEnds: number[];
  hadInvisibleChars: boolean;
  hadIndicDigits: boolean;
  hadFullWidth: boolean;
}

/**
 * Overlap resolution priority (higher wins when spans intersect).
 * Specific structured identifiers beat generic numbers/substrings.
 */
export const ENTITY_PRIORITY: Record<ShieldEntityType, number> = {
  private_key: 100,
  jwt: 98,
  api_key: 96,
  gstin: 92, // GSTIN embeds a PAN at chars 3..12 — always win over PAN
  aadhaar: 90,
  pan: 86,
  card_number: 85,
  upi: 84, // Known PSP handle wins over email
  otp_pin: 82,
  password: 82,
  bank_account: 78,
  ssn: 76,
  passport: 72,
  voter_id: 72,
  email: 70,
  phone: 65,
  ifsc: 60,
  ipv4: 50,
};

export const HIGH_RISK_BLOCK_TYPES = new Set<ShieldEntityType>([
  'private_key',
  'api_key',
  'jwt',
  'password',
  'otp_pin',
]);
