import type { Config } from "tailwindcss";

const config: Config = {
    content: [
        "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
        "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
        extend: {
            colors: {
                void: "#FFFFFF",
                obsidian: "#FFFFFF",
                "obsidian-surface": "#F8FAFC",
                "obsidian-elevated": "#F3F5FA",
                sapphire: "#2563EB",
                "sapphire-light": "#4F46E5",
                "sapphire-ice": "#E0E7FF",
                // Harmonized aliases for existing sub-pages
                "nebula-cyan": "#0891B2",
                "nebula-purple": "#4F46E5",
                "hologram-cyan": "#0891B2",
                "hologram-purple": "#4F46E5",
                "hologram-pink": "#DB2777",
                "neon-cyan": "#0891B2",
                "neon-purple": "#4F46E5",
                "laser-cyan": "#0891B2",
                "laser-purple": "#4F46E5",
            },
            fontFamily: {
                display: ["'Inter'", "system-ui", "sans-serif"],
                body: ["'Inter'", "system-ui", "sans-serif"],
                mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
            },
            backgroundImage: {
                "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
                "gradient-conic":
                    "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
            },
        },
    },
    plugins: [],
};
export default config;
