import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getMfaEncryptionKey,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  verifyTotpCode,
} from '@/lib/security/totp';

export const USER_MFA_COLLECTION = 'user_mfa';
export const MFA_COOKIE_NAME = 'astras_mfa';
export const MFA_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 5; // matches Firebase session cookie (5d)

interface RecoveryCodeEntry {
  hash: string;
  usedAt: string | null;
}

interface UserMfaDoc {
  enabled: boolean;
  pendingSecretEnc?: string | null;
  secretEnc?: string | null;
  lastAcceptedStep?: number;
  recoveryCodeHashes?: RecoveryCodeEntry[];
  enrolledAt?: string | null;
  updatedAt: string;
}

export interface MfaStatus {
  configured: boolean;
  enabled: boolean;
  enrolledAt: string | null;
  remainingRecoveryCodes: number;
}

function signMfaPayload(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('base64url');
}

export function createMfaVerifiedCookieValue(
  uid: string,
  secret: string,
  nowMs = Date.now()
): string {
  const exp = Math.floor(nowMs / 1_000) + MFA_COOKIE_MAX_AGE_SECONDS;
  const payload = `${uid}.${exp}`;
  const sig = signMfaPayload(payload, secret);
  return `${payload}.${sig}`;
}

export function verifyMfaCookieValue(
  cookieValue: string | undefined,
  expectedUid: string,
  secret: string,
  nowMs = Date.now()
): boolean {
  if (!cookieValue) return false;
  const parts = cookieValue.split('.');
  if (parts.length !== 3) return false;
  const [uid, expRaw, sig] = parts;
  if (uid !== expectedUid) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || Math.floor(nowMs / 1_000) >= exp) return false;

  const expectedSig = signMfaPayload(`${uid}.${expRaw}`, secret);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function readCookieFromRequest(req: Request, name: string): string | undefined {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function isRequestMfaVerified(req: Request, uid: string): boolean {
  const key = getMfaEncryptionKey();
  if (!key) return false;
  return verifyMfaCookieValue(readCookieFromRequest(req, MFA_COOKIE_NAME), uid, key);
}

export async function getMfaStatus(uid: string): Promise<MfaStatus> {
  const configured = Boolean(getMfaEncryptionKey());
  const db = getAdminDb();
  if (!db) {
    return { configured, enabled: false, enrolledAt: null, remainingRecoveryCodes: 0 };
  }
  const snap = await db.collection(USER_MFA_COLLECTION).doc(uid).get();
  if (!snap.exists) {
    return { configured, enabled: false, enrolledAt: null, remainingRecoveryCodes: 0 };
  }
  const data = snap.data() as UserMfaDoc;
  const remaining = (data.recoveryCodeHashes ?? []).filter((entry) => !entry.usedAt).length;
  return {
    configured,
    enabled: data.enabled === true,
    enrolledAt: data.enrolledAt ?? null,
    remainingRecoveryCodes: remaining,
  };
}

export async function startMfaEnrollment(
  uid: string,
  email: string
): Promise<{ ok: true; secret: string; otpAuthUri: string } | { ok: false; error: string }> {
  const key = getMfaEncryptionKey();
  const db = getAdminDb();
  if (!key || !db) {
    return { ok: false, error: 'MFA_ENCRYPTION_KEY or database is not configured.' };
  }
  const secret = generateTotpSecret();
  const pendingSecretEnc = encryptMfaSecret(secret, key);
  const nowIso = new Date().toISOString();

  await db.collection(USER_MFA_COLLECTION).doc(uid).set(
    {
      pendingSecretEnc,
      updatedAt: nowIso,
      updatedAtServer: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return {
    ok: true,
    secret,
    otpAuthUri: buildOtpAuthUri({ secret, email, issuer: 'Astras AI' }),
  };
}

export async function confirmMfaEnrollment(
  uid: string,
  code: string
): Promise<{ ok: true; recoveryCodes: string[] } | { ok: false; status: number; error: string }> {
  const key = getMfaEncryptionKey();
  const db = getAdminDb();
  if (!key || !db) {
    return { ok: false, status: 503, error: 'MFA_ENCRYPTION_KEY or database is not configured.' };
  }
  const ref = db.collection(USER_MFA_COLLECTION).doc(uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? (snap.data() as UserMfaDoc) : null;
    if (!data?.pendingSecretEnc) {
      return { ok: false, status: 400, error: 'No pending authenticator setup found.' } as const;
    }
    const secret = decryptMfaSecret(data.pendingSecretEnc, key);
    const check = verifyTotpCode(secret, code);
    if (!check.valid || check.matchedStep === null) {
      return { ok: false, status: 400, error: 'Invalid 6-digit authenticator code.' } as const;
    }
    const recoveryCodes = generateRecoveryCodes(10);
    const recoveryCodeHashes: RecoveryCodeEntry[] = recoveryCodes.map((rc) => ({
      hash: hashRecoveryCode(rc),
      usedAt: null,
    }));
    const nowIso = new Date().toISOString();

    tx.set(
      ref,
      {
        enabled: true,
        secretEnc: data.pendingSecretEnc,
        pendingSecretEnc: null,
        lastAcceptedStep: check.matchedStep,
        recoveryCodeHashes,
        enrolledAt: nowIso,
        updatedAt: nowIso,
        updatedAtServer: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { ok: true, recoveryCodes } as const;
  });
}

export async function verifyMfaChallenge(
  uid: string,
  codeOrRecovery: string
): Promise<
  | { ok: true; method: 'totp' | 'recovery'; remainingRecoveryCodes: number }
  | { ok: false; status: number; error: string }
> {
  const key = getMfaEncryptionKey();
  const db = getAdminDb();
  if (!key || !db) {
    return { ok: false, status: 503, error: 'MFA_ENCRYPTION_KEY or database is not configured.' };
  }
  const ref = db.collection(USER_MFA_COLLECTION).doc(uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      return { ok: false, status: 400, error: '2FA is not enabled on this account.' } as const;
    }
    const data = snap.data() as UserMfaDoc;
    if (!data.enabled || !data.secretEnc) {
      return { ok: false, status: 400, error: '2FA is not enabled on this account.' } as const;
    }

    const secret = decryptMfaSecret(data.secretEnc, key);
    const nowIso = new Date().toISOString();
    const totpCheck = verifyTotpCode(secret, codeOrRecovery, {
      lastAcceptedStep: data.lastAcceptedStep,
    });

    if (totpCheck.replayed) {
      return {
        ok: false,
        status: 401,
        error: 'This code was already used. Wait for the next 30-second code.',
      } as const;
    }

    if (totpCheck.valid && totpCheck.matchedStep !== null) {
      const remaining = (data.recoveryCodeHashes ?? []).filter((entry) => !entry.usedAt).length;
      tx.update(ref, {
        lastAcceptedStep: totpCheck.matchedStep,
        updatedAt: nowIso,
        updatedAtServer: FieldValue.serverTimestamp(),
      });
      return { ok: true, method: 'totp', remainingRecoveryCodes: remaining } as const;
    }

    // Fallback: check single-use recovery codes
    const entries = [...(data.recoveryCodeHashes ?? [])];
    const matchIdx = entries.findIndex(
      (entry) => !entry.usedAt && verifyRecoveryCodeHash(codeOrRecovery, entry.hash)
    );
    if (matchIdx !== -1) {
      entries[matchIdx] = { ...entries[matchIdx], usedAt: nowIso };
      const remaining = entries.filter((entry) => !entry.usedAt).length;
      tx.update(ref, {
        recoveryCodeHashes: entries,
        updatedAt: nowIso,
        updatedAtServer: FieldValue.serverTimestamp(),
      });
      return { ok: true, method: 'recovery', remainingRecoveryCodes: remaining } as const;
    }

    return { ok: false, status: 401, error: 'Invalid authenticator or recovery code.' } as const;
  });
}

export async function disableMfa(
  uid: string,
  codeOrRecovery: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const verified = await verifyMfaChallenge(uid, codeOrRecovery);
  if (!verified.ok) return verified;

  const db = getAdminDb();
  if (!db) return { ok: false, status: 503, error: 'Database unavailable.' };

  await db.collection(USER_MFA_COLLECTION).doc(uid).set(
    {
      enabled: false,
      secretEnc: null,
      pendingSecretEnc: null,
      recoveryCodeHashes: [],
      enrolledAt: null,
      updatedAt: new Date().toISOString(),
      updatedAtServer: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  return { ok: true };
}

export async function regenerateMfaRecoveryCodes(
  uid: string,
  totpCode: string
): Promise<{ ok: true; recoveryCodes: string[] } | { ok: false; status: number; error: string }> {
  const key = getMfaEncryptionKey();
  const db = getAdminDb();
  if (!key || !db) {
    return { ok: false, status: 503, error: 'MFA_ENCRYPTION_KEY or database is not configured.' };
  }
  const ref = db.collection(USER_MFA_COLLECTION).doc(uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? (snap.data() as UserMfaDoc) : null;
    if (!data?.enabled || !data.secretEnc) {
      return { ok: false, status: 400, error: '2FA is not enabled on this account.' } as const;
    }
    const secret = decryptMfaSecret(data.secretEnc, key);
    const check = verifyTotpCode(secret, totpCode, { lastAcceptedStep: data.lastAcceptedStep });
    if (check.replayed) {
      return {
        ok: false,
        status: 401,
        error: 'Code already used. Wait for the next 30-second code.',
      } as const;
    }
    if (!check.valid || check.matchedStep === null) {
      return { ok: false, status: 401, error: 'Invalid 6-digit authenticator code.' } as const;
    }
    const recoveryCodes = generateRecoveryCodes(10);
    const recoveryCodeHashes: RecoveryCodeEntry[] = recoveryCodes.map((rc) => ({
      hash: hashRecoveryCode(rc),
      usedAt: null,
    }));
    tx.update(ref, {
      lastAcceptedStep: check.matchedStep,
      recoveryCodeHashes,
      updatedAt: new Date().toISOString(),
      updatedAtServer: FieldValue.serverTimestamp(),
    });
    return { ok: true, recoveryCodes } as const;
  });
}
