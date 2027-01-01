'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { TierKey, UserPlan, UserQuotaStatus, UserRole } from '@/types';
import { isFirebaseClientConfigured, loadFirebaseAuthBundle } from '@/lib/firebase/client';

export interface SessionUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  phone: string;
  company: string;
  useCase: string;
  industry: string;
  onboardingCompleted: boolean;
  disabled: boolean;
  role: UserRole;
  plan: UserPlan;
  tier: TierKey;
}

export interface SignUpDetails {
  name: string;
  email: string;
  password: string;
  phone?: string;
  company?: string;
  useCase?: string;
  industry?: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: SessionUserProfile | null;
  quotas: UserQuotaStatus | null;
  loading: boolean;
  sessionError: string;
  sessionExpired: boolean;
  expireSession: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (details: SignUpDetails) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function syncServerCookie(
  user: User,
  profileExtras?: {
    displayName?: string;
    phone?: string;
    company?: string;
    useCase?: string;
    industry?: string;
  }
): Promise<void> {
  const idToken = await user.getIdToken(true);
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      ...(profileExtras ? { profile: profileExtras } : {}),
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || 'Could not establish a secure session.');
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<SessionUserProfile | null>(null);
  const [quotas, setQuotas] = useState<UserQuotaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionRequest = useRef(0);
  const interactiveAuthRef = useRef(false);

  const expireSession = useCallback(() => {
    sessionRequest.current += 1;
    setProfile(null);
    setQuotas(null);
    setSessionError('');
    setSessionExpired(true);
    setLoading(false);
  }, []);

  const refreshSession = useCallback(async () => {
    const request = ++sessionRequest.current;
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (res.status === 401) {
        if (request === sessionRequest.current) expireSession();
        return;
      }
      if (!res.ok) throw new Error('Session request failed');
      const data = (await res.json()) as {
        user: SessionUserProfile | null;
        quotas: UserQuotaStatus | null;
      };
      if (request !== sessionRequest.current) return;
      if (!data || (data.user !== null && typeof data.user?.uid !== 'string')) {
        throw new Error('Invalid session response');
      }
      setProfile(data.user);
      setQuotas(data.quotas);
      setSessionError('');
      if (data.user) setSessionExpired(false);
    } catch {
      if (request === sessionRequest.current) {
        setSessionError('Could not verify your session. Please try again.');
      }
    } finally {
      if (request === sessionRequest.current) setLoading(false);
    }
  }, [expireSession]);

  useEffect(() => {
    void Promise.resolve().then(refreshSession);

    if (!isFirebaseClientConfigured()) return;
    // Only attach the Firebase Auth SDK listener on routes where client auth state is active
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const needsAuthSdk = path === '/login' || path === '/dashboard' || path === '/admin';
    if (!needsAuthSdk) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void loadFirebaseAuthBundle()
      .then((bundle) => {
        if (cancelled || !bundle) return;
        unsubscribe = bundle.authMod.onAuthStateChanged(bundle.auth, (user) => {
          setFirebaseUser(user);
          if (!interactiveAuthRef.current) {
            void refreshSession();
          }
        });
      })
      .catch(() => {
        // Session cookie verification still works via /api/auth/session
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [refreshSession]);

  const signInWithGoogle = useCallback(async () => {
    const bundle = await loadFirebaseAuthBundle();
    if (!bundle) throw new Error('Firebase Auth is not configured.');
    interactiveAuthRef.current = true;
    try {
      const cred = await bundle.authMod.signInWithPopup(bundle.auth, bundle.googleProvider);
      try {
        await syncServerCookie(cred.user);
      } catch (err) {
        await bundle.authMod.signOut(bundle.auth).catch(() => {});
        throw err;
      }
      setFirebaseUser(cred.user);
      await refreshSession();
    } finally {
      interactiveAuthRef.current = false;
    }
  }, [refreshSession]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const bundle = await loadFirebaseAuthBundle();
      if (!bundle) throw new Error('Firebase Auth is not configured.');
      interactiveAuthRef.current = true;
      try {
        const cred = await bundle.authMod.signInWithEmailAndPassword(bundle.auth, email, password);
        try {
          await syncServerCookie(cred.user);
        } catch (err) {
          await bundle.authMod.signOut(bundle.auth).catch(() => {});
          throw err;
        }
        setFirebaseUser(cred.user);
        await refreshSession();
      } finally {
        interactiveAuthRef.current = false;
      }
    },
    [refreshSession]
  );

  const signUpWithEmail = useCallback(
    async (details: SignUpDetails) => {
      const bundle = await loadFirebaseAuthBundle();
      if (!bundle) throw new Error('Firebase Auth is not configured.');
      interactiveAuthRef.current = true;
      try {
        const cred = await bundle.authMod.createUserWithEmailAndPassword(
          bundle.auth,
          details.email,
          details.password
        );
        if (details.name.trim()) {
          await bundle.authMod.updateProfile(cred.user, {
            displayName: details.name.trim().slice(0, 80),
          });
        }
        try {
          await syncServerCookie(cred.user, {
            displayName: details.name.trim(),
            phone: details.phone?.trim() || '',
            company: details.company?.trim() || '',
            useCase: details.useCase?.trim() || '',
            industry: details.industry?.trim() || '',
          });
        } catch (err) {
          await bundle.authMod.signOut(bundle.auth).catch(() => {});
          throw err;
        }
        setFirebaseUser(cred.user);
        await refreshSession();
      } finally {
        interactiveAuthRef.current = false;
      }
    },
    [refreshSession]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleaned = email.trim();
    try {
      const res = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      });
      if (res.ok) return;
      if (res.status === 429) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || 'Too many reset requests. Please try again shortly.');
      }
      if (res.status !== 503) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || 'Could not send reset email.');
      }
    } catch (err) {
      if (err instanceof Error && /too many|valid email|could not send/i.test(err.message)) {
        throw err;
      }
      // Network/503 falls back cleanly to Firebase Auth built-in reset email.
    }
    const bundle = await loadFirebaseAuthBundle();
    if (!bundle) throw new Error('Firebase Auth is not configured.');
    await bundle.authMod.sendPasswordResetEmail(bundle.auth, cleaned);
  }, []);

  const signOut = useCallback(async () => {
    const res = await fetch('/api/auth/session', { method: 'DELETE' });
    if (isFirebaseClientConfigured()) {
      const bundle = await loadFirebaseAuthBundle().catch(() => null);
      if (bundle) await bundle.authMod.signOut(bundle.auth).catch(() => {});
    }
    sessionRequest.current += 1;
    setFirebaseUser(null);
    setProfile(null);
    setQuotas(null);
    setSessionError('');
    setSessionExpired(false);
    if (!res.ok) throw new Error('Could not complete server sign-out. Please refresh.');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        quotas,
        loading,
        sessionError,
        sessionExpired,
        expireSession,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
