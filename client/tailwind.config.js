// Colours that are different in the dark look: index.css holds both values.
const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`;
// The same names as text, border or ring. On a dark surface these have to be lighter than as a background.
const tones = Object.fromEntries(['primary', 'brand', 'correct', 'wrong'].map((name) => [name, themed(`${name}-tone`)]));

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  // Hover styles stick after a tap on touch screens, so only apply them where a pointer can hover.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      screens: {
        // A laptop or projector: wide, with little height for its width.
        low: { raw: '(min-width: 1024px) and (max-height: 820px), (min-width: 1024px) and (min-aspect-ratio: 25/16)' },
        // A phone under the browser's own bars: every line counts.
        short: { raw: '(max-width: 639px) and (max-height: 670px)' },
        // A phone held sideways.
        flat: { raw: '(min-width: 560px) and (max-height: 480px)' },
      },
      colors: {
        // What a game stands on: violet, or nearly black in the dark look, until a result turns it green, red or brown ([data-tone] in index.css).
        stage: { DEFAULT: 'var(--stage)', plain: 'var(--stage-plain)' },
        // Pages outside a game: cards of `surface` on `page`, `mist` for quiet areas inside a card,
        // `raised` for what can be pressed or picked up.
        page: themed('page'),
        surface: themed('surface'),
        raised: themed('raised'),
        mist: themed('mist'),
        line: { DEFAULT: themed('line'), strong: themed('line-strong') },
        ink: { DEFAULT: themed('ink'), soft: themed('ink-soft') },
        brand: { DEFAULT: themed('brand'), soft: themed('brand-soft') },
        primary: { DEFAULT: themed('primary'), soft: themed('primary-soft') },
        correct: { DEFAULT: themed('correct'), soft: themed('correct-soft') },
        wrong: { DEFAULT: themed('wrong'), soft: themed('wrong-soft') },
        partly: '#954f00',
        gold: { DEFAULT: '#ffc21a', soft: themed('gold-soft') },
        silver: '#cfd6e4',
        bronze: '#e0a071',
        // The six answers, in order, the same in both looks.
        tile: { 0: '#d61f37', 1: '#1667d9', 2: '#ffc21a', 3: '#23851f', 4: '#0a7f86', 5: '#b5179e' },
      },
      // The answers' colours as a shape on a surface: gold is darker there, or nobody would see it on white.
      textColor: { ...tones, tile: Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, themed(`tile-${i}`)])) },
      borderColor: tones,
      ringColor: tones,
      ringOffsetColor: { DEFAULT: 'rgb(var(--surface))' },
      boxShadow: {
        // The darker bottom edge of everything that can be pressed, and what is left of it while pressed.
        edge: 'inset 0 -4px 0 rgb(0 0 0 / 0.2)',
        pressed: 'inset 0 -1px 0 rgb(0 0 0 / 0.2)',
        float: '0 12px 32px -8px rgb(27 10 58 / 0.45)',
      },
      fontFamily: {
        // Montserrat has no Arabic letters; Cairo fills those in and is only downloaded when they appear.
        display: ['"Montserrat Variable"', '"Cairo Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
