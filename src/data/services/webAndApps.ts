import type { ServiceData } from "./types";

export const webAndAppServices: ServiceData[] = [
{
        id: "web-dev",
        iconName: "Monitor",
        title: "AI-Powered Websites",
        desc: "We engineer ultra-fast, premium Next.js platforms optimized with integrated cognitive bots, automated lead scoring, and absolute search engine dominance.",
        benefit: "Conversion-Driven & Speed-Optimized",
        example: "Enterprise platforms loaded with real-time lead qualifiers.",
        image: "/services/web_dev_3d.webp",
        details: {
            extendedDesc: "Your website is the face of your business, and in the AI era, it needs to be smarter. We create stunning, AI-integrated websites that not only look amazing but also actively engage visitors. By using AI for SEO, content personalization, and instant support, we ensure your site converts visitors into loyal customers effortlessly.",
            features: ["AI-Driven SEO", "Smart Chatbots", "Personalized Content", "Lightning Fast Speed"],
            visualMetaphor: "Digital Neural Network"
        },
        subServices: [
            {
                id: "static-website",
                title: "High-Speed Portfolio Site",
                tagline: "Instant Loading Speed",
                image: "/services/sub/web_static.webp",
                iconName: "Layout",
                description: "Make a stunning first impression. We build ultra-fast, secure portfolio sites that load instantly, ensuring your work is seen and admired without delay.",
                features: [
                    "Instant Load: 0.5s load time.",
                    "Unhackable: 100% secure architecture.",
                    "SEO Ready: Google loves fast sites.",
                    "Zero Maintenance: Set it and forget it."
                ]
            },
            {
                id: "dynamic-website",
                title: "Interactive Business Portal",
                tagline: "Engage Your Users",
                image: "/services/sub/web_dynamic.webp",
                iconName: "Database",
                description: "More than just a website. We build dynamic portals where users can log in, manage profiles, and interact with your content in real-time.",
                features: [
                    "User Accounts: Secure login systems.",
                    "Real-Time Data: Live updates & dashboards.",
                    "Content Mgmt: Easy admin panels.",
                    "Interactive: Forms, quizzes, & more."
                ]
            },
            {
                id: "wordpress-website",
                title: "AI-Enhanced WordPress Site",
                tagline: "Easy to Manage",
                image: "/services/sub/web_wordpress.png",
                iconName: "Globe",
                description: "The world's most popular platform, upgraded. We build custom WordPress sites with AI tools that help you write content and rank higher on Google.",
                features: [
                    "Easy Editing: Change text like a doc.",
                    "AI Writing Assistant: Generate blog posts.",
                    "SEO Plugins: Rank higher automatically.",
                    "Custom Design: Unique to your brand."
                ]
            },
            {
                id: "ecommerce-website",
                title: "Smart E-commerce Store",
                tagline: "Sell More with AI",
                image: "/services/sub/web_ecommerce.webp",
                iconName: "ShoppingCart",
                description: "Turn visitors into buyers. Our AI stores recommend products, recover abandoned carts, and personalize the shopping experience to maximize your revenue.",
                features: [
                    "Smart Recommendations: 'You might also like...'",
                    "Cart Recovery: Auto-emails to save sales.",
                    "Fast Checkout: One-click buying.",
                    "Inventory Sync: Never oversell."
                ]
            },
            {
                id: "web-application",
                title: "Custom Web Application",
                tagline: "Solve Complex Problems",
                image: "/services/sub/web_app.webp",
                iconName: "Code",
                description: "Your business logic, online. We build powerful tools like dashboards, booking systems, and CRMs that run smoothly in the browser.",
                features: [
                    "Cloud-Based: Access from anywhere.",
                    "Secure Data: Enterprise-grade protection.",
                    "Automated Workflows: Save manual effort.",
                    "Custom Dashboards: Visualize your success."
                ]
            },
            {
                id: "spa",
                title: "Single Page App (SPA)",
                tagline: "Fluid User Experience",
                image: "/services/sub/web_spa.webp",
                iconName: "Zap",
                description: "No more loading screens. We build apps that feel instant, like a native mobile app, but run right in your browser.",
                features: [
                    "Instant Transitions: No page reloads.",
                    "App-Like Feel: Smooth & responsive.",
                    "Offline Mode: Works without internet.",
                    "Better UX: Keeps users engaged."
                ]
            },
            {
                id: "pwa",
                title: "Progressive Web App (PWA)",
                tagline: "Installable Website",
                image: "/services/sub/web_pwa.webp",
                iconName: "Smartphone",
                description: "The best of both worlds. A website that installs on your phone like an app, sends notifications, and works offline.",
                features: [
                    "Installable: Add to home screen.",
                    "Push Notifications: Re-engage users.",
                    "Offline Access: Works anywhere.",
                    "Low Data: Fast on slow networks."
                ]
            },
            {
                id: "headless-cms",
                title: "Scalable Headless CMS",
                tagline: "Content Everywhere",
                image: "/services/sub/web_headless.webp",
                iconName: "Server",
                description: "Future-proof your content. Manage it in one place and publish it everywhere—website, app, watch, or billboard.",
                features: [
                    "Omnichannel: Publish once, show everywhere.",
                    "Developer Friendly: Use any tech stack.",
                    "High Security: Backend is hidden.",
                    "Infinite Scale: Handles massive traffic."
                ]
            },
            {
                id: "custom-website",
                title: "Bespoke Custom Coding",
                tagline: "Limitless Possibilities",
                image: "/services/sub/web_custom.webp",
                iconName: "Code",
                description: "When templates fail, we code. We build pixel-perfect, unique websites from scratch that do exactly what you need them to do.",
                features: [
                    "Pixel-Perfect: Matches your design 100%.",
                    "Clean Code: No bloat, just speed.",
                    "Unique Features: Built for your needs.",
                    "Full Ownership: You own the code."
                ]
            }
        ]
    },
    {
        id: "app-dev",
        iconName: "Smartphone",
        title: "AI-Driven Mobile App Development",
        desc: "High-performance iOS & Android applications engineered on Flutter and React Native, packed with predictive behavior analysis and cognitive voice models.",
        benefit: "Native Speed & Smart Personalization",
        example: "AI wellness networks delivering dynamic real-time progress recommendations.",
        image: "/services/app_dev_3d.webp",
        details: {
            extendedDesc: "In a mobile-first world, your app needs to stand out. We build next-gen mobile applications that leverage AI to offer personalized experiences. Whether it's iOS or Android, we ensure your app is intuitive, fast, and packed with smart features that keep users coming back.",
            features: ["AI Personalization", "Cross-Platform", "Voice Integration", "Predictive Features"],
            visualMetaphor: "Smart Interface"
        },
        subServices: [
            {
                id: "flutter-app",
                title: "Flutter Cross-Platform App",
                tagline: "Beautiful & Fast",
                image: "/services/sub/app_flutter_v2.webp",
                iconName: "Smartphone",
                description: "Google's power, your app. We build stunning apps that work on both iPhone and Android from a single codebase, saving you time and money.",
                features: [
                    "One Codebase: Works on iOS & Android.",
                    "Native Speed: Smooth 60fps animations.",
                    "Expressive UI: Custom designs that wow.",
                    "Fast Dev: Quick updates & fixes."
                ]
            },
            {
                id: "react-native-app",
                title: "React Native App",
                tagline: "Native Feel, Web Speed",
                image: "/services/sub/app_react_v2.webp",
                iconName: "Code",
                description: "Trusted by Facebook. We use the same tech as Instagram to build robust, high-performance apps that feel completely native.",
                features: [
                    "JavaScript Power: Robust ecosystem.",
                    "Live Updates: Fix bugs instantly.",
                    "Native Modules: Access camera & GPS.",
                    "Community: Massive support network."
                ]
            },
            {
                id: "pwa-app",
                title: "Installable Web App (PWA)",
                tagline: "No App Store Needed",
                image: "/services/sub/app_pwa_v2.webp",
                iconName: "Globe",
                description: "Skip the App Store. We build web apps that install directly on your users' phones, offering a native experience without the download friction.",
                features: [
                    "Instant Install: No waiting for downloads.",
                    "Offline Mode: Works without signal.",
                    "Push Alerts: Re-engage users.",
                    "Universal: Works on any device."
                ]
            },
            {
                id: "cross-platform-app",
                title: "Unified Cross-Platform App",
                tagline: "Every Device, One App",
                image: "/services/sub/app_cross_v2.webp",
                iconName: "Layers",
                description: "Reach everyone. We build apps that run flawlessly on iOS, Android, and even desktop, maximizing your audience reach.",
                features: [
                    "Max Reach: Target all users.",
                    "Consistent UX: Same look everywhere.",
                    "Easy Maintenance: Fix once, update all.",
                    "Cost Efficient: Build once, run anywhere."
                ]
            },
            {
                id: "hybrid-app",
                title: "Cost-Effective Hybrid App",
                tagline: "Fast & Affordable",
                image: "/services/sub/app_hybrid_v2.webp",
                iconName: "Box",
                description: "Get to market fast. We wrap web technologies in a native container, giving you an App Store presence without the high cost of native development.",
                features: [
                    "Budget Friendly: Lower dev costs.",
                    "App Store Ready: Listed on Google/Apple.",
                    "Native Features: Camera & GPS access.",
                    "Quick Launch: Rapid prototyping."
                ]
            },
            {
                id: "native-app",
                title: "High-Performance Native App",
                tagline: "Uncompromised Power",
                image: "/services/sub/app_native_v2.webp",
                iconName: "Zap",
                description: "The gold standard. We build specifically for iOS (Swift) or Android (Kotlin) to unlock the full power of the device for maximum performance.",
                features: [
                    "Top Speed: Fastest possible performance.",
                    "Full Access: Use every sensor & chip.",
                    "Best UX: Follows Apple/Google guidelines.",
                    "Bank-Grade Security: Native encryption."
                ]
            }
        ]
    }
];
