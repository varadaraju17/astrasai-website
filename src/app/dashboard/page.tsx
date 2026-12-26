import type { Metadata } from 'next';
import DashboardClient from '@/components/features/auth/DashboardClient';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Manage your Astras AI Lab quotas, saved previews, and account settings.',
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <div className="h-[100dvh] pt-[60px] flex flex-col canvas-teal overflow-hidden">
      <DashboardClient />
    </div>
  );
}
