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
            <div className="max-w-md mx-auto rounded-[28px] border border-white/[0.1] bg-[#0B101C] p-12 text-center text-sm text-[#94A3B8]">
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
