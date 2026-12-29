import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/content/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        void: '#EFF5F7',
        obsidian: '#07212B',
        'obsidian-surface': '#E7F0F3',
        'obsidian-elevated': '#FFFFFF',
        petrol: '#07212B',
        'petrol-deep': '#051A22',
        teal: {
          brand: '#0C7C92',
          bright: '#18C4D8',
        },
        brass: '#C97A1B',
        sapphire: '#0C7C92',
        'sapphire-light': '#0A6B7E',
        'sapphire-ice': '#18C4D8',
        // Harmonized aliases for existing sub-pages
        'nebula-cyan': '#0C7C92',
        'nebula-purple': '#07212B',
        'hologram-cyan': '#0C7C92',
        'hologram-purple': '#0A6B7E',
        'hologram-pink': '#C97A1B',
        'neon-cyan': '#18C4D8',
        'neon-purple': '#0C7C92',
        'laser-cyan': '#18C4D8',
        'laser-purple': '#0C7C92',
      },
      fontFamily: {
        display: ["'Inter'", 'system-ui', 'sans-serif'],
        body: ["'Inter'", 'system-ui', 'sans-serif'],
        editorial: ["'Iowan Old Style'", "'Palatino Linotype'", 'Georgia', 'serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'monospace'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
    },
  },
  plugins: [],
};
export default config;
