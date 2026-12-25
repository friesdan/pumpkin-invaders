// All sound is synthesised with Web Audio. Nothing is created until the first tap unlocks it.
import { load, save } from './util.js';

const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = { Dm: [50, 53, 57], Gm: [55, 58, 62], Bb: [58, 62, 65], A: [57, 61, 64] };

// Moonlight Waltz: 3/4, six 8th-note steps per bar, eight bars. [midi, length in steps]
const WCH = ['Dm', 'Dm', 'Gm', 'Dm', 'Bb', 'Gm', 'A', 'Dm'].map((k) => CH[k]);
const WMEL = { 0: [69, 2], 2: [74, 1], 3: [77, 1], 4: [76, 2], 6: [74, 3], 9: [73, 3], 12: [70, 2], 14: [74, 1], 15: [77, 1],
  18: [76, 2], 20: [74, 1], 21: [73, 1], 22: [74, 2], 24: [77, 2], 26: [74, 1], 27: [70, 1], 28: [74, 2],
  30: [67, 2], 32: [70, 2], 34: [74, 2], 36: [73, 3], 39: [76, 3], 42: [77, 1], 43: [76, 1], 44: [74, 4] };

// Jack's Jig: 4/4, eight 8th-note steps per bar, four bars.
const BCH = ['Dm', 'Dm', 'Bb', 'A'].map((k) => CH[k]);
const BROOT = [38, 38, 34, 33];
const BMEL = { 0: [62, 1], 1: [65, 1], 2: [64, 1], 3: [62, 1], 4: [57, 2], 8: [62, 1], 9: [65, 1], 10: [64, 1], 11: [62, 1], 12: [58, 2],
  16: [58, 1], 17: [62, 1], 18: [60, 1], 19: [58, 1], 20: [65, 2], 22: [64, 1], 23: [62, 1], 24: [61, 3], 27: [64, 1], 28: [62, 2], 30: [61, 2] };

