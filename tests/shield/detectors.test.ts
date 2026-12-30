import { describe, expect, it } from 'vitest';
import {
  createShield,
  createStreamingShieldGuard,
  detectEntities,
  isValidGstinChecksum,
  isValidLuhn,
  isValidVerhoeff,
  maskForDisplay,
} from '@/lib/shield';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';

// Helper to synthesize a valid GSTIN check digit deterministically (synthetic only!)
const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function buildSyntheticGstin(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = BASE36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return first14 + BASE36[(36 - (sum % 36)) % 36];
}

describe('Astras AI Shield — Core India PII Engine', () => {
  it('closes all 4 previously missed gaps in the 7-case baseline check', () => {
    const cases: Array<[string, string, string]> = [
      ['labelled_aadhaar', 'Aadhaar: 2341 2341 2341', 'aadhaar'],
      ['kannada_aadhaar', 'ಆಧಾರ್: ೨೩೪೧ ೨೩೪೧ ೨೩೪೧', 'aadhaar'],
      ['pan', 'PAN ABCDE1234F', 'pan'],
      ['phone', 'Call +91 9876543210', 'phone'],
      ['upi_known', 'Pay to demo@okaxis', 'upi'],
      ['upi_generic', 'UPI: user.name@upi', 'upi'],
      ['email_default', 'Contact hello@example.invalid', 'email'],
    ];

    const shield = createShield({ profile: 'india-strict' });
    for (const [name, input, expectedCat] of cases) {
      const r = shield.redact({ text: input });
      expect(r.protectedText, `${name} should be redacted`).not.toBe(input);
      expect(Object.keys(r.categories), `${name} should detect ${expectedCat}`).toContain(
        expectedCat
      );
    }

    // Legacy piiGuard wrapper preserves business emails unless explicitly opted in
    expect(redactPiiText('Contact hello@example.invalid').redactedText).toContain(
      'hello@example.invalid'
    );
    expect(
      redactPiiText('Contact hello@example.invalid', { redactEmails: true }).categories
    ).toContain('email');
  });

  it('normalizes Devanagari, Kannada, Telugu, Tamil, full-width digits & zero-width chars with exact original offsets', () => {
    const raw = 'आधार: \u200B२३४१\u200C २३४१ २३४१ and fullwidth ９８７６５４３２１０';
    const spans = detectEntities(raw);
    const aadhaar = spans.find((s) => s.type === 'aadhaar');
    const phone = spans.find((s) => s.type === 'phone');
    expect(aadhaar).toBeDefined();
    expect(phone).toBeDefined();
    expect(raw.slice(aadhaar!.start, aadhaar!.end)).toContain('२३४१');
    expect(raw.slice(phone!.start, phone!.end)).toBe('９８７６５４３２１０');
  });

  it('resolves GSTIN over embedded PAN without duplicate overlapping detections', () => {
    const gstin = buildSyntheticGstin('29ABCDE1234F1Z');
    expect(isValidGstinChecksum(gstin)).toBe(true);
    const spans = detectEntities(`Invoice GSTIN ${gstin} issued today.`);
    expect(spans).toHaveLength(1);
    expect(spans[0].type).toBe('gstin');
  });

  it('distinguishes UPI handles from standard email addresses', () => {
    const input = 'Send fee to merchant.demo@ybl or mail support@example.invalid';
    const spans = detectEntities(input);
    const upi = spans.find((s) => s.type === 'upi');
    const email = spans.find((s) => s.type === 'email');
    expect(upi).toBeDefined();
    expect(input.slice(upi!.start, upi!.end)).toBe('merchant.demo@ybl');
    expect(email).toBeDefined();
    expect(input.slice(email!.start, email!.end)).toBe('support@example.invalid');
  });

  it('detects context-gated bank account, OTP/PIN, password, and avoids order-ID false positives', () => {
    const sensitive = 'Bank A/c 12345678901234 OTP is 482910 password: MySynthPass!9';
    const res = createShield({ profile: 'india-strict' }).redact({ text: sensitive });
    expect(res.status).toBe('protected');
    expect(res.categories.bank_account).toBe(1);
    expect(res.categories.otp_pin).toBe(1);
    expect(res.categories.password).toBe(1);
    expect(res.protectedText).not.toContain('12345678901234');
    expect(res.protectedText).not.toContain('482910');
    expect(res.protectedText).not.toContain('MySynthPass!9');

    const clean = 'Order #20261231001 shipped on 2026-12-31 with 3 items for ₹4,500.';
    expect(detectEntities(clean)).toHaveLength(0);
  });

  it('uses consistent request-scoped typed placeholders for repeated values and masks locally', () => {
    const text = 'UPI demo@okaxis requested again: demo@okaxis and second@ybl';
    const shield = createShield();
    const out = shield.redact({ text });
    expect(out.protectedText).toBe('UPI [UPI_1] requested again: [UPI_1] and [UPI_2]');

    const masked = maskForDisplay(
      'Aadhaar 2341 2341 2341, PAN ABCDE1234F',
      detectEntities('Aadhaar 2341 2341 2341, PAN ABCDE1234F')
    );
    expect(masked).toContain('XXXX XXXX 2341');
    expect(masked).toContain('AB******4F');
  });

  it('blocks high-risk credentials when blockHighRiskSecrets is enabled', () => {
    const res = createShield().redact({
      text: 'Key sk-1234567890abcdefghij123456',
      blockHighRiskSecrets: true,
    });
    expect(res.status).toBe('blocked');
    expect(res.protectedText).toBeNull();
    expect(res.categories.api_key).toBe(1);
  });

  it('protects streaming outputs when Aadhaar/UPI/PAN are split across chunk boundaries', () => {
    const guard = createStreamingShieldGuard({ holdbackChars: 48 });
    const chunks = [
      'Please verify ',
      'Aadhaar 2341 ',
      '2341 2341 and ',
      'send payment to demo@',
      'okaxis right after confirmation. ',
      'Thank you for choosing Astras AI.',
    ];
    let emitted = '';
    for (const c of chunks) emitted += guard.push(c);
    emitted += guard.flush();

    expect(emitted).not.toContain('2341 2341 2341');
    expect(emitted).not.toContain('demo@okaxis');
    expect(emitted).toContain('[AADHAAR_1]');
    expect(emitted).toContain('[UPI_1]');
    expect(guard.getCounts().aadhaar).toBe(1);
    expect(guard.getCounts().upi).toBe(1);
  });

  it('holds back long split JWTs and PEM private keys across SSE chunks', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlN5bnRoZXRpYyJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const guardJwt = createStreamingShieldGuard({ holdbackChars: 32 });
    const jwtOut =
      guardJwt.push(`Auth token: ${jwt.slice(0, 45)}`) +
      guardJwt.push(jwt.slice(45, 95)) +
      guardJwt.push(`${jwt.slice(95)} done.`) +
      guardJwt.flush();
    expect(jwtOut).not.toContain('eyJhbGci');
    expect(jwtOut).toContain('[JWT_1]');

    const pem =
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA0123456789abcdef0123456789abcdef0123456789abcdef\n-----END RSA PRIVATE KEY-----';
    const guardPem = createStreamingShieldGuard({ holdbackChars: 32 });
    const pemOut =
      guardPem.push(`Key:\n${pem.slice(0, 50)}`) +
      guardPem.push(pem.slice(50, 90)) +
      guardPem.push(`${pem.slice(90)}\nEnd.`) +
      guardPem.flush();
    expect(pemOut).not.toContain('MIIEowIBAAKCAQEA');
    expect(pemOut).toContain('[PRIVATE_KEY_1]');
  });

  it('exposes checksum helpers directly', () => {
    expect(isValidLuhn('4111 1111 1111 1111')).toBe(true);
    expect(isValidLuhn('4111 1111 1111 1112')).toBe(false);
    expect(isValidVerhoeff('234123412341')).toBe(false);
  });
});
