import type { Currency } from '@/types';

/** Approximate mid-market exchange rate (Dec 2026). Single source of truth. */
export const INR_PER_USD = 92.45;

export function convertInrToUsd(inr: number): number {
  return Math.round(inr / INR_PER_USD);
}

export function formatCurrencyAmount(inr: number, currency: Currency): string {
  if (currency === 'INR') {
    return `₹${Math.round(inr).toLocaleString('en-IN')}`;
  }
  return `$${convertInrToUsd(inr).toLocaleString('en-US')}`;
}

export interface PlanItem {
  name: string;
  priceInr: number;
  suffix?: '+' | '/mo' | '+/mo';
  timeline: string;
  description: string;
  features: string[];
  highlight: boolean;
}

export interface PricingSection {
  category: string;
  href: string;
  plans: PlanItem[];
}

export const PRICING_SECTIONS: PricingSection[] = [
  {
    category: 'AI Website Development',
    href: '/services/ai-website-development',
    plans: [
      {
        name: 'Starter',
        priceInr: 15000,
        timeline: '1–2 weeks',
        description: 'Perfect for freelancers and small businesses',
        features: [
          '5–7 page website',
          'Mobile responsive design',
          'Basic SEO optimization',
          'Contact form integration',
          'Google Analytics setup',
          '1 month free support',
        ],
        highlight: false,
      },
      {
        name: 'Business',
        priceInr: 45000,
        timeline: '3–4 weeks',
        description: 'Ideal for growing businesses wanting AI features',
        features: [
          '10–15 page website',
          'AI chatbot integration',
          'Advanced SEO + schema markup',
          'Blog / CMS setup',
          'WhatsApp integration',
          'Performance optimization',
          '3 months free support',
        ],
        highlight: true,
      },
      {
        name: 'Enterprise',
        priceInr: 120000,
        suffix: '+',
        timeline: '6–10 weeks',
        description: 'Full-featured web application with AI capabilities',
        features: [
          'Custom web application',
          'User authentication & dashboard',
          'AI-powered personalization',
          'Payment gateway integration',
          'Custom AI agents',
          'Multi-language support',
          '6 months free support',
        ],
        highlight: false,
      },
    ],
  },
  {
    category: 'Mobile App Development',
    href: '/services/mobile-app-development',
    plans: [
      {
        name: 'Basic App',
        priceInr: 50000,
        timeline: '4–6 weeks',
        description: 'Simple mobile app for iOS & Android',
        features: [
          'Flutter cross-platform app',
          'Up to 8 screens',
          'Basic API integration',
          'Push notifications',
          'App Store submission',
          '1 month support',
        ],
        highlight: false,
      },
      {
        name: 'AI-Powered App',
        priceInr: 125000,
        timeline: '8–12 weeks',
        description: 'Feature-rich app with AI capabilities',
        features: [
          'Flutter or React Native',
          'AI recommendations engine',
          'User authentication',
          'Real-time features',
          'Custom backend API',
          'Analytics dashboard',
          '3 months support',
        ],
        highlight: true,
      },
      {
        name: 'Super App',
        priceInr: 300000,
        suffix: '+',
        timeline: '16–24 weeks',
        description: 'Multi-feature enterprise mobile platform',
        features: [
          'Custom native or cross-platform',
          'Multiple user roles',
          'AI/ML integration',
          'Payment processing',
          'Admin panel',
          'Scalable backend',
          '6 months support',
        ],
        highlight: false,
      },
    ],
  },
  {
    category: 'AI Agents & Automation',
    href: '/services/ai-agents',
    plans: [
      {
        name: 'Chatbot',
        priceInr: 25000,
        timeline: '1–2 weeks',
        description: 'Basic AI chatbot for your website or WhatsApp',
        features: [
          'FAQ-based AI chatbot',
          'WhatsApp or website integration',
          'Up to 50 intents',
          'Basic analytics',
          '1 month training & support',
        ],
        highlight: false,
      },
      {
        name: 'Smart Agent',
        priceInr: 75000,
        timeline: '3–5 weeks',
        description: 'Autonomous AI agent for business tasks',
        features: [
          'LLM-powered agent (GPT-4/Gemini)',
          'Custom business logic',
          'CRM integration',
          'Email & WhatsApp automation',
          'Lead qualification',
          'Monthly optimization',
        ],
        highlight: true,
      },
      {
        name: 'Full Automation',
        priceInr: 200000,
        suffix: '+',
        timeline: '8–12 weeks',
        description: 'Complete business process automation',
        features: [
          'Multi-agent orchestration',
          'Full workflow automation',
          'ERP/CRM integration',
          'Document processing (OCR)',
          'Custom AI model training',
          'Dedicated support',
        ],
        highlight: false,
      },
    ],
  },
  {
    category: 'Digital Marketing & SEO',
    href: '/services/digital-marketing',
    plans: [
      {
        name: 'Starter',
        priceInr: 12000,
        suffix: '/mo',
        timeline: 'Monthly',
        description: 'Essential digital marketing for small businesses',
        features: [
          'Basic SEO (10 keywords)',
          '8 social media posts/month',
          'Google Analytics reporting',
          'Monthly strategy call',
        ],
        highlight: false,
      },
      {
        name: 'Growth',
        priceInr: 30000,
        suffix: '/mo',
        timeline: 'Monthly',
        description: 'Full-service AI digital marketing',
        features: [
          'Advanced SEO (30+ keywords)',
          'Google Ads management',
          '20 social media posts/month',
          'Content marketing (2 blogs)',
          'Email marketing',
          'Weekly reports',
        ],
        highlight: true,
      },
      {
        name: 'Dominance',
        priceInr: 75000,
        suffix: '/mo',
        timeline: 'Monthly',
        description: 'Total digital dominance package',
        features: [
          'Full SEO + AEO strategy',
          'Google + Meta Ads',
          'Daily social media content',
          'Video marketing',
          '4 blog posts/month',
          'AI-powered analytics',
          'Dedicated account manager',
        ],
        highlight: false,
      },
    ],
  },
];

