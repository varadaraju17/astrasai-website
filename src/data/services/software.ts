import type { ServiceData } from "./types";

export const softwareServices: ServiceData[] = [
{
        id: "software-dev",
        iconName: "Code",
        title: "Enterprise AI Software",
        desc: "Bespoke scalable platforms and unified dashboards engineered to automate complex data processing and predict operational trends with 99.9% precision.",
        benefit: "Automated Systems & Predictive Analytics",
        example: "Logistics dashboards forecasting stock shortages before they impact production.",
        image: "/services/software_dev_3d.webp",
        details: {
            extendedDesc: "Off-the-shelf software rarely fits perfectly. We build custom software solutions that are tailored to your specific workflows. By integrating AI, we turn your software into a proactive asset that automates routine tasks, analyzes data for insights, and scales with your business.",
            features: ["Predictive Analytics", "Process Automation", "Secure & Scalable", "Data-Driven Insights"],
            visualMetaphor: "Intelligent Core"
        },
        subServices: [
            {
                id: "crm-software",
                title: "Smart CRM System",
                tagline: "Close More Deals",
                image: "/services/sub/soft_crm.webp",
                iconName: "Users",
                description: "Stop losing leads. Our AI-powered CRM tracks every interaction, automates follow-ups, and helps your sales team close deals faster.",
                features: [
                    "Auto-Entry: No more manual typing.",
                    "Lead Scoring: Focus on hot leads.",
                    "Email Sync: Track every conversation.",
                    "Pipeline View: See your sales flow."
                ]
            },
            {
                id: "mlm-software",
                title: "Automated MLM Platform",
                tagline: "Grow Your Network",
                image: "/services/sub/soft_mlm.webp",
                iconName: "Network",
                description: "Manage your network marketing business with ease. Automate payouts, track genealogy, and give your distributors the tools they need to succeed.",
                features: [
                    "Auto-Payouts: Instant commission calc.",
                    "Genealogy Tree: Visual network view.",
                    "E-wallet: Secure internal payments.",
                    "Replicated Sites: For every member."
                ]
            },
            {
                id: "erp-software",
                title: "Enterprise ERP Suite",
                tagline: "Run Your Business",
                image: "/services/sub/soft_erp.webp",
                iconName: "Briefcase",
                description: "One system for everything. Connect finance, supply chain, operations, and HR into a single dashboard for total control over your business.",
                features: [
                    "Unified Data: No more silos.",
                    "Inventory Mgmt: Track every item.",
                    "Finance Module: Auto-accounting.",
                    "HR Integration: Payroll & attendance."
                ]
            },
            {
                id: "hrms-software",
                title: "Intelligent HRMS",
                tagline: "Happy Employees",
                image: "/services/sub/soft_hrms.webp",
                iconName: "UserCheck",
                description: "Simplify HR. From hiring to retiring, automate payroll, attendance, and performance reviews so you can focus on your people.",
                features: [
                    "Auto-Payroll: One-click salary.",
                    "Attendance: Biometric/App sync.",
                    "Performance: KPI tracking.",
                    "Self-Service: Employee portal."
                ]
            },
            {
                id: "school-management",
                title: "Smart School System",
                tagline: "Digital Campus",
                image: "/services/sub/soft_school.webp",
                iconName: "BookOpen",
                description: "Digitize your campus. Manage students, fees, exams, and transport in one app. Keep parents connected and operations running smoothly.",
                features: [
                    "Student Info: Complete records.",
                    "Fee Manager: Online payments.",
                    "Exam Portal: Results & report cards.",
                    "Parent App: Real-time updates."
                ]
            },
            {
                id: "hospital-management",
                title: "Digital Hospital System",
                tagline: "Better Patient Care",
                image: "/services/sub/soft_hms.webp",
                iconName: "Activity",
                description: "Focus on care, not paperwork. Manage appointments, patient records, billing, and pharmacy inventory in a secure, compliant system.",
                features: [
                    "OPD/IPD: Patient flow mgmt.",
                    "E-Prescription: Digital records.",
                    "Billing: Insurance & cash.",
                    "Lab Mgmt: Test results online."
                ]
            },
            {
                id: "ecommerce-platform",
                title: "Multi-Vendor Marketplace",
                tagline: "Your Own Amazon",
                image: "/services/sub/soft_ecom.webp",
                iconName: "ShoppingCart",
                description: "Launch your own Amazon or Etsy. Allow multiple vendors to sell on your platform while you earn commissions on every sale.",
                features: [
                    "Vendor Portal: Sellers manage products.",
                    "Commission: Auto-split payments.",
                    "Admin Panel: Control everything.",
                    "Mobile App: Shop on the go."
                ]
            },
            {
                id: "cab-booking",
                title: "Ride-Hailing Solution",
                tagline: "Your Own Uber",
                image: "/services/sub/soft_cab.webp",
                iconName: "MapPin",
                description: "Start a taxi business. Complete app suite with Passenger App, Driver App, and Admin Panel, featuring live tracking and auto-dispatch.",
                features: [
                    "Live Tracking: Real-time GPS.",
                    "Auto-Dispatch: Nearest driver gets job.",
                    "Wallet: Cashless payments.",
                    "SOS: Safety features included."
                ]
            },
            {
                id: "loan-management",
                title: "Secure Loan Management",
                tagline: "Smart Lending",
                image: "/services/sub/soft_loan.webp",
                iconName: "DollarSign",
                description: "Lend with confidence. Automate the entire loan lifecycle from application to disbursement and collection, with built-in credit scoring.",
                features: [
                    "Credit Scoring: AI risk assessment.",
                    "Doc Mgmt: Digital KYC.",
                    "Auto-EMI: Payment reminders.",
                    "Recovery: Collection tracking."
                ]
            },
            {
                id: "gym-management",
                title: "Gym & Fitness Software",
                tagline: "Manage Your Club",
                image: "/services/sub/soft_gym.webp",
                iconName: "Dumbbell",
                description: "Run a better gym. Manage memberships, schedule classes, track attendance, and handle billing in one easy-to-use app.",
                features: [
                    "Member App: Book classes & track progress.",
                    "Billing: Auto-renewals.",
                    "Access Control: QR/Biometric entry.",
                    "Diet Plans: Trainer tools."
                ]
            },
            {
                id: "real-estate-crm",
                title: "Real Estate Power CRM",
                tagline: "Sell More Property",
                image: "/services/sub/soft_realestate.webp",
                iconName: "Home",
                description: "Close property deals faster. Manage listings, track leads, and automate site visit scheduling with a CRM built for real estate.",
                features: [
                    "Listings: Auto-publish to portals.",
                    "Lead Match: Auto-suggest properties.",
                    "Site Visits: Calendar sync.",
                    "Commission: Agent payout tracking."
                ]
            },
            {
                id: "short-video-app",
                title: "Viral Video App Platform",
                tagline: "Your Own TikTok",
                image: "/services/sub/soft_video.webp",
                iconName: "Video",
                description: "Launch the next viral sensation. A complete short-video app with filters, effects, and a powerful recommendation algorithm.",
                features: [
                    "Video Editor: Filters & effects.",
                    "Feed Algo: AI personalization.",
                    "Live Streaming: Go live instantly.",
                    "Monetization: Ads & gifts."
                ]
            },
            {
                id: "inventory-pos",
                title: "Smart POS & Inventory",
                tagline: "Retail Simplified",
                image: "/services/sub/soft_pos.webp",
                iconName: "ShoppingBag",
                description: "Run your shop smoothly. A fast billing system that syncs with your inventory in real-time, preventing stockouts and speeding up checkout.",
                features: [
                    "Fast Billing: Barcode scanning.",
                    "Stock Alerts: Low inventory warnings.",
                    "Multi-Store: Manage chains.",
                    "Reports: Daily sales insights."
                ]
            },
            {
                id: "travel-booking",
                title: "Global Travel Booking Engine",
                tagline: "Book the World",
                image: "/services/sub/soft_travel.webp",
                iconName: "Plane",
                description: "Start a travel agency. A complete booking engine for flights, hotels, and buses with live API integrations.",
                features: [
                    "Live API: Real-time availability.",
                    "Dynamic Pricing: Auto-markup.",
                    "Itinerary: Auto-generate plans.",
                    "Payment Gateway: Multi-currency."
                ]
            }
        ]
    }
];
