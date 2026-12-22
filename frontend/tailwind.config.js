/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        reude: {
          orange: '#FF6F03',
          'orange-dark': '#E65A00',
          'orange-light': '#FFF3E8',
          charcoal: '#1F2937',
          bg: '#F3F4F6',
          white: '#FFFFFF',
          success: '#16A34A',
          info: '#2563EB',
          warning: '#D97706',
          error: '#DC2626',
        },
        primary: {
          DEFAULT: '#FF6F03',
          dark: '#E65A00',
          light: '#FFF3E8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
