export type ServicePageConfig = {
  slug: string;
  title: string;
  pageTitle: string;
  description: string;
  keywords: string[];
  color: 'cyan' | 'purple' | 'green' | 'pink' | 'yellow';
  emoji: string;
  tagline: string;
  startingPrice: string;
  timeline: string;
  what: { title: string; desc: string; price: string }[];
  stats: { value: string; label: string }[];
};

export const serviceConfigs: ServicePageConfig[] = [
  {
    slug: 'mobile-app-development',
    pageTitle: 'AI Mobile App Development Bangalore',
    title: 'AI Mobile App Development Bangalore',
    description:
      'Astras AI builds AI-powered mobile apps in Bangalore for iOS and Android. Flutter and React Native cross-platform apps with AI features. Starting from ₹50,000. Delivered in 4–12 weeks.',
    keywords: [
      'mobile app development Bangalore',
      'Flutter app development India',
      'React Native company Bangalore',
      'AI mobile app development',
      'cross-platform app development India',
      'iOS Android app Bangalore',
    ],
    color: 'cyan',
    emoji: '📱',
    tagline: 'Flutter & React Native',
    startingPrice: '₹50,000',
    timeline: '4–12 weeks',
    what: [
      {
        title: 'Flutter Cross-Platform App',
        desc: 'One codebase for both iOS and Android. Native performance with beautiful UI. Most cost-effective for startups.',
        price: 'From ₹50,000',
      },
      {
        title: 'React Native App',
        desc: "Facebook's proven framework for cross-platform apps. Large ecosystem and excellent performance for complex apps.",
        price: 'From ₹60,000',
      },
      {
        title: 'AI-Powered Mobile App',
        desc: 'Apps with AI recommendation engines, voice recognition, image processing, and predictive analytics built in.',
        price: 'From ₹1,25,000',
      },
      {
        title: 'E-Commerce App',
        desc: 'Full shopping app with cart, payments (Razorpay/Stripe), order tracking, and AI product recommendations.',
        price: 'From ₹90,000',
      },
      {
        title: 'On-Demand App',
        desc: 'Uber/Swiggy-style apps with real-time GPS tracking, driver/customer interfaces, and payment integration.',
        price: 'From ₹2,00,000',
      },
      {
        title: 'SaaS Mobile App',
        desc: 'Subscription-based mobile applications with user management, in-app purchases, and analytics dashboards.',
        price: 'From ₹1,50,000',
      },
    ],
    stats: [
      { value: '₹50,000', label: 'Starting investment' },
      { value: '4–12 wks', label: 'Delivery timeline' },
      { value: 'iOS + Android', label: 'Flutter & React Native' },
      { value: '30 days', label: 'Free post-launch support' },
    ],
  },
  {
    slug: 'digital-marketing',
    pageTitle: 'AI Digital Marketing Agency Bangalore',
    title: 'AI Digital Marketing Bangalore',
    description:
      'Astras AI provides AI-enhanced digital marketing in Bangalore. SEO, Google Ads, social media marketing, content strategy, and email marketing. Data-driven results starting from ₹12,000/month.',
    keywords: [
      'digital marketing agency Bangalore',
      'AI digital marketing India',
      'SEO services Bangalore',
      'Google Ads agency India',
      'social media marketing Bangalore',
      'content marketing India',
    ],
    color: 'green',
    emoji: '📈',
    tagline: 'SEO · Ads · Social · Content',
    startingPrice: '₹12,000/mo',
    timeline: 'Monthly retainer',
    what: [
      {
        title: 'AI SEO Optimization',
        desc: 'Technical SEO, keyword research, on-page optimization, schema markup, and backlink building to dominate Google search.',
        price: 'From ₹12,000/mo',
      },
      {
        title: 'Google Ads (SEM)',
        desc: 'AI-optimized Google Ads campaigns with smart bidding, A/B testing, and continuous optimization for maximum ROI.',
        price: 'From ₹15,000/mo',
      },
      {
        title: 'Social Media Marketing',
        desc: 'AI-generated content, smart scheduling, community management, and paid social ads on Instagram, LinkedIn, and Facebook.',
        price: 'From ₹15,000/mo',
      },
      {
        title: 'Content Marketing',
        desc: 'SEO-optimized blog posts, landing pages, and long-form content that rank on Google and establish your brand authority.',
        price: 'From ₹20,000/mo',
      },
      {
        title: 'Email Marketing',
        desc: 'Personalized email sequences, newsletter campaigns, and automated drip campaigns that convert leads into customers.',
        price: 'From ₹8,000/mo',
      },
      {
        title: 'Full Marketing Suite',
        desc: 'Complete digital marketing management across all channels with dedicated account manager and weekly reporting.',
        price: 'From ₹50,000/mo',
      },
    ],
    stats: [
      { value: '₹12,000/mo', label: 'Starting retainer' },
      { value: '10–30+', label: 'Tracked target keywords' },
      { value: 'Weekly', label: 'Campaign & SEO reporting' },
      { value: 'Full-Funnel', label: 'SEO · Google & Meta Ads' },
    ],
  },
  {
    slug: 'startup-mvp',
    pageTitle: 'AI Startup MVP Development India',
    title: 'AI Startup MVP Development India',
    description:
      'Astras AI builds investor-ready startup MVPs in 3–6 weeks. AI-integrated web and mobile apps, startup consulting, and scalable architecture. Starting from ₹50,000.',
    keywords: [
      'startup MVP development India',
      'AI startup Bangalore',
      'rapid MVP development company',
      'startup tech partner India',
      'MVP app development Bangalore',
      'SaaS MVP development India',
    ],
    color: 'yellow',
    emoji: '🚀',
    tagline: 'From Idea to Launch',
    startingPrice: '₹50,000',
    timeline: '3–6 weeks',
    what: [
      {
        title: 'Prototype & Wireframes',
        desc: 'High-fidelity interactive mockups so you can validate your idea and get investor feedback before writing code.',
        price: 'From ₹15,000',
      },
      {
        title: 'Web MVP',
        desc: 'Functional web application with core features, user authentication, and basic analytics. Built to attract first users.',
        price: 'From ₹60,000',
      },
      {
        title: 'Mobile MVP',
        desc: 'Cross-platform mobile app MVP for iOS and Android with essential features and App Store submission.',
        price: 'From ₹80,000',
      },
      {
        title: 'AI-Integrated MVP',
        desc: 'MVP with AI features like recommendation engines, NLP, or prediction models that give you a competitive moat.',
        price: 'From ₹1,25,000',
      },
      {
        title: 'SaaS MVP',
        desc: 'Subscription-based web application with multi-tenant architecture, billing integration, and admin dashboard.',
        price: 'From ₹1,50,000',
      },
      {
        title: 'Scale to Product',
        desc: 'Post-MVP scaling: performance optimization, feature expansion, team training, and ongoing development support.',
        price: 'Custom',
      },
    ],
    stats: [
      { value: '₹50,000+', label: 'Starting MVP build' },
      { value: '3–6 wks', label: 'MVP delivery window' },
      { value: 'Full-Stack', label: 'Next.js · Flutter · AI APIs' },
      { value: '30 days', label: 'Free post-launch support' },
    ],
  },
  {
    slug: 'seo-optimization',
    pageTitle: 'AI SEO Optimization Bangalore',
    title: 'AI SEO Optimization Bangalore',
    description:
      'Astras AI provides AI-powered SEO services in Bangalore. Technical SEO, keyword research, content optimization, and backlink building. Rank on Google in 90 days. Starting from ₹12,000/month.',
    keywords: [
      'SEO services Bangalore',
      'AI SEO optimization India',
      'SEO agency Bangalore',
      'technical SEO India',
      'local SEO Bangalore',
      'Google ranking services India',
    ],
    color: 'cyan',
    emoji: '🔍',
    tagline: 'Rank · Traffic · Revenue',
    startingPrice: '₹12,000/mo',
    timeline: 'Results in 90 days',
    what: [
      {
        title: 'Technical SEO Audit',
        desc: 'Complete website audit: Core Web Vitals, crawlability, indexation, site structure, and schema markup analysis.',
        price: 'From ₹8,000 (one-time)',
      },
      {
        title: 'On-Page SEO',
        desc: 'Keyword optimization, meta tags, heading structure, internal linking, and content optimization for all target pages.',
        price: 'From ₹12,000/mo',
      },
      {
        title: 'Local SEO',
        desc: 'Google Business Profile optimization, local citations, NAP consistency, and map ranking for Bangalore searches.',
        price: 'From ₹8,000/mo',
      },
      {
        title: 'Content SEO',
        desc: 'AI-assisted blog writing, landing page creation, and topic clustering to rank for high-volume informational keywords.',
        price: 'From ₹20,000/mo',
      },
      {
        title: 'Link Building',
        desc: 'White-hat backlink acquisition from relevant Indian and international websites to boost domain authority.',
        price: 'From ₹15,000/mo',
      },
      {
        title: 'AEO (AI Search)',
        desc: 'Answer Engine Optimization for ChatGPT, Perplexity, and Google AI Overviews — the future of search visibility.',
        price: 'From ₹25,000/mo',
      },
    ],
    stats: [
      { value: '₹12,000/mo', label: 'Starting SEO retainer' },
      { value: 'Technical + AEO', label: 'Schema, CWV & AI search' },
      { value: '10–30+', label: 'Priority keyword targets' },
      { value: '2', label: 'Verified Live Client Sites' },
    ],
  },
  {
    slug: 'business-automation',
    pageTitle: 'AI Business Automation Bangalore',
    title: 'AI Business Automation Bangalore',
    description:
      'Astras AI automates your business workflows with custom AI solutions in Bangalore. CRM automation, document processing, email automation, and reporting starting from ₹40,000.',
    keywords: [
      'AI business automation Bangalore',
      'workflow automation India',
      'business process automation AI',
      'RPA solutions India',
      'AI automation company Bangalore',
    ],
    color: 'pink',
    emoji: '⚡',
    tagline: 'Automate · Scale · Grow',
    startingPrice: '₹40,000',
    timeline: '2–6 weeks',
    what: [
      {
        title: 'CRM Automation',
        desc: 'Automate lead capture, follow-ups, deal updates, and reporting in your CRM. Never miss a lead again.',
        price: 'From ₹40,000',
      },
      {
        title: 'Document Processing',
        desc: 'AI extracts structured fields from invoices, contracts, and forms into validated JSON schemas.',
        price: 'From ₹60,000',
      },
      {
        title: 'Email Automation',
        desc: 'Personalized email sequences, auto-responses, and drip campaigns triggered by user behavior.',
        price: 'From ₹20,000',
      },
      {
        title: 'Reporting Automation',
        desc: 'Automated daily/weekly/monthly reports delivered to your inbox or Slack. Real-time business dashboards.',
        price: 'From ₹30,000',
      },
      {
        title: 'Multi-System Integration',
        desc: 'Connect your CRM, ERP, email, payments, and other tools into one automated workflow using AI middleware.',
        price: 'From ₹80,000',
      },
      {
        title: 'Full Automation Suite',
        desc: 'End-to-end business automation across all departments: sales, support, finance, HR, and operations.',
        price: 'Custom',
      },
    ],
    stats: [
      { value: '₹40,000', label: 'Starting workflow build' },
      { value: '2–6 wks', label: 'Implementation timeline' },
      { value: 'CRM + ERP', label: 'Webhook & API middleware' },
      { value: '30 days', label: 'Free post-launch support' },
    ],
  },
  {
    slug: 'social-media',
    pageTitle: 'AI Social Media Management India',
    title: 'AI Social Media Management India',
    description:
      'Astras AI manages your social media with AI-generated content, smart scheduling, and growth analytics. Instagram, LinkedIn, YouTube, and Facebook. Starting from ₹15,000/month.',
    keywords: [
      'social media management India',
      'AI social media Bangalore',
      'Instagram management agency India',
      'LinkedIn marketing Bangalore',
      'social media agency India',
    ],
    color: 'purple',
    emoji: '📣',
    tagline: 'Create · Post · Grow',
    startingPrice: '₹15,000/mo',
    timeline: 'Monthly retainer',
    what: [
      {
        title: 'Content Creation',
        desc: 'AI-assisted design and copywriting for posts, stories, reels, and carousels. Consistent brand voice across all platforms.',
        price: 'From ₹15,000/mo',
      },
      {
        title: 'Instagram Growth',
        desc: 'Strategic content planning, hashtag optimization, and engagement growth on Instagram for your brand or personal profile.',
        price: 'From ₹15,000/mo',
      },
      {
        title: 'LinkedIn Marketing',
        desc: 'Professional content, company page management, and LinkedIn ads to reach decision-makers and B2B clients.',
        price: 'From ₹18,000/mo',
      },
      {
        title: 'YouTube Management',
        desc: 'Video content strategy, thumbnail design, SEO-optimized descriptions, and channel growth for YouTube.',
        price: 'From ₹25,000/mo',
      },
      {
        title: 'Paid Social Ads',
        desc: 'Meta Ads (Facebook + Instagram), LinkedIn Ads, and YouTube Ads with AI optimization for lowest cost-per-click.',
        price: 'From ₹20,000/mo',
      },
      {
        title: 'Full Social Suite',
        desc: 'Complete management of all social channels with daily posting, community management, and monthly analytics.',
        price: 'From ₹45,000/mo',
      },
    ],
    stats: [
      { value: '₹15,000/mo', label: 'Starting monthly plan' },
      { value: '8–20+ posts', label: 'Monthly content cadence' },
      { value: '4 Channels', label: 'IG · LinkedIn · YT · Meta' },
      { value: 'Monthly', label: 'Analytics & strategy sync' },
    ],
  },
  {
    slug: 'custom-software',
    pageTitle: 'AI Custom Software Development Bangalore',
    title: 'AI Custom Software Development Bangalore',
    description:
      'Astras AI builds bespoke AI-integrated software solutions in Bangalore. ERP, CRM, internal tools, and SaaS platforms powered by machine learning. Starting from ₹1,00,000.',
    keywords: [
      'custom software development Bangalore',
      'bespoke software India',
      'AI software development Bangalore',
      'ERP development India',
      'CRM development Bangalore',
      'SaaS development India',
    ],
    color: 'cyan',
    emoji: '💻',
    tagline: 'Bespoke AI Solutions',
    startingPrice: '₹1,00,000',
    timeline: '8–12 weeks',
    what: [
      {
        title: 'Custom CRM Platform',
        desc: 'Smart CRM system that tracks leads, automates sales follow-ups, and predicts deal closures using custom AI.',
        price: 'From ₹1,00,000',
      },
      {
        title: 'Enterprise ERP Suite',
        desc: 'Connect operations, finance, and logistics in one unified dashboard with AI-driven inventory forecasting.',
        price: 'From ₹3,00,000',
      },
      {
        title: 'B2B SaaS Platform',
        desc: 'Multi-tenant secure SaaS platform built with robust modern architecture, subscription billing, and custom AI tools.',
        price: 'From ₹5,00,000',
      },
      {
        title: 'Custom Dashboards',
        desc: 'Real-time internal operations dashboards that clean, analyze, and visualize complex metrics using AI.',
        price: 'From ₹1,00,000',
      },
      {
        title: 'AI Database Integration',
        desc: 'Convert legacy databases into vector databases enabling semantic search and smart document retrieval.',
        price: 'From ₹1,50,000',
      },
    ],
    stats: [
      { value: '₹1,00,000+', label: 'Starting custom build' },
      { value: '8–12 wks', label: 'Core system delivery' },
      { value: 'Next.js + FastAPI', label: 'Production architecture' },
      { value: '30 days', label: 'Free post-launch support' },
    ],
  },
  {
    slug: 'academic-projects',
    pageTitle: 'AI Academic Projects & Mentorship Bangalore',
    title: 'AI Academic Projects Bangalore',
    description:
      'Astras AI provides expert support for AI/ML academic projects, final year projects, and research in Bangalore. Code, documentation, presentation, and viva preparation.',
    keywords: [
      'AI academic projects Bangalore',
      'final year project help India',
      'machine learning project help Bangalore',
      'deep learning project India',
      'BE BTech project help Bangalore',
      'academic AI project support India',
    ],
    color: 'purple',
    emoji: '🎓',
    tagline: 'Final Year Projects & Research',
    startingPrice: '₹3,000',
    timeline: '2–4 weeks',
    what: [
      {
        title: 'Mini Project Support',
        desc: 'Simple machine learning or web project with working code and essential project documentation.',
        price: '₹3,000 - ₹8,000',
      },
      {
        title: 'Major Project Support',
        desc: 'Full AI/ML system implementation, comprehensive documentation, PPT design, and dedicated viva preparation.',
        price: '₹8,000 - ₹25,000',
      },
      {
        title: 'Research Implementation',
        desc: 'Reproduce and extend a published high-impact IEEE or Springer research paper with detailed performance metrics.',
        price: '₹15,000 - ₹40,000',
      },
      {
        title: 'Dataset Processing',
        desc: 'Collection, cleaning, labeling, and training-test split of specialized domain datasets for custom models.',
        price: 'From ₹5,000',
      },
      {
        title: 'Viva & PPT Preparation',
        desc: 'Mock viva presentation sessions and professionally designed slides to confidently defend your project.',
        price: 'From ₹3,000',
      },
    ],
    stats: [
      { value: '₹3,000', label: 'Starting project support' },
      { value: '2–4 wks', label: 'Completion timeline' },
      { value: 'Code + Docs', label: 'IEEE/Springer report format' },
      { value: '1-on-1', label: 'Viva defense walkthrough' },
    ],
  },
  {
    slug: 'career-mentorship',
    pageTitle: 'AI Career Mentorship Bangalore',
    title: 'AI Career Mentorship Bangalore',
    description:
      "Astras AI's career mentorship in Bangalore helps you land your dream tech job. AI-optimized resume, LinkedIn makeover, mock interviews, and job roadmaps.",
    keywords: [
      'career mentorship Bangalore',
      'AI resume writing India',
      'LinkedIn optimization Bangalore',
      'interview coaching India',
      'career coaching Bangalore',
      'job search help India',
      'ATS resume optimization',
    ],
    color: 'green',
    emoji: '💼',
    tagline: 'Land Your Dream Tech Job',
    startingPrice: '₹2,500',
    timeline: '1–4 weeks',
    what: [
      {
        title: 'ATS Resume Makeover',
        desc: 'Rewrite and optimize your resume to pass automated ATS screenings with keyword integration.',
        price: 'From ₹2,500',
      },
      {
        title: 'LinkedIn Profile Makeover',
        desc: 'Revamp headline, summary, skills, and featured sections to attract global recruiters organically.',
        price: 'From ₹3,500',
      },
      {
        title: 'Mock Interviews',
        desc: 'Realistic technical and HR mock interviews with detailed feedback on coding, system design, and communication.',
        price: 'From ₹4,000',
      },
      {
        title: 'Job Search Strategy',
        desc: 'Customized 90-day cold emailing scripts, networking templates, and warm introduction strategies.',
        price: 'From ₹5,000',
      },
      {
        title: 'Tech Career Transition',
        desc: 'Complete personalized program for transitioning into AI, data science, or web development from non-tech roles.',
        price: 'From ₹10,000',
      },
    ],
    stats: [
      { value: '₹2,500', label: 'Starting mentorship plan' },
      { value: '1–4 wks', label: 'Structured program window' },
      { value: 'Mock + Roadmap', label: 'Technical & HR interview prep' },
      { value: 'ATS + LinkedIn', label: 'Keyword & profile review' },
    ],
  },
  {
    slug: 'profile-building',
    pageTitle: 'AI Profile Building & Resume Optimization',
    title: 'AI Profile Building Bangalore',
    description:
      'Beat the ATS. Astras AI uses advanced AI to optimize your resume, LinkedIn, and GitHub profiles so top recruiters in Bangalore find and hire you.',
    keywords: [
      'profile building Bangalore',
      'resume writing services Bangalore',
      'LinkedIn profile makeover India',
      'GitHub portfolio review Bangalore',
      'ATS resume optimization India',
    ],
    color: 'pink',
    emoji: '⭐',
    tagline: 'Beat the ATS Filters',
    startingPrice: '₹3,000',
    timeline: '3–5 days',
    what: [
      {
        title: 'ATS-Optimized Resume',
        desc: 'A professional resume formatted and optimized with high-impact industry keywords to pass all ATS software.',
        price: 'From ₹3,000',
      },
      {
        title: 'LinkedIn Profile Makeover',
        desc: 'Complete revamp of your headline, summary, featured items, and skills to boost organic views from recruiters.',
        price: 'From ₹3,500',
      },
      {
        title: 'GitHub Portfolio Review',
        desc: 'Structuring your repositories, polishing READMEs, and pinning high-impact code showcases for technical reviewers.',
        price: 'From ₹2,000',
      },
      {
        title: 'Elevator Pitch & Brand Statement',
        desc: 'Craft a compelling 30-second personal value statement that leaves an indelible impression on hiring managers.',
        price: 'From ₹1,500',
      },
      {
        title: 'Recommendation Strategy',
        desc: 'Structured templates and step-by-step guidance on securing powerful peer and mentor recommendations.',
        price: 'From ₹1,000',
      },
    ],
    stats: [
      { value: '₹3,000', label: 'Starting makeover fee' },
      { value: '3–5 days', label: 'Standard turnaround' },
      { value: 'ATS-Structured', label: 'Clean machine-readable layout' },
      { value: 'Resume + GitHub', label: 'LinkedIn & portfolio polish' },
    ],
  },
];

export const serviceImages: Record<string, string> = {
  'mobile-app-development': '/services/app_dev_porcelain_v2.webp',
  'digital-marketing': '/services/ai_ads_porcelain_v2.webp',
  'startup-mvp': '/services/ai_mvp_porcelain_v2.webp',
  'seo-optimization': '/services/ai_seo_porcelain_v2.webp',
  'business-automation': '/services/ai_automation_porcelain_v2.webp',
  'social-media': '/services/ai_social_porcelain_v2.webp',
  'custom-software': '/services/software_dev_porcelain_v2.webp',
  'academic-projects': '/services/ai_academic_porcelain_v2.webp',
  'career-mentorship': '/services/ai_career_porcelain_v2.webp',
  'profile-building': '/services/ai_profile_porcelain_v2.webp',
};
