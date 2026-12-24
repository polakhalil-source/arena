/** A player's drawing. Points are percentages of a 4:3 canvas, so the picture must be 4:3 too. */
export function Strokes({ strokes, className = '' }) {
  return (
    <svg viewBox="0 0 100 75" className={`block aspect-[4/3] w-full bg-white ${className}`} aria-hidden>
      {(strokes || []).map((s, i) => {
        const points = (s.points || []).map(([x, y]) => `${x},${(y * 0.75).toFixed(2)}`);
        if (points.length === 1) points.push(points[0]); // a single dot
        return <polyline key={i} points={points.join(' ')} stroke={s.color} strokeWidth={s.size * 0.3} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      })}
    </svg>
  );
}
