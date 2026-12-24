import { forwardRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { useRetry } from '../hooks/useRetry.js';
import { say } from '../lib/i18n.js';

const STEP = 4; // percent
const ARROWS = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const inside = (percent) => Math.max(0, Math.min(100, percent));

/**
 * A picture with things placed on it by percentage (hotspot regions, taps). The wrapper is
 * always exactly as big as the visible picture: letterboxing around it would shift every
 * position, by a different amount on every screen size.
 * `onMark` makes it work without a pointer: the arrow keys move an aim, Enter marks that spot.
 */
export const RegionImage = forwardRef(function RegionImage({ src, maxHeight = '60vh', onMark, children, className = '', ...rest }, ref) {
  const [state, setState] = useState({ src, status: 'loading' });
  const [aim, setAim] = useState(null);
  const status = state.src === src ? state.status : 'loading';
  const tries = useRetry(status === 'failed');

  function onKeyDown(e) {
    const at = aim || { x: 50, y: 50 };
    const move = ARROWS[e.key];
    if (move) setAim({ x: inside(at.x + move[0]), y: inside(at.y + move[1]) });
    else if (e.key === 'Enter' || e.key === ' ') onMark(at);
    else return;
    e.preventDefault();
  }
  const keys = onMark && { role: 'application', tabIndex: 0, onKeyDown, onBlur: () => setAim(null) };
  return (
    <div className="text-center">
      {status !== 'ready' && (
        <p role="status" className="hint grid h-40 place-items-center rounded-xl bg-mist p-4">
          {status === 'loading' ? say('Loading the picture…') : say('The picture could not be loaded.')}
        </p>
      )}
      <div ref={ref} className={`relative max-w-full select-none align-top ${status === 'ready' ? 'inline-block' : 'hidden'} ${className}`} {...keys} {...rest}>
        <img key={tries} src={src} alt="" draggable={false} className="block h-auto w-auto max-w-full rounded-xl bg-white" style={{ maxHeight }}
          onLoad={() => setState({ src, status: 'ready' })} onError={() => setState({ src, status: 'failed' })} />
        {children}
        {aim && <Crosshair className="pointer-events-none absolute -ml-5 -mt-5 h-10 w-10 rounded-full bg-white p-1 paper" style={{ left: `${aim.x}%`, top: `${aim.y}%` }} aria-hidden />}
      </div>
    </div>
  );
});

/** Where a pointer event landed on it, in percent. */
export function pointIn(node, e) {
  const box = node.getBoundingClientRect();
  const percent = (value, from, size) => inside(((value - from) / size) * 100);
  return { x: percent(e.clientX, box.left, box.width), y: percent(e.clientY, box.top, box.height) };
}

/** The picture is the same in both looks, and so is the frame on it. The thin white line keeps it visible on a dark picture. */
export function Region({ region, label, className = 'border-correct bg-correct/25' }) {
  return (
    <div className={`paper pointer-events-none absolute rounded border-4 ring-2 ring-white/80 ${className}`} style={{ left: `${region.x}%`, top: `${region.y}%`, width: `${region.w}%`, height: `${region.h}%` }}>
      {label && <span dir="auto" className="absolute right-0 top-0 rounded-bl bg-correct px-1.5 text-sm font-bold text-white">{label}</span>}
    </div>
  );
}
