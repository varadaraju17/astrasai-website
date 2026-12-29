import type { Metadata, Viewport } from 'next';
import Script from 'next/script';

import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '../styles/globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import AppProviders from '@/components/layout/AppProviders';
import { GlobalJsonLd } from '@/components/seo/JsonLd';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Analytics } from '@vercel/analytics/react';
import Background3D from '@/components/layout/Background3D';

const domain = 'https://astrasai.in';
const companyName = 'Astras AI';

const description =
  'Astras AI — Bangalore-based AI engineering studio. We build AI websites, mobile apps & autonomous AI agents for startups & enterprises in weeks, not months.';

const keywords = [
  'Astras AI',
  'Brahmastra AI',
  'Sudarshana Chakra',
  'website development company Bangalore',
  'AI website builder India',
  'custom website development Bangalore',
  'Next.js development company India',
  'mobile app development company Bangalore',
  'AI mobile app development India',
  'Flutter app development Bangalore',
  'React Native development company',
  'AI agent development company India',
  'AI automation agency Bangalore',
  'WhatsApp AI chatbot Bangalore',
  'custom AI agent development',
  'digital marketing agency Bangalore',
  'AI digital marketing India',
  'SEO services Bangalore',
  'startup MVP development Bangalore',
  'artificial intelligence company Bangalore',
  'AI software development India',
];

export const metadata: Metadata = {
  metadataBase: new URL(domain),
  title: {
    default: 'Astras AI | AI Engineering Studio in Bangalore — Websites, Apps & AI Agents',
    template: `%s | ${companyName}`,
  },
  description,
  keywords,
  creator: companyName,
  publisher: companyName,
  authors: [{ name: 'Varadaraju', url: 'https://www.linkedin.com/in/varadarajuny' }],
  category: 'technology',
  classification: 'AI Agency, Software Development, Digital Marketing',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    title: 'Astras AI | AI Websites, Apps, AI Agents & Digital Marketing',
    description,
    url: domain,
    siteName: companyName,
    locale: 'en_IN',
    alternateLocale: ['en_US'],
    type: 'website',
    countryName: 'India',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@astras_ai',
    creator: '@astras_ai',
    title: 'Astras AI | AI Websites, Apps & Automation in Bangalore',
    description,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Astras AI',
  },
  manifest: '/manifest.json',
  verification: {
    google: 'xHl_uSbdQQsEqiFc23phtEJ_NMMieSurUWoVgrdtnTc',
  },
  other: {
    'geo.region': 'IN-KA',
    'geo.placename': 'Bangalore',
    'geo.position': '12.9716;77.5946',
    ICBM: '12.9716, 77.5946',
  },
};

export const viewport: Viewport = {
  themeColor: '#EFF5F7',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const rawGtmId = process.env.NEXT_PUBLIC_GTM_ID?.trim() || '';
  const rawGa4Id = process.env.NEXT_PUBLIC_GA4_ID?.trim() || '';
  const GTM_ID = /^GTM-[A-Z0-9]+$/.test(rawGtmId) ? rawGtmId : '';
  const GA4_ID = /^G-[A-Z0-9]+$/.test(rawGa4Id) ? rawGa4Id : '';
  const isProdAnalytics = process.env.NODE_ENV === 'production' && Boolean(GTM_ID || GA4_ID);

  return (
    <html
      lang="en-IN"
      data-scroll-behavior="smooth"
      className="scroll-smooth"
      suppressHydrationWarning
    >
      <body className="font-body bg-[#EFF5F7] text-[#07212B] antialiased selection:bg-[#0C7C92]/20 selection:text-[#07212B]">
        <Script id="astras-theme-init" strategy="beforeInteractive">
          {`try{if(localStorage.getItem('astras-theme')==='dark'){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');}}catch(e){}`}
        </Script>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#07212B] focus:text-white focus:text-sm focus:font-semibold focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-[#18C4D8]"
        >
          Skip to main content
        </a>

        <Background3D />

        {isProdAnalytics && GTM_ID && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            ></iframe>
          </noscript>
        )}

        <AppProviders>
          <Navbar />
          <main id="main-content" className="min-h-screen">
            {children}
          </main>
          <Footer />
        </AppProviders>

        <GlobalJsonLd />
        <SpeedInsights />
        <Analytics />

        {isProdAnalytics && (
          <Script id="deferred-analytics" strategy="afterInteractive">
            {`
              window.addEventListener('load', function() {
                setTimeout(function() {
                  ${GTM_ID ? `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');` : ''}
                  ${GA4_ID ? `var gaScript = document.createElement('script');gaScript.async = true;gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=${GA4_ID}';document.head.appendChild(gaScript);gaScript.onload = function() {window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}window.gtag = gtag;gtag('js', new Date());gtag('config', '${GA4_ID}', { page_location: window.location.href });};` : ''}
                }, 3500);
              });
            `}
          </Script>
        )}
      </body>
    </html>
  );
}