const SONGS = {
  waltz: {
    bpm: 152, sub: 2, perBar: 6, len: 48,
    play(a, s, t, I) {
      const spb = 60 / a.song.bpm / a.song.sub;
      const bar = Math.floor(s / 6) % 8, beat = s % 6, ch = WCH[bar];
      if (beat === 0) {
        a.bass(N(ch[0] - 12), t, 0.55, 0.42);
        a.pad(ch.map((n) => N(n)), t, spb * 6, 0.035);
        a.kick(t, 0.4);
      }
      if (I >= 1 && (beat === 2 || beat === 4)) for (const n of ch) a.pizz(N(n), t, 0.15, 0.13);
      const m = WMEL[s];
      if (m) a.bell(N(m[0]), t, m[1] * spb * 1.6, 0.26);
      if (I >= 1 && (beat === 2 || beat === 4)) a.tick(t, 0.12);
      if (I >= 2) {
        if (beat === 2 || beat === 4) a.snare(t, 0.1);
        a.shaker(t, beat % 2 ? 0.025 : 0.045);
        if (beat !== 0) a.pluck(N(ch[beat % 3] + 12), t, 0.2, 0.055);
      }
    },
  },
  boss: {
    bpm: 158, sub: 2, perBar: 8, len: 32,
    play(a, s, t, I) {
      const spb = 60 / a.song.bpm / a.song.sub;
      const bar = Math.floor(s / 8) % 4, beat = s % 8;
      const root = BROOT[bar];
      if (beat === 0) a.pad(BCH[bar].map((n) => N(n)), t, spb * 8, 0.05);
      a.bass(N(beat === 5 ? root + 12 : root), t, beat === 5 ? 0.12 : 0.16, beat % 2 ? 0.3 : 0.42);
      const m = BMEL[s];
      if (m) a.lead(N(m[0]), t, m[1] * spb * 0.95, 0.16);
      if (beat === 0 || beat === 4 || (I >= 2 && beat === 6)) a.kick(t, 0.6);
      if (beat === 2 || beat === 6) a.snare(t, 0.2);
      if (I >= 1) a.shaker(t, beat % 2 ? 0.03 : 0.06);
      if (I >= 2 && beat === 7) a.tom(t, 0.25);
    },
  },
};

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = !!load('pi_mute', false);
    this.song = null;
    this.songName = '';
    this.step = 0;
    this.nextT = 0;
    this.timer = 0;
    this.paused = false;
    this.intensity = 1;
    this.last = {};
    this.hum = null;
  }

  /** Must be called from a user gesture (pointerup / click / keydown). Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch (e) {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 5;
      this.comp.connect(this.master);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.comp);
      this.duck = c.createGain();
      this.duck.gain.value = 1;
      this.duckLP = c.createBiquadFilter();
      this.duckLP.type = 'lowpass';
      this.duckLP.frequency.value = 16000;
      this.music = c.createGain();
      this.music.gain.value = 0.62;
      this.music.connect(this.duckLP);
      this.duckLP.connect(this.duck);
      this.duck.connect(this.comp);
      // shared noise buffer
      const len = Math.floor(c.sampleRate * 1.2);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (navigator.audioSession) {
        try {
          navigator.audioSession.type = 'playback'; // keep playing with the silent switch on (Safari 16.4+)
        } catch (e) {
          /* ignore */
        }
      }
      if (this.wantSong) this.play(this.wantSong, this.intensity);
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {});
  }

  get on() {
    return !!this.ctx && this.ctx.state === 'running';
  }
  setMuted(m) {
    this.muted = !!m;
    save('pi_mute', this.muted);
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }
  suspend() {
    this.paused = true;
    this.stopHum();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
  resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.ctx && this.song) this.nextT = Math.max(this.nextT, this.ctx.currentTime + 0.05);
  }
  /** Push the music underwater during slow motion. */
  slow(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duckLP.frequency.setTargetAtTime(on ? 520 : 16000, t, on ? 0.05 : 0.25);
    this.duck.gain.setTargetAtTime(on ? 0.6 : 1, t, 0.08);
  }

  play(name, intensity = 1) {
    this.intensity = intensity;
    this.wantSong = name;
    if (!this.ctx) return;
    if (this.songName !== name) {
      this.songName = name;
      this.song = SONGS[name] || null;
      this.step = 0;
      this.nextT = this.ctx.currentTime + 0.08;
    }
    if (this.song && !this.timer) this.timer = setInterval(() => this.pump(), 30);
  }
  stopMusic() {
    this.songName = '';
    this.song = null;
    this.wantSong = '';
  }
  pump() {
    if (!this.ctx || !this.song || this.paused || this.ctx.state !== 'running') return;
    const spb = 60 / this.song.bpm / this.song.sub;
    while (this.nextT < this.ctx.currentTime + 0.16) {
      this.song.play(this, this.step, this.nextT, this.intensity);
      this.step = (this.step + 1) % this.song.len;
      this.nextT += spb;
    }
  }

  // ---------------------------------------------------------------- instruments
  voice(type, freq, t, dur, vol, o = {}) {
    if (!this.ctx) return;
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.glide), t + dur * (o.glideAt || 1));
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib;
      lg.gain.value = freq * 0.018;
      l.connect(lg); lg.connect(osc.frequency);
      l.start(t); l.stop(t + dur + 0.05);
    }
    let node = osc;
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.type = o.hp ? 'highpass' : 'lowpass';
      f.Q.value = o.q || 0.7;
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.lpTo), t + dur);
      osc.connect(f); node = f;
    }
    node.connect(g);
    g.connect(o.bus || this.sfx);
    const a = o.a || 0.004, v = Math.max(0.0002, vol);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) g.gain.setValueAtTime(v, t + dur * o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  noise(t, dur, vol, o = {}) {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    let node = s;
    if (o.f) {
      const f = c.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.Q.value = o.q || 0.8;
      f.frequency.setValueAtTime(o.f, t);
      if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur);
      s.connect(f); node = f;
    }
    node.connect(g); g.connect(o.bus || this.sfx);
    const v = Math.max(0.0002, vol);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + (o.a || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // throttle a named effect so fifty pumpkins bursting at once do not clip
  ok(name, gap) {
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t;
    return true;
  }
  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // music voices
  bass(f, t, d, v) { this.voice('triangle', f, t, d, v, { bus: this.music, lp: 520, a: 0.006 }); this.voice('square', f, t, d * 0.5, v * 0.18, { bus: this.music, lp: 260 }); }
  pizz(f, t, d, v) { this.voice('sawtooth', f, t, d, v, { bus: this.music, lp: 1500, lpTo: 300 }); }
  bell(f, t, d, v) { this.voice('sine', f, t, d, v, { bus: this.music }); this.voice('sine', f * 3.02, t, d * 0.35, v * 0.16, { bus: this.music }); this.voice('triangle', f * 2, t, d * 0.5, v * 0.07, { bus: this.music }); }
  lead(f, t, d, v) { this.voice('sawtooth', f, t, d, v, { bus: this.music, lp: 1700, vib: 5.5, a: 0.02, hold: 0.7 }); }
  pluck(f, t, d, v) { this.voice('triangle', f, t, d, v, { bus: this.music, lp: 2600, lpTo: 700 }); }
  pad(fs, t, d, v) {
    for (const f of fs) {
      this.voice('sawtooth', f, t, d, v, { bus: this.music, lp: 700, a: 0.25, detune: -7 });
      this.voice('sawtooth', f, t, d, v, { bus: this.music, lp: 700, a: 0.25, detune: 7 });
    }
  }
  kick(t, v) { this.voice('sine', 150, t, 0.2, v, { bus: this.music, glide: 44, glideAt: 0.7 }); this.noise(t, 0.02, v * 0.25, { f: 1800, bus: this.music }); }
  snare(t, v) { this.noise(t, 0.14, v, { f: 1900, q: 0.5, type: 'bandpass', bus: this.music }); this.voice('triangle', 210, t, 0.08, v * 0.5, { bus: this.music, glide: 150 }); }
  tick(t, v) { this.voice('square', 900, t, 0.035, v * 0.4, { bus: this.music, lp: 2400 }); }
  shaker(t, v) { this.noise(t, 0.045, v, { f: 6200, type: 'highpass', bus: this.music }); }
  tom(t, v) { this.voice('sine', 190, t, 0.18, v, { bus: this.music, glide: 90, glideAt: 0.8 }); }

  // ---------------------------------------------------------------- game effects
  shot() {
    if (!this.on || !this.ok('shot', 0.05)) return;
    const t = this.now(), r = 0.94 + Math.random() * 0.12;
    this.voice('square', 900 * r, t, 0.07, 0.09, { glide: 240, lp: 2600, lpTo: 700 });
    this.noise(t, 0.035, 0.07, { f: 3600, type: 'highpass' });
  }
  carve(stage) {
    if (!this.on) return;
    const t = this.now();
    this.voice('sine', stage >= 2 ? 196 : 262, t, 0.1, 0.3, { glide: 84, glideAt: 0.8 });
    this.noise(t, 0.07, 0.24, { f: 2900, fTo: 900, q: 1.4 });
    if (stage >= 2) this.noise(t + 0.02, 0.12, 0.16, { f: 700, fTo: 260, type: 'lowpass' });
  }
  burst(combo) {
    if (!this.on || !this.ok('burst', 0.035)) return;
    const t = this.now();
    this.noise(t, 0.3, 0.42, { f: 2800, fTo: 170, type: 'lowpass' });
    this.voice('sine', 128, t, 0.24, 0.46, { glide: 40, glideAt: 0.75 });
    const semi = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(combo, 10)];
    this.voice('triangle', 523 * Math.pow(2, semi / 12), t + 0.01, 0.2, 0.16);
    this.voice('sine', 1046 * Math.pow(2, semi / 12), t + 0.01, 0.12, 0.07);
  }
  pop() {
    if (!this.on || !this.ok('pop', 0.04)) return;
    const t = this.now();
    this.noise(t, 0.05, 0.14, { f: 2400, type: 'highpass' });
    this.voice('sine', 720, t, 0.06, 0.12, { glide: 300 });
  }
  hurt() {
    if (!this.on) return;
    const t = this.now();
    this.voice('sawtooth', 190, t, 0.36, 0.26, { glide: 52, lp: 950, lpTo: 180 });
    this.noise(t, 0.26, 0.24, { f: 520, fTo: 140, type: 'bandpass', q: 0.6 });
  }
  power() {
    if (!this.on) return;
    const t = this.now();
    [74, 78, 81, 86].forEach((m, i) => this.voice('triangle', N(m), t + i * 0.07, 0.22, 0.14));
    this.noise(t + 0.1, 0.3, 0.05, { f: 7000, type: 'highpass' });
  }
  token() {
    if (!this.on || !this.ok('token', 0.08)) return;
    this.voice('triangle', 1250, this.now(), 0.09, 0.08, { glide: 1900 });
  }
  chirp() {
    if (!this.on) return;
    const t = this.now();
    this.voice('sine', 1500, t, 0.07, 0.1, { glide: 2400 });
    this.voice('sine', 1300, t + 0.1, 0.07, 0.1, { glide: 2200 });
  }
  screech() {
    if (!this.on) return;
    const t = this.now();
    this.voice('sine', 3400, t, 0.6, 0.2, { glide: 760, glideAt: 0.8, vib: 26 });
    this.voice('sine', 3404, t, 0.6, 0.14, { glide: 752, glideAt: 0.8, vib: 31 });
    this.noise(t, 0.7, 0.2, { f: 260, fTo: 2600, type: 'bandpass', a: 0.25 });
    this.voice('sine', 84, t + 0.12, 0.5, 0.42, { glide: 30, glideAt: 0.7 });
  }
  roar() {
    if (!this.on) return;
    const t = this.now();
    this.voice('sawtooth', 82, t, 1.1, 0.26, { glide: 50, lp: 520, lpTo: 170, a: 0.08, detune: -12 });
    this.voice('sawtooth', 82, t, 1.1, 0.26, { glide: 50, lp: 520, lpTo: 170, a: 0.08, detune: 14 });
    this.noise(t, 1.0, 0.16, { f: 340, type: 'lowpass', a: 0.1 });
  }
  whoosh() {
    if (!this.on) return;
    const t = this.now();
    this.noise(t, 0.55, 0.2, { f: 320, fTo: 2400, type: 'bandpass', a: 0.2 });
    this.noise(t + 0.2, 0.5, 0.14, { f: 2200, fTo: 300, type: 'bandpass', a: 0.05 });
  }
  clear() {
    if (!this.on) return;
    const t = this.now();
    [74, 77, 81, 86, 89].forEach((m, i) => this.voice('triangle', N(m), t + i * 0.09, 0.3, 0.14));
    [62, 65, 69, 74].forEach((m) => this.voice('sawtooth', N(m), t + 0.42, 1.1, 0.05, { lp: 1500, a: 0.05 }));
  }
  gameOver() {
    if (!this.on) return;
    const t = this.now();
    [74, 72, 70, 69, 62].forEach((m, i) => this.bell(N(m), t + i * 0.24, 0.7, 0.24));
  }
  bossDie() {
    if (!this.on) return;
    const t = this.now();
    this.noise(t, 1.4, 0.5, { f: 3200, fTo: 70, type: 'lowpass' });
    this.voice('sine', 64, t, 1.1, 0.5, { glide: 24, glideAt: 0.6 });
    for (let i = 0; i < 5; i++) this.noise(t + 0.15 + Math.random() * 0.9, 0.12, 0.2, { f: 900 + Math.random() * 1800, q: 1.5 });
    [74, 81, 86].forEach((m, i) => this.bell(N(m), t + 0.9 + i * 0.12, 0.9, 0.18));
  }
  ui() {
    if (!this.on) return;
    this.voice('triangle', 880, this.now(), 0.05, 0.1);
  }
  laserHum(on) {
    if (!this.ctx) return;
    if (on && !this.hum && this.ctx.state === 'running') {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = 96;
      f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 3;
      g.gain.value = 0.0001;
      o.connect(f); f.connect(g); g.connect(this.sfx);
      o.start();
      g.gain.setTargetAtTime(0.07, c.currentTime, 0.05);
      this.hum = { o, g };
    } else if (!on && this.hum) {
      this.stopHum();
    }
  }
  stopHum() {
    if (!this.hum || !this.ctx) return;
    const h = this.hum;
    this.hum = null;
    try {
      h.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      h.o.stop(this.ctx.currentTime + 0.3);
    } catch (e) {
      /* ignore */
    }
  }
}
export { N };
