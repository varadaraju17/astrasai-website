'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/components/features/auth/AuthContext';
import DocumentPolicyBoundary from '@/components/layout/DocumentPolicyBoundary';
import AskAIWidget from '@/components/features/chat/AskAIWidget';

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <DocumentPolicyBoundary />
        {children}
        <AskAIWidget />
      </AuthProvider>
    </MotionConfig>
  );
}
