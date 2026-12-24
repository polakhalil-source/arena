// One audio context for music and effects. Browsers only allow sound after a tap, and phones
// suspend it again after a call or a screen lock, so every tap makes sure it is running.
const MUTE_KEY = 'arena-muted';

let ctx = null;
let output = null;
let muted = readMuted();

export function audioContext() {
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    ctx = new Context();
    output = ctx.createGain();
    output.gain.value = muted ? 0 : 1;
    output.connect(ctx.destination);
    if (muted) ctx.suspend().catch(() => {}); // it would start by itself
  }
  return ctx;
}

export const audioOutput = () => output;

export function wakeAudio() {
  if (ctx && !muted && ctx.state !== 'running') ctx.resume().catch(() => {});
}

export function sleepAudio() {
  if (ctx?.state === 'running') ctx.suspend().catch(() => {});
}

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

export const isMuted = () => muted;

/** Muted is switched off, not just silent: music nobody hears still costs a phone its battery. */
export function setMuted(on) {
  muted = on;
  try { localStorage.setItem(MUTE_KEY, on ? '1' : '0'); } catch { /* the choice just is not remembered */ }
  if (!output) return;
  output.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.05);
  if (on) setTimeout(() => { if (muted) sleepAudio(); }, 300); else wakeAudio();
}
