export interface LiveProjectItem {
  name: string;
  url: string;
  displayUrl: string;
  location: string;
  sector: string;
  summary: string;
  highlights: string[];
  tags: string[];
}

export interface CaseStudyItem {
  client: string;
  industry: string;
  challenge: string;
  solution: string;
  results?: Array<{ metric: string; before: string; after: string; change: string }>;
  deliverables?: string[];
  liveUrl?: string;
  displayUrl?: string;
  tags: string[];
  timeline?: string;
}

export const liveProjects: LiveProjectItem[] = [
  {
    name: 'Curious Media',
    url: 'https://www.curiousmedia.in/en',
    displayUrl: 'curiousmedia.in/en',
    location: 'Noida HQ & Mumbai, India',
    sector: 'Creator Economy & Media',
    summary:
      'Digital presence for a creator monetization and influencer marketing agency spanning Curious Media, Curious Studios, Curious Music, and Curious Products (AI creative tools & automation).',
    highlights: [
      'Multi-division brand showcase',
      'Creator monetization & studio ecosystem',
      'AI creative tools & automation positioning',
      'Responsive modern web experience',
    ],
    tags: ['Live Client', 'Creator Agency', 'Multi-Division'],
  },
  {
    name: 'RC Video Vision',
    url: 'https://www.rcvideovision.in/',
    displayUrl: 'rcvideovision.in',
    location: 'Bengaluru, India',
    sector: 'Corporate Events & AV Production',
    summary:
      'Production-focused web platform for a Bengaluru corporate event production and audiovisual company covering convocations, global summits, product launches, LED stages, live streaming, lighting, and audio.',
    highlights: [
      'Full AV & stage production catalog',
      'Global summits, launches & convocations',
      'LED walls, live streaming, lighting & audio',
      'Fast, inquiry-ready mobile experience',
    ],
    tags: ['Live Client', 'Event Production', 'Bengaluru'],
  },
];

export const caseStudies: CaseStudyItem[] = [
  {
    client: 'Curious Media — Creator Economy & Agency Platform',
    industry: 'Creator Economy & Media · Noida & Mumbai',
    challenge:
      'Curious Media operates across multiple connected divisions — Curious Media, Curious Studios, Curious Music, and Curious Products (AI creative tools & automation) — and needed a unified digital presence to present its creator monetization and influencer marketing ecosystem clearly.',
    solution:
      'Astras AI delivered a responsive, modern multi-division web platform positioning each business vertical under one cohesive brand experience at curiousmedia.in/en.',
    deliverables: [
      'Multi-division brand showcase',
      'Creator monetization & studio ecosystem',
      'AI creative tools & automation positioning',
      'Responsive modern web experience',
    ],
    liveUrl: 'https://www.curiousmedia.in/en',
    displayUrl: 'curiousmedia.in/en',
    tags: ['Live Client', 'Creator Agency', 'Multi-Division'],
  },
  {
    client: 'RC Video Vision — Corporate Events & AV Production',
    industry: 'Corporate Events & AV Production · Bengaluru',
    challenge:
      'A Bengaluru corporate event production and audiovisual company covering convocations, global summits, product launches, LED stages, live streaming, lighting, and audio needed a fast, production-focused web presence built for inquiries.',
    solution:
      'Astras AI built an inquiry-ready, mobile-responsive web platform showcasing RC Video Vision’s full audiovisual, LED wall, stage production, lighting, audio, and live streaming catalog at rcvideovision.in.',
    deliverables: [
      'Full AV & stage production catalog',
      'Global summits, launches & convocations',
      'LED walls, live streaming, lighting & audio',
      'Fast, inquiry-ready mobile experience',
    ],
    liveUrl: 'https://www.rcvideovision.in/',
    displayUrl: 'rcvideovision.in',
    tags: ['Live Client', 'Event Production', 'Bengaluru'],
  },
];
