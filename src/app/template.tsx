'use client';

import React from 'react';
import { motion } from 'framer-motion';

/**
 * Subtle, GPU-composited route transition (opacity only — zero layout shift,
 * respects MotionConfig reducedMotion="user", and never flashes white in dark mode).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0.92 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
