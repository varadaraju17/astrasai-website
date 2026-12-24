import { BRAND, SOCIAL_LINKS } from '@/data/siteData';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';

const domain = 'https://astrasai.in';
const companyName = 'Astras AI';
const description =
  "Astras AI is Bangalore's leading AI agency specializing in AI-powered website development, mobile app development, custom AI agents, and data-driven digital marketing for startups and enterprises.";
const contact = '+91 8197489255';
const email = BRAND.email;

const sameAsProfiles = [
  SOCIAL_LINKS.instagram,
  SOCIAL_LINKS.linkedin,
  SOCIAL_LINKS.twitter,
  SOCIAL_LINKS.youtube,
  SOCIAL_LINKS.facebook,
  SOCIAL_LINKS.googleBusinessProfile,
];

export function BreadcrumbJsonLd({
  items,
}: {
  items: { name: string; href?: string }[];
}) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      ...(item.href ? { item: item.href.startsWith('http') ? item.href : `${domain}${item.href}` } : {}),
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

export function GlobalJsonLd() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${domain}/#organization`,
        name: companyName,
        alternateName: ['Astras AI Tech', 'Astras AI Bangalore', 'AstrasAI'],
        url: domain,
        logo: {
          '@type': 'ImageObject',
          url: `${domain}/logo.webp`,
          width: 512,
          height: 512,
        },
        founder: {
          '@type': 'Person',
          name: BRAND.founderName,
          jobTitle: 'Founder',
          url: BRAND.founderLinkedIn,
          sameAs: [BRAND.founderLinkedIn],
        },
        description,
        foundingDate: '2024',
        areaServed: [
          { '@type': 'Country', name: 'India' },
          { '@type': 'Country', name: 'United States' },
          { '@type': 'Country', name: 'United Kingdom' },
          { '@type': 'Country', name: 'United Arab Emirates' },
          { '@type': 'Country', name: 'Singapore' },
          { '@type': 'AdministrativeArea', name: 'Bangalore, Karnataka' },
        ],
        knowsAbout: [
          'Artificial Intelligence',
          'Machine Learning',
          'Website Development',
          'Next.js',
          'Mobile App Development',
          'AI Agents',
          'Digital Marketing',
          'Technical SEO',
          'Workflow Automation',
          'Startup MVP Development',
        ],
        sameAs: sameAsProfiles,
        contactPoint: [
          {
            '@type': 'ContactPoint',
            telephone: contact,
            contactType: 'customer service',
            email,
            availableLanguage: ['English', 'Hindi', 'Kannada'],
          },
          {
            '@type': 'ContactPoint',
            telephone: contact,
            contactType: 'sales',
            email,
          },
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${domain}/#website`,
        url: domain,
        name: `${companyName} — AI Agency Bangalore`,
        description,
        publisher: { '@id': `${domain}/#organization` },
        inLanguage: 'en-IN',
        copyrightYear: 2026,
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

export default function HomeJsonLd() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['LocalBusiness', 'ProfessionalService'],
        '@id': `${domain}/#localbusiness`,
        name: companyName,
        image: [`${domain}/opengraph-image`, `${domain}/logo.webp`],
        url: domain,
        telephone: contact,
        email,
        priceRange: '₹₹–₹₹₹',
        description,
        currenciesAccepted: 'INR, USD',
        paymentAccepted: 'UPI, Bank Transfer, Credit Card, Debit Card, International Wire',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Bangalore',
          addressRegion: 'Karnataka',
          addressCountry: 'IN',
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: 12.9716,
          longitude: 77.5946,
        },
        hasMap: SOCIAL_LINKS.googleBusinessProfile,
        sameAs: [...sameAsProfiles, SOCIAL_LINKS.whatsapp],
      },
      {
        '@type': 'WebPage',
        '@id': `${domain}/#webpage`,
        url: domain,
        name: 'Astras AI | #1 AI Agency — Websites, Apps & AI Agents in Bangalore',
        isPartOf: { '@id': `${domain}/#website` },
        about: { '@id': `${domain}/#organization` },
        description,
        inLanguage: 'en-IN',
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['h1', 'h2'],
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${domain}/#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: domain },
        ],
      },
      {
        '@type': 'Service',
        name: 'AI-Powered Website Development',
        description:
          'Intelligent, high-performance Next.js 14 websites with AI chatbots, lead capture, and technical SEO automation.',
        provider: { '@id': `${domain}/#organization` },
        serviceType: 'Web Development',
        areaServed: { '@type': 'Country', name: 'India' },
        url: `${domain}/services/ai-website-development`,
        offers: {
          '@type': 'Offer',
          availability: 'https://schema.org/InStock',
          priceCurrency: 'INR',
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: 15000,
            priceCurrency: 'INR',
          },
        },
      },
      {
        '@type': 'Service',
        name: 'Custom AI Agent Development',
        description:
          'Autonomous AI agents for customer support, lead qualification, and 24/7 workflow automation.',
        provider: { '@id': `${domain}/#organization` },
        serviceType: 'AI Development',
        areaServed: { '@type': 'Country', name: 'India' },
        url: `${domain}/services/ai-agents`,
        offers: {
          '@type': 'Offer',
          availability: 'https://schema.org/InStock',
          priceCurrency: 'INR',
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: 25000,
            priceCurrency: 'INR',
          },
        },
      },
      {
        '@type': 'Service',
        name: 'Mobile App Development Bangalore',
        description:
          'Cross-platform iOS and Android apps built with Flutter and React Native, starting from ₹50,000.',
        provider: { '@id': `${domain}/#organization` },
        serviceType: 'Mobile App Development',
        areaServed: { '@type': 'Country', name: 'India' },
        url: `${domain}/services/mobile-app-development`,
        offers: {
          '@type': 'Offer',
          availability: 'https://schema.org/InStock',
          priceCurrency: 'INR',
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: 50000,
            priceCurrency: 'INR',
          },
        },
      },
      {
        '@type': 'Service',
        name: 'AI-Enhanced Digital Marketing',
        description:
          'Technical SEO, Google Ads, social media marketing, and content strategy starting from ₹12,000/month.',
        provider: { '@id': `${domain}/#organization` },
        serviceType: 'Digital Marketing',
        areaServed: { '@type': 'Country', name: 'India' },
        url: `${domain}/services/digital-marketing`,
        offers: {
          '@type': 'Offer',
          availability: 'https://schema.org/InStock',
          priceCurrency: 'INR',
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: 12000,
            priceCurrency: 'INR',
          },
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'What are Astras AI payment terms?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Standard terms are 50% advance to kick off and 50% upon final delivery, with EMI options available for larger custom builds.',
            },
          },
          {
            '@type': 'Question',
            name: 'How much does an AI website cost at Astras AI?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Starter AI websites start at ₹15,000 (1–2 weeks), Business AI websites are ₹45,000 (3–4 weeks), and Enterprise web platforms start at ₹1,20,000+ (6–10 weeks).',
            },
          },
          {
            '@type': 'Question',
            name: 'What is the difference between Brahmastra AI and Sudarshana Chakra?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Brahmastra AI is our business-grade suite (AI websites, mobile apps, AI agents, automation, marketing, SEO). Sudarshana Chakra is our individual suite (academic project mentorship, ATS profile makeover, and career mentorship).',
            },
          },
        ],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}
