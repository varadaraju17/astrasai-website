import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Service Details',
  robots: {
    index: false,
    follow: true,
  },
  alternates: {
    canonical: 'https://astrasai.in/services',
  },
};

export default function ServiceDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
