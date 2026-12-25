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
  results: Array<{ metric: string; before: string; after: string; change: string }>;
  tags: string[];
  timeline: string;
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
    client: 'E-Commerce Startup, Bangalore',
    industry: 'Retail & E-Commerce',
    challenge:
      'A Bangalore-based fashion e-commerce startup was struggling with low website conversion rates (0.8%) and high cart abandonment (78%). Their existing website was slow, unresponsive on mobile, and had no personalization.',
    solution:
      'Astras AI rebuilt their website on Next.js 14 with AI-powered product recommendations, a smart AI chatbot for customer support, and automated abandoned cart recovery emails. We also implemented AI-driven SEO to improve organic visibility.',
    results: [
      { metric: 'Conversion Rate', before: '0.8%', after: '3.2%', change: '+300%' },
      { metric: 'Cart Recovery', before: '22%', after: '58%', change: '+164%' },
      { metric: 'Page Load Speed', before: '6.2s', after: '0.9s', change: '-85%' },
      { metric: 'Organic Traffic', before: '1,200/mo', after: '4,800/mo', change: '+300%' },
    ],
    tags: ['AI Website', 'AI Chatbot', 'SEO', 'E-Commerce'],
    timeline: '6 weeks',
  },
  {
    client: 'Legal Services Firm, Mumbai',
    industry: 'Legal & Professional Services',
    challenge:
      'A Mumbai-based law firm was spending 4 hours daily answering repetitive client inquiries via WhatsApp and email. Their team was overwhelmed with queries about fees, case timelines, and document requirements — leaving little time for actual legal work.',
    solution:
      'Astras AI deployed a custom AI agent integrated with WhatsApp Business API. The agent handles client intake, answers FAQs, collects case documents, and schedules consultations — all automatically, 24/7. It escalates complex queries to the legal team.',
    results: [
      { metric: 'Response Time', before: '4–6 hours', after: 'Instant', change: '-99%' },
      { metric: 'Team Hours Saved', before: '0 hours', after: '4 hours/day', change: '+28hrs/wk' },
      { metric: 'Client Satisfaction', before: '3.2/5', after: '4.8/5', change: '+50%' },
      { metric: 'Leads Converted', before: '18%', after: '42%', change: '+133%' },
    ],
    tags: ['AI Agent', 'WhatsApp Automation', 'Lead Qualification'],
    timeline: '3 weeks',
  },
  {
    client: 'EdTech Startup, Hyderabad',
    industry: 'Education Technology',
    challenge:
      'A Hyderabad EdTech startup had a great product but zero online presence. They needed a full digital marketing strategy to attract students and compete with established players. Their initial CAC (customer acquisition cost) was ₹2,800.',
    solution:
      'Astras AI implemented a complete AI-driven digital marketing strategy: technical SEO with 45+ targeted keywords, Google Ads with AI bid optimization, Instagram and LinkedIn content marketing, and a blog strategy targeting student search queries.',
    results: [
      { metric: 'CAC Reduction', before: '₹2,800', after: '₹680', change: '-75%' },
      { metric: 'Monthly Enrollments', before: '45', after: '210', change: '+367%' },
      { metric: 'Google Ranking', before: 'Page 8+', after: 'Page 1 (Top 3)', change: 'Top 3' },
      { metric: 'Social Followers', before: '1,200', after: '18,500', change: '+1,442%' },
    ],
    tags: ['SEO', 'Google Ads', 'Social Media', 'Content Marketing'],
    timeline: '4 months',
  },
  {
    client: 'Real Estate Agency, Bengaluru',
    industry: 'Real Estate',
    challenge:
      'A Bengaluru real estate agency was manually tracking 300+ property inquiries per week across phone, email, and WhatsApp. Leads were falling through the cracks, follow-ups were inconsistent, and 65% of leads went cold before getting a proper response.',
    solution:
      'Astras AI built a custom CRM with an integrated AI sales agent that automatically qualifies leads, sends personalized property recommendations, schedules site visits, and sends follow-up sequences based on user interest signals.',
    results: [
      { metric: 'Lead Follow-up Rate', before: '35%', after: '100%', change: '+186%' },
      { metric: 'Site Visits Booked', before: '28/week', after: '87/week', change: '+211%' },
      { metric: 'Sales Conversion', before: '4.2%', after: '11.8%', change: '+181%' },
      { metric: 'Revenue Growth', before: 'Baseline', after: '+₹18L/month', change: 'Additional' },
    ],
    tags: ['AI CRM', 'Business Automation', 'AI Agents', 'Lead Management'],
    timeline: '8 weeks',
  },
  {
    client: 'Healthcare SaaS Startup, Pune',
    industry: 'Healthcare Technology',
    challenge:
      'A Pune-based healthcare startup had developed an AI-powered patient monitoring app but needed to launch an MVP quickly before their competitor beat them to market. They had 12 weeks and a tight budget.',
    solution:
      'Astras AI built a cross-platform Flutter app with real-time patient vitals monitoring, AI-powered anomaly detection alerts, doctor dashboard, and secure patient data storage compliant with healthcare standards — all in 10 weeks.',
    results: [
      {
        metric: 'Launch Timeline',
        before: 'Estimated 6 months',
        after: '10 weeks',
        change: '-60%',
      },
      {
        metric: 'Development Cost',
        before: '₹8,00,000 estimate',
        after: '₹2,80,000',
        change: '-65%',
      },
      { metric: 'Beta Users Onboarded', before: '0', after: '150 hospitals', change: '+150' },
      { metric: 'Seed Round', before: 'Pre-funding', after: '₹1.2Cr raised', change: 'Funded' },
    ],
    tags: ['Startup MVP', 'Flutter App', 'AI Integration', 'Healthcare'],
    timeline: '10 weeks',
  },
];
