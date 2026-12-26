import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || '',
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

let cachedBundlePromise: Promise<{
  app: FirebaseApp;
  auth: Auth;
  googleProvider: GoogleAuthProvider;
  authMod: typeof import('firebase/auth');
} | null> | null = null;

/**
 * Lazily loads `firebase/app` and `firebase/auth` only when authentication is actually needed
 * so public marketing pages do not download or initialize the Firebase Auth SDK eagerly.
 */
export async function loadFirebaseAuthBundle() {
  if (!isFirebaseClientConfigured()) return null;
  if (!cachedBundlePromise) {
    cachedBundlePromise = (async () => {
      const [appMod, authMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      const app =
        appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      const googleProvider = new authMod.GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      return { app, auth, googleProvider, authMod };
    })().catch((err) => {
      cachedBundlePromise = null;
      throw err;
    });
  }
  return cachedBundlePromise;
}
