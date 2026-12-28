export const BRAND = {
  name: 'ASTRAS',
  suffix: 'AI',
  badge: 'AI Engineering Studio · Bangalore',
  email: 'services@astrasai.in',
  phone: '+91 81974 89255',
  whatsapp: 'https://wa.me/918197489255',
  location: 'Bangalore, India',
  logo: '/logo.webp',
  heroImage: '/holographic_neural_hub.webp',
  founderName: 'Varadaraju',
  founderLinkedIn: 'https://www.linkedin.com/in/varadarajuny',
  googleBusinessProfile: 'https://share.google/xgJVew2nPfiOp9K49',
};

export const SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/astras_ai/',
  linkedin: 'https://www.linkedin.com/company/astras-ai-tech/',
  twitter: 'https://x.com/astras_ai',
  youtube: 'https://www.youtube.com/@astrasai',
  facebook: 'https://www.facebook.com/astras.ai17',
  whatsapp: 'https://wa.me/918197489255',
  googleBusinessProfile: 'https://share.google/xgJVew2nPfiOp9K49',
};

export const HERO_TAGS = [
  'AI Websites',
  'Mobile Apps',
  'AI Agents',
  'Workflow Automation',
  'Digital Marketing',
  'SEO Optimization',
  'Startup MVPs',
  'Business Systems',
];

export const PILLARS = [
  {
    id: 'code',
    index: '01',
    benefit: 'Human-Centric AI',
    title: 'More Than Just Code',
    description:
      'We believe true intelligence comes from understanding your business, not just writing algorithms. Our AI systems think like a partner, adapting to your specific needs and goals.',
    image: '/assets/3d/intelligent_systems_porcelain_v2.webp',
    statPrimary: { value: '11', label: 'Live AI Studios' },
    statSecondary: { value: '30 Days', label: 'Free Support' },
  },
  {
    id: 'security',
    index: '02',
    benefit: 'Uncompromised Security',
    title: 'Your Data, Your Rules',
    description:
      'We prioritize your privacy and security with TLS transport, Firestore Security Rules, Zod input validation, and SSRF guards so your operational data stays under your control.',
    image: '/assets/3d/bank_grade_security_porcelain_v2.webp',
    statPrimary: { value: 'TLS + RBAC', label: 'Firestore Rules' },
    statSecondary: { value: 'SSRF + Zod', label: 'Input Guards' },
  },
  {
    id: 'growth',
    index: '03',
    benefit: 'Infinite Scalability',
    title: 'Built for Growth',
    description:
      'We build for where you want to be tomorrow. Our cloud-native systems grow seamlessly with your ambition from your first user to enterprise scale.',
    image: '/assets/3d/global_scale_porcelain_v2.webp',
    statPrimary: { value: 'Next.js 16', label: 'Edge & Cloud Run' },
    statSecondary: { value: '1–4 wks', label: 'Web Launches' },
  },
  {
    id: 'global',
    index: '04',
    benefit: 'Borderless Impact',
    title: 'Global Innovation',
    description:
      'Boundaries do not exist in the digital realm. We scout the globe for breakthroughs in AI so you always operate with modern, verifiable tooling.',
    image: '/assets/3d/global_innovation.webp',
    statPrimary: { value: 'Global', label: 'Remote Delivery' },
    statSecondary: { value: '5', label: 'Global Markets' },
  },
];

export interface ServiceItem {
  id: string;
  num: string;
  title: string;
  benefit: string;
  desc: string;
  meta: string;
  image: string;
  href: string;
}

