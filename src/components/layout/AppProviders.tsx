'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/components/features/auth/AuthContext';

const AskAI = dynamic(() => import('@/components/features/chat/AskAI'), {
  ssr: false,
});

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        {children}
        <AskAI />
      </AuthProvider>
    </MotionConfig>
  );
}
