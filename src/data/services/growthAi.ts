import type { ServiceData } from "./types";

export const growthAiServices: ServiceData[] = [
{
        id: "ai-ads",
        iconName: "Target",
        title: "AI-Enhanced Digital Marketing",
        desc: "Dominate the market with data-driven social, email, and organic campaigns optimized using real-time machine learning bidding algorithms for maximum ROI.",
        benefit: "Maximum Ad Efficiency & High Traffic",
        example: "Smart acquisition funnels that automatically balance spend for maximum leads.",
        image: "/services/ai_ads_v2.webp",
        details: {
            extendedDesc: "Stop guessing with your marketing budget. Our AI-powered marketing services analyze vast amounts of data to identify your ideal customers. We automate bid management, creative testing, and audience segmentation to ensure every dollar you spend delivers maximum results.",
            features: ["Smart Bidding", "Audience Prediction", "Creative Optimization", "Real-time Analytics"],
            visualMetaphor: "Target Lock"
        },
        subServices: [
            {
                id: "seo",
                title: "AI-Powered SEO Domination",
                tagline: "Rank. Reach. Grow.",
                image: "/services/sub/ads_seo.webp",
                iconName: "Search",
                description: "Dominate search results. We use AI to uncover high-value keywords and optimize your content structure, helping you outrank competitors and drive organic traffic.",
                features: [
                    "Keyword Clustering: AI groups related terms.",
                    "Content Gap Analysis: Find missing topics.",
                    "SERP Analysis: Understand ranking factors.",
                    "Auto-Optimization: Smart meta tags."
                ]
            },
            {
                id: "sem",
                title: "Smart Ad Campaigns (SEM)",
                tagline: "Advertise. Appear. Convert.",
                image: "/services/sub/ads_sem_v2.webp",
                iconName: "Target",
                description: "Instant visibility. Our AI algorithms manage your Google Ads campaigns, adjusting bids in real-time to get the best ad spots for the lowest cost.",
                features: [
                    "Bid Optimization: AI maximizes ROI.",
                    "Ad Copy Gen: High-converting text.",
                    "Competitor Spying: Track rival ads.",
                    "Budget Allocation: Smart spend distribution."
                ]
            },
            {
                id: "smm",
                title: "Viral Social Media Marketing",
                tagline: "Engage. Influence. Convert.",
                image: "/services/sub/ads_smm.webp",
                iconName: "Share2",
                description: "Social mastery. We create viral-worthy content and use AI to determine the best posting times and hashtags to maximize engagement on Instagram, Facebook, and LinkedIn.",
                features: [
                    "Trend Prediction: Post what's viral.",
                    "Hashtag Gen: Reach more people.",
                    "Visual Analysis: AI picks best images.",
                    "Community Mgmt: Auto-reply to comments."
                ]
            },
            {
                id: "content-marketing",
                title: "AI Content Strategy",
                tagline: "Educate. Attract. Convert.",
                image: "/services/sub/ads_content_v2.webp",
                iconName: "PenTool",
                description: "Stories that sell. We use AI to research trending topics and generate content outlines that resonate with your audience and establish your brand authority.",
                features: [
                    "Topic Research: AI finds trending ideas.",
                    "Outline Gen: Structured content plans.",
                    "Plagiarism Check: Ensure uniqueness.",
                    "Tone Analysis: Consistent brand voice."
                ]
            },
            {
                id: "email-marketing",
                title: "Hyper-Personalized Email",
                tagline: "Send. Connect. Retain.",
                image: "/services/sub/ads_email_v3.webp",
                iconName: "Mail",
                description: "Personalized at scale. AI segments your list and writes personalized subject lines, ensuring your emails get opened and drive action.",
                features: [
                    "Smart Segmentation: Group by behavior.",
                    "Subject Line AI: Higher open rates.",
                    "Send Time Optimization: Land in inbox at right time.",
                    "Drip Campaigns: Automated sequences."
                ]
            },
            {
                id: "video-marketing",
                title: "AI Video Production",
                tagline: "Show. Engage. Convert.",
                image: "/services/sub/ads_video_v2.webp",
                iconName: "Youtube",
                description: "Captivate your audience. From script to screen, we produce high-quality videos optimized for retention and conversion across all platforms.",
                features: [
                    "Script Gen: AI writes compelling scripts.",
                    "Auto-Editing: Smart cuts & transitions.",
                    "Thumbnail A/B: Test best visuals.",
                    "Voiceovers: Realistic AI voices."
                ]
            }
        ]
    },
    {
        id: "ai-agents",
        iconName: "Bot",
        title: "Autonomous AI Agents",
        desc: "Deploy intelligent round-the-clock digital workforces trained on your unique knowledge bases to handle support, qualify leads, and close deals automatically.",
        benefit: "24/7 Autopilot Operations",
        example: "WhatsApp bots addressing user queries and logging bookings into CRM.",
        image: "/services/ai_agents.webp",
        details: {
            extendedDesc: "Imagine a workforce that never sleeps, never complains, and scales instantly. Our AI Agents are designed to take over repetitive, time-consuming tasks. They can interact with customers, process documents, and manage workflows, freeing up your human team to focus on strategy and creativity.",
            features: ["Natural Language Processing", "Workflow Integration", "Zero Downtime", "Instant Scaling"],
            visualMetaphor: "Digital Hive"
        },
        subServices: [
            {
                id: "whatsapp-bot",
                title: "WhatsApp AI Chatbot",
                tagline: "Instant Customer Engagement",
                image: "/services/sub/agent_whatsapp_v2.webp",
                iconName: "MessageSquare",
                description: "Meet your customers where they are. Our intelligent WhatsApp bots handle inquiries, process orders, and send personalized updates instantly, 24/7.",
                features: [
                    "Instant Replies: Zero wait time for customers.",
                    "Smart Catalog: Browse & buy within WhatsApp.",
                    "Bulk Broadcasts: High-open-rate marketing.",
                    "Multi-Language: Speak your customer's language."
                ]
            },
            {
                id: "support-agent",
                title: "24/7 Customer Support AI",
                tagline: "Zero Wait Time Support",
                image: "/services/sub/agent_support_v2.webp",
                iconName: "UserCheck",
                description: "Turn support into your strength. Our AI agents resolve 80% of queries instantly, leaving your human team to handle complex issues with care.",
                features: [
                    "Smart Routing: Directs complex issues to humans.",
                    "Auto-Knowledge Base: Learns from past tickets.",
                    "Sentiment Analysis: Prioritizes urgent cases.",
                    "Omnichannel: Works on Web, Email, & Social."
                ]
            },
            {
                id: "sales-bot",
                title: "AI Sales & Lead Qualifier",
                tagline: "24/7 Sales Machine",
                image: "/services/sub/agent_sales_v2.webp",
                iconName: "BarChart",
                description: "Stop chasing bad leads. Our AI engages website visitors, answers buying questions, and qualifies prospects before booking meetings for your sales team.",
                features: [
                    "Lead Scoring: Identifies high-value prospects.",
                    "Instant Engagement: Captures interest immediately.",
                    "Objection Handling: Overcomes common doubts.",
                    "CRM Sync: Updates your pipeline automatically."
                ]
            },
            {
                id: "booking-agent",
                title: "Smart Appointment Scheduler",
                tagline: "Fill Your Calendar",
                image: "/services/sub/agent_booking_v2.webp",
                iconName: "Briefcase",
                description: "Eliminate the back-and-forth. Our AI coordinates with clients to find the perfect time, books the slot, and sends automated reminders to ensure they show up.",
                features: [
                    "Calendar Sync: Prevents double bookings.",
                    "Auto-Reminders: Reduces no-show rates.",
                    "Rescheduling: Handles changes automatically.",
                    "Payment Collection: Secure deposit processing."
                ]
            },
            {
                id: "data-entry-bot",
                title: "Automated Data Entry & Processing",
                tagline: "Error-Free Operations",
                image: "/services/sub/agent_data_v2.webp",
                iconName: "FileText",
                description: "Free your team from boring work. Our AI extracts data from invoices, forms, and emails with 99.9% accuracy and updates your systems in real-time.",
                features: [
                    "OCR Technology: Reads scanned documents.",
                    "Smart Extraction: Understands unstructured data.",
                    "Auto-Validation: Flags errors instantly.",
                    "Seamless Integration: Connects to your ERP/CRM."
                ]
            }
        ]
    }
];
