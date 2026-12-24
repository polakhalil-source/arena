const SHAPES = [
  <path d="M12 3 22 21H2z" />,
  <path d="M12 1.5 22.5 12 12 22.5 1.5 12z" />,
  <circle cx="12" cy="12" r="10" />,
  <path d="M3 3h18v18H3z" />,
  <path d="M12 2.1 14.9 8.9 22.3 9.6 16.8 14.4 18.3 21.6 12 17.9 5.7 21.6 7.2 14.4 1.7 9.6 9.1 8.9z" />,
  <path d="M22.4 12 17.2 21 6.8 21 1.6 12 6.8 3 17.2 3z" />,
];

/** The shape that belongs to an answer colour (.choice-0 to .choice-5): nobody has to tell answers apart by colour. */
export function Shape({ index, className = 'h-6 w-6' }) {
  return <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>{SHAPES[index % SHAPES.length]}</svg>;
}
