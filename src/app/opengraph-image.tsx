import { ImageResponse } from 'next/og';

export const alt = 'Astras AI — Bangalore’s #1 AI Agency for Websites, Apps & AI Agents';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '68px 76px',
          backgroundColor: '#05070E',
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(59,130,246,0.32), rgba(5,7,14,0) 68%)',
          color: '#F5F7FB',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 28, fontWeight: 800 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: '#3B82F6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 22,
                color: '#FFFFFF',
              }}
            >
              A
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span>ASTRAS</span>
              <span style={{ color: '#60A5FA' }}>AI</span>
            </div>
          </div>
          <div
            style={{
              padding: '8px 18px',
              borderRadius: 999,
              border: '1px solid rgba(96,165,250,0.4)',
              background: 'rgba(11,16,28,0.9)',
              color: '#BFDBFE',
              fontSize: 18,
            }}
          >
            Bangalore · Global
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.03em' }}>
            AI-Powered Digital Weapons That Multiply Growth
          </div>
          <div style={{ fontSize: 26, color: '#94A3B8', maxWidth: 960 }}>
            AI Websites · Mobile Apps · Autonomous AI Agents · Startup MVPs · Technical SEO
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 28,
            borderTop: '1px solid rgba(255,255,255,0.1)',
            fontSize: 20,
            color: '#93C5FD',
          }}
        >
          <span>astrasai.in</span>
          <span style={{ color: '#CBD5E1' }}>services@astrasai.in · +91 81974 89255</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
