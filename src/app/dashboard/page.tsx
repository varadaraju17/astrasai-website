import type { Metadata } from 'next';
import DashboardClient from '@/components/features/auth/DashboardClient';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Manage your Astras AI Lab quotas, saved previews, and account settings.',
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <div className="container-width max-w-6xl">
        <DashboardClient />
      </div>
    </div>
  );
}