export type EstimatorServiceKey = 'website' | 'mobile' | 'agent' | 'marketing';

export const ESTIMATOR_SERVICES: Record<
  EstimatorServiceKey,
  {
    label: string;
    billing: 'one-time' | 'monthly';
    tiers: { id: string; label: string; desc: string; baseInr: number; timeline: string }[];
  }
> = {
  website: {
    label: 'AI Website',
    billing: 'one-time',
    tiers: [
      {
        id: 'starter',
        label: 'Starter (5–7 pages)',
        desc: 'Responsive Next.js site',
        baseInr: 15000,
        timeline: '1–2 weeks',
      },
      {
        id: 'business',
        label: 'Business (10–15 pages)',
        desc: 'AI features + CMS + SEO',
        baseInr: 45000,
        timeline: '3–4 weeks',
      },
      {
        id: 'enterprise',
        label: 'Enterprise Web App',
        desc: 'Auth, dashboards & custom AI',
        baseInr: 120000,
        timeline: '6–10 weeks',
      },
    ],
  },
  mobile: {
    label: 'Mobile App',
    billing: 'one-time',
    tiers: [
      {
        id: 'basic',
        label: 'Basic App (8 screens)',
        desc: 'Flutter iOS & Android',
        baseInr: 50000,
        timeline: '4–6 weeks',
      },
      {
        id: 'ai',
        label: 'AI-Powered App',
        desc: 'AI engine + custom backend',
        baseInr: 125000,
        timeline: '8–12 weeks',
      },
      {
        id: 'super',
        label: 'Super App Platform',
        desc: 'Multi-role enterprise build',
        baseInr: 300000,
        timeline: '16–24 weeks',
      },
    ],
  },
  agent: {
    label: 'AI Agents',
    billing: 'one-time',
    tiers: [
      {
        id: 'chatbot',
        label: 'FAQ AI Chatbot',
        desc: 'Web or WhatsApp bot',
        baseInr: 25000,
        timeline: '1–2 weeks',
      },
      {
        id: 'smart',
        label: 'Smart Business Agent',
        desc: 'LLM + CRM & lead routing',
        baseInr: 75000,
        timeline: '3–5 weeks',
      },
      {
        id: 'full',
        label: 'Full Automation Suite',
        desc: 'Multi-agent orchestration',
        baseInr: 200000,
        timeline: '8–12 weeks',
      },
    ],
  },
  marketing: {
    label: 'SEO & Marketing',
    billing: 'monthly',
    tiers: [
      {
        id: 'starter',
        label: 'Starter Retainer',
        desc: '10 keywords + 8 posts/mo',
        baseInr: 12000,
        timeline: 'Monthly',
      },
      {
        id: 'growth',
        label: 'Growth Retainer',
        desc: '30+ keywords + Ads + blogs',
        baseInr: 30000,
        timeline: 'Monthly',
      },
      {
        id: 'dominance',
        label: 'Dominance Retainer',
        desc: 'SEO + AEO + Meta/Google Ads',
        baseInr: 75000,
        timeline: 'Monthly',
      },
    ],
  },
};

export const ESTIMATOR_ADDONS = [
  { id: 'chatbot', label: 'Custom AI Chatbot', priceInr: 15000 },
  { id: 'seo', label: 'Technical SEO & Schema Setup', priceInr: 12000 },
  { id: 'payments', label: 'Payment Gateway (Razorpay / Stripe)', priceInr: 10000 },
  { id: 'whatsapp', label: 'WhatsApp Business Automation', priceInr: 15000 },
  { id: 'multilang', label: 'Multi-Language Support', priceInr: 12000 },
  { id: 'priority', label: 'Priority Sprint Delivery', priceInr: 20000 },
];

export const OFFER_CATALOG_ITEMS = [
  { name: 'Starter AI Website', priceInr: 15000 },
  { name: 'Business AI Website', priceInr: 45000 },
  { name: 'Enterprise Web Platform', priceInr: 120000 },
  { name: 'Basic Mobile App', priceInr: 50000 },
  { name: 'AI-Powered Mobile App', priceInr: 125000 },
  { name: 'AI Chatbot', priceInr: 25000 },
  { name: 'Smart AI Agent', priceInr: 75000 },
  { name: 'Digital Marketing Starter (Monthly)', priceInr: 12000 },
];
