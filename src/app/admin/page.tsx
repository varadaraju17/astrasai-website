import type { Metadata } from 'next';
import AdminDashboardClient from '@/components/features/admin/AdminDashboardClient';

export const metadata: Metadata = {
  title: 'Admin Console',
  description: 'Restricted Astras AI operations dashboard.',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="h-[100dvh] pt-[60px] flex flex-col canvas-teal overflow-hidden">
      <AdminDashboardClient />
    </div>
  );
}
