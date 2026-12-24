import { audioContext, audioOutput } from './audio.js';
import { music } from './music.js';

const NAMES = ['tick', 'pop', 'lock', 'join', 'success', 'fail', 'reveal', 'whoosh', 'fanfare', 'cheer', 'applause', 'heartbeat'];
// Effects that briefly push the music down so they cut through: [music level, release ms].
const DUCKERS = { reveal: [0.4, 600], success: [0.35, 700], fail: [0.4, 600], fanfare: [0.3, 1200], cheer: [0.45, 900], applause: [0.4, 1300] };

const buffers = new Map();
let loading = null;

async function load(name) {
  const res = await fetch(`/sounds/${name}.mp3`);
  if (!res.ok) return;
  const data = await res.arrayBuffer();
  // The callback form still works on older iPhones that have no promise version.
  buffers.set(name, await new Promise((resolve, reject) => { audioContext().decodeAudioData(data, resolve, reject); }));
}

export const sound = {
  /** Fetches the effects (about 77 KB in all). A missing one is silent, never an error. */
  preload() {
    if (!audioContext()) return;
    loading ||= Promise.allSettled(NAMES.map(load));
  },
  play(name, { volume = 1, rate = 1 } = {}) {
    const ctx = audioContext();
    const buffer = buffers.get(name);
    if (!buffer || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(audioOutput());
    source.start();
    const duck = DUCKERS[name];
    if (duck) music.duck(...duck);
  },
};
