import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import VoiceStudioView from '@/components/features/tools/VoiceStudioView';
import StudioShell from '@/components/features/tools/StudioShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras Voice Studio — Audio Transcription & Text to Speech',
  description:
    'Transcribe recordings with executive summaries and action items, or convert scripts into natural speech and downloadable MP3 files.',
  pathname: '/tools/voice-studio',
});

export default function VoiceStudioPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Voice Studio', href: '/tools/voice-studio' },
        ]}
      />
      <StudioShell
        title="Voice Studio"
        kind="voice"
        badge="Audio"
        badgeTone="blue"
        subtitle="Transcription & natural speech"
      >
        <VoiceStudioView />
      </StudioShell>
    </>
  );
}
