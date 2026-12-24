import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Undo2 } from 'lucide-react';
import { RegionImage, pointIn } from '../../../components/RegionImage.jsx';
import { say } from '../../../lib/i18n.js';
import { Dock, Hint, SubmitButton, useDraft } from './Dock.jsx';

/** As many markers as there are spots; one tap more moves the oldest marker. */
export function HotspotInput({ question, onSubmit, draft }) {
  const ref = useRef(null);
  const [clicks, setClicks] = useState([]);
  const response = clicks.length ? { clicks } : null;
  useDraft(draft, () => response);
  const needed = question.hotspotCount || 1;
  const mark = (point) => setClicks((list) => [...list, point].slice(-needed));
  return (
    <>
      <Hint>{needed === 1 ? say('Tap the correct spot. Tap again to move your marker.') : say('Tap the {count} correct spots.', { count: needed })}</Hint>
      <RegionImage ref={ref} src={question.imageUrl} maxHeight="52vh" className="cursor-crosshair" onClick={(e) => mark(pointIn(ref.current, e))}
        onMark={mark} aria-label={say('The picture. The arrow keys move the aim, Enter marks a spot.')}>
        {clicks.map((c, i) => (
          <span key={i} className="anim-pop pointer-events-none absolute -ml-5 -mt-5 grid h-10 w-10 place-items-center rounded-full bg-wrong text-lg font-extrabold ring-4 ring-white" style={{ left: `${c.x}%`, top: `${c.y}%` }}>{i + 1}</span>
        ))}
      </RegionImage>
      <Dock><SubmitButton disabled={!response} onClick={() => onSubmit(response)}>{say('Submit')}{needed > 1 && ` (${clicks.length}/${needed})`}</SubmitButton></Dock>
    </>
  );
}

// What the drawing is stored with, so these stay the same when the theme changes.
const COLORS = ['#2b1a45', '#d61f37', '#1667d9', '#23851f', '#f5b400', '#f06a00', '#d6338a', '#7a4a21'];
const COLOR_NAMES = ['Black', 'Red', 'Blue', 'Green', 'Yellow', 'Orange', 'Pink', 'Brown'];
const SIZES = [2, 5, 10];
const SIZE_NAMES = ['Thin line', 'Medium line', 'Thick line'];
const MAX_STROKES = 60;
const MAX_POINTS = 300;
const MIN_MOVE = 0.4; // percent; finer detail than a finger can draw only makes the drawing slow to send
const round = (n) => Math.round(n * 10) / 10;

export function DrawingInput({ onSubmit, draft }) {
  const canvasRef = useRef(null);
  const strokes = useRef([]);
  const active = useRef(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(5);
  const [count, setCount] = useState(0);
  useDraft(draft, () => {
    const all = active.current ? [...strokes.current, active.current.stroke] : strokes.current;
    return all.length ? { strokes: all } : null;
  });

  /** Draws one stroke from point `from` on, so that moving a finger adds a line instead of repainting everything. */
  const paint = useCallback((s, from = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { clientWidth: w, clientHeight: h } = canvas;
    const at = ([x, y]) => [(x / 100) * w, (y / 100) * h];
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...at(s.points[from]));
    for (const p of s.points.slice(from)) ctx.lineTo(...at(p));
    ctx.stroke();
  }, []);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.clientWidth * scale;
    canvas.height = canvas.clientHeight * scale;
    canvas.getContext('2d').scale(scale, scale);
    strokes.current.forEach((s) => paint(s));
  }, [paint]);

  // A layout effect, because it is undone together with the canvas. Later is too late: the observer would still report the canvas shrinking to nothing.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(repaint);
    observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [repaint]);

  const pointAt = (e) => { const { x, y } = pointIn(canvasRef.current, e); return [round(x), round(y)]; };
  function begin(pointerId, point) {
    if (strokes.current.length >= MAX_STROKES) return;
    active.current = { pointerId, stroke: { color, size, points: [point] } };
    paint(active.current.stroke);
  }
  function finish() {
    strokes.current.push(active.current.stroke);
    active.current = null;
    setCount(strokes.current.length);
  }
  function down(e) {
    if (active.current) return; // a second finger does not draw
    e.currentTarget.setPointerCapture(e.pointerId);
    begin(e.pointerId, pointAt(e));
  }
  function move(e) {
    if (active.current?.pointerId !== e.pointerId) return;
    const { points } = active.current.stroke;
    const point = pointAt(e);
    const last = points[points.length - 1];
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < MIN_MOVE) return;
    points.push(point);
    paint(active.current.stroke, points.length - 2);
    if (points.length === MAX_POINTS) { finish(); begin(e.pointerId, point); } // a very long line goes on as the next stroke
  }
  function up(e) {
    if (active.current?.pointerId === e.pointerId) finish();
  }
  function keep(list) {
    strokes.current = list;
    setCount(list.length);
    repaint();
  }

  return (
    <>
      <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={say('Drawing area')}
        className="mx-auto block aspect-[4/3] w-full cursor-crosshair touch-none rounded-2xl bg-white" style={{ maxWidth: 'calc(46vh * 4 / 3)' }} />
      {/* White in both looks, like the sheet: these are its pens, and the first one is nearly black. */}
      <div className="paper flex justify-between rounded-2xl bg-white p-1">
        {COLORS.map((c, i) => (
          <button key={c} type="button" onClick={() => setColor(c)} aria-label={say(COLOR_NAMES[i])} aria-pressed={color === c} className="grid h-11 min-w-0 flex-1 place-items-center rounded-xl">
            <span className={clsx('h-7 w-7 rounded-full transition-transform', color === c && 'scale-110 ring-[3px] ring-primary ring-offset-2')} style={{ background: c }} />
          </button>
        ))}
      </div>
      <div className="paper flex items-center justify-between rounded-2xl bg-white p-1.5">
        <div className="flex sm:gap-1">
          {SIZES.map((s, i) => (
            <button key={s} type="button" onClick={() => setSize(s)} aria-label={say(SIZE_NAMES[i])} aria-pressed={size === s} className={clsx('btn-icon', size === s && 'bg-primary-soft ring-2 ring-inset ring-primary')}>
              <span className="rounded-full" style={{ width: s * 1.6 + 2, height: s * 1.6 + 2, background: color }} />
            </button>
          ))}
        </div>
        <div className="flex">
          <button type="button" onClick={() => keep(strokes.current.slice(0, -1))} disabled={!count} className="btn-ghost px-1.5 sm:px-3"><Undo2 className="h-5 w-5" aria-hidden />{say('Undo')}</button>
          <button type="button" onClick={() => keep([])} disabled={!count} className="btn-ghost px-1.5 sm:px-3">{say('Clear')}</button>
        </div>
      </div>
      {count >= MAX_STROKES && <Hint>{say('Out of ink! Undo something, or submit it as it is.')}</Hint>}
      <Dock><SubmitButton disabled={!count} onClick={() => onSubmit({ strokes: strokes.current })} /></Dock>
    </>
  );
}
