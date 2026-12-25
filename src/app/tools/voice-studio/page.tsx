import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import VoiceStudioView from '@/components/features/tools/VoiceStudioView';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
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
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="voice" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Audio Intelligence" tone="violet" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Astras <span className="aurora-text">Voice Studio</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Turn voice notes and meetings into clean transcripts with action items, or generate
            natural narration in seconds.
          </p>
        </div>
        <VoiceStudioView />
      </div>
    </div>
  );
}