export const BUSINESS_SERVICES: ServiceItem[] = [
  {
    id: 'web-dev',
    num: '01',
    title: 'AI-Powered Websites',
    benefit: 'Conversion-Driven & Speed-Optimized',
    desc: 'We engineer ultra-fast Next.js platforms optimized with integrated cognitive bots, automated lead scoring, and absolute search engine dominance.',
    meta: 'From ₹15,000 · 1–4 wks',
    image: '/services/web_dev_porcelain_v2.webp',
    href: '/services/ai-website-development',
  },
  {
    id: 'app-dev',
    num: '02',
    title: 'AI-Driven Mobile App Development',
    benefit: 'Native Speed & Smart Personalization',
    desc: 'High-performance iOS & Android applications engineered on Flutter and React Native, packed with predictive behavior analysis and cognitive voice models.',
    meta: 'From ₹50,000 · 4–12 wks',
    image: '/services/app_dev_porcelain_v2.webp',
    href: '/services/mobile-app-development',
  },
  {
    id: 'software-dev',
    num: '03',
    title: 'Enterprise AI Software',
    benefit: 'Automated Systems & Predictive Analytics',
    desc: 'Bespoke scalable platforms and unified dashboards engineered to automate complex data processing and support operational decision-making.',
    meta: 'From ₹1,00,000',
    image: '/services/software_dev_porcelain_v2.webp',
    href: '/services/custom-software',
  },
  {
    id: 'ai-ads',
    num: '04',
    title: 'AI-Enhanced Digital Marketing',
    benefit: 'Maximum Ad Efficiency & High Traffic',
    desc: 'Dominate the market with data-driven social, email, and organic campaigns optimized using real-time machine learning bidding algorithms for maximum ROI.',
    meta: 'From ₹12,000/mo',
    image: '/services/ai_ads_porcelain_v2.webp',
    href: '/services/digital-marketing',
  },
  {
    id: 'ai-agents',
    num: '05',
    title: 'Autonomous AI Agents',
    benefit: '24/7 Autopilot Operations',
    desc: 'Deploy intelligent round-the-clock digital workforces trained on your unique knowledge bases to handle support, qualify leads, and close deals automatically.',
    meta: 'From ₹25,000 · 1–5 wks',
    image: '/services/ai_agents_porcelain_v2.webp',
    href: '/services/ai-agents',
  },
  {
    id: 'ai-mvp',
    num: '06',
    title: 'AI-Accelerated Startup MVPs',
    benefit: 'Rapid Launch & Investor Ready',
    desc: 'Accelerate your route to market. We build investor-ready, high-fidelity prototypes and MVP platforms integrated with core AI models in 3–6 weeks.',
    meta: 'From ₹50,000 · 3–6 wks',
    image: '/services/ai_mvp_porcelain_v2.webp',
    href: '/services/startup-mvp',
  },
  {
    id: 'ai-social',
    num: '07',
    title: 'AI-Driven Social Management',
    benefit: 'Organic Authority & Viral Growth',
    desc: 'Generate viral on-brand content, automate strategic schedule placements, and track competitor engagement trends to amplify brand visibility at scale.',
    meta: 'From ₹15,000/mo',
    image: '/services/ai_social_porcelain_v2.webp',
    href: '/services/social-media',
  },
  {
    id: 'ai-strategy',
    num: '08',
    title: 'Workflow & CRM Automation',
    benefit: 'Zero-Delay Syncs & Overhead Reductions',
    desc: 'Eliminate manual overhead entirely. We audit operations and build custom AI middleware to sync databases and run daily operations on absolute autopilot.',
    meta: 'From ₹40,000',
    image: '/services/ai_automation_porcelain_v2.webp',
    href: '/services/business-automation',
  },
  {
    id: 'ai-seo',
    num: '09',
    title: 'Advanced AI-Driven SEO',
    benefit: 'Sustainable Page 1 Rankings',
    desc: 'Command high-intent Google searches. Our AI engines continually audit page crawlability, target keyword patterns, and build authoritative organic authority.',
    meta: 'From ₹12,000/mo',
    image: '/services/ai_seo_porcelain_v2.webp',
    href: '/services/seo-optimization',
  },
];

