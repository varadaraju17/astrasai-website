import type { Metadata } from 'next';
import AdminDashboardClient from '@/components/features/admin/AdminDashboardClient';

export const metadata: Metadata = {
  title: 'Admin Console',
  description: 'Restricted Astras AI operations dashboard.',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <div className="container-width max-w-6xl">
        <AdminDashboardClient />
      </div>
    </div>
  );
}
