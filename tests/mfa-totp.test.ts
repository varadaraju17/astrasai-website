import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  verifyTotpCode,
} from '@/lib/security/totp';
import {
  confirmMfaEnrollment,
  createMfaVerifiedCookieValue,
  disableMfa,
  startMfaEnrollment,
  USER_MFA_COLLECTION,
  verifyMfaChallenge,
  verifyMfaCookieValue,
} from '@/lib/auth/mfaStore';
import { getAdminDb } from '@/lib/firebase/admin';

vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: vi.fn() }));

function createInMemoryMfaDb() {
  const docs = new Map<string, Record<string, unknown>>();
  const makeRef = (id: string) => ({
    id,
    get: async () => ({
      id,
      exists: docs.has(id),
      data: () => (docs.has(id) ? structuredClone(docs.get(id)) : undefined),
    }),
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
      const prev = opts?.merge ? (docs.get(id) ?? {}) : {};
      docs.set(id, structuredClone({ ...prev, ...data }));
    },
    update: async (data: Record<string, unknown>) => {
      const prev = docs.get(id);
      if (!prev) throw new Error(`Missing ${id}`);
      docs.set(id, structuredClone({ ...prev, ...data }));
    },
  });
  return {
    docs,
    db: {
      collection: (name: string) => {
        if (name !== USER_MFA_COLLECTION) return { doc: makeRef };
        return { doc: makeRef };
      },
      runTransaction: async <T>(
        fn: (tx: {
          get: (r: ReturnType<typeof makeRef>) => Promise<unknown>;
          set: (
            r: ReturnType<typeof makeRef>,
            d: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => void;
          update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => void;
        }) => Promise<T>
      ): Promise<T> => {
        const ops: Array<() => Promise<void>> = [];
        const tx = {
          get: (r: ReturnType<typeof makeRef>) => r.get(),
          set: (
            r: ReturnType<typeof makeRef>,
            d: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            ops.push(() => r.set(d, opts));
          },
          update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => {
            ops.push(() => r.update(d));
          },
        };
        const out = await fn(tx);
        for (const op of ops) await op();
        return out;
      },
    } as unknown as FirebaseFirestore.Firestore,
  };
}

