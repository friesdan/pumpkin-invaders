// All sound is synthesised with Web Audio: a little spooky tracker for the
// music and one-shot voices for effects. Nothing starts before the first tap.
import { SAVE_MUTE } from './config.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// --- the tune (D minor, harpsichord-ish lead over a bouncing octave bass) ---
const GAME_ROOTS = [38, 38, 34, 33, 38, 41, 31, 33];
const GAME_LEAD = [
  [74, 0, 0, 69, 74, 0, 77, 0, 76, 0, 74, 0, 69, 0, 0, 0],
  [74, 0, 0, 69, 74, 0, 77, 0, 81, 0, 79, 0, 77, 0, 76, 0],
  [77, 0, 0, 74, 77, 0, 82, 0, 81, 0, 77, 0, 74, 0, 0, 0],
  [76, 0, 0, 73, 76, 0, 81, 0, 79, 0, 76, 0, 73, 0, 76, 0],
  [86, 0, 0, 81, 86, 0, 84, 0, 81, 0, 77, 0, 74, 0, 0, 0],
  [84, 0, 0, 81, 84, 0, 81, 0, 77, 0, 81, 0, 84, 0, 0, 0],
  [82, 0, 0, 79, 82, 0, 86, 0, 84, 0, 82, 0, 79, 0, 0, 0],
  [81, 0, 80, 81, 85, 0, 88, 0, 85, 0, 81, 0, 76, 0, 73, 0],
];
const GAME_PAD = [[62, 65, 69], [62, 65, 69], [58, 62, 65], [57, 61, 64], [62, 65, 69], [60, 65, 69], [58, 62, 67], [57, 61, 64]];
const BOSS_ROOTS = [38, 38, 39, 38, 38, 38, 41, 40];
const BOSS_LEAD = [
  [74, 0, 0, 74, 80, 0, 81, 0, 0, 0, 74, 0, 77, 0, 76, 0],
  [74, 0, 0, 74, 80, 0, 81, 0, 0, 0, 86, 0, 85, 0, 81, 0],
  [75, 0, 0, 75, 81, 0, 82, 0, 0, 0, 75, 0, 78, 0, 77, 0],
  [74, 0, 73, 74, 77, 0, 81, 0, 80, 0, 77, 0, 74, 0, 0, 0],
  [74, 0, 0, 74, 80, 0, 81, 0, 0, 0, 74, 0, 77, 0, 76, 0],
  [86, 0, 0, 86, 85, 0, 81, 0, 0, 0, 80, 0, 81, 0, 74, 0],
  [77, 0, 0, 77, 81, 0, 84, 0, 0, 0, 77, 0, 81, 0, 80, 0],
  [76, 0, 0, 76, 80, 0, 83, 0, 86, 0, 83, 0, 80, 0, 76, 0],
];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem(SAVE_MUTE) === '1'; } catch (e) { /* private mode */ }
    this.mode = 'off';
    this.step = 0;
    this.nextT = 0;
    this.stepDur = 0.125;
    this.lastShoot = 0;
    this.lastHit = 0;
    this.lastPick = 0;
    this.laserOn = false;
    this.queue = [];
  }

  get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  // Must be called from inside a tap / key handler (a finger LIFTING counts
  // as a tap on iPhone; a finger landing does not).
  unlock() {
    if (!this.ctx) this._init();
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      try {
        const p = this.ctx.resume();
        if (p && p.then) p.then(() => this._flush(), () => {});
      } catch (e) { /* ignore */ }
    } else {
      this._flush();
    }
  }

  // run fn as soon as sound is allowed (or drop it if that takes too long)
  whenReady(fn, maxWaitMs) {
    if (this.ok) { fn(); return; }
    this.queue.push({ fn, until: performance.now() + (maxWaitMs || 1500) });
    if (this.queue.length > 6) this.queue.shift();
  }

  _flush() {
    if (!this.ok || !this.queue.length) return;
    const q = this.queue, now = performance.now();
    this.queue = [];
    for (const it of q) {
      if (now <= it.until) { try { it.fn(); } catch (e) { /* ignore */ } }
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      try { const p = this.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
    }
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // Let the game be heard even when the iPhone's ring switch is on silent.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    let ctx;
    try { ctx = new AC(); } catch (e) { return; }
    this.ctx = ctx;
    const master = this.master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.85; this.sfx.connect(master);
    this.music = ctx.createGain(); this.music.gain.value = 0.42;
    this.musicLP = ctx.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 16000;
    this.music.connect(this.musicLP); this.musicLP.connect(master);
    // a dark little echo for the lead and the sparkly effects
    this.echoIn = ctx.createGain(); this.echoIn.gain.value = 1;
    const delay = ctx.createDelay(1.0); delay.delayTime.value = 0.3;
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300;
    const out = ctx.createGain(); out.gain.value = 0.5;
    this.echoIn.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(out); out.connect(master);
    // noise
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // wind
    try {
      const wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.9;
      const wg = ctx.createGain(); wg.gain.value = 0.05;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
      const lg = ctx.createGain(); lg.gain.value = 230;
      lfo.connect(lg); lg.connect(bp.frequency);
      wind.connect(bp); bp.connect(wg); wg.connect(this.music);
      wind.start(); lfo.start();
      // laser hum (silent until the beam is on)
      const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 196;
      const hum2 = ctx.createOscillator(); hum2.type = 'square'; hum2.frequency.value = 294.5;
      const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1500;
      this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
      const trem = ctx.createOscillator(); trem.frequency.value = 23;
      const tg = ctx.createGain(); tg.gain.value = 240;
      trem.connect(tg); tg.connect(hf.frequency);
      hum.connect(hf); hum2.connect(hf); hf.connect(this.humGain); this.humGain.connect(this.sfx);
      hum.start(); hum2.start(); trem.start();
    } catch (e) { /* ambience is optional */ }
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem(SAVE_MUTE, this.muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  // ---------- voices ----------
  _tone(type, f0, f1, dur, vol, when, dest, attack) {
    if (!this.ok) return;
    const ctx = this.ctx, t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + 0.03);
    return g;
  }

  _noise(dur, vol, f0, f1, q, type, when, dest) {
    if (!this.ok) return;
    const ctx = this.ctx, t = ctx.currentTime + (when || 0);
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfx);
    src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.03);
    return g;
  }

  _echo(g, amt) {
    if (!g) return;
    const s = this.ctx.createGain(); s.gain.value = amt;
    g.connect(s); s.connect(this.echoIn);
  }

  // ---------- effects ----------
  shoot(strong) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShoot < 0.055) return;
    this.lastShoot = now;
    this._noise(0.05, 0.085, 6200, 2400, 1.2, 'bandpass');
    this._tone('triangle', (strong ? 900 : 1250) + Math.random() * 120, 520, 0.065, 0.06);
  }
  hit(stage) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHit < 0.03) return;
    this.lastHit = now;
    this._tone('sine', 300 + stage * 70, 130, 0.09, 0.3);
    this._noise(0.045, 0.16, 2600, 800, 1);
  }
  carve(stage) {
    if (!this.ok) return;
    const f = 520 * (1 + stage * 0.26);
    this._echo(this._tone('triangle', f, f * 1.5, 0.11, 0.13), 0.5);
  }
  burst(size, combo) {
    if (!this.ok) return;
    const k = 1 + Math.min(combo || 0, 24) * 0.022;
    const big = size > 1.2;
    this._tone('sine', (big ? 130 : 175) * k, 36, big ? 0.5 : 0.3, big ? 0.75 : 0.55);
    this._noise(big ? 0.55 : 0.32, big ? 0.5 : 0.36, 3200, 160, 0.7);
    this._echo(this._tone('square', 660 * k, 1320 * k, 0.09, 0.05), 0.6);
    this._noise(0.12, 0.12, 7000, 3000, 2, 'bandpass', 0.02);
  }
  pickup(n) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPick < 0.035) return;
    this.lastPick = now;
    const f = midi(74 + PENTA[n % PENTA.length]);
    this._echo(this._tone('sine', f, f, 0.14, 0.14), 0.35);
    this._tone('triangle', f * 2, f * 2, 0.08, 0.05);
  }
  power() {
    if (!this.ok) return;
    [62, 66, 69, 74, 78].forEach((n, i) => this._echo(this._tone('triangle', midi(n + 12), midi(n + 12), 0.16, 0.16, i * 0.055), 0.4));
    this._noise(0.4, 0.07, 3000, 9000, 2, 'bandpass');
  }
  shieldHit() {
    if (!this.ok) return;
    this._tone('sawtooth', 240, 60, 0.28, 0.34);
    this._tone('square', 173, 55, 0.22, 0.16);
    this._noise(0.2, 0.3, 1800, 300, 0.8);
  }
  cloneLost() {
    if (!this.ok) return;
    this._tone('triangle', 700, 200, 0.2, 0.2);
    this._noise(0.15, 0.12, 4000, 900, 1);
  }
  die() {
    if (!this.ok) return;
    this._noise(0.7, 0.5, 2500, 90, 0.7);
    this._tone('sine', 140, 30, 0.7, 0.6);
    // the original game's sad little descending four notes
    [69, 67, 65, 62].forEach((n, i) => this._echo(this._tone('triangle', midi(n), midi(n) * 0.97, 0.32, 0.26, 0.25 + i * 0.2), 0.4));
  }
  screech() {
    if (!this.ok) return;
    this._echo(this._tone('sawtooth', 2300, 5200, 0.1, 0.16), 0.7);
    this._echo(this._tone('sawtooth', 5200, 700, 0.5, 0.2, 0.1), 0.7);
    this._tone('square', 3100, 480, 0.42, 0.07, 0.1);
    this._noise(0.6, 0.3, 9000, 500, 1.5, 'bandpass');
    this._tone('sine', 90, 40, 0.5, 0.5);
  }
  thunder() {
    if (!this.ok) return;
    this._noise(1.6, 0.6, 900, 50, 0.5);
    this._noise(0.25, 0.4, 5000, 400, 0.7);
    this._tone('sine', 70, 28, 1.3, 0.5);
  }
  bossWarn() {
    if (!this.ok) return;
    this._tone('sawtooth', 55, 49, 2.0, 0.34, 0, null, 0.3);
    for (let i = 0; i < 3; i++) {
      this._echo(this._tone('square', 311, 311, 0.22, 0.1, 0.1 + i * 0.5), 0.5);
      this._echo(this._tone('square', 220, 220, 0.22, 0.1, 0.35 + i * 0.5), 0.5);
    }
  }
  bossCarve() {
    if (!this.ok) return;
    this._tone('sine', 120, 34, 0.6, 0.8);
    this._noise(0.5, 0.45, 2400, 120, 0.7);
    this._echo(this._tone('triangle', 659, 659, 0.7, 0.16), 0.7);
    this._echo(this._tone('triangle', 988, 988, 0.6, 0.1, 0.03), 0.7);
  }
  bossCrack() {
    if (!this.ok) return;
    this._tone('sine', 150 + Math.random() * 60, 40, 0.3, 0.5);
    this._noise(0.25, 0.3, 3000, 200, 0.8);
  }
  bossDie() {
    if (!this.ok) return;
    this._noise(1.8, 0.7, 4000, 60, 0.6);
    this._tone('sine', 110, 24, 1.6, 0.9);
    this._tone('sawtooth', 55, 30, 1.2, 0.3);
    [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => this._echo(this._tone('triangle', midi(n), midi(n), 0.5, 0.15, 0.25 + i * 0.07), 0.6));
  }
  levelClear() {
    if (!this.ok) return;
    [62, 66, 69, 74].forEach((n, i) => this._echo(this._tone('square', midi(n + 12), midi(n + 12), 0.16, 0.09, i * 0.09), 0.5));
    [74, 78, 81].forEach((n) => this._echo(this._tone('triangle', midi(n + 12), midi(n + 12), 0.6, 0.11, 0.38), 0.5));
  }
  gameOver() {
    if (!this.ok) return;
    [69, 65, 62, 58, 57].forEach((n, i) => this._echo(this._tone('triangle', midi(n), midi(n), 0.55, 0.2, 0.3 + i * 0.3), 0.6));
    this._tone('sine', midi(38), midi(38), 2.2, 0.3, 1.5, null, 0.2);
  }
  ui() {
    this._tone('triangle', 700, 1050, 0.07, 0.14);
  }
  witch() {
    if (!this.ok) return;
    for (let i = 0; i < 6; i++) {
      const f = 1150 - i * 95 + Math.random() * 60;
      this._echo(this._tone('square', f, f * 0.8, 0.09, 0.07, i * 0.105), 0.6);
    }
  }
  heart() {
    if (!this.ok) return;
    [76, 81, 88].forEach((n, i) => this._echo(this._tone('sine', midi(n), midi(n), 0.3, 0.2, i * 0.09), 0.6));
  }
  shush() {
    if (!this.ok) return;
    this._noise(0.7, 0.4, 5200, 3800, 1.4, 'bandpass');
  }
  poof() {
    if (!this.ok) return;
    this._noise(0.3, 0.3, 700, 2600, 1.2, 'bandpass');
    this._tone('sine', 500, 120, 0.25, 0.15);
  }
  enemyShot() {
    if (!this.ok) return;
    this._tone('square', 420, 180, 0.12, 0.06);
  }
  dive() {
    if (!this.ok) return;
    this._tone('sawtooth', 900, 260, 0.5, 0.07);
  }
  lowShield() {
    this._tone('square', 880, 880, 0.07, 0.07);
    this._tone('square', 880, 880, 0.07, 0.07, 0.13);
  }
  comboUp(m) {
    if (!this.ok) return;
    const f = midi(69 + Math.min(m, 9) * 2);
    this._echo(this._tone('square', f, f * 2, 0.14, 0.08), 0.6);
  }
  setLaser(on) {
    if (!this.ctx || !this.humGain || on === this.laserOn) return;
    this.laserOn = on;
    this.humGain.gain.setTargetAtTime(on ? 0.09 : 0, this.ctx.currentTime, 0.04);
  }

  // muffle the music (pause, game over, being shushed by a librarian)
  setMuffle(amount) {
    if (!this.ctx) return;
    const f = amount > 0.5 ? 420 : 16000;
    this.musicLP.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }

  // ---------- music ----------
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.step = 0;
    this.stepDur = mode === 'boss' ? 60 / 138 / 4 : 60 / 120 / 4;
    if (this.ctx) this.nextT = this.ctx.currentTime + 0.06;
  }

  // call every frame; schedules a little ahead of the audio clock
  update() {
    if (this.queue.length) this._flush();
    if (!this.ok || this.mode === 'off') return;
    const now = this.ctx.currentTime;
    if (this.nextT < now - 0.25) this.nextT = now + 0.05;
    let guard = 0;
    while (this.nextT < now + 0.2 && guard++ < 12) {
      this._step(this.step, this.nextT - now);
      this.step++;
      this.nextT += this.stepDur;
    }
  }

  _step(n, when) {
    const s = n % 16;
    const bar = Math.floor(n / 16) % 8;
    const boss = this.mode === 'boss';
    const M = this.music;
    const roots = boss ? BOSS_ROOTS : GAME_ROOTS;
    const lead = boss ? BOSS_LEAD : GAME_LEAD;
    const root = roots[bar];
    // drums
    if (s % 4 === 0 || (boss && s === 14) || (!boss && bar % 4 === 3 && s === 14)) {
      this._tone('sine', 150, 42, 0.16, 0.5, when, M, 0.002);
    }
    if (s === 4 || s === 12) {
      this._noise(0.13, 0.2, 3400, 1100, 0.9, 'bandpass', when, M);
      this._tone('triangle', 230, 150, 0.07, 0.12, when, M);
    }
    if (s % 2 === 0 && s % 4 !== 0) this._noise(0.035, 0.07, 9000, 7000, 2, 'highpass', when, M);
    else if (boss && s % 2 === 1) this._noise(0.02, 0.03, 9000, 7000, 2, 'highpass', when, M);
    // bass
    let bn = 0;
    if (boss) {
      if (s % 4 !== 1) bn = root + (s % 8 === 6 ? 12 : 0);
    } else if (s % 2 === 0) {
      const k = (s / 2) | 0;
      bn = root + (k === 6 ? 7 : (k % 2 === 1 ? 12 : 0));
    }
    if (bn) {
      const f = midi(bn);
      this._tone('sawtooth', f, f, this.stepDur * (boss ? 0.9 : 1.7), 0.2, when, this._bassOut(when), 0.004);
    }
    // lead
    const ln = lead[bar][s];
    if (ln) {
      const f = midi(ln);
      const g = this._tone('square', f, f, 0.2, 0.075, when, M, 0.003);
      this._echo(g, 0.55);
      this._tone('sawtooth', f * 1.005, f * 1.005, 0.14, 0.035, when, M, 0.003);
    }
    // pad
    if (s === 0 && !boss) {
      for (const pn of GAME_PAD[bar]) {
        const f = midi(pn);
        this._tone('triangle', f, f, this.stepDur * 16, 0.045, when, M, 0.25);
      }
    }
    if (s === 0 && boss) {
      const f = midi(root + 24);
      this._tone('sawtooth', f, f * 1.01, this.stepDur * 15, 0.03, when, M, 0.2);
      this._tone('sawtooth', f * 1.4142, f * 1.4142, this.stepDur * 15, 0.02, when, M, 0.2);
    }
  }

  // one shared low-pass for the bass so the saw does not get harsh
  _bassOut() {
    if (!this.bassLP) {
      this.bassLP = this.ctx.createBiquadFilter();
      this.bassLP.type = 'lowpass';
      this.bassLP.frequency.value = 520;
      this.bassLP.Q.value = 2;
      this.bassLP.connect(this.music);
    }
    return this.bassLP;
  }
}
