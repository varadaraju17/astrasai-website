'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/components/features/auth/AuthContext';
import DocumentPolicyBoundary from '@/components/layout/DocumentPolicyBoundary';
import PwaManager from '@/components/layout/PwaManager';
import AskAIWidget from '@/components/features/chat/AskAIWidget';

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <DocumentPolicyBoundary />
        {children}
        <PwaManager />
        <AskAIWidget />
      </AuthProvider>
    </MotionConfig>
  );
}