describe('RFC 6238 TOTP 2FA, Encryption, Replay Protection & Recovery Codes', () => {
  const prevKey = process.env.MFA_ENCRYPTION_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MFA_ENCRYPTION_KEY = 'test-mfa-encryption-key-with-sufficient-entropy-1234';
  });

  afterEach(() => {
    if (prevKey === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = prevKey;
  });

  it('matches official RFC 6238 SHA-1 test vector (T=59s -> 287082)', () => {
    const rfcSecret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
    expect(base32Decode(rfcSecret).toString('ascii')).toBe('12345678901234567890');
    expect(generateTotpCode(rfcSecret, 59_000, 30, 6)).toBe('287082');
    expect(generateTotpCode(rfcSecret, 1_111_111_109_000, 30, 6)).toBe('081804');
    expect(generateTotpCode(rfcSecret, 1_234_567_890_000, 30, 6)).toBe('005924');
  });

  it('builds valid otpauth:// URI and encrypts/decrypts secrets with AES-256-GCM tamper rejection', () => {
    const secret = generateTotpSecret();
    const uri = buildOtpAuthUri({ secret, email: 'user@example.com' });
    expect(uri.startsWith('otpauth://totp/Astras%20AI:user%40example.com?')).toBe(true);
    expect(uri).toContain(`secret=${secret}`);

    const enc = encryptMfaSecret(secret, 'my-secret-key-material-12345678');
    expect(enc).not.toContain(secret);
    expect(decryptMfaSecret(enc, 'my-secret-key-material-12345678')).toBe(secret);

    // Wrong key or tampered ciphertext must fail
    expect(() => decryptMfaSecret(enc, 'wrong-key-material-1234567890')).toThrow();
    const tampered = `${enc.slice(0, -2)}AA`;
    expect(() => decryptMfaSecret(tampered, 'my-secret-key-material-12345678')).toThrow();
  });

  it('blocks TOTP replay within the same 30-second window', () => {
    const secret = generateTotpSecret();
    const t0 = 1_700_000_000_000;
    const code = generateTotpCode(secret, t0);

    const first = verifyTotpCode(secret, code, { timestampMs: t0 });
    expect(first.valid).toBe(true);
    expect(first.replayed).toBe(false);

    const replay = verifyTotpCode(secret, code, {
      timestampMs: t0,
      lastAcceptedStep: first.matchedStep!,
    });
    expect(replay.valid).toBe(false);
    expect(replay.replayed).toBe(true);
  });

  it('hashes and verifies recovery codes case-insensitively and rejects bad formats', () => {
    const codes = generateRecoveryCodes(10);
    expect(codes).toHaveLength(10);
    const hash = hashRecoveryCode(codes[0]);
    expect(verifyRecoveryCodeHash(codes[0].toLowerCase().replace('-', ''), hash)).toBe(true);
    expect(verifyRecoveryCodeHash('ZZZZ-ZZZZ', hash)).toBe(false);
  });

  it('signs and verifies astras_mfa cookie bound to uid and expiry', () => {
    const secret = 'cookie-hmac-secret-1234567890';
    const val = createMfaVerifiedCookieValue('uid-abc', secret, 1_000_000);
    expect(verifyMfaCookieValue(val, 'uid-abc', secret, 1_000_000)).toBe(true);
    expect(verifyMfaCookieValue(val, 'uid-other', secret, 1_000_000)).toBe(false);
    expect(verifyMfaCookieValue(`${val}x`, 'uid-abc', secret, 1_000_000)).toBe(false);
    expect(verifyMfaCookieValue(val, 'uid-abc', secret, 1_000_000 + 6 * 86_400_000)).toBe(false);
  });

  it('runs full lifecycle: enroll -> confirm -> replay blocked -> single-use recovery -> disable', async () => {
    const fake = createInMemoryMfaDb();
    vi.mocked(getAdminDb).mockReturnValue(fake.db);

    const enroll = await startMfaEnrollment('u-1', 'u1@example.com');
    expect(enroll.ok).toBe(true);
    if (!enroll.ok) return;

    const codeNow = generateTotpCode(enroll.secret);
    const confirmed = await confirmMfaEnrollment('u-1', codeNow);
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    expect(confirmed.recoveryCodes).toHaveLength(10);

    // Same 30s code cannot be replayed immediately
    const replay = await verifyMfaChallenge('u-1', codeNow);
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.status).toBe(401);

    // Recovery code works ONCE, then fails on second attempt
    const rc = confirmed.recoveryCodes[0];
    const rc1 = await verifyMfaChallenge('u-1', rc);
    expect(rc1.ok).toBe(true);
    if (rc1.ok) {
      expect(rc1.method).toBe('recovery');
      expect(rc1.remainingRecoveryCodes).toBe(9);
    }
    const rc2 = await verifyMfaChallenge('u-1', rc);
    expect(rc2.ok).toBe(false);

    // Disable requires a valid remaining recovery code (or fresh TOTP)
    const disabled = await disableMfa('u-1', confirmed.recoveryCodes[1]);
    expect(disabled.ok).toBe(true);
    expect(fake.docs.get('u-1')?.enabled).toBe(false);
  });

  it('fails closed when MFA_ENCRYPTION_KEY is missing', async () => {
    delete process.env.MFA_ENCRYPTION_KEY;
    const fake = createInMemoryMfaDb();
    vi.mocked(getAdminDb).mockReturnValue(fake.db);
    const res = await startMfaEnrollment('u-1', 'u1@example.com');
    expect(res.ok).toBe(false);
  });
});
