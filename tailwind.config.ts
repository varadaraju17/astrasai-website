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
                void: "#05070E",
                obsidian: "#05070E",
                "obsidian-surface": "#0B101C",
                "obsidian-elevated": "#121A30",
                sapphire: "#3B82F6",
                "sapphire-light": "#60A5FA",
                "sapphire-ice": "#93C5FD",
                // Harmonized aliases for existing sub-pages
                "nebula-cyan": "#60A5FA",
                "nebula-purple": "#3B82F6",
                "hologram-cyan": "#60A5FA",
                "hologram-purple": "#3B82F6",
                "hologram-pink": "#93C5FD",
                "neon-cyan": "#60A5FA",
                "neon-purple": "#3B82F6",
                "laser-cyan": "#60A5FA",
                "laser-purple": "#3B82F6",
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
