/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0c0a1d', panel: '#15122b', panel2: '#1d1938', line: '#2c2750',
        fg: '#f2f0ff', muted: '#9d97c9',
        violet: { DEFAULT: '#8b5cf6', deep: '#7c3aed', soft: '#2a2050' }, coral: { DEFAULT: '#ff5c7a', soft: '#3a1f33' },
        aqua: { DEFAULT: '#35e0d0', soft: '#13343a' }, amber: { DEFAULT: '#ffc247', soft: '#3a3020' }, ok: { DEFAULT: '#3ddc97', soft: '#143428' },
      },
      fontFamily: { display: ['Unbounded', 'system-ui', 'sans-serif'], sans: ['Figtree', 'system-ui', 'sans-serif'] },
      borderRadius: { xl2: '1.25rem' },
      keyframes: { orbit: { to: { transform: 'rotate(360deg)' } }, pop: { from: { transform: 'scale(.96)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } } },
      animation: { orbit: 'orbit 14s linear infinite', pop: 'pop .18s ease-out' },
    },
  },
  plugins: [],
};
