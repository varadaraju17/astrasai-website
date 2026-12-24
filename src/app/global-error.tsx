'use client';

import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          backgroundColor: '#05070E',
          color: '#F5F7FB',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '480px',
            width: '100%',
            textAlign: 'center',
            padding: '40px',
            borderRadius: '28px',
            border: '1px solid rgba(255,255,255,0.08)',
            backgroundColor: '#0B101C',
          }}
        >
          <p
            style={{
              margin: '0 0 12px',
              fontSize: '12px',
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: '#60A5FA',
            }}
          >
            Something went wrong
          </p>
          <h1 style={{ margin: '0 0 12px', fontSize: '30px', fontWeight: 700 }}>
            Unexpected error
          </h1>
          <p
            style={{
              margin: '0 0 24px',
              fontSize: '14px',
              lineHeight: 1.6,
              color: '#94A3B8',
            }}
          >
            We hit a snag loading this page. Try again or return to the homepage.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                padding: '12px 24px',
                borderRadius: '9999px',
                border: 'none',
                backgroundColor: '#3B82F6',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
            <Link
              href="/"
              style={{
                padding: '12px 24px',
                borderRadius: '9999px',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#F5F7FB',
                fontSize: '14px',
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Back Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
