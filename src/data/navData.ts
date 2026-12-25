export type NavServiceIconName =
  'globe' | 'smartphone' | 'bot' | 'trending-up' | 'workflow' | 'rocket' | 'search' | 'share-2';

export interface NavServiceItem {
  name: string;
  href: string;
  desc: string;
  icon: NavServiceIconName;
}

export interface NavLinkItem {
  name: string;
  href: string;
}

export const NAV_SERVICES: NavServiceItem[] = [
  {
    name: 'AI Websites',
    href: '/services/ai-website-development',
    desc: 'High-converting Next.js platforms.',
    icon: 'globe',
  },
  {
    name: 'Mobile Apps',
    href: '/services/mobile-app-development',
    desc: 'Flutter & React Native builds.',
    icon: 'smartphone',
  },
  {
    name: 'AI Agents',
    href: '/services/ai-agents',
    desc: 'Autonomous bots working 24/7.',
    icon: 'bot',
  },
  {
    name: 'Digital Marketing',
    href: '/services/digital-marketing',
    desc: 'AI-optimized ROI campaigns.',
    icon: 'trending-up',
  },
  {
    name: 'Business Automation',
    href: '/services/business-automation',
    desc: 'Workflow & CRM orchestration.',
    icon: 'workflow',
  },
  {
    name: 'Startup MVP',
    href: '/services/startup-mvp',
    desc: 'Investor-ready MVPs in 3–6 weeks.',
    icon: 'rocket',
  },
  {
    name: 'SEO Optimization',
    href: '/services/seo-optimization',
    desc: 'Page 1 search & AI visibility.',
    icon: 'search',
  },
  {
    name: 'Social Media',
    href: '/services/social-media',
    desc: 'Brand authority & growth.',
    icon: 'share-2',
  },
];

export const NAV_LINKS: NavLinkItem[] = [
  { name: 'AI Agent', href: '/agent' },
  { name: 'AI Tools', href: '/tools' },
  { name: 'Live Demo', href: '/demo-preview' },
  { name: 'About', href: '/about' },
  { name: 'Blog', href: '/blog' },
  { name: 'Pricing', href: '/pricing' },
  { name: 'Case Studies', href: '/case-studies' },
];
