import type { ServiceData } from "./types";

export const individualServices: ServiceData[] = [
{
        id: "academic",
        iconName: "GraduationCap",
        title: "Advanced Academic Project Mentorship",
        desc: "Build state-of-the-art final year projects. Complete guide from deep learning models to comprehensive project reports and confident viva defenses.",
        benefit: "Distinction Grade Results",
        example: "High-scoring BE/BTech computer vision and generative AI applications.",
        image: "/services/ai_academic_projects_3d.webp",
        details: {
            extendedDesc: "Don't just submit a project; understand it. We help students build cutting-edge AI projects that impress professors and recruiters alike. We provide the complete source code, a detailed project report, and personalized explanation sessions so you can defend your work with confidence.",
            features: ["Source Code", "Project Report", "Viva Training", "Latest Technologies"],
            visualMetaphor: "Digital Diploma"
        },
        subServices: [
            {
                id: "final-year-project",
                title: "Final Year Project Support",
                tagline: "Complete Solution",
                image: "/services/sub/acad_final.webp",
                iconName: "GraduationCap",
                description: "End-to-end support. From topic selection to final presentation, we guide you through building a complex, industry-relevant project.",
                features: [
                    "Novel Ideas: Unique project topics.",
                    "Full Codebase: Clean & commented.",
                    "Thesis Writing: AI-assisted report.",
                    "Viva Q&A: Prepare for defense."
                ]
            },
            {
                id: "semester-project",
                title: "Semester Project Assistance",
                tagline: "Quick & Easy",
                image: "/services/sub/acad_sem.webp",
                iconName: "FileText",
                description: "Ace your semester. We provide ready-to-deploy mini-projects that demonstrate key concepts effectively.",
                features: [
                    "Quick Delivery: Ready in 24hrs.",
                    "Explanation Video: Understand logic.",
                    "Bug Free: Tested code.",
                    "Affordable: Student-friendly pricing."
                ]
            },
            {
                id: "research-paper",
                title: "Research Paper Guidance",
                tagline: "Publish Your Work",
                image: "/services/sub/acad_research.webp",
                iconName: "Search",
                description: "Contribute to science. We help you write and format research papers for publication in reputable journals.",
                features: [
                    "Literature Review: AI summarizes papers.",
                    "Data Analysis: Statistical models.",
                    "Citation Mgmt: Auto-formatting.",
                    "Journal Finder: Where to publish."
                ]
            }
        ]
    },
    {
        id: "profile",
        iconName: "UserCheck",
        title: "ATS-Optimized Profile Makeover",
        desc: "Bypass screening algorithms with advanced AI-optimized resumes and high-visibility LinkedIn profiles designed to attract elite corporate recruiters.",
        benefit: "Recruiter Visibility Multiplier",
        example: "Resumes engineered to achieve 98% compatibility with top ATS platforms.",
        image: "/services/ai_profile_makeover_3d.webp",
        details: {
            extendedDesc: "Most resumes are rejected by bots before a human ever sees them. We use the same AI technology as recruiters to optimize your profile. We highlight your strengths, insert the right keywords, and format your documents to ensure you pass the screening and get the interview.",
            features: ["ATS Optimization", "Keyword Targeting", "LinkedIn Branding", "Cover Letter Gen"],
            visualMetaphor: "Golden Ticket"
        },
        subServices: [
            {
                id: "resume-writing",
                title: "AI Resume Builder",
                tagline: "ATS Friendly",
                image: "/services/sub/prof_resume_v2.webp",
                iconName: "FileText",
                description: "Get past the gatekeepers. We rewrite your resume to be machine-readable and impact-focused, highlighting your achievements.",
                features: [
                    "Keyword Match: Beat ATS systems.",
                    "Action Verbs: Strong language.",
                    "Format Fix: Clean layout.",
                    "Score Check: AI rates your CV."
                ]
            },
            {
                id: "linkedin-optimization",
                title: "LinkedIn Profile Optimization",
                tagline: "Attract Recruiters",
                image: "/services/sub/prof_linkedin_v2.webp",
                iconName: "Linkedin",
                description: "Be found. We optimize your headline, summary, and skills to ensure you appear in recruiter searches for your dream roles.",
                features: [
                    "Headline AI: Catchy taglines.",
                    "About Section: Storytelling.",
                    "Skill Endorsement: Strategy.",
                    "Network Growth: Connection scripts."
                ]
            },
            {
                id: "portfolio-build",
                title: "Personal Portfolio Site",
                tagline: "Showcase Work",
                image: "/services/sub/prof_port_v2.webp",
                iconName: "Layout",
                description: "Prove your skills. We help you build a stunning digital portfolio that visually demonstrates your capabilities to potential employers.",
                features: [
                    "Case Studies: STAR method.",
                    "Visual Design: Stunning UI.",
                    "Live Demos: Interactive links.",
                    "Testimonials: Social proof."
                ]
            }
        ]
    },
    {
        id: "career",
        iconName: "Briefcase",
        title: "Direct Tech Career Mentorship",
        desc: "Accelerate your transition into tech with dynamic mock interview practices, personalized skill-gap roadmaps, and warm recruiter network connections.",
        benefit: "Elite Placement Pathways",
        example: "Securing senior developer placements with average salary hikes exceeding 45%.",
        image: "/services/ai_career_mentorship_3d.webp",
        details: {
            extendedDesc: "Career growth shouldn't be a guessing game. Our AI mentorship program analyzes your current skills and your career goals to create a step-by-step roadmap. With AI-driven mock interviews and instant feedback, you'll be ready to ace any opportunity that comes your way.",
            features: ["Personalized Roadmap", "AI Mock Interviews", "Skill Gap Analysis", "24/7 Advice"],
            visualMetaphor: "Career Compass"
        },
        subServices: [
            {
                id: "mock-interviews",
                title: "AI Mock Interviews",
                tagline: "Practice & Perfect",
                image: "/services/sub/car_mock.webp",
                iconName: "Users",
                description: "Face your fears. Practice with AI interviewers that ask role-specific questions and give you instant feedback on your answers and body language.",
                features: [
                    "Real-time Feedback: Improve answers.",
                    "Body Language: AI video analysis.",
                    "Role Specific: Tailored questions.",
                    "Confidence Score: Track progress."
                ]
            },
            {
                id: "learning-path",
                title: "Personalized Learning Path",
                tagline: "Structured Growth",
                image: "/services/sub/car_learn.webp",
                iconName: "BookOpen",
                description: "Know what to learn. We create personalized learning roadmaps based on your career goals, curating the best resources from around the web.",
                features: [
                    "Curated Courses: Best of web.",
                    "Skill Graph: Visual progress.",
                    "Project Ideas: Build to learn.",
                    "Certification: Exam prep."
                ]
            },
            {
                id: "mentorship",
                title: "1-on-1 Industry Mentorship",
                tagline: "Expert Guidance",
                image: "/services/sub/car_mentor.webp",
                iconName: "UserCheck",
                description: "Learn from the best. Connect with industry veterans who can guide your career decisions, review your work, and open doors to new opportunities.",
                features: [
                    "Industry Pros: FAANG mentors.",
                    "Salary Neg: Get paid more.",
                    "Resume Review: Human feedback.",
                    "Referrals: Internal job leads."
                ]
            }
        ]
    }
];