export const INDIVIDUAL_SERVICES: ServiceItem[] = [
  {
    id: 'academic',
    num: '01',
    title: 'Advanced Academic Project Mentorship',
    benefit: 'Distinction Grade Results',
    desc: 'Build state-of-the-art final year projects. Complete guidance from deep learning models to IEEE/Springer reports and confident viva defenses.',
    meta: 'From ₹3,000',
    image: '/services/ai_academic_porcelain_v2.webp',
    href: '/services/academic-projects',
  },
  {
    id: 'profile',
    num: '02',
    title: 'ATS-Optimized Profile Makeover',
    benefit: 'Recruiter Visibility Multiplier',
    desc: 'Bypass screening algorithms with advanced AI-optimized resumes and high-visibility LinkedIn profiles designed to attract elite corporate recruiters.',
    meta: 'From ₹3,000',
    image: '/services/ai_profile_porcelain_v2.webp',
    href: '/services/profile-building',
  },
  {
    id: 'career',
    num: '03',
    title: 'Direct Tech Career Mentorship',
    benefit: 'Elite Placement Pathways',
    desc: 'Accelerate your transition into tech with dynamic mock interview practices, personalized skill-gap roadmaps, and warm recruiter network connections.',
    meta: 'From ₹2,500',
    image: '/services/ai_career_porcelain_v2.webp',
    href: '/services/career-mentorship',
  },
];

export const FEATURES = [
  {
    id: 'intelligent-systems',
    num: '01',
    title: 'Intelligent Systems',
    benefit: 'Smarter Decisions',
    desc: "Systems that don't just follow rules—they learn, adapt, and help you make sharper business decisions.",
    metaphor: 'A digital brain connecting ideas like a constellation of stars.',
    image: '/assets/3d/intelligent_systems_porcelain_v2.webp',
    points: [
      'Natural Language Understanding',
      'Pattern Recognition',
      'Continuous Learning',
      'Adaptive Workflows',
    ],
  },
  {
    id: 'bank-grade-security',
    num: '02',
    title: 'Layered App Security',
    benefit: 'Data Protection',
    desc: 'TLS transport, Firestore Security Rules, Zod schema validation, and SSRF guards protecting your application data.',
    metaphor: 'A diamond shield deflecting all incoming threats.',
    image: '/assets/3d/bank_grade_security_porcelain_v2.webp',
    points: [
      'TLS Transport Security',
      'Firestore Security Rules',
      'Zod Input Validation',
      'SSRF & Origin Guards',
    ],
  },
  {
    id: 'instant-speed',
    num: '03',
    title: 'Instant Speed',
    benefit: 'Real-Time Action',
    desc: 'Process data in microseconds and turn customer clicks or market shifts into immediate action.',
    metaphor: 'A lightning bolt striking a microchip, instantly powering a city.',
    image: '/assets/3d/instant_speed_porcelain_v2.webp',
    points: [
      'Ultra-Low Latency',
      'Instant Analytics',
      'Real-Time Updates',
      'High-Performance Core',
    ],
  },
  {
    id: 'global-scale',
    num: '04',
    title: 'Global Scale',
    benefit: 'Grow Without Limits',
    desc: 'Start small, grow massive. Cloud-native infrastructure scales effortlessly from 100 to 100M users.',
    metaphor: 'A tree whose branches reach endlessly into the sky.',
    image: '/assets/3d/global_scale_porcelain_v2.webp',
    points: [
      'Auto-Scaling Servers',
      'Worldwide Delivery',
      'Traffic Resilience',
      'Edge & Cloud Run Ready',
    ],
  },
  {
    id: 'seamless-integration',
    num: '05',
    title: 'Seamless Integration',
    benefit: 'Works with Everything',
    desc: 'Plug directly into your existing apps, CRMs, and daily workflows with zero operational disruption.',
    metaphor: 'Two complex gears meshing perfectly in silent unison.',
    image: '/assets/3d/seamless_integration_porcelain_v2.webp',
    points: ['Connects to Your Apps', 'Fast Onboarding', 'Custom Middleware', 'Zero Disruption'],
  },
  {
    id: 'future-ready',
    num: '06',
    title: 'Future-Ready Tech',
    benefit: 'Built to Last',
    desc: 'Modular architectures ready to adopt new AI breakthroughs cleanly as they emerge.',
    metaphor: 'A bridge extending confidently into a bright horizon.',
    image: '/assets/3d/future_ready_tech_porcelain_v2.webp',
    points: ['Modern Next.js Stack', 'Modular Upgrades', 'Adaptable Design', 'Long-Term ROI'],
  },
];

export const CONTACT_SERVICES = [
  'AI Powered Website Development',
  'AI Powered App Development',
  'AI Integrated Custom Software',
  'AI Powered Ads & Marketing',
  'AI Agents & Automation',
  'AI Powered Startup MVP',
  'AI Social Media Management',
  'AI Business Automation',
  'AI Driven SEO',
  'Academic Projects',
  'Profile Makeover',
  'Career Mentorship',
];

