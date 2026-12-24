import type { ServiceData } from "./types";

export const growthStrategyServices: ServiceData[] = [
    {
        id: "ai-mvp",
        iconName: "Rocket",
        title: "AI-Accelerated Startup MVPs",
        desc: "Accelerate your route to market. We build investor-ready, high-fidelity prototypes and MVP platforms integrated with core AI models in 3–6 weeks.",
        benefit: "Rapid Launch & Investor Ready",
        example: "Functioning AI SaaS platforms built to secure angel investment rounds.",
        image: "/services/ai_mvp.webp",
        details: {
            extendedDesc: "Speed is everything for startups. We specialize in building Minimum Viable Products (MVPs) that are robust enough to impress investors and users but lean enough to launch quickly. We integrate AI features from day one, giving your product a competitive edge in the market.",
            features: ["Rapid Prototyping", "Scalable Architecture", "Investor-Ready UI", "Core AI Features"],
            visualMetaphor: "Rocket Launch"
        },
        subServices: [
            {
                id: "prototype",
                title: "Interactive Prototype",
                tagline: "Visualize Your Idea",
                image: "/services/sub/mvp_proto.webp",
                iconName: "Lightbulb",
                description: "See it before you build it. We create interactive high-fidelity mockups that let you test user flows and get feedback without writing a single line of code.",
                features: [
                    "Clickable UI: Test flows instantly.",
                    "User Feedback: Gather insights early.",
                    "Fast Iteration: Change quickly.",
                    "Low Cost: Validate before building."
                ]
            },
            {
                id: "mvp-build",
                title: "Rapid MVP Development",
                tagline: "Launch Core Features",
                image: "/services/sub/mvp_build.webp",
                iconName: "Rocket",
                description: "Get to market fast. We build the essential features of your product, ensuring it's functional, secure, and ready for your first users.",
                features: [
                    "Core Features: Focus on value.",
                    "Scalable Code: Ready for growth.",
                    "Security First: Protected from day 1.",
                    "Analytics Setup: Track user behavior."
                ]
            },
            {
                id: "scalable-product",
                title: "Scale-Ready Product",
                tagline: "Grow Without Limits",
                image: "/services/sub/mvp_scale.webp",
                iconName: "Layers",
                description: "Prepare for growth. We refactor and optimize your MVP to handle thousands of users, ensuring your tech stack can grow as fast as your business.",
                features: [
                    "Load Balancing: Handle traffic spikes.",
                    "Microservices: Modular architecture.",
                    "Database Opt: Fast queries.",
                    "Cloud Native: AWS/GCP/Azure."
                ]
            }
        ]
    },
    {
        id: "ai-social",
        iconName: "Palette",
        title: "AI-Driven Social Management",
        desc: "Generate viral on-brand content, automate strategic schedule placements, and track competitor engagement trends to amplify brand visibility at scale.",
        benefit: "Organic Authority & Viral Growth",
        example: "Growth campaigns elevating corporate profiles by 300% in weeks.",
        image: "/services/ai_social.webp",
        details: {
            extendedDesc: "Consistency is key on social media, but it's hard to maintain. Our AI Social Media service handles the heavy lifting. We generate on-brand content, write catchy captions, and schedule posts for optimal engagement times. You get a vibrant social presence without the daily grind.",
            features: ["Auto-Content Gen", "Smart Scheduling", "Trend Spotting", "Engagement Analytics"],
            visualMetaphor: "Social Network"
        },
        subServices: [
            {
                id: "content-creation",
                title: "AI Generated Social Media Content Creation",
                tagline: "AI Generated Posts",
                image: "/services/sub/social_content.webp",
                iconName: "PenTool",
                description: "Never run out of ideas. Our AI generates high-quality images, videos, and copy tailored to your brand voice and current trends.",
                features: [
                    "Image Gen: Midjourney/DALL-E integration.",
                    "Video Clips: AI highlights from long video.",
                    "Copywriting: ChatGPT-4 powered captions.",
                    "Brand Kit: Consistent colors/fonts."
                ]
            },
            {
                id: "auto-scheduling",
                title: "Smart Auto-Scheduling",
                tagline: "Post at Best Times",
                image: "/services/sub/social_schedule.webp",
                iconName: "Briefcase",
                description: "Maximize reach. We analyze your audience's activity to post exactly when they are online, boosting your likes and shares.",
                features: [
                    "Best Time AI: Post when users are active.",
                    "Calendar View: Visual planning.",
                    "Cross-Posting: One click to all platforms.",
                    "Evergreen Recycling: Re-post top content."
                ]
            },
            {
                id: "analytics",
                title: "Deep Audience Analytics",
                tagline: "Track Your Growth",
                image: "/services/sub/social_analytics.webp",
                iconName: "BarChart",
                description: "Data-driven strategy. Get deep insights into what's working. We track follower growth, engagement rates, and ROI to refine your strategy.",
                features: [
                    "Competitor Benchmarking: Compare performance.",
                    "Sentiment Analysis: Understand audience feel.",
                    "ROI Tracking: Measure conversion.",
                    "Custom Reports: Auto-generated PDFs."
                ]
            }
        ]
    },
    {
        id: "ai-strategy",
        iconName: "Brain",
        title: "Workflow & CRM Automation",
        desc: "Eliminate manual overhead entirely. We audit operations and build custom AI middleware to sync databases and run daily operations on absolute autopilot.",
        benefit: "Zero-Delay Syncs & Overhead Reductions",
        example: "Streamlining lead-to-close processes to reduce work overhead by 40%.",
        image: "/assets/3d/ai_business_automation.webp",
        details: {
            extendedDesc: "Efficiency is the new currency. We help you identify bottlenecks in your business and replace them with smooth, AI-driven workflows. From automated reporting to intelligent resource allocation, we build the systems that allow your business to run on autopilot.",
            features: ["Workflow Analysis", "Custom AI Solutions", "Cost Reduction", "Scalability Planning"],
            visualMetaphor: "Automated Factory"
        },
        subServices: [
            {
                id: "consulting",
                title: "AI Strategy Consulting",
                tagline: "Expert AI Advice",
                image: "/services/sub/auto_consult.webp",
                iconName: "Lightbulb",
                description: "Navigate the AI landscape. We help you understand how AI can benefit your specific business and create a roadmap for implementation.",
                features: [
                    "Feasibility Study: Can AI help?",
                    "ROI Calculation: Estimate returns.",
                    "Tech Stack: Choose right tools.",
                    "Risk Assessment: Identify pitfalls."
                ]
            },
            {
                id: "workflow-automation",
                title: "Intelligent Workflow Automation",
                tagline: "Eliminate Busy Work",
                image: "/services/sub/auto_workflow.webp",
                iconName: "Workflow",
                description: "Connect your apps. We use tools like Zapier and custom scripts to make your different software tools talk to each other, automating data transfer.",
                features: [
                    "Zapier/Make: Connect 5000+ apps.",
                    "Custom Scripts: Python automation.",
                    "Error Handling: Auto-retry logic.",
                    "Notification: Real-time alerts."
                ]
            },
            {
                id: "data-insights",
                title: "Predictive Business Insights",
                tagline: "Visualize Success",
                image: "/services/sub/auto_data.webp",
                iconName: "BarChart",
                description: "Turn data into decisions. We build custom dashboards that visualize your key performance indicators in real-time, helping you make smarter moves.",
                features: [
                    "PowerBI/Tableau: Visual dashboards.",
                    "Predictive Models: Forecast trends.",
                    "Data Cleaning: AI fixes bad data.",
                    "Real-time Sync: Live updates."
                ]
            }
        ]
    },
    {
        id: "ai-seo",
        iconName: "Search",
        title: "Advanced AI-Driven SEO",
        desc: "Command high-intent Google searches. Our AI engines continually audit page crawlability, target keyword patterns, and build authoritative organic authority.",
        benefit: "Sustainable Page 1 Rankings",
        example: "Doubling monthly high-intent organic visitors within 90 days.",
        image: "/assets/3d/ai_driven_seo.webp",
        details: {
            extendedDesc: "SEO is a moving target. Our AI tools track algorithm changes in real-time to keep your site ahead of the curve. We optimize everything from technical site health to content relevance, ensuring Google sees your site as the authority in your niche.",
            features: ["AI Keyword Research", "Technical Audits", "Competitor Analysis", "Backlink Strategy"],
            visualMetaphor: "Search Graph"
        },
        subServices: [
            {
                id: "on-page-seo",
                title: "On-Page AI Optimization",
                tagline: "Optimize Content",
                image: "/services/sub/seo_onpage.webp",
                iconName: "FileText",
                description: "Perfect your pages. We optimize your titles, meta descriptions, and content structure to ensure search engines understand and rank your pages.",
                features: [
                    "Semantic Analysis: LSI keywords.",
                    "Readability Score: Improve UX.",
                    "Schema Markup: Rich snippets.",
                    "Internal Linking: Smart suggestions."
                ]
            },
            {
                id: "off-page-seo",
                title: "Authority Building (Off-Page)",
                tagline: "Build Authority",
                image: "/services/sub/seo_offpage.webp",
                iconName: "Globe",
                description: "Build your reputation. We help you earn high-quality backlinks from reputable sites, signaling to Google that your content is trustworthy.",
                features: [
                    "Backlink Monitor: Track quality.",
                    "Outreach AI: Personalized emails.",
                    "Brand Mention: Find unlinked mentions.",
                    "Disavow Tool: Remove bad links."
                ]
            },
            {
                id: "technical-seo",
                title: "Technical Site Health",
                tagline: "Fix Site Health",
                image: "/services/sub/seo_tech.webp",
                iconName: "Code",
                description: "Under the hood optimization. We fix crawl errors, improve site speed, and ensure your site is mobile-friendly and secure.",
                features: [
                    "Crawl Budget: Optimize indexing.",
                    "Speed Opt: Core Web Vitals.",
                    "Mobile Check: Responsive issues.",
                    "SSL/Security: HTTPS verification."
                ]
            }
        ]
    }
];
