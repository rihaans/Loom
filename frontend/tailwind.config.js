/** @type {import('tailwindcss').Config} */

// Every colour is a CSS variable holding RGB channels (see src/index.css), so
// the light and dark themes share one set of class names and Tailwind's
// opacity modifiers (`bg-accent/10`) keep working.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'), // page ground — warm ivory
        sunken: token('sunken'), // sidebar, wells
        surface: token('surface'), // cards
        ink: token('ink'), // primary text
        soft: token('soft'), // secondary text
        muted: token('muted'), // labels, metadata
        faint: token('faint'), // placeholders, disabled
        line: token('line'), // hairline borders
        'line-strong': token('line-strong'),
        accent: {
          DEFAULT: token('accent'), // clay — the only accent
          hover: token('accent-hover'),
          ink: token('accent-ink'), // text on accent
        },
        ok: token('ok'),
        warn: token('warn'),
        err: token('err'),
      },
      fontFamily: {
        serif: ['Newsreader', 'Iowan Old Style', 'Georgia', 'serif'],
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
      },
      boxShadow: {
        // Paper, not glass: a hairline lift and a long soft falloff.
        card: '0 1px 2px rgb(var(--shadow) / 0.04), 0 1px 1px rgb(var(--shadow) / 0.02)',
        raised: '0 1px 2px rgb(var(--shadow) / 0.05), 0 8px 24px -8px rgb(var(--shadow) / 0.10)',
        composer: '0 1px 2px rgb(var(--shadow) / 0.05), 0 12px 40px -12px rgb(var(--shadow) / 0.14)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        breathe: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.4s cubic-bezier(0.2, 0.7, 0.2, 1) both',
        breathe: 'breathe 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
