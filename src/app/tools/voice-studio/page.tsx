import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import VoiceStudioView from '@/components/features/tools/VoiceStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras Voice Studio — Audio Transcription & Text to Speech',
  description:
    'Transcribe recordings with executive summaries and action items, or convert scripts into natural speech and downloadable MP3 files.',
  pathname: '/tools/voice-studio',
});

export default function VoiceStudioPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Voice Studio', href: '/tools/voice-studio' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Astras <span className="aurora-text">Voice Studio</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            Turn voice notes and meetings into clean transcripts with action items, or generate
            natural narration in seconds.
          </p>
        </div>
        <VoiceStudioView />
      </div>
    </div>
  );
}
