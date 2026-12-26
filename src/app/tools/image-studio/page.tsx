import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import StudioShell from '@/components/features/tools/StudioShell';
import ImageStudioView from '@/components/features/tools/ImageStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'AI Image Studio',
  description:
    'Generate photorealistic product scenes, ad creatives, Instagram backgrounds, and Story visuals with aspect ratio presets and one-click Poster Designer handoff.',
  pathname: '/tools/image-studio',
});

export default function ImageStudioPage() {
  return (
    <StudioShell
      title="AI Image Studio"
      kind="brand"
      subtitle="Logos, posters, product shots & Story visuals"
      badge="HD Studio"
      badgeTone="blue"
      flush
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'AI Image Studio', href: '/tools/image-studio' },
        ]}
      />
      <div className="flex-1 min-h-0 flex flex-col max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 overflow-hidden">
        <ImageStudioView />
      </div>
    </StudioShell>
  );
}
