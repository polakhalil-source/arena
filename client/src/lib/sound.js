import { Howl, Howler } from 'howler';
import { SFX } from './sfx-data.js';
import { music } from './music.js';

const howls = {};
let enabled = true;

// SFX that should duck the music bed so they cut through.
const DUCKERS = { reveal: [0.4, 600], success: [0.35, 700], fail: [0.4, 600], fanfare: [0.3, 1200], cheer: [0.45, 900], applause: [0.4, 1300] };

function get(name) {
  if (!howls[name] && SFX[name]) {
    howls[name] = new Howl({ src: [SFX[name]], format: ['wav'], preload: true, html5: false });
  }
  return howls[name];
}

export const sound = {
  enabled() { return enabled; },
  toggle(on) {
    enabled = on === undefined ? !enabled : !!on;
    Howler.mute(!enabled);
    music.mute(!enabled);
    return enabled;
  },
  unlock() {
    try { if (Howler.ctx && Howler.ctx.state === 'suspended') Howler.ctx.resume(); } catch { /* */ }
    try { music.start(); } catch { /* */ }
  },
  // pan: -1 (left) .. 1 (right) for simple spatial placement.
  play(name, { volume = 1, rate = 1, pan = 0 } = {}) {
    if (!enabled) return;
    const h = get(name);
    if (!h) return;
    try {
      const id = h.play();
      if (volume !== 1) h.volume(volume, id);
      if (rate !== 1) h.rate(rate, id);
      if (pan && h.stereo) h.stereo(Math.max(-1, Math.min(1, pan)), id);
      const d = DUCKERS[name];
      if (d) music.duck(d[0], d[1]);
    } catch { /* */ }
  },
};

if (typeof window !== 'undefined') {
  const unlock = () => { sound.unlock(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}
