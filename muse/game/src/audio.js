// audio.js — all music and effects synthesized with Web Audio. No audio files.
// The context is created on the first user tap (unlock), and everything here
// no-ops safely if audio is unavailable.
const A = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  muted: false, mode: 'off', noiseBuf: null,
  schedTimer: null, nextNote: 0, step: 0, laserNodes: null,
};

function ctx() {
  if (A.ctx) return A.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  A.ctx = new AC();
  A.master = A.ctx.createGain(); A.master.gain.value = 0.9; A.master.connect(A.ctx.destination);
  A.musicGain = A.ctx.createGain(); A.musicGain.gain.value = 0.34; A.musicGain.connect(A.master);
  A.sfxGain = A.ctx.createGain(); A.sfxGain.gain.value = 0.9; A.sfxGain.connect(A.master);
  const len = A.ctx.sampleRate * 1;
  A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
  const d = A.noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return A.ctx;
}

function peek() { return A.ctx; } // never creates: only unlock() may make a context
function tone({ f = 440, f2 = 0, t = 0.2, type = 'square', vol = 0.5, when = 0, dest = null, curve = 'exp' }) {
  const c = peek(); if (!c || A.muted) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(Math.max(20, f), t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + t);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  else g.gain.linearRampToValueAtTime(0.0001, t0 + t);
  o.connect(g); g.connect(dest || A.sfxGain);
  o.start(t0); o.stop(t0 + t + 0.05);
}

function noise({ t = 0.3, vol = 0.5, when = 0, fc = 1200, q = 0.8, f2 = 0 }) {
  const c = peek(); if (!c || A.muted) return;
  const t0 = c.currentTime + when;
  const src = c.createBufferSource(); src.buffer = A.noiseBuf; src.loop = true;
  const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = q;
  flt.frequency.setValueAtTime(fc, t0);
  if (f2) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + t);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  src.connect(flt); flt.connect(g); g.connect(A.sfxGain);
  src.start(t0); src.stop(t0 + t + 0.05);
}

