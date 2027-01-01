import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import ResetPasswordCard from '@/components/features/auth/ResetPasswordCard';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = {
  ...generatePageMetadata({
    title: 'Reset Password',
    description: 'Set a new password for your Astras AI account securely.',
    pathname: '/reset-password',
  }),
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <div className="canvas-teal grid-blueprint flex min-h-[85vh] items-center justify-center px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Reset Password', href: '/reset-password' },
        ]}
      />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-md rounded-2xl border border-[#07212B]/10 bg-white/90 p-8 text-sm text-[#475569] dark:border-white/10 dark:bg-[#0B222C]/90 dark:text-[#9CBCC7]">
            Loading reset form…
          </div>
        }
      >
        <ResetPasswordCard />
      </Suspense>
    </div>
  );
}
