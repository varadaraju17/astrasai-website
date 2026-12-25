import type { Metadata } from 'next';
import { getAdminDb } from '@/lib/firebase/admin';
import RagWidgetClient from '@/components/features/tools/rag/RagWidgetClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'AI Support Widget | Astras AI',
  robots: { index: false, follow: false },
};

export default async function RagWidgetPage({
  params,
}: {
  params: Promise<{ widgetId: string }>;
}) {
  const { widgetId } = await params;
  const db = getAdminDb();

  let name = 'AI Support Assistant';
  let greeting = 'Hi! How can I help you today?';
  let primaryColor = '#3B82F6';
  let found = false;

  if (db && widgetId && widgetId.length <= 80) {
    try {
      const snap = await db.collection('rag_widgets').doc(widgetId).get();
      if (snap.exists && snap.data()?.active !== false) {
        const d = snap.data() || {};
        name = String(d.name || name);
        greeting = String(d.greeting || greeting);
        const color = String(d.primaryColor || primaryColor);
        if (/^#[0-9a-fA-F]{6}$/.test(color)) primaryColor = color;
        found = true;
      }
    } catch {
      found = false;
    }
  }

  if (!found) {
    return (
      <div className="min-h-[400px] flex items-center justify-center p-6 text-center text-sm text-[#475569]">
        This support widget is not active or could not be found.
      </div>
    );
  }

  return (
    <div className="p-2">
      <RagWidgetClient
        widgetId={widgetId}
        name={name}
        greeting={greeting}
        primaryColor={primaryColor}
      />
    </div>
  );
}
