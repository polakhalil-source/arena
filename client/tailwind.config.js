/** @type {import('tailwindcss').Config} */
export default {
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
        // What a game stands on: violet, until a result turns it green or red ([data-tone] in index.css).
        stage: 'var(--stage)',
        brand: { DEFAULT: '#4a1a9e', soft: '#ede6fa' },
        // Light pages: white cards on `page`, `mist` for quiet areas inside a card.
        page: '#f4f1fa',
        mist: '#f1edf8',
        line: { DEFAULT: '#dcd3ea', strong: '#8b7fa0' },
        ink: { DEFAULT: '#2b1a45', soft: '#65597a' },
        primary: { DEFAULT: '#1667d9', soft: '#e3eefc' },
        correct: { DEFAULT: '#1a701e', soft: '#e1f4e0' },
        wrong: { DEFAULT: '#c81e35', soft: '#fde7ea' },
        partly: '#954f00',
        gold: { DEFAULT: '#ffc21a', soft: '#fff3cf' },
        silver: '#cfd6e4',
        bronze: '#e0a071',
        // The six answers, in order. The third tile is gold; `2` is its darker twin for a shape on white.
        tile: { 0: '#d61f37', 1: '#1667d9', 2: '#c77700', 3: '#23851f', 4: '#0a7f86', 5: '#b5179e' },
      },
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
