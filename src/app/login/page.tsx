import { Suspense } from 'react';
import type { Metadata } from 'next';
import LoginCard from '@/components/features/auth/LoginCard';

export const metadata: Metadata = {
  title: 'Sign In',
  description:
    'Sign in or create a free account to access Astras AI Lab tools, saved website previews, and higher daily AI limits.',
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh] flex items-center justify-center">
      <div className="w-full max-w-5xl">
        <Suspense
          fallback={
            <div className="max-w-md mx-auto rounded-3xl porcelain-sky p-12 text-center text-sm text-slate-600">
              Loading sign-in...
            </div>
          }
        >
          <LoginCard />
        </Suspense>
      </div>
    </div>
  );
}