export const TECH_ECOSYSTEM = [
  'Next.js 16',
  'React 19',
  'Flutter',
  'React Native',
  'FastAPI',
  'Autonomous Agents',
  'Technical SEO',
  'Cloud Auto-Scale',
];

export const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Discovery & Architecture',
    duration: 'Week 1',
    desc: 'We align on business goals, user flows, technical scope, and deliver a transparent milestone roadmap with fixed pricing.',
  },
  {
    step: '02',
    title: 'Design & AI Engineering',
    duration: 'Weeks 2–4',
    desc: 'High-fidelity interfaces paired with Next.js 16, Flutter, and custom Python AI agent pipelines engineered for speed.',
  },
  {
    step: '03',
    title: 'QA, Security & SEO Launch',
    duration: 'Launch Week',
    desc: 'End-to-end performance tuning, TLS and Firestore Security Rules verification, technical SEO setup, and seamless production deployment.',
  },
  {
    step: '04',
    title: 'Scale & Dedicated Support',
    duration: '30 Days Free',
    desc: 'Every build includes 30 days of free post-launch support. Optional ongoing maintenance starts at ₹5,000/month.',
  },
];

// Single source of truth for homepage & pricing highlights
export const PRICING_TIERS = [
  {
    name: 'Starter AI Website',
    price: '₹15,000',
    timeline: '1–2 weeks',
    desc: 'Clean, fast, mobile-responsive Next.js site to establish authority and capture leads.',
    highlights: [
      '5–7 page responsive build',
      'Technical SEO foundation',
      'Contact & lead capture',
      '30 days free support',
    ],
    featured: false,
  },
  {
    name: 'Business AI Website',
    price: '₹45,000',
    timeline: '3–4 weeks',
    desc: 'Our most requested build with custom design, integrated AI chatbot, and advanced SEO.',
    highlights: [
      '10–15 page Next.js site',
      'Integrated AI chatbot',
      'Blog / CMS + WhatsApp',
      '3 months free support',
    ],
    featured: true,
  },
  {
    name: 'Startup MVP',
    price: '₹50,000+',
    timeline: '3–6 weeks',
    desc: 'From idea to investor-ready prototype integrated with core AI workflows and scalable backend.',
    highlights: [
      'Full-stack architecture',
      'Core AI model integration',
      'Investor-demo polished',
      'EMI options available',
    ],
    featured: false,
  },
  {
    name: 'Enterprise Platform',
    price: '₹1,20,000+',
    timeline: '6–10 weeks',
    desc: 'Bespoke portals, autonomous agent ecosystems, and high-availability cloud infrastructure.',
    highlights: [
      'Custom AI agents & auth',
      'Payment & CRM integration',
      'RBAC & Firestore Security Rules',
      '6 months free support',
    ],
    featured: false,
  },
];

export const FAQS = [
  {
    q: 'What are your payment terms and do you offer EMI?',
    a: 'Our standard policy is 50% advance to kick off and 50% upon final delivery. EMI arrangements are available for larger custom builds.',
  },
  {
    q: 'How long does it take to launch an AI website or mobile app?',
    a: 'Starter websites launch in 1–2 weeks, Business AI websites in 3–4 weeks, Enterprise web platforms in 6–10 weeks, Startup MVPs in 3–6 weeks, and cross-platform mobile apps in 6–12 weeks.',
  },
  {
    q: 'Do you provide post-launch support and maintenance?',
    a: 'Yes. Every delivery includes 30 days of free post-launch support (and up to 6 months on larger plans). Ongoing maintenance starts at ₹5,000/month.',
  },
  {
    q: 'Do you work with clients outside Bangalore?',
    a: 'Absolutely. While headquartered in Bangalore, India, we partner closely with startups and enterprises across the US, UK, UAE, and Singapore.',
  },
  {
    q: 'How do Autonomous AI Agents reduce operational costs?',
    a: 'Our 24/7 AI agents handle customer support, lead qualification, and sales pipeline routing around the clock so your team spends less time on repetitive triage.',
  },
];
