import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // excludes 0/O/1/I

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_DRIFT_STEPS = 1;

export function base32Encode(input: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < input.length; i += 1) {
    value = (value << 8) | input[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(encoded: string): Buffer {
  const cleaned = encoded
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/[\s-]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Generates a 160-bit CSPRNG Base32 secret suitable for RFC 6238 authenticator apps.
 */
export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function buildOtpAuthUri(params: {
  secret: string;
  email: string;
  issuer?: string;
  digits?: number;
  period?: number;
}): string {
  const issuer = params.issuer ?? 'Astras AI';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.email.trim())}`;
  const query = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(params.digits ?? TOTP_DIGITS),
    period: String(params.period ?? TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/**
 * Computes an RFC 6238 TOTP code using HMAC-SHA1 and dynamic truncation.
 */
export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepSeconds = TOTP_STEP_SECONDS,
  digits = TOTP_DIGITS
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1_000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const digest = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  options?: {
    timestampMs?: number;
    stepSeconds?: number;
    digits?: number;
    driftSteps?: number;
    lastAcceptedStep?: number;
  }
): { valid: boolean; matchedStep: number | null; replayed: boolean } {
  const digits = options?.digits ?? TOTP_DIGITS;
  const stepSeconds = options?.stepSeconds ?? TOTP_STEP_SECONDS;
  const drift = options?.driftSteps ?? TOTP_DRIFT_STEPS;
  const nowMs = options?.timestampMs ?? Date.now();
  const normalized = candidateCode.replace(/[\s-]+/g, '');

  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) {
    return { valid: false, matchedStep: null, replayed: false };
  }

  const baseStep = Math.floor(nowMs / 1_000 / stepSeconds);
  const candidateBuf = Buffer.from(normalized, 'utf8');

  for (let offset = -drift; offset <= drift; offset += 1) {
    const step = baseStep + offset;
    if (step < 0) continue;
    const expected = generateTotpCode(
      secretBase32,
      step * stepSeconds * 1_000,
      stepSeconds,
      digits
    );
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      if (typeof options?.lastAcceptedStep === 'number' && step <= options.lastAcceptedStep) {
        return { valid: false, matchedStep: step, replayed: true };
      }
      return { valid: true, matchedStep: step, replayed: false };
    }
  }

  return { valid: false, matchedStep: null, replayed: false };
}

function deriveAesKey(rawKeyMaterial: string): Buffer {
  return crypto.createHash('sha256').update(rawKeyMaterial, 'utf8').digest();
}

export function getMfaEncryptionKey(): string | null {
  const key = process.env.MFA_ENCRYPTION_KEY?.trim() ?? '';
  return key.length >= 16 ? key : null;
}

export function encryptMfaSecret(secretBase32: string, keyMaterial: string): string {
  const key = deriveAesKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptMfaSecret(payload: string, keyMaterial: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Malformed encrypted MFA secret.');
  }
  const key = deriveAesKey(keyMaterial);
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let chars = '';
    for (let j = 0; j < 8; j += 1) {
      chars += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${chars.slice(0, 4)}-${chars.slice(4, 8)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(normalized, salt, 32);
  return `scrypt:${salt.toString('base64')}:${derived.toString('base64')}`;
}

export function verifyRecoveryCodeHash(code: string, stored: string): boolean {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length !== 8) return false;
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'base64');
  const expected = Buffer.from(parts[2], 'base64');
  const derived = crypto.scryptSync(normalized, salt, expected.length);
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}
