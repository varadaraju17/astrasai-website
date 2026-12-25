import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import Breadcrumb from '@/components/ui/Breadcrumb';
import ImageStudioView from '@/components/features/tools/ImageStudioView';
import { EnterpriseEyebrow } from '@/components/ui/EnterpriseUI';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'AI Image Studio',
  description:
    'Generate photorealistic product scenes, ad creatives, Instagram backgrounds, and Story visuals with aspect ratio presets and one-click Poster Designer handoff.',
  alternates: { canonical: `${domain}/tools/image-studio` },
};

export default function ImageStudioPage() {
  return (
    <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'AI Image Studio', href: '/tools/image-studio' },
        ]}
      />
      <div className="max-w-5xl mx-auto relative z-10 space-y-8">
        <div className="space-y-4 max-w-3xl">
          <Breadcrumb
            items={[
              { label: 'Home', href: '/' },
              { label: 'AI Tools', href: '/tools' },
              { label: 'AI Image Studio' },
            ]}
          />
          <EnterpriseEyebrow label="Visual Creation Suite" />
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]">
            AI{' '}
            <span className="bg-gradient-to-r from-[#93C5FD] via-cyan-200 to-indigo-300 bg-clip-text text-transparent">
              Image Studio
            </span>
          </h1>
          <p className="text-base text-[#475569] leading-relaxed">
            Type any visual idea to create clean ad photography, Story frames, and campaign
            backdrops — then send straight into the Poster &amp; Ad Designer.
          </p>
        </div>
        <ImageStudioView />
      </div>
    </div>
  );
}
