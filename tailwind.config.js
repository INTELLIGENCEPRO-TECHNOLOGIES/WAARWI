/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  // RTL variant: use `rtl:` prefix to apply styles only in RTL mode
  // e.g. `rtl:text-right` or `rtl:flex-row-reverse`
  variants: {
    extend: {
      margin: ['rtl', 'ltr'],
      padding: ['rtl', 'ltr'],
      textAlign: ['rtl', 'ltr'],
      flexDirection: ['rtl', 'ltr'],
      justifyContent: ['rtl', 'ltr'],
      alignItems: ['rtl', 'ltr'],
      translate: ['rtl', 'ltr'],
      left: ['rtl', 'ltr'],
      right: ['rtl', 'ltr'],
      start: ['rtl', 'ltr'],
      end: ['rtl', 'ltr'],
      border: ['rtl', 'ltr'],
      borderRadius: ['rtl', 'ltr'],
      space: ['rtl', 'ltr'],
      inset: ['rtl', 'ltr'],
    },
  },
  theme: {
    screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' },
    extend: {
      fontSize: {
        xs: ['var(--w-type-xs, 0.75rem)', { lineHeight: 'var(--w-line-xs, 1rem)' }],
        sm: ['var(--w-type-sm, 0.875rem)', { lineHeight: 'var(--w-line-sm, 1.25rem)' }],
        base: ['var(--w-type-base, 1rem)', { lineHeight: 'var(--w-line-base, 1.5rem)' }],
        xl: ['var(--w-type-xl, 1.25rem)', { lineHeight: 'var(--w-line-xl, 1.75rem)' }],
        kpi: ['clamp(1.75rem, 1.4rem + 1.8vw, 3rem)', { lineHeight: '1.1' }],
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#fafafa',
          100: '#f5f5f5',
          200: '#e5e5e5',
          300: '#d4d4d4',
          400: '#a3a3a3',
          500: '#737373',
          600: '#525252',
          700: '#404040',
          800: '#262626',
          900: '#171717',
          950: '#0a0a0a',
        },
        ink: {
          50:  '#fafafa',
          100: '#f5f5f5',
          200: '#e5e5e5',
          300: '#d4d4d4',
          400: '#a3a3a3',
          500: '#737373',
          600: '#525252',
          700: '#404040',
          800: '#262626',
          900: '#0a0a0a',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(0 0 0 / 0.03)',
        elevated: '0 4px 12px -4px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.03)',
        premium: '0 12px 40px -12px rgb(0 0 0 / 0.15), 0 4px 12px -4px rgb(0 0 0 / 0.05)',
        glow: '0 0 0 1px rgb(0 0 0 / 0.08)',
      },
      animation: {
        'slide-up': 'slideUp 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-down': 'slideDown 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        'sheet-up': 'sheetUp 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-in': 'fadeIn 0.2s ease-out',
        'scale-in': 'scaleIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-slow': 'pulseSlow 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        slideUp: {
          '0%': { transform: 'translateY(12px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        sheetUp: {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        scaleIn: {
          '0%': { transform: 'scale(0.96)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        pulseSlow: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.8' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
    },
  },
  plugins: [],
};
