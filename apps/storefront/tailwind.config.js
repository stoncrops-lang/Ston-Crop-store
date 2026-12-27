/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/shared/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      screens: {
        // the final scene of the story: panel beside the shirt, or below it on upright and small screens
        beside: { raw: '(min-width: 1024px) and (orientation: landscape), (orientation: landscape) and (max-height: 540px)' },
        // phones with little height, for example with the browser's own bars showing
        short: { raw: '(max-width: 1023px) and (max-height: 760px)' },
        tiny: { raw: '(orientation: portrait) and (max-height: 600px)' },
        flat: { raw: '(orientation: landscape) and (max-height: 540px)' },
      },
      colors: {
        // concrete: the ground the box lands on
        cream: { 50: '#F6F6F4', 100: '#EEEEEB', 200: '#E3E2DE', 300: '#D0CFCA', 400: '#A9A7A1' },
        obsidian: { 950: '#121214', 900: '#1A1A1D', 800: '#242428', 700: '#38383D', 600: '#505057', 500: '#63636B', 400: '#74747C' },
        // thread: the red of the embroidery
        burgundy: { 50: '#FCF0F0', 100: '#F7DBDC', 300: '#EFA3A6', 400: '#DD6469', 500: '#C4323A', 600: '#B3232B', 700: '#A81C24', 800: '#86141B', 900: '#5C0D12', 950: '#33070A' },
      },
      fontFamily: {
        sans: ['var(--font-archivo)', 'system-ui', 'sans-serif'],
        heading: ['var(--font-archivo)', 'system-ui', 'sans-serif'],
      },
      letterSpacing: {
        widest: '0.22em',
        ultra: '0.35em',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.25s ease-out',
        'pulse-subtle': 'pulseSubtle 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
