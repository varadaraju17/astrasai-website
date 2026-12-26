import { withSentryConfig } from '@sentry/nextjs/config';

/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production';

const baseScriptSrc = `'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://www.googletagmanager.com https://www.google-analytics.com https://va.vercel-scripts.com https://apis.google.com`;
const baseImgSrc =
  "'self' data: blob: https://www.google-analytics.com https://www.googletagmanager.com https://lh3.googleusercontent.com";
const baseConnectSrc =
  "'self' https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com https://vitals.vercel-insights.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firestore.googleapis.com";
const firebaseAuthDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '')
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '');
const allowedFirebaseFrameOrigins = Array.from(
  new Set([
    'https://astras-ai-main.firebaseapp.com',
    ...(firebaseAuthDomain && /^[a-z0-9.-]+$/i.test(firebaseAuthDomain)
      ? [`https://${firebaseAuthDomain}`]
      : []),
  ])
).join(' ');
const baseFrameSrc = `https://www.googletagmanager.com ${allowedFirebaseFrameOrigins} https://accounts.google.com`;

const defaultCsp = [
  "default-src 'self'",
  `script-src ${baseScriptSrc}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  `img-src ${baseImgSrc}`,
  `connect-src ${baseConnectSrc}`,
  `frame-src ${baseFrameSrc}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
].join('; ');

// Route-scoped CSP for /demo-preview so the sandboxed srcDoc iframe can load Tailwind CDN & Google Fonts
const demoPreviewCsp = [
  "default-src 'self'",
  `script-src ${baseScriptSrc} https://cdn.tailwindcss.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src ${baseImgSrc}`,
  `connect-src ${baseConnectSrc}`,
  `frame-src ${baseFrameSrc}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
].join('; ');

// Route-scoped CSP for embeddable /widget/[id] so client sites can frame the chat widget
const widgetCsp = defaultCsp.replace("frame-ancestors 'self'", 'frame-ancestors *');

const nextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [70, 75],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'clsx', 'framer-motion'],
  },
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/index.php', destination: '/', permanent: true },
      { source: '/en/:path*', destination: '/:path*', permanent: true },
    ];
  },
  async headers() {
    const isPreviewDeploy =
      Boolean(process.env.VERCEL_ENV) && process.env.VERCEL_ENV !== 'production';
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Content-Security-Policy', value: defaultCsp },
          ...(isPreviewDeploy ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
        ],
      },
      {
        // Scope X-Frame-Options away from /widget/* so client sites can embed the chat widget
        source: '/((?!widget/).*)',
        headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
      },
      {
        source: '/demo-preview',
        headers: [{ key: 'Content-Security-Policy', value: demoPreviewCsp }],
      },
      {
        source: '/dashboard',
        headers: [{ key: 'Content-Security-Policy', value: demoPreviewCsp }],
      },
      {
        source: '/agent',
        headers: [
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
      {
        source: '/tools/voice-studio',
        headers: [
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
      {
        source: '/widget/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: widgetCsp },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/icons/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      },
      {
        source: '/services/:path*.(webp|png|jpg|jpeg|svg|avif)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      },
      {
        source: '/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      },
      {
        source: '/:file(logo|logo192|logo512|og-image|holographic_neural_hub|apple-touch-icon).:ext(webp|png|jpg)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: 'astras-ai',
  project: 'javascript-nextjs',
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: {
    upload: Boolean(process.env.SENTRY_AUTH_TOKEN),
  },
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeTracing: true,
    excludeReplayShadowDom: true,
    excludeReplayIframe: true,
    excludeReplayWorker: true,
  },
});
