// What bats do all day. Sunrise, the flight home, half a minute of gardening in the sun, a nap in the cave
// while the patch grows outside, and then dusk: what you planted wakes up and becomes tonight's invaders.
import { SP, ray, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K } from './fx.js';
import { mesh, batch } from './kit.js';
import * as THREE from 'three';

const TAU = Math.PI * 2, STEP = 56, GROUPS = 8, V = 16.5;
const v = new THREE.Vector3();
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const CHIME = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89, 91];

export class Day {
    constructor(g) { this.g = g; this.on = false; this.phase = ''; }
    build() {
        if (this.mounds) return;
        const P = this.g.gfx.play;
        this.mounds = batch(P, (k) => { k.ball(1.15, 0x7a4a2c, 0, 0, 0, 1, 0.42, 0.85, 0, 14); k.ball(0.5, 0x8f5a36, 0.5, 0.15, 0.3, 1, 0.6, 1, 0, 9); k.ball(0.4, 0x6a3e24, -0.6, 0.1, 0.25, 1, 0.6, 1, 0, 9); }, 30);
        this.sprouts = batch(P, (k) => { k.cyl(0.07, 0.1, 0.8, 0x4a9a34, 0, 0.4, 0, 0, 0, 0, 0.1, 7); for (const s of [-1, 1]) k.ball(0.42, 0x6ac840, s * 0.4, 0.85, 0, 1, 0.3, 0.55, 0.15, 10); k.ball(0.2, 0xffd84a, 0, 1.0, 0, 1, 0.8, 1, 0.5, 9); }, 30);
        this.crowB = batch(P, (k) => { k.ball(0.5, 0x1c1a2a, 0, 0, 0, 0.8, 0.75, 1.3); k.ball(0.33, 0x24223a, 0, 0.36, 0.5); k.cone(0.13, 0.5, 0xffa030, 0, 0.3, 0.95, Math.PI / 2, 0, 0, 0.2, 6); for (const s of [-1, 1]) { k.ball(0.11, 0xffffff, s * 0.17, 0.46, 0.74, 1, 1, 0.6, 0.5, 9); k.ball(0.055, 0x000000, s * 0.17, 0.46, 0.81, 1, 1, 0.6, 0, 7); } k.box(0.5, 0.06, 0.7, 0x1c1a2a, 0, 0.05, -0.8, 0.25, 0, 0); }, 8);
        this.crowW = batch(P, (k) => { k.cut([[0, 0.3], [0.9, 0.42], [1.7, 0.2], [1.45, 0.02], [1.5, -0.2], [1.15, -0.16], [1.1, -0.4], [0.75, -0.28], [0.6, -0.5], [0, -0.35]], 0x2a2742, 0.06, 0, 0, 0, -Math.PI / 2); }, 16);
        this.masks = batch(P, (k) => { for (const s of [-1, 1]) k.ball(0.27, 0xff6aa8, s * 0.22, 0, 0, 1.05, 0.72, 0.4, 0.15, 12); k.box(0.72, 0.1, 0.1, 0xff6aa8, 0, 0.02, -0.04, 0, 0, 0, 0.15); for (const s of [-1, 1]) k.ring(0.11, 0.022, 0x3a1030, s * 0.22, 0.03, 0.11, 0, 0, 0, 0, 10, -Math.PI); }, 6);
        this.shades = mesh((k) => { for (const s of [-1, 1]) k.ball(0.3, 0x14101c, s * 0.31, 0, 0, 1.05, 0.8, 0.3, 0, 14); k.box(0.3, 0.07, 0.08, 0xff5a8a, 0, 0.08, 0.02, 0, 0, 0, 0.4); for (const s of [-1, 1]) { k.box(0.12, 0.05, 0.03, 0xffffff, s * 0.31 - 0.08, 0.08, 0.1, 0, 0, 0.6, 0.9); } });
        this.hat = mesh((k) => { k.cyl(1.0, 1.08, 0.07, 0xf0cc6a, 0, 0, 0, 0, 0, 0, 0.12, 24); k.ball(0.52, 0xf4d47a, 0, 0.06, 0, 1, 0.85, 1, 0.12, 16); k.cyl(0.54, 0.55, 0.13, 0xd8304a, 0, 0.12, 0, 0, 0, 0, 0.2, 20); });
        this.cave = mesh((k) => {
            const s = new THREE.Shape(); s.moveTo(-6, -6); s.lineTo(6, -6); s.lineTo(6, 6); s.lineTo(-6, 6); s.closePath();
            const h = new THREE.Path(), n = 44; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, r = 1 + Math.sin(i * 2.7) * 0.035 + Math.sin(i * 5.1) * 0.03, x = Math.cos(a) * 0.9 * r, y = Math.sin(a) * (a < Math.PI ? 0.72 : 0.86) * r - 0.04; i ? h.lineTo(x, y) : h.moveTo(x, y); } s.holes.push(h);
            k.put(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.12, bevelSegments: 2 }), 0x2c2140);
            for (let i = 0; i < 9; i++) { const x = -0.72 + i * 0.18, y = 0.7 * Math.sqrt(Math.max(0.05, 1 - (x / 0.92) ** 2)); if (Math.abs(x) > 0.3) k.cone(0.04 + (i % 3) * 0.015, 0.2 + (i % 4) * 0.05, 0x382a50, x, y - 0.03, 0.02, Math.PI, 0, 0, 0, 6); }
        }, { rim: 0.5 });
        for (const m of [this.shades, this.hat, this.cave]) { m.visible = false; P.add(m); }
    }
    sets() { return [this.mounds, this.sprouts, this.crowB, this.crowW, this.masks]; }
    stop() {
        if (!this.on) return;
        this.on = false; this.phase = '';
        for (const m of [this.shades, this.hat, this.cave]) m.visible = false;
        for (const q of this.sets()) { q.begin(); q.end(); }
        this.g.gfx.look = null; this.g.world.manual = false; delete document.body.dataset.day;
    }
    begin(next, fromTitle = false) {
        const g = this.g;
        this.build();
        this.on = true; this.next = next; this.t = 0; this.fresh = fromTitle;
        g.inv = 0; g.shots.length = g.hazards.length = g.knives.length = 0; g.wave = null; g.combo = 0; g.mult = 1;
        for (const k in g.power) g.power[k].t = 0;
        document.body.dataset.day = '1';
        this.seeds = []; this.suns = []; this.crows = []; this.puffs = []; this.d = 0; this.planted = 0; this.caught = 0; this.goldN = 0; this.run = 0; this.crowN = 0;
        // The trail of sunshine climbs and dips; the mounds lie where it dips.
        this.ph = rand(6);
        for (let q = 1; q <= GROUPS; q++) {
            for (let i = -1; i <= 1; i++) { const at = q * STEP + i * 7.5; this.seeds.push({ d: at, x: this.px(at) + (i ? rand(-0.5, 0.5) : 0), gold: i === 0 && q % 2 === 1 && q > 1, on: false, k: 0, s: rand(0.9, 1.15), r: rand(6) }); }
            for (let i = 0; i < 9; i++) { const at = (q - 1) * STEP + 14 + i * 3.6; if (at > 16) this.suns.push({ d: at, x: this.px(at), y: this.py(at), on: true }); }
            if (q > 2) this.crows.push({ d: q * STEP - 28, x: clamp(this.px(q * STEP - 28) + (q % 2 ? 2.4 : -2.4), -SP.fw + 0.6, SP.fw - 0.6), y: SP.hi - 1.6 - (q % 3) * 1.2, on: true, t: rand(6) });
        }
        this.len = GROUPS * STEP + 26;
        const W = g.world; W.manual = true; W.moonOnTarget = 1;
        g.audio.song = -1; g.audio.level = 4; g.audio.bpm = 104; g.audio.duckTarget = 1; g.audio.restart();
        g.targetY = Math.max(g.targetY, 4);
        if (fromTitle) { W.hour = 5.3; W.applyPalette(); this.go('garden'); } else {
            this.go('home');
            g.ui.banner('SUNRISE', 'You let the light out. Home, everyone.', 2.6);
            this.flock = Array.from({ length: 9 }, (_, i) => ({ x: ((i % 5) - 2) * 2.1 + rand(-0.5, 0.5), y: rand(1, 5), z: 10 + i * 2.4, s: rand(0.45, 0.7), p: rand(6), c: pick([[1, 0.9, 1.1], [0.9, 0.6, 1.3], [1.2, 0.7, 0.8], [0.7, 0.9, 1.4]]) }));
        }
    }
    px(d) { return Math.sin(d * 0.036 + this.ph) * SP.fw * 0.62 + Math.sin(d * 0.013 + this.ph * 2) * SP.fw * 0.25; }
    py(d) { const u = 0.5 - 0.5 * Math.cos((d / STEP) * TAU); return lerp(SP.lo + 0.7, SP.hi - 0.9, Math.pow(u, 0.75)); }
    go(p) {
        const g = this.g; this.phase = p; this.pt = 0;
        if (p === 'garden') {
            g.world.speedTarget = V;
            g.ui.hint('Swoop low over the mounds to plant pumpkins', 4);
            g.after(5.2, () => { if (this.on && this.phase === 'garden') g.ui.hint('Follow the sunshine. It makes them grow', 3.6); });
        } else if (p === 'sleep') {
            const all = this.seeds.length;
            this.sun = this.caught / this.suns.length; this.score = this.planted / all;
            g.world.speedTarget = 0; g.audio.song = -2; g.audio.bpm = 84; g.audio.restart();
            g.ui.banner(this.planted ? `${this.planted} PLANTED` : 'LAZY DAY', this.score > 0.9 ? 'Best garden in the county. Now, bed.' : this.planted ? 'Good work. Now, bed.' : 'Never mind. The weeds look happy.', 2.4);
            const L = Math.max(6, this.planted);
            this.patch = Array.from({ length: L }, (_, i) => {
                const gold = i < this.goldN; const row = Math.floor(i / 5), c = i % 5, d = 9 + row * 6.5 + (c % 2) * 1.6;
                return { x: ((c - 2) / 2.35 + rand(-0.06, 0.06)) * SP.fw * (1 + SP.ax * d), z: -d, s: rand(0.95, 1.35) * (0.72 + 0.5 * this.sun) * (gold ? 1.25 : 1), gold, face: (Math.random() * 8) | 0, seed: Math.random(), col: gold ? [1.35, 1, 0.25] : pick([[1, 0.42, 0.07], [0.98, 0.35, 0.05], [1, 0.5, 0.1]]), wake: rand(0, 1.1), carve: [0, 0, 0, 0], v: 0, y: 0, up: 0 };
            });
            g.addScore(this.planted * 200 + this.caught * 25);
        }
    }
    tap() { if (this.phase === 'home' && this.pt > 0.7) this.go('garden'); else if (this.phase === 'sleep' && this.pt > 1.2 && this.pt < 7) this.pt = 7; }
    skip() { if (!this.on) return; if (this.phase !== 'sleep') this.go('sleep'); this.pt = Math.max(this.pt, 7); this.g.world.hour = Math.max(this.g.world.hour, 7.4); }
    chime(n, t = 0) { const a = this.g.audio; if (!a.ctx) return; const f = 440 * 2 ** ((CHIME[Math.min(n, 11)] - 69) / 12); a.tone('sine', f, f, 0.6, 0.2, { t, rev: 0.6 }); a.tone('triangle', f * 2, f * 2, 0.3, 0.07, { t, rev: 0.6 }); }

    update(dt, rdt) {
        const g = this.g, W = g.world;
        this.t += dt; this.pt += dt;
        g.batY = damp(g.batY, 0, 4.5, dt); g.inv = 0; g.shield = 100;
        for (const q of this.sets()) q.begin();
        if (this.phase === 'home') this.home(dt, rdt); else if (this.phase === 'garden') this.garden(dt, rdt); else this.sleep(dt, rdt);
        if (this.on) { for (const q of this.sets()) q.end(); W.applyPalette(); }
    }
    bat(dt) { // dressed for the weather
        const g = this.g; g.drawBat(dt);
        const bank = clamp(-g.bvx * 0.05, -0.8, 0.8), y = g.batYNow + Math.sin(g.t * 2.4) * 0.07, k = Math.min(1, this.t * 1.5), r = bank * 0.6, S = Math.sin(r), C = Math.cos(r);
        const at = (m, dx, dy, z, s) => { m.visible = true; m.position.set(g.bx + dx * C - dy * S, y + dy * C + dx * S + (1 - k) * 5, z); m.rotation.set(-0.1, bank * 0.8, r); m.scale.setScalar(s); };
        at(this.shades, 0, 0.47, 0.62, 0.64); at(this.hat, 0, 0.74, 0.14, 0.58);
    }
    home(dt, rdt) {
        const g = this.g, T = 4.6;
        g.world.hour = Math.max(g.world.hour, 4.9); g.world.hour = damp(g.world.hour, 5.7, 0.7, dt); g.world.speedTarget = 24;
        g.steer(rdt); this.bat(dt);
        for (const b of this.flock) { b.z -= dt * (13 + b.p); const sw = Math.sin(this.t * 2 + b.p); g.bats.add(b.x + sw * 0.8, b.y + 1.5 + Math.sin(this.t * 3 + b.p) * 0.4, b.z, b.s, b.s, b.s, 0, sw * 0.3, sw * 0.3, b.c[0], b.c[1], b.c[2], clamp((b.z - 3) / 5, 0, 0.9), this.t * 13 + b.p, 0.2); g.S.pool(b.x, b.z, 0.9, 0, 0, 0, 0.3); }
        if (this.pt > T) this.go('garden');
    }
    garden(dt, rdt) {
        const g = this.g, S = g.S, W = g.world, u = this.d / this.len;
        W.hour = damp(W.hour, lerp(5.85, 6.35, u), 1, dt);
        g.steer(rdt); this.bat(dt);
        const od = this.d; this.d += W.speed * dt;
        const low = SP.lo + 2.7;
        for (const s of this.seeds) {
            const z = this.d - s.d; if (z < -90 || z > 12) continue;
            const was = od - s.d;
            if (!s.on && was < 0 && z >= 0) {
                if (Math.abs(g.bx - s.x) < 1.75 && g.by < low) {
                    s.on = true; this.planted++; this.run++; if (s.gold) this.goldN++;
                    this.chime(Math.min(11, this.run)); if (s.gold) { this.chime(7, 0.08); this.chime(9, 0.16); this.chime(11, 0.24); }
                    g.audio.boing(1.2 + this.run * 0.03); g.addScore(s.gold ? 500 : 100);
                    g.ui.pop(s.gold ? 'GOLDEN SEED' : `${this.planted}`, s.x, 3.2, 0, s.gold ? '#ffe05a' : '#c8ff8a', s.gold ? 1.3 : 1);
                    for (let i = 0; i < 12; i++) g.fx.spawn({ k: s.gold ? K.STAR : K.DOT, x: s.x, y: 0.6, z: 0, vx: rand(-4, 4), vy: rand(3, 8), vz: rand(-3, 3), g: -14, life: 0.8, s0: 0.35, s1: 0.1, r: s.gold ? 1.4 : 0.6, gg: s.gold ? 1.1 : 0.42, b: 0.2, a: 0.9, cover: s.gold ? 0 : 0.6 });
                } else this.run = 0;
            }
            s.k = damp(s.k, s.on ? 1 : 0, 7, dt);
            this.mounds.add(s.x, 0.02, z, s.s, s.s, s.s, 0, s.r, 0, s.gold ? 1.6 : 1, s.gold ? 1.5 : 1, 1, clamp((z - 5) / 6, 0, 0.9), 0, s.gold ? 0.35 : 0);
            if (s.k > 0.02) { const b = s.k * (1 + 0.3 * Math.sin(s.k * 9) * (1 - s.k)); this.sprouts.add(s.x, 0.35, z, b, b, b, 0, s.r, Math.sin(this.t * 5) * 0.1); }
            else { const p = 0.6 + 0.4 * Math.sin(this.t * 7 + s.d), f = clamp((z + 70) / 30, 0, 1); S.pool(s.x, z, 1.9, (s.gold ? 0.9 : 0.5) * p * f, 0.65 * p * f, 0.12 * f); if (s.gold) S.at(K.STAR, s.x, 1.3 + p * 0.4, z, 1.1, 1.1, this.t * 2, 1.2 * f, 0.95 * f, 0.25 * f); }
        }
        for (const q of this.suns) {
            const z = this.d - q.d; if (!q.on || z < -75 || z > 3) continue;
            if (Math.abs(z) < 1.2 && Math.hypot(g.bx - q.x, g.by - q.y) < 1.7) { q.on = false; this.caught++; this.chime((this.caught % 5) + 4); g.addScore(25); g.fx.ring(q.x, q.y, 0, 1.8, 0.3, 1.5, 1.1, 0.4); for (let i = 0; i < 5; i++) g.fx.spawn({ k: K.STAR, x: q.x, y: q.y, z: 0, vx: rand(-5, 5), vy: rand(-3, 6), life: 0.5, s0: 0.6, s1: 0.1, r: 1.4, gg: 1.1, b: 0.4 }); continue; }
            const f = clamp((z + 75) / 25, 0, 1), p = 1 + 0.12 * Math.sin(this.t * 8 + q.d); ray(v, q.x, q.y, Math.max(0, -z));
            S.at(K.DOT, v.x, v.y, z, 0.62 * p, 0.62 * p, 0, 1.0 * f, 0.62 * f, 0.1 * f, 0.9 * f); S.at(K.STAR, v.x, v.y, z + 0.1, 1.15 * p, 1.15 * p, this.t * 1.3 + q.d, 0.8 * f, 0.6 * f, 0.15 * f);
        }
        for (const c of this.crows) {
            const z = this.d - c.d; if (z < -70 || z > 14) continue; c.t += dt;
            if (c.on && Math.abs(z) < 1.6 && Math.hypot(g.bx - c.x, g.by - c.y) < 2) { c.on = false; c.v = 9; this.crowN++; g.audio.tone && g.audio.ctx && [0, 0.17].forEach((t) => g.audio.tone('sawtooth', 620, 380, 0.15, 0.16, { t, cut: 1700, q: 5 })); g.ui.pop('CAW!', c.x, c.y + 1, 0, '#e8dcff', 1.3); g.addScore(300); for (let i = 0; i < 9; i++) g.fx.spawn({ k: K.SMOKE, x: c.x, y: c.y, z: 0, vx: rand(-5, 5), vy: rand(-1, 5), life: 0.9, s0: 0.3, s1: 0.5, r: 0.06, gg: 0.05, b: 0.1, a: 0.9, cover: 0.9, g: -5 }); }
            if (!c.on) { c.v += dt * 10; c.x += Math.sign(c.x || 1) * c.v * dt; c.y += c.v * dt; }
            { const cy = c.y + Math.sin(c.t * 3) * 0.4, cz = c.on ? z : Math.min(z, 1), gh = clamp((z - 3) / 5, 0, 0.9), fl = Math.sin(c.t * (c.on ? 9 : 24)) * 0.75, tw = c.on ? 0 : c.v * 0.5; this.crowB.add(c.x, cy, cz, 0.95, 0.95, 0.95, 0, tw, 0, 1, 1, 1, gh); for (const s of [1, -1]) this.crowW.add(c.x + s * 0.25, cy + 0.1, cz, s * 0.95, 0.95, 0.95, 0, tw, s * fl, 1, 1, 1, gh); } g.S.pool(c.x, z, 1, 0, 0, 0, 0.35);
        }
        for (let i = 0; i < 7; i++) { // butterflies
            const z = ((i * 13 + this.d * 0.9) % 80) - 72, side = i % 2 ? 1 : -1, x = side * (SP.fw + 1.5 + Math.sin(this.t + i) * 1.2), c = [[1.4, 0.9, 0.3], [1.4, 0.5, 0.8], [0.6, 0.9, 1.5]][i % 3];
            g.bats.add(x, 1.8 + Math.sin(this.t * 2.3 + i * 2) * 0.9, z, 0.24, 0.24, 0.24, -0.9, i, 0, c[0], c[1], c[2], 0, this.t * 20 + i, 0.6);
        }
        if (this.d > this.len) this.go('sleep');
    }
    sleep(dt) {
        const g = this.g, S = g.S, W = g.world, cam = g.gfx.camera, t = this.pt, tan = g.gfx.baseTan, port = cam.aspect < 1;
        const mid = (SP.lo + SP.hi) / 2, cy = mid + 1.6;
        g.gfx.look = { x: 0, y: cy, z: 13, pitch: port ? -0.02 : -0.04, yaw: 0, k: 2.4 };
        this.shades.visible = this.hat.visible = false;
        // Time races by outside: the sun crosses the sky, clouds and shadows with it.
        W.hour = t < 7 ? lerp(Math.min(W.hour, 7.4), lerp(6.35, 7.55, sm(1.2, 7, t)), Math.min(1, dt * 4)) : Math.min(8, damp(W.hour, 8.05, 1.5, dt));
        const c = this.cave, z = 5.5, D = 13 - z, inn = 1 - (1 - clamp(t / 1.1, 0, 1)) ** 3, out = sm(9.6, 10.8, t), open = 1 + (1 - inn) * 3 + out * 2.6;
        c.visible = true; c.position.set(cam.position.x, cam.position.y, z); c.scale.set(tan * cam.aspect * D * open * 1.02, tan * D * open * 1.02, 1.5);
        const hang = (x, y, s, col, i) => { const sw = Math.sin(this.t * 1.1 + i) * 0.07, by = cam.position.y + tan * D * y * open; g.bats.add(cam.position.x + tan * cam.aspect * D * x * open, by, z + 0.6, s, s, s, 0, 0, Math.PI + sw, col[0], col[1], col[2], 0, 1.35 + Math.sin(this.t * 1.6 + i) * 0.06, 0.12); const wk = t > 8.4 ? sm(8.4, 8.6, t) * 0.62 : 0, o = (0.36 + wk) * s / 0.76; this.masks.add(cam.position.x + tan * cam.aspect * D * x * open + Math.sin(sw) * o, by - Math.cos(sw) * o, z + 0.6 + s * 0.72, s * 0.95, s * 0.95, s * 0.95, 0, 0, Math.PI + sw, i ? [0.6, 1, 0.7, 0.9][i] : 1, i ? [1, 0.8, 1.4, 1.2][i] : 1, i ? 1.5 : 1); return by; };
        const bs = Math.min(1, cam.aspect * 1.5); if (t > 0.5 && t < 10.6) { hang(0, 0.6, 0.62 * bs, [1.05, 0.95, 1.1], 0); hang(-0.44, 0.6, 0.42 * bs, [0.9, 0.6, 1.3], 1.4); hang(0.42, 0.62, 0.45 * bs, [1.2, 0.7, 0.8], 2.6); hang(0.64, 0.42, 0.34 * bs, [0.7, 0.9, 1.4], 3.7); }
        const n = Math.floor(t / 1.15); if (n !== this.zz && t > 1.4 && t < 7) { this.zz = n; g.ui.pop(['z', 'Z', 'Zz', 'ZZ'][n % 4], cam.position.x + 0.8 + (n % 2) * 0.5, cy + tan * D * 0.42, z, '#e6d8ff', 0.8 + (n % 3) * 0.25); if (g.audio.ctx) g.audio.tone('sine', 120, 80, 0.6, 0.14, { a: 0.25 }); }
        // The patch grows
        const grow = sm(1.4, 6.6, t), dusk = t - 7.7;
        this.patch.forEach((p, i) => {
            const k = clamp(grow * 1.5 - (i % 7) * 0.07, 0, 1), s = p.s * k * (1 + Math.sin(this.t * 7 + i) * 0.03 * (1 - k)), wild = i >= this.planted;
            if (k < 0.16) { const q = clamp(k * 7, 0, 1); this.sprouts.add(p.x, 0, p.z, q, q, q, 0, i, Math.sin(this.t * 4 + i) * 0.12); }
            if (dusk > p.wake) { const w = dusk - p.wake; if (!p.up) { p.up = 1; this.chime(i % 6, 0); if (i % 5 === 0) g.audio.laugh(1.5 + (i % 3) * 0.2); } p.carve[0] = p.carve[1] = Math.min(1, w * 3); p.carve[2] = p.carve[3] = clamp(w * 3 - 1, 0, 1); if (w > 0.75) { if (p.up === 1) { p.up = 2; p.v = 9; g.audio.boing(1 + (i % 4) * 0.15); } p.v += 16 * dt; p.y += p.v * dt; p.z -= p.v * 1.6 * dt; } }
            if (k > 0.03 && p.y < 40) { const l = (p.carve[0] + p.carve[3]) / 2; g.pumps.add(p.x, s * 0.74 + p.y, p.z, s, s, s, 0.12, Math.atan2(-p.x, 30), Math.sin(this.t * 2 + i) * 0.04 + (p.up === 2 ? Math.sin(this.t * 9 + i) * 0.2 : 0), p.carve, p.face, 0, l * 0.3, p.seed, wild ? [0.5, 0.6, 0.2] : p.col); S.pool(p.x, p.z, s * 1.5, l * 0.2, l * 0.08, 0.01, 0.4); if (l > 0.05) S.at(K.HALO, p.x, s * 0.74 + p.y, p.z - 0.8, s * 2.4, s * 2.4, i, l * 0.7, l * 0.28, l * 0.05); if (p.gold && Math.random() < dt * 8) g.fx.spawn({ k: K.STAR, x: p.x + rand(-1, 1), y: s + p.y + rand(-1, 1), z: p.z + 1, life: 0.6, s0: 0.1, s1: 0.7, r: 1.4, gg: 1.1, b: 0.4 }); }
        });
        if (t > 8.4 && !this.woke) { this.woke = true; g.ui.pop('!', cam.position.x, cy + tan * D * 0.3, z, '#ffd23a', 1.8); g.ui.hint('Oh no. They grew up.', 2.2); }
        if (t < 1) this.woke = false;
        if (t > 10.9) this.end();
    }
    end() {
        const g = this.g, sun = this.sun, good = this.score, night = Math.floor((this.next - 1) / 6);
        g.golds = Math.min(8, this.goldN + (sun > 0.85 ? 2 : sun > 0.5 ? 1 : 0));
        g.bx = g.targetX = 0; g.by = g.targetY = lerp(SP.lo, SP.hi, 0.36); g.batY = -5; g.inv = 1;
        this.stop();
        g.onDay && g.onDay(this.planted);
        g.beginLevel(this.next);
        // The garden pays its rent.
        const gifts = []; if (good > 0.85) gifts.push('life'); if (sun > 0.6) gifts.push('clone'); else if (sun > 0.3) gifts.push('rapid');
        gifts.forEach((k, i) => g.after(2.6 + i * 1.6, () => { if (g.state === 'play') g.dropCandy(rand(-2, 2), g.midY() + 1, -26, k); }));
        void night;
    }
}
