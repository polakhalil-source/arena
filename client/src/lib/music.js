/* ----------------------------------------------------------------------------
 * Adaptive layered music engine (Web Audio API), procedural so it needs no
 * audio assets. Each state loops a real 4-chord progression (one bar each);
 * the pad glides between chords, a soft pluck arpeggiates the current chord,
 * a filtered-noise hat keeps the groove and a slow LFO keeps the filter alive.
 * Reacts to game state + intensity, supports ducking under SFX.
 *
 * To use real licensed tracks instead, swap this module for a Howler-based
 * crossfading loop player; the public API (start/setState/setIntensity/duck/
 * stinger/mute/stop) is intentionally small.
 * -------------------------------------------------------------------------- */

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI -> Hz

// 4-chord progressions (MIDI voicings, one bar each) + mix targets per state.
const STATES = {
  lobby: { // chill I–vi–IV–V, lofi lounge
    bpm: 88, cutoff: 950, pad: 0.42, arp: 0.30, sub: 0.24, hat: 0.10,
    prog: [
      [48, 55, 60, 64, 67], // Cmaj9
      [45, 52, 57, 60, 64], // Am7
      [41, 48, 53, 57, 60], // Fmaj7
      [43, 50, 55, 59, 62], // G6
    ],
  },
  question: { // focused minor loop, keeps moving
    bpm: 106, cutoff: 1300, pad: 0.40, arp: 0.46, sub: 0.32, hat: 0.20,
    prog: [
      [45, 52, 57, 60, 64], // Am7
      [41, 48, 53, 57, 60], // Fmaj7
      [48, 55, 60, 64, 67], // C
      [43, 50, 55, 59, 62], // G
    ],
  },
  countdown: { // urgent, darker, faster
    bpm: 138, cutoff: 1900, pad: 0.34, arp: 0.58, sub: 0.42, hat: 0.30,
    prog: [
      [44, 51, 56, 59, 63], // Abm-ish tension
      [44, 51, 56, 59, 63],
      [46, 53, 58, 61, 65],
      [43, 50, 55, 58, 62],
    ],
  },
  reveal: { // bright landing
    bpm: 118, cutoff: 1500, pad: 0.46, arp: 0.40, sub: 0.30, hat: 0.16,
    prog: [
      [48, 55, 60, 64, 67], // C
      [43, 50, 55, 59, 62], // G
      [45, 52, 57, 60, 64], // Am7
      [41, 48, 53, 57, 60], // F
    ],
  },
  victory: { // anthem I–V–vi–IV
    bpm: 126, cutoff: 2100, pad: 0.5, arp: 0.62, sub: 0.36, hat: 0.24,
    prog: [
      [48, 55, 60, 64, 67, 72], // C
      [43, 50, 55, 59, 62, 67], // G
      [45, 52, 57, 60, 64, 69], // Am
      [41, 48, 53, 57, 60, 65], // F
    ],
  },
  suddendeath: { // relentless minor
    bpm: 152, cutoff: 1800, pad: 0.36, arp: 0.62, sub: 0.44, hat: 0.32,
    prog: [
      [42, 49, 53, 56, 60],
      [42, 49, 53, 56, 60],
      [40, 47, 52, 55, 59],
      [43, 50, 55, 58, 62],
    ],
  },
};

const STEPS_PER_BAR = 8; // eighth notes in 4/4
const ACCENT = [1, 0.6, 0.8, 0.6, 0.9, 0.6, 0.8, 0.65]; // per-step velocity feel

class MusicEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.enabled = true;
    this.state = 'lobby';
    this.intensity = 0.4;
    this.nextNoteTime = 0;
    this.step = 0;
    this.chordIdx = 0;
    this.timer = null;
    this.padOscs = [];
  }

  _ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      const ctx = this.ctx;

      this.master = ctx.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(ctx.destination);

      this.duckGain = ctx.createGain();
      this.duckGain.gain.value = 1.0;
      this.duckGain.connect(this.master);

      // Pad chain: persistent oscillators -> gentle lowpass -> padGain -> duck
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 950;
      this.filter.Q.value = 0.9; // soft, no resonant whistle
      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0.4;
      this.filter.connect(this.padGain);
      this.padGain.connect(this.duckGain);

      // Slow LFO breathes the filter so the pad never sounds static
      this.lfo = ctx.createOscillator();
      this.lfo.frequency.value = 0.07;
      this.lfoGain = ctx.createGain();
      this.lfoGain.gain.value = 120;
      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.filter.frequency);
      this.lfo.start();

      // Sub bass
      this.subGain = ctx.createGain();
      this.subGain.gain.value = 0.26;
      this.subGain.connect(this.duckGain);
      this.subOsc = ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.value = NOTE(36);
      this.subOsc.connect(this.subGain);
      this.subOsc.start();

      // Pluck arp + hat buses
      this.arpGain = ctx.createGain();
      this.arpGain.gain.value = 0.4;
      this.arpGain.connect(this.duckGain);
      this.hatGain = ctx.createGain();
      this.hatGain.gain.value = 0.15;
      this.hatGain.connect(this.duckGain);

      // Shared noise buffer for hats
      const len = Math.round(ctx.sampleRate * 0.5);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;

      return true;
    } catch { return false; }
  }

  // Persistent pad oscillators; chord changes glide instead of rebuilding.
  _buildPad(chord) {
    const ctx = this.ctx;
    if (this.padOscs.length === 0) {
      chord.forEach((midi, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : i % 2 ? 'triangle' : 'sawtooth';
        osc.frequency.value = NOTE(midi);
        osc.detune.value = (i - chord.length / 2) * 3.5;
        const g = ctx.createGain();
        g.gain.value = (i % 2 ? 0.9 : 0.55) / (chord.length + 1); // saws quieter
        osc.connect(g); g.connect(this.filter);
        osc.start();
        this.padOscs.push(osc);
      });
      return;
    }
    this._glidePad(chord);
  }

  _glidePad(chord) {
    const t = this.ctx.currentTime;
    this.padOscs.forEach((osc, i) => {
      const midi = chord[i % chord.length] + (i >= chord.length ? 12 : 0);
      osc.frequency.setTargetAtTime(NOTE(midi), t, 0.09);
    });
    this.subOsc.frequency.setTargetAtTime(NOTE(chord[0] - 12), t, 0.15);
  }

  _scheduler() {
    if (!this.ctx) return;
    const cfg = STATES[this.state] || STATES.lobby;
    const secPerStep = 60 / (cfg.bpm * 2); // eighth notes
    while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
      const stepInBar = this.step % STEPS_PER_BAR;
      if (stepInBar === 0) {
        this.chordIdx = (this.chordIdx + 1) % cfg.prog.length;
        this._glidePad(cfg.prog[this.chordIdx]);
      }
      const chord = cfg.prog[this.chordIdx];
      // arp: chord tones one octave up, cycling upward
      const midi = chord[this.step % chord.length] + 12;
      this._pluck(NOTE(midi), this.nextNoteTime, secPerStep * 0.92, ACCENT[stepInBar]);
      // hat on off-beats
      if (stepInBar % 2 === 1) this._hat(this.nextNoteTime, stepInBar === 5 ? 1.25 : 1);
      this.step += 1;
      this.nextNoteTime += secPerStep;
    }
  }

  // Soft pluck: triangle + sine an octave below, fast decay — no square buzz.
  _pluck(freq, time, dur, accent = 1) {
    const ctx = this.ctx;
    const vel = (0.10 + 0.10 * this.intensity) * accent;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    let node = g;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = (this.step % 2 === 0 ? -0.3 : 0.3);
      g.connect(pan); node = pan;
    }
    node.connect(this.arpGain);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(time); osc.stop(time + dur + 0.02);
    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = freq / 2;
    const lg = ctx.createGain();
    lg.gain.value = 0.35;
    low.connect(lg); lg.connect(g);
    low.start(time); low.stop(time + dur + 0.02);
  }

  // Closed hat: short burst of highpassed noise.
  _hat(time, accent = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const g = ctx.createGain();
    const vel = 0.5 * accent * (0.4 + 0.6 * this.intensity);
    g.gain.setValueAtTime(vel, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
    src.connect(hp); hp.connect(g); g.connect(this.hatGain);
    src.start(time); src.stop(time + 0.05);
  }

  start() {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.started) return;
    this.started = true;
    const cfg = STATES[this.state] || STATES.lobby;
    this.chordIdx = 0;
    this._buildPad(cfg.prog[0]);
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    // fade music in gently — sits behind the SFX, never on top of them
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(this.master.gain.value, this.ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(this.enabled ? 0.38 : 0, this.ctx.currentTime + 2);
    this.timer = setInterval(() => this._scheduler(), 30);
    this.setState(this.state, true);
  }

  setState(state, force = false) {
    if (!STATES[state]) return;
    if (state === this.state && !force) return;
    this.state = state;
    if (!this.ctx || !this.started) return;
    const cfg = STATES[state];
    const t = this.ctx.currentTime;
    const ramp = 0.8;
    this.chordIdx = 0;
    this._glidePad(cfg.prog[0]);
    this.filter.frequency.setTargetAtTime(cfg.cutoff, t, ramp);
    this.padGain.gain.setTargetAtTime(cfg.pad, t, ramp);
    this.arpGain.gain.setTargetAtTime(cfg.arp * (0.4 + 0.6 * this.intensity), t, ramp);
    this.subGain.gain.setTargetAtTime(cfg.sub, t, ramp);
    this.hatGain.gain.setTargetAtTime(cfg.hat * (0.4 + 0.6 * this.intensity), t, ramp);
  }

  setIntensity(v) {
    this.intensity = Math.max(0, Math.min(1, v));
    if (!this.ctx || !this.started) return;
    const cfg = STATES[this.state] || STATES.lobby;
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(cfg.cutoff * (0.7 + 0.6 * this.intensity), t, 0.4);
    this.arpGain.gain.setTargetAtTime(cfg.arp * (0.4 + 0.6 * this.intensity), t, 0.4);
    this.hatGain.gain.setTargetAtTime(cfg.hat * (0.4 + 0.6 * this.intensity), t, 0.4);
  }

  // Briefly lower music so a SFX / announcer hit cuts through.
  duck(amount = 0.45, releaseMs = 450) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, t);
    this.duckGain.gain.linearRampToValueAtTime(amount, t + 0.04);
    this.duckGain.gain.linearRampToValueAtTime(1.0, t + 0.04 + releaseMs / 1000);
  }

  // A quick swell/hit, e.g. on reveal.
  stinger() {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    this.padGain.gain.cancelScheduledValues(t);
    this.padGain.gain.setValueAtTime(this.padGain.gain.value, t);
    this.padGain.gain.linearRampToValueAtTime(0.8, t + 0.05);
    this.padGain.gain.linearRampToValueAtTime((STATES[this.state] || STATES.lobby).pad, t + 0.9);
  }

  mute(on) {
    this.enabled = !on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.linearRampToValueAtTime(on ? 0 : 0.38, t + 0.3);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.linearRampToValueAtTime(0, t + 0.6);
    }
    this.started = false;
  }
}

export const music = new MusicEngine();