// ------------------------------------------------------------- music ------
const SCALES = {
  title: [110, 130.8, 164.8, 196, 261.6, 329.6],           // A minor-ish lullaby
  wave: [110, 130.8, 146.8, 164.8, 196, 220, 261.6],       // driving minor groove
  boss: [87.3, 103.8, 130.8, 155.6, 174.6, 207.6, 261.6],  // low + urgent
};
const BASSLINE = {
  title: [0, -1, 2, -1, 4, -1, 2, -1],
  wave: [0, 0, 3, 0, 4, 0, 2, 1],
  boss: [0, 0, 1, 0, 0, 2, 1, 2],
};
function scheduleMusic() {
  const c = peek(); if (!c || A.muted || A.mode === 'off') return;
  // Clamp after mute/pause gaps: never machine-gun the missed bars at once.
  if (A.nextNote < c.currentTime - 0.25) A.nextNote = c.currentTime + 0.05;
  const stepDur = A.mode === 'boss' ? 0.155 : A.mode === 'title' ? 0.34 : 0.21;
  while (A.nextNote < c.currentTime + 0.35) {
    const s = A.step, scale = SCALES[A.mode], line = BASSLINE[A.mode];
    const root = scale[0];
    const bass = line[s % 8];
    if (bass >= 0) {
      tone({ f: scale[bass] / 2, t: stepDur * 1.1, type: 'triangle', vol: 0.5, when: A.nextNote - c.currentTime, dest: A.musicGain });
    }
    if (A.mode !== 'title') { // ticking hats from filtered noise
      const t0 = A.nextNote, src = c.createBufferSource();
      src.buffer = A.noiseBuf; src.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
      const g = c.createGain();
      g.gain.setValueAtTime(s % 2 ? 0.05 : 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
      src.connect(hp); hp.connect(g); g.connect(A.musicGain);
      src.start(t0); src.stop(t0 + 0.06);
    }
    // Spooky music-box arp on top.
    const arpNotes = A.mode === 'boss' ? [4, 5, 6, 5] : [2, 4, 5, 4, 3, 5];
    if (s % 2 === 0) {
      const n = arpNotes[(s / 2) % arpNotes.length];
      tone({ f: scale[n] * 2, t: 0.3, type: 'sine', vol: 0.16, when: A.nextNote - c.currentTime, dest: A.musicGain });
      tone({ f: scale[n] * 4, t: 0.2, type: 'sine', vol: 0.05, when: A.nextNote - c.currentTime, dest: A.musicGain });
    }
    // Boss answers with a low stab every bar.
    if (A.mode === 'boss' && s % 16 === 8) {
      tone({ f: root / 2, f2: root / 4, t: 0.5, type: 'sawtooth', vol: 0.22, when: A.nextNote - c.currentTime, dest: A.musicGain });
    }
    A.nextNote += stepDur; A.step++;
  }
}

// ----------------------------------------------------------------- API ----
let lastShoot = 0;
export const sound = {
  unlock() {
    const c = ctx();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
    if (c && !A.schedTimer) {
      A.nextNote = c.currentTime + 0.1;
      A.schedTimer = setInterval(scheduleMusic, 110);
    }
  },
  music(mode) { // 'off' | 'title' | 'wave' | 'boss'
    A.mode = mode;
    if (A.ctx) A.nextNote = Math.max(A.nextNote, A.ctx.currentTime + 0.05);
  },
  toggleMute() {
    A.muted = !A.muted;
    if (A.master) A.master.gain.value = A.muted ? 0 : 0.9;
    if (!A.muted && A.ctx) A.nextNote = A.ctx.currentTime + 0.05;
    return A.muted;
  },
  get muted() { return A.muted; },

  click() { tone({ f: 660, f2: 880, t: 0.08, type: 'square', vol: 0.25 }); },
  shoot() {
    const n = performance.now();
    if (n - lastShoot < 70) return; // throttle: full auto must not stack
    lastShoot = n;
    tone({ f: 880 + Math.random() * 120, f2: 320, t: 0.09, type: 'square', vol: 0.16 });
  },
  carve() { // knife bites rind: crack + thunk
    noise({ t: 0.08, vol: 0.4, fc: 3200 });
    tone({ f: 220, f2: 90, t: 0.12, type: 'triangle', vol: 0.5 });
  },
  burst(big = false) {
    noise({ t: big ? 0.6 : 0.3, vol: big ? 0.7 : 0.5, fc: 2600, f2: 200 });
    tone({ f: big ? 300 : 420, f2: 60, t: big ? 0.55 : 0.3, type: 'sawtooth', vol: 0.35 });
    if (big) tone({ f: 90, f2: 35, t: 0.7, type: 'sine', vol: 0.8 });
  },
  seeds() { noise({ t: 0.25, vol: 0.25, fc: 5000, f2: 3000 }); },
  power() {
    [523, 659, 784, 1046].forEach((f, i) => tone({ f, t: 0.14, type: 'square', vol: 0.3, when: i * 0.07 }));
  },
  moonburst() {
    tone({ f: 1200, f2: 60, t: 0.9, type: 'sawtooth', vol: 0.5 });
    noise({ t: 0.9, vol: 0.7, fc: 4000, f2: 120 });
    tone({ f: 65, f2: 30, t: 1.1, type: 'sine', vol: 0.9, when: 0.05 });
  },
  hit() { // player takes a hit: harsh + sad
    tone({ f: 300, f2: 70, t: 0.35, type: 'sawtooth', vol: 0.55 });
    noise({ t: 0.25, vol: 0.5, fc: 1800, f2: 150 });
  },
  death() {
    [440, 349, 293, 220].forEach((f, i) => tone({ f, t: 0.3, type: 'triangle', vol: 0.5, when: i * 0.16 }));
    noise({ t: 0.8, vol: 0.6, fc: 2000, f2: 100 });
  },
  bossDie() {
    [130, 98, 65, 49].forEach((f, i) => tone({ f, f2: f / 2, t: 0.6, type: 'sawtooth', vol: 0.4, when: i * 0.18 }));
    noise({ t: 1.4, vol: 0.8, fc: 3000, f2: 80 });
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ f, t: 0.25, type: 'square', vol: 0.22, when: 0.5 + i * 0.1 }));
  },
  levelClear() {
    [392, 523, 659, 784].forEach((f, i) => tone({ f, t: 0.2, type: 'square', vol: 0.3, when: i * 0.09 }));
  },
  combo(n) { tone({ f: 500 + Math.min(n, 20) * 45, t: 0.1, type: 'sine', vol: 0.3 }); },
  warn() {
    tone({ f: 196, t: 0.25, type: 'sawtooth', vol: 0.4 });
    tone({ f: 196, t: 0.25, type: 'sawtooth', vol: 0.4, when: 0.3 });
  },
  cackle() { // the witch crossing the moon
    const c = peek(); if (!c || A.muted) return;
    [0, 0.14, 0.28, 0.45].forEach((w, i) => {
      tone({ f: 700 + i * 90, f2: 1200 + i * 120, t: 0.12, type: 'sawtooth', vol: 0.16, when: w });
    });
  },
  laserStart() {
    const c = peek(); if (!c || A.muted || A.laserNodes) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = 90;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900;
    g.gain.value = 0.12;
    o.connect(flt); flt.connect(g); g.connect(A.sfxGain);
    o.start();
    A.laserNodes = { o, g };
  },
  laserStop() {
    if (!A.laserNodes) return;
    try { A.laserNodes.o.stop(); } catch (e) { /* already stopped */ }
    A.laserNodes.g.disconnect();
    A.laserNodes = null;
  },
};
