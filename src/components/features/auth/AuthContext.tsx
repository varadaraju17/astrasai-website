'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type { TierKey, UserPlan, UserQuotaStatus, UserRole } from '@/types';
import { getFirebaseAuth, googleProvider } from '@/lib/firebase/client';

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
    const auth = getFirebaseAuth();
    if (!auth) {
      void Promise.resolve().then(refreshSession);
      return;
    }

    return onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      void refreshSession();
    });
  }, [refreshSession]);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const cred = await signInWithPopup(auth, googleProvider);
    await syncServerCookie(cred.user);
    setFirebaseUser(cred.user);
    await refreshSession();
  }, [refreshSession]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await syncServerCookie(cred.user);
      setFirebaseUser(cred.user);
      await refreshSession();
    },
    [refreshSession]
  );

  const signUpWithEmail = useCallback(
    async (details: SignUpDetails) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const cred = await createUserWithEmailAndPassword(auth, details.email, details.password);
      if (details.name.trim()) {
        await updateProfile(cred.user, { displayName: details.name.trim().slice(0, 80) });
      }
      await syncServerCookie(cred.user, {
        displayName: details.name.trim(),
        phone: details.phone?.trim() || '',
        company: details.company?.trim() || '',
        useCase: details.useCase?.trim() || '',
        industry: details.industry?.trim() || '',
      });
      setFirebaseUser(cred.user);
      await refreshSession();
    },
    [refreshSession]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Auth is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    const res = await fetch('/api/auth/session', { method: 'DELETE' });
    if (!res.ok) throw new Error('Could not sign out. Please try again.');
    if (auth) await firebaseSignOut(auth).catch(() => {});
    sessionRequest.current += 1;
    setFirebaseUser(null);
    setProfile(null);
    setQuotas(null);
    setSessionError('');
    setSessionExpired(false);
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
