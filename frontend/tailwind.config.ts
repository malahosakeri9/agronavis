import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        agro: {
          50: '#f3f8f2',
          100: '#e2efe0',
          200: '#c5dfc2',
          300: '#98c794',
          400: '#65a761',
          500: '#3f873c',
          600: '#2e6b2c',
          700: '#255524',
          800: '#1f4520',
          900: '#1a381b',
        },
        harvest: {
          50: '#fdfaf1',
          100: '#faf1d8',
          200: '#f3dfb0',
          300: '#ebc77d',
          400: '#e0a947',
          500: '#d48d26',
          600: '#b8701d',
          700: '#945219',
        },
        earth: {
          50: '#f7f5f2',
          100: '#ece7e0',
          200: '#d9cfc1',
          700: '#5a4a3a',
          800: '#42362a',
          900: '#2d241c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
