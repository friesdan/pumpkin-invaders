// All sound is synthesised. The music is one tune whose layers open up with the light.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.level = 0; // 0 silent, 1 bass, 2 + pluck, 3 + drums, 4 + lead
        this.bpm = 112;
        this.step = 0;
        this.nextT = 0;
        this.song = 0;
        this.duck = 1; this.duckTarget = 1;
        this.slow = 0;
        this.last = {};
        this.fallbackBeat = 0;
        this.beatT = 0; this.beatN = 0;
    }

    // Safe to call from every gesture. iOS only honours it on touchend / click.
    unlock() {
        try {
            if (!this.ctx) this.build();
            if (this.ctx && this.ctx.state !== 'running') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); }
        } catch (e) { this.ctx = null; }
    }

    build() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const c = new AC({ latencyHint: 'interactive' });
        this.ctx = c;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16;
        this.master = c.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        comp.connect(this.master); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.gain.value = 0.85; this.sfx.connect(comp);
        this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000; this.filter.Q.value = 0.8;
        this.music = c.createGain(); this.music.gain.value = 0.42;
        this.music.connect(this.filter); this.filter.connect(comp);
        // Small stone-chapel reverb
        const len = Math.floor(c.sampleRate * 1.7), ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
        this.rev = c.createConvolver(); this.rev.buffer = ir;
        const rg = c.createGain(); rg.gain.value = 0.55;
        this.rev.connect(rg); rg.connect(comp);
        const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        this.noiseBuf = nb;
        this.nextT = c.currentTime + 0.06;
    }

    setMuted(m) {
        this.muted = m;
        if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

    ok(name, gap) { // rate limiter
        if (!this.ctx) return false;
        const t = this.ctx.currentTime;
        if (t < (this.last[name] ?? -1) + gap) return false;
        this.last[name] = t;
        return true;
    }

    // ------------------------------------------------------------ voices
    tone(type, f0, f1, dur, vol, { t = 0, a = 0.003, bus, rev = 0, curve = 'exp', detune = 0, q, cut, cut1 } = {}) {
        const c = this.ctx; if (!c) return;
        const T = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
        o.type = type; o.detune.value = detune;
        o.frequency.setValueAtTime(Math.max(20, f0), T);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + dur);
        g.gain.setValueAtTime(0.0001, T);
        g.gain.linearRampToValueAtTime(vol, T + a);
        if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0008, T + dur); else g.gain.linearRampToValueAtTime(0.0001, T + dur);
        let n = o;
        if (cut) {
            const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q || 1;
            f.frequency.setValueAtTime(cut, T); f.frequency.exponentialRampToValueAtTime(cut1 || cut, T + dur);
            o.connect(f); n = f;
        }
        n.connect(g); g.connect(bus || this.sfx);
        let s;
        if (rev) { s = c.createGain(); s.gain.value = rev; g.connect(s); s.connect(this.rev); }
        o.start(T); o.stop(T + dur + 0.03);
        o.onended = () => { g.disconnect(); if (s) s.disconnect(); };
        return o;
    }
    noise(type, f0, f1, dur, vol, { t = 0, a = 0.002, q = 1, bus, rev = 0 } = {}) {
        const c = this.ctx; if (!c) return;
        const T = c.currentTime + t, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = this.noiseBuf; s.loop = true;
        f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), T + dur);
        g.gain.setValueAtTime(0.0001, T); g.gain.linearRampToValueAtTime(vol, T + a); g.gain.exponentialRampToValueAtTime(0.0008, T + dur);
        s.connect(f); f.connect(g); g.connect(bus || this.sfx);
        let r;
        if (rev) { r = c.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.rev); }
        s.start(T, Math.random() * 0.9); s.stop(T + dur + 0.03);
        s.onended = () => { g.disconnect(); if (r) r.disconnect(); };
    }

    // ------------------------------------------------------------ effects
    throwKnife(big) {
        if (!this.ok('knife', 0.05)) return;
        this.noise('bandpass', big ? 1500 : 2600, big ? 500 : 900, 0.09, 0.16, { q: 1.6 });
        this.tone('triangle', big ? 900 : 1500, big ? 300 : 620, 0.05, 0.05);
    }
    thunk() {
        if (!this.ok('thunk', 0.035)) return;
        this.tone('sine', 230, 90, 0.1, 0.42);
        this.noise('lowpass', 1500, 300, 0.06, 0.3);
    }
    clank() {
        if (!this.ok('clank', 0.05)) return;
        const f = 1250 + Math.random() * 180;
        this.tone('square', f, f * 0.98, 0.13, 0.05, { rev: 0.3 }); this.tone('triangle', f * 2.76, f * 2.7, 0.2, 0.09, { rev: 0.4 });
        this.noise('highpass', 4000, 3000, 0.04, 0.15);
    }
    carve(stage) {
        if (!this.ok('carve', 0.03)) return;
        // blade through rind, then the breath of the candle catching
        this.noise('bandpass', 900, 4200, 0.1, 0.42, { q: 3 });
        this.tone('sine', 260, 120, 0.1, 0.4);
        const b = stage > 1 ? 69 : 62;
        this.tone('triangle', midi(b + 12), midi(b + 12), 0.35, 0.13, { t: 0.05, rev: 0.6 });
        this.tone('triangle', midi(b + 19), midi(b + 19), 0.4, 0.09, { t: 0.08, rev: 0.6 });
        this.noise('lowpass', 300, 1200, 0.22, 0.16, { t: 0.05, a: 0.06 });
    }
    // idx walks up a D minor pentatonic with every link in the chain.
    burst(idx, size = 1) {
        if (!this.ok('burst', 0.025)) return;
        const S = [0, 3, 5, 7, 10], n = 62 + S[idx % 5] + 12 * Math.min(3, Math.floor(idx / 5));
        const v = 0.9 / (1 + idx * 0.03);
        this.tone('sine', 170 * size ** -0.3, 38, 0.32 * size, 0.75 * v);
        this.noise('lowpass', 3200, 180, 0.3 * size, 0.55 * v, { rev: 0.25 });
        this.noise('highpass', 2500, 5000, 0.08, 0.2);
        this.tone('triangle', midi(n), midi(n), 0.5, 0.3, { rev: 0.7 });
        this.tone('sine', midi(n + 12), midi(n + 12), 0.7, 0.16, { rev: 0.9 });
        this.tone('square', midi(n + 7), midi(n + 7), 0.16, 0.035, { rev: 0.5 });
    }
    spark() { if (this.ok('spark', 0.04)) this.tone('sine', 1400, 2600, 0.09, 0.07, { rev: 0.4 }); }
    enemyShot() {
        if (!this.ok('es', 0.09)) return;
        this.tone('sawtooth', 420, 140, 0.2, 0.09, { cut: 1200, cut1: 300, q: 4 });
        this.noise('bandpass', 700, 300, 0.2, 0.12, { q: 2 });
    }
    hurt() {
        if (!this.ctx) return;
        this.tone('sawtooth', 300, 70, 0.35, 0.35, { cut: 1800, cut1: 200 });
        this.noise('lowpass', 2500, 200, 0.3, 0.6);
        this.tone('square', 95, 45, 0.3, 0.25);
    }
    death() {
        if (!this.ctx) return;
        this.noise('lowpass', 4000, 90, 1.2, 0.9, { rev: 0.5 });
        this.tone('sine', 140, 28, 1.1, 0.9);
        [69, 67, 65, 62].forEach((n, i) => this.tone('triangle', midi(n), midi(n - 0.4), 0.5, 0.3, { t: 0.25 + i * 0.24, rev: 0.8 }));
    }
    power() {
        if (!this.ctx) return;
        [62, 65, 69, 74, 77].forEach((n, i) => { this.tone('triangle', midi(n), midi(n), 0.3, 0.2, { t: i * 0.055, rev: 0.6 }); this.tone('square', midi(n + 12), midi(n + 12), 0.1, 0.035, { t: i * 0.055 }); });
    }
    full() { if (this.ctx) [74, 81, 86].forEach((n, i) => this.tone('sine', midi(n), midi(n), 0.9, 0.17, { t: i * 0.09, rev: 1 })); }
    scythe() {
        if (!this.ctx) return;
        this.noise('bandpass', 250, 5000, 0.75, 0.8, { q: 1.4, a: 0.12, rev: 0.6 });
        this.tone('sawtooth', 73, 294, 0.8, 0.22, { cut: 500, cut1: 5000, rev: 0.5 });
        this.tone('sine', 90, 30, 0.9, 0.9, { t: 0.05 });
        [74, 78, 81, 86, 90].forEach((n, i) => this.tone('triangle', midi(n), midi(n), 1.1, 0.12, { t: 0.1 + i * 0.05, rev: 1 }));
    }
    whoosh(pan = 0, vol = 1) {
        if (!this.ok('woosh', 0.09)) return;
        const c = this.ctx, p = c.createStereoPanner ? c.createStereoPanner() : null;
        if (p) { p.pan.value = pan * 0.8; p.connect(this.sfx); setTimeout(() => p.disconnect(), 700); }
        this.noise('bandpass', 500, 1900, 0.12, 0.3 * vol, { q: 1.2, a: 0.05, bus: p || undefined });
        this.noise('bandpass', 1900, 320, 0.3, 0.34 * vol, { t: 0.1, q: 1.2, a: 0.01, bus: p || undefined });
    }
    nearing(pan = 0) { // a low swell under something big coming through
        if (!this.ok('near', 0.35)) return;
        const c = this.ctx, p = c.createStereoPanner ? c.createStereoPanner() : null;
        if (p) { p.pan.value = pan * 0.7; p.connect(this.sfx); setTimeout(() => p.disconnect(), 1800); }
        this.noise('lowpass', 90, 420, 1.2, 0.3, { a: 0.9, bus: p || undefined });
        this.tone('sine', 52, 84, 1.2, 0.16, { a: 0.9, bus: p || undefined });
    }
    ding(n = 1) { if (this.ctx) for (let i = 0; i < n; i++) for (const [f, v] of [[1180, 0.22], [2960, 0.1], [1770, 0.08]]) this.tone('sine', f, f * 0.998, 1.1, v, { t: i * 0.2, rev: 0.4 }); }
    boing(up = 1) { if (this.ok('boing', 0.08)) { this.tone('triangle', 150, 520 * up, 0.22, 0.3); this.tone('sine', 300 * up, 120, 0.25, 0.2, { t: 0.18 }); } }
    slide(f0, f1, dur, vol = 0.2) { if (this.ctx) { this.tone('triangle', f0, f1, dur, vol, { curve: 'lin', rev: 0.3 }); this.tone('sine', f0 * 2, f1 * 2, dur, vol * 0.3, { curve: 'lin' }); } }
    slurp() { if (this.ctx) for (let i = 0; i < 12; i++) this.noise('bandpass', 500 + i * 130, 900 + i * 170, 0.1, 0.4, { t: i * 0.1, q: 5 }); }
    blip(f = 440) { if (this.ctx) this.tone('square', f, f, 0.07, 0.09); }
    fanfare() { if (this.ctx) [[62, 0], [62, 0.13], [62, 0.26], [69, 0.4], [65, 0.7], [69, 0.84]].forEach(([n, t]) => { for (const d of [0, 7]) this.tone('sawtooth', midi(n + d), midi(n + d), 0.24, 0.13, { t, a: 0.02, cut: 2400, rev: 0.4 }); }); }
    organ() { if (this.ctx) [[74, 0, 0.18], [72, 0.18, 0.18], [74, 0.36, 1.2]].forEach(([n, t, d]) => { for (const o of [-24, -12, 0]) this.tone('square', midi(n + o), midi(n + o), d + 0.25, 0.07, { t, a: 0.01, cut: 1900, rev: 0.7, curve: 'lin' }); }); }
    breath() { if (this.ctx) { this.noise('bandpass', 420, 900, 0.9, 0.5, { a: 0.4, q: 3 }); this.noise('bandpass', 700, 260, 1.1, 0.5, { t: 1.0, a: 0.3, q: 3 }); } }
    tat(n = 4) { if (this.ctx) for (let i = 0; i < n; i++) { this.noise('lowpass', 2600, 500, 0.06, 0.4, { t: i * 0.09 }); this.tone('square', 170, 80, 0.05, 0.14, { t: i * 0.09 }); } }
    meow() { if (this.ctx) this.tone('sawtooth', 500, 760, 0.35, 0.1, { a: 0.05, cut: 1800, q: 5 }); }
    bounce() { if (this.ok('bounce', 0.05)) { this.tone('sine', 190, 75, 0.16, 0.5); this.noise('lowpass', 700, 200, 0.06, 0.25); } }
    laserTick() { if (this.ok('lz', 0.1)) this.tone('sawtooth', 880, 860, 0.12, 0.035, { cut: 2500, rev: 0.2 }); }
    bossHit() {
        if (!this.ok('bh', 0.045)) return;
        this.tone('sine', 150, 70, 0.12, 0.5); this.noise('lowpass', 1100, 250, 0.08, 0.35);
    }
    bossCarve(k) {
        if (!this.ctx) return;
        this.noise('bandpass', 500, 5200, 0.4, 0.8, { q: 2.4, rev: 0.4 });
        this.tone('sine', 120, 35, 0.7, 0.9);
        [50, 57, 62, 65, 69].forEach((n, i) => this.tone('sawtooth', midi(n + k * 2), midi(n + k * 2), 1.2, 0.06, { t: 0.06 + i * 0.02, cut: 700, cut1: 3000, rev: 0.8 }));
    }
    roar(p = 1) {
        if (!this.ctx) return;
        for (const d of [0, 14, -19]) this.tone('sawtooth', 92 * p, 46 * p, 1.1, 0.2, { detune: d * 3, a: 0.12, cut: 320, cut1: 900, q: 6, rev: 0.5 });
        this.noise('bandpass', 320, 160, 1, 0.5, { q: 1.5, a: 0.1, rev: 0.4 });
    }
    laugh(p = 1) { // heh heh heh
        if (!this.ctx) return;
        for (let i = 0; i < 5; i++) {
            const f = (215 - i * 16) * p;
            this.tone('sawtooth', f, f * 0.7, 0.13, 0.26, { t: i * 0.15, a: 0.015, cut: 900, cut1: 450, q: 5, rev: 0.6 });
            this.noise('bandpass', 1100, 700, 0.09, 0.12, { t: i * 0.15, q: 3 });
        }
    }
    shush() { if (this.ctx) { this.noise('highpass', 3200, 5200, 1.1, 0.34, { a: 0.12, rev: 0.4 }); this.noise('bandpass', 5200, 4200, 1.0, 0.3, { a: 0.1, q: 1.5 }); } }
    cackle() { if (this.ctx) for (let i = 0; i < 9; i++) { const f = 620 + (i % 2) * 170 - i * 18; this.tone('sawtooth', f, f * 1.25, 0.09, 0.09, { t: i * 0.1, a: 0.01, cut: 2400, q: 4, rev: 0.7 }); } }
    warn() { if (this.ok('warn', 0.2)) { this.tone('square', 622, 622, 0.09, 0.07); this.tone('square', 587, 587, 0.12, 0.07, { t: 0.1 }); } }
    zap() { if (this.ok('zap', 0.1)) { this.tone('sawtooth', 1200, 60, 0.45, 0.24, { cut: 4000, cut1: 200, rev: 0.4 }); this.noise('lowpass', 5000, 200, 0.4, 0.5); } }
    bossDie() {
        if (!this.ctx) return;
        this.noise('lowpass', 6000, 60, 2.6, 1, { rev: 0.8 });
        this.tone('sine', 110, 22, 2.2, 1);
        [50, 57, 62, 66, 69, 74, 78, 81, 86].forEach((n, i) => { this.tone('triangle', midi(n), midi(n), 2.6, 0.15, { t: 0.12 + i * 0.07, rev: 1 }); this.tone('sawtooth', midi(n), midi(n), 1.8, 0.03, { t: 0.12 + i * 0.07, cut: 2500, cut1: 400, rev: 0.6 }); });
    }
    bell(times = 1, soft = 1) {
        if (!this.ctx) return;
        for (let i = 0; i < Math.min(times, 12); i++) {
            const t = i * 0.42;
            for (const [r, v, d] of [[0.5, 0.3, 2.4], [1, 0.32, 2], [1.19, 0.2, 1.5], [1.56, 0.13, 1.1], [2, 0.16, 0.9], [2.74, 0.09, 0.6]]) this.tone('sine', 294 * r, 293 * r, d, v * 0.62 * soft, { t, rev: 0.5 });
            this.noise('highpass', 2500, 1500, 0.04, 0.12 * soft, { t });
        }
    }
    levelUp() { if (this.ctx) [62, 66, 69, 74, 78, 81].forEach((n, i) => this.tone('triangle', midi(n), midi(n), 0.6, 0.2, { t: i * 0.08, rev: 0.7 })); }
    click() { if (this.ctx) this.tone('triangle', 700, 420, 0.06, 0.2); }

    // ------------------------------------------------------------ music
    // Chords: Dm Bb Gm A, with a darker set for bosses.
    chords() { return this.song === 0 ? [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]] : [[50, 53, 57], [51, 55, 58], [50, 53, 56], [49, 52, 57]]; }
    // Daytime: a sunny F major stroll with a whistled tune, and a music box for the nap.
    playDay(s, T) {
        const nap = this.song === -2, i = s % 16, bar = Math.floor(s / 16) % 8, c = this.ctx, t = Math.max(0, T - c.currentTime), M = this.music, spb = 60 / this.bpm / 4;
        const ch = [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55], [53, 57, 60], [57, 60, 64], [46, 50, 53], [48, 52, 58]][bar];
        const box = (n, d, vol) => { this.tone('sine', midi(n), midi(n), d, vol, { t, bus: M, rev: 0.8 }); this.tone('sine', midi(n + 12) * 1.002, midi(n + 12) * 1.002, d * 0.5, vol * 0.4, { t, bus: M, rev: 0.6 }); };
        if (nap) {
            if (i % 4 === 0) box([ch[0], ch[2], ch[1] + 12, ch[2]][i / 4] + 12, 1.4, 0.2);
            if (i % 8 === 0) box([[77, 72], [74, 69], [70, 74], [72, 76], [81, 77], [76, 72], [74, 70], [72, 67]][bar][i / 8] + 12, 1.8, 0.17);
            if (i === 0) this.tone('triangle', midi(ch[0] - 12), midi(ch[0] - 12), spb * 14, 0.25, { t, bus: M, a: 0.1 });
            return;
        }
        if (i === 0 || i === 8 || i === 14) this.tone('triangle', midi(ch[i === 8 ? 2 : 0] - 12), midi(ch[i === 8 ? 2 : 0] - 12), 0.3, 0.5, { t, bus: M });
        if (i % 8 === 4) for (const n of ch) this.tone('triangle', midi(n + 12), midi(n + 12), 0.16, 0.14, { t, bus: M, rev: 0.2 });
        if (i % 2 === 0) this.tone('sine', midi(ch[(i / 2) % 3] + 24), midi(ch[(i / 2) % 3] + 24), 0.2, 0.1, { t, bus: M, rev: 0.4 });
        if (i % 4 === 2) this.noise('highpass', 7000, 7000, 0.035, 0.12, { t, bus: M });
        if (i % 8 === 0) this.tone('sine', 120, 50, 0.13, 0.5, { t, bus: M });
        if (i === 12 && bar % 2) this.noise('bandpass', 2400, 1800, 0.05, 0.3, { t, bus: M });
        const tune = [[[0, 72, 3], [4, 77, 2], [6, 79, 2], [8, 81, 6]], [[0, 81, 2], [2, 79, 2], [4, 77, 4], [8, 74, 6]], [[0, 74, 3], [4, 77, 2], [6, 79, 2], [8, 82, 4], [12, 81, 3]], [[0, 79, 8]], [[0, 84, 3], [4, 81, 2], [6, 79, 2], [8, 77, 6]], [[0, 76, 2], [2, 77, 2], [4, 79, 4], [8, 72, 6]], [[0, 74, 2], [2, 77, 2], [4, 82, 4], [8, 79, 2], [10, 77, 2], [12, 76, 3]], [[0, 77, 8]]];
        for (const [st, n, len] of tune[bar]) if (st === i) this.theremin(midi(n), len * spb, t);
    }
    play16(s, T) {
        if (this.song < 0) { this.playDay(s, T); return; }
        const bar = Math.floor(s / 16) % 4, i = s % 16, sec = Math.floor(s / 64) % 4;
        const ch = this.chords()[bar], c = this.ctx, t = Math.max(0, T - c.currentTime), M = this.music, L = this.level;
        const boss = this.song > 0, tr = boss ? (this.song - 1) * 1 - 1 : 0;
        const spb = 60 / this.bpm / 4;
        // Bass
        const bp = boss ? [0, 0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 7, 0, 6, 0] : [0, -1, -1, 0, -1, -1, 12, -1, 0, -1, -1, 0, 7, -1, 12, -1];
        if (L >= 1 && bp[i] >= 0) this.tone('sawtooth', midi(ch[0] - 12 + bp[i] + tr), midi(ch[0] - 12 + bp[i] + tr), spb * 1.7, 0.34, { t, bus: M, cut: boss ? 900 : 620, cut1: 160, q: 5 });
        if (L === 1 && i % 8 === 0) this.noise('highpass', 6000, 6000, 0.03, 0.1, { t, bus: M });
        // Harpsichord
        if (L >= 2) {
            const ar = [0, 1, 2, 1, 3, 2, 1, 2];
            if (i % 2 === 0 || (sec % 2 && i % 4 === 3)) {
                const a = ar[(i >> 1) % 8], n = (a === 3 ? ch[0] + 12 : ch[a]) + 12 + tr;
                this.tone('square', midi(n), midi(n), 0.22, 0.075, { t, bus: M, cut: 4200, cut1: 700, rev: 0.25 });
                this.tone('sawtooth', midi(n + 12), midi(n + 12), 0.1, 0.035, { t, bus: M, rev: 0.2 });
            }
        }
        // Drums
        if (L >= 3) {
            if (i % 4 === 0 || (boss && i === 14) || (sec === 3 && i === 10)) { this.tone('sine', 130, 42, 0.17, 0.95, { t, bus: M }); this.noise('lowpass', 900, 200, 0.03, 0.3, { t, bus: M }); }
            if (i === 4 || i === 12) { this.noise('bandpass', 1900, 1300, 0.13, 0.55, { t, bus: M, q: 0.8, rev: 0.25 }); this.tone('triangle', 210, 130, 0.09, 0.3, { t, bus: M }); }
            if (i % 2 === 1 || boss) this.noise('highpass', 8000, 8000, i % 4 === 2 ? 0.07 : 0.028, 0.16, { t, bus: M });
            if (i % 8 === 6) this.tone('sine', 1650, 1500, 0.04, 0.13, { t, bus: M, rev: 0.4 }); // bone click
        }
        // Theremin
        if (L >= 4) {
            const A = [[[0, 74, 6], [6, 77, 2], [8, 76, 4], [12, 74, 4]], [[0, 77, 6], [6, 74, 2], [8, 70, 8]], [[0, 79, 6], [6, 77, 2], [8, 74, 4], [12, 70, 4]], [[0, 73, 4], [4, 76, 4], [8, 81, 8]]];
            const B = [[[0, 81, 6], [6, 82, 2], [8, 81, 4], [12, 77, 4]], [[0, 82, 8], [8, 77, 4], [12, 74, 4]], [[0, 79, 4], [4, 82, 4], [8, 86, 6], [14, 84, 2]], [[0, 85, 4], [4, 81, 4], [8, 76, 4], [12, 73, 4]]];
            const X = [[[0, 74, 4], [4, 75, 4], [8, 74, 8]], [[0, 79, 4], [4, 78, 4], [8, 75, 8]], [[0, 80, 6], [6, 77, 2], [8, 74, 8]], [[0, 73, 4], [4, 76, 4], [8, 82, 4], [12, 81, 4]]];
            const line = boss ? (sec % 2 ? X : null) : sec === 0 ? null : sec === 2 ? B : A;
            if (line) for (const [st, n, len] of line[bar]) if (st === i) this.theremin(midi(n + tr), len * spb, t);
        }
    }
    theremin(f, dur, t) {
        const c = this.ctx, T = c.currentTime + t;
        const o = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(), s = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(this.lastF || f, T); o.frequency.exponentialRampToValueAtTime(f, T + 0.07);
        this.lastF = f;
        v.frequency.value = 5.6; vg.gain.setValueAtTime(0, T); vg.gain.linearRampToValueAtTime(f * 0.016, T + 0.25);
        v.connect(vg); vg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, T); g.gain.linearRampToValueAtTime(0.15, T + 0.05); g.gain.setValueAtTime(0.15, T + Math.max(0.06, dur - 0.06)); g.gain.linearRampToValueAtTime(0.0001, T + dur + 0.05);
        s.gain.value = 0.9;
        o.connect(g); g.connect(this.music); g.connect(s); s.connect(this.rev);
        o.start(T); v.start(T); o.stop(T + dur + 0.1); v.stop(T + dur + 0.1);
        o.onended = () => { g.disconnect(); s.disconnect(); };
    }

    update(dt) {
        const c = this.ctx;
        const spb = 60 / this.bpm;
        this.fallbackBeat += dt / spb;
        if (!c || c.state !== 'running') return;
        const now = c.currentTime;
        if (this.nextT < now - 0.25) this.nextT = now + 0.05; // tab was asleep
        while (this.nextT < now + 0.13) {
            if (this.level > 0) this.play16(this.step, this.nextT);
            if (this.step % 4 === 0) { this.beatT = this.nextT; this.beatN++; }
            this.step++;
            this.nextT += spb / 4;
        }
        this.duck += (this.duckTarget - this.duck) * Math.min(1, dt * 6);
        this.music.gain.setTargetAtTime(0.42 * this.duck, now, 0.03);
        this.filter.frequency.setTargetAtTime(this.slow > 0.02 ? 18000 * Math.pow(0.022, this.slow) : 18000, now, 0.04);
    }
    // 1 right on the beat, falling to 0.
    pulse() {
        if (this.ctx && this.ctx.state === 'running' && this.level > 0) {
            const spb = 60 / this.bpm;
            let p = ((this.ctx.currentTime - this.beatT) / spb) % 1;
            if (p < 0) p += 1;
            return Math.pow(1 - p, 2.2);
        }
        return Math.pow(1 - (this.fallbackBeat % 1), 2.2);
    }
    restart() { this.step = 0; }
}
