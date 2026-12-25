// The boss engine. A boss is one or more huge uncarved pumpkins, a costume, a set of props and a
// script (see roster.js). Every cut you finish opens a feature; open them all and the core is bare.
import { G, SP, unU, unV, addLight, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K } from './fx.js';
import { mesh, batch, free } from './kit.js';
import * as THREE from 'three';

const v3 = new THREE.Vector3();
export const FEAT = [[-0.35, 0.19], [0.35, 0.19], [0, -0.04], [0, -0.35]]; // eyeL eyeR nose mouth
const SHARE = [0.19, 0.19, 0.13, 0.2, 0.29]; // of a body's health: eyes, nose, mouth, core
export const HOME_Z = -26;
const E = { io: (u) => u * u * (3 - 2 * u), in: (u) => u * u, out: (u) => 1 - (1 - u) ** 2, lin: (u) => u };

export class Boss {
    constructor(g, def) {
        this.g = g; this.def = def; this.id = def.id;
        const n = (g.level - 1) % 6, night = Math.floor((g.level - 1) / 6);
        this.slot = n; this.night = night;
        const total = [115, 150, 182, 210, 235, 300][n] * (1 + night * 0.35) * (def.tough || 1);
        this.R = def.R || 4.5; this.x = 0; this.y = 10; this.z = HOME_Z; this.t = 0;
        this.home = { x: 0, y: def.y || 10, z: def.z || HOME_Z };
        const list = def.bodies || [{}];
        this.bodies = list.map((q) => {
            const share = total / list.length;
            const o = { R: q.R || this.R, face: q.face ?? def.face, col: (q.col || def.col).slice(), x: 0, y: 10, z: HOME_Z, sc: 1, sx: 1, sy: 1, hp: SHARE.map((s) => s * share), max: SHARE.map((s) => s * share), carveV: [0, 0, 0, 0], done: 0, flash: 0, kick: 0, kz: 0, glow: 0, ghost: 0, crack: 0, roll: 0, rx: 0, ry: 0, on: true, hide: false, core: false, wx: 0, wy: 0, wz: 0 };
            o.targets = [0, 1, 2, 3, 4].map((f) => ({ f, body: o, x: 0, y: 0, z: HOME_Z, r: 1, on: false, bias: f === 2 ? 0.16 : 0.1 }));
            return o;
        });
        this.total = total;
        this.b = this.bodies[0];
        this.phase = 'intro'; this.active = false; this.showBar = false; this.guard = false; this.mad = false;
        this.moveI = 0; this.atk = 1.2; this.mt = 0; this.loomT = rand(6, 9); this.near = false; this.jobs = []; this.parts = []; this.objs = []; this.batches = []; this.targets = [];
        this.rig = new THREE.Group(); g.gfx.play.add(this.rig); this.objs.push(this.rig);
        this.introT = def.introT || 2.6;
        if (def.build) def.build(this, g);
        g.ui.bossName(def.name);
        g.audio.duckTarget = 1;
        if (!def.quiet) { g.audio.roar(1); g.gfx.shake(0.5); }
    }
    // ------------------------------------------------------------ props
    prop(fn, opts) { const m = mesh(fn, opts); this.g.gfx.play.add(m); this.objs.push(m); return m; }
    wear(fn, opts) { const m = mesh(fn, opts); this.rig.add(m); return m; }
    wearOn(o, fn, opts) { if (!o.rig) { o.rig = new THREE.Group(); this.g.gfx.play.add(o.rig); this.objs.push(o.rig); } const m = mesh(fn, opts); o.rig.add(m); return m; }
    ammo(fn, n = 24, opts) { const q = batch(this.g.gfx.play, fn, n, opts); q.begin(); this.batches.push(q); return q; }
    dispose() {
        for (const o of this.objs) free(o);
        for (const q of this.batches) free(q.mesh);
        this.objs.length = this.batches.length = 0; this.gone = true; this.active = false;
        this.g.audio.duckTarget = 1; this.g.pull = null; this.g.gfx.zoomTarget = 0;
        this.g.world.moonOnTarget = 1;
    }
    later(t, fn) { this.jobs.push({ t, fn }); }
    repeat(n, gap, fn, t0 = 0) { for (let i = 0; i < n; i++) this.later(t0 + i * gap, () => fn(i)); }
    say(s, o = this.b) { this.g.ui.say(s, o.x + (o.x > 0 ? -o.R * 0.3 : o.R * 0.3), o.y + o.R * 1.15, o.z); }
    get hpFrac() { let a = 0; for (const o of this.bodies) for (const h of o.hp) a += Math.max(0, h); return a / this.total; }
    get sp() { return this.g.shotV() * (this.mad ? 1.08 : 0.95); }
    // Something separate that can be shot: gloves, goons, a cauldron.
    part(o) { const p = { x: 0, y: 0, z: HOME_Z, r: 1.5, hp: 20, on: true, bias: 0.05, wx: 0, wy: 0, wz: 0, flash: 0, part: true, ...o }; p.max = p.hp; this.parts.push(p); return p; }

    // ------------------------------------------------------------ being hit
    nearest(x, y, z) {
        let t = this.targets[0], dist = 1e9;
        for (const q of this.targets) if (q.on) { const d = Math.hypot(q.x - x, q.y - y, (q.z - z) * 0.5); if (d < dist) { dist = d; t = q; } }
        return { t: t || { x: this.x, y: this.y, z: this.z, r: this.R }, dist };
    }
    knife(k, oz) {
        for (const p of this.parts) if (p.on && p.z - p.r < oz && p.z + p.r > k.z && Math.hypot(p.x - k.x, p.y - k.y) < p.r + 0.3) {
            if (p.block) { this.block(k); return; }
            k.alive = false; this.g.audio.thunk(); this.g.fx.chip(k.x, k.y, p.z + p.r, p.col || [0.9, 0.7, 0.4], 4, 1.4); this.hit(p, k.pierce ? 2 : 1); return;
        }
        for (const o of this.bodies) {
            if (!o.on || o.ghost > 0.5) continue;
            const dx = (k.x - o.x) / o.R, dy = (k.y - o.y) / (o.R * 0.84), q = dx * dx + dy * dy;
            if (q > 1.04) continue;
            const face = o.z + Math.sqrt(Math.max(0, 1 - q)) * o.R * 0.9;
            if (k.z > face || oz < o.z - o.R) continue;
            if (this.guard) { this.block(k); return; }
            k.alive = false;
            let t = k.to && k.to.body === o && k.to.on ? k.to : null, n = k.pierce ? 1.9 : 1;
            if (!t) { let d = 9; for (const c of o.targets) if (c.on) { const e = Math.hypot(c.x - k.x, c.y - k.y); if (e < d) { d = e; t = c; } } if (d > o.R * 0.4) n *= 0.6; }
            if (!t) return;
            this.g.audio.bossHit();
            this.g.fx.chip(k.x, k.y, face + 0.2, o.col, 5, 1.6);
            this.hit(t, n);
            return;
        }
    }
    block(k) {
        k.alive = false;
        this.g.audio.clank(); this.g.fx.chip(k.x, k.y, k.z + 1, [0.8, 0.85, 1], 5, 1.5);
        if (this.def.onBlock) this.def.onBlock(this, k);
        if (!this.told) { this.told = true; this.g.ui.hint(this.def.blockHint || 'Blocked! Wait for an opening', 2.2); }
    }
    hit(t, n) {
        if (!this.active) return;
        if (t.part) {
            if (t.block) return;
            t.hp -= n; t.flash = 1; this.g.addScore(10); this.charge(n * 0.5);
            if (t.onHit) t.onHit(t);
            if (t.hp <= 0 && t.on) { t.on = false; this.g.addScore(300); this.g.fx.burst(t.x, t.y, t.z, t.r * 0.9, t.col || [1, 0.5, 0.1]); this.g.audio.burst(5, 1.2); if (t.onDie) t.onDie(t); }
            return;
        }
        if (this.guard) return;
        this.damage(t.body, t.f, n);
    }
    returned(s) { // one of its own balls, sent back
        s.back = 0; s.hp = 0; s.home = 0; s.g = 0; s.bounce = 0; s.sent = true;
        const o = this.b, T = Math.max(0.25, (s.z - o.z) / 46);
        s.vx = (o.x - s.x) / T; s.vy = (o.y - s.y) / T; s.vz = -46; s.t = 0;
        this.g.audio.bounce(); this.g.gfx.punch(4); this.g.addScore(100);
        this.later(T, () => { if (!s.alive || !this.active) return; s.alive = false; this.g.fx.burst(o.x, o.y, o.z + o.R, 1.6, [1, 0.6, 0.2]); this.g.gfx.shake(0.5); this.g.audio.thunk(); this.damage(o, 3, 9); if (this.def.onReturn) this.def.onReturn(this); });
    }
    lantern() {
        const n = Math.max(16, this.total * 0.1);
        this.g.gfx.shake(1); this.g.audio.roar(1.25);
        for (const p of this.parts) if (p.on && !p.block) this.hit(p, 12);
        const live = this.bodies.filter((o) => o.on), was = this.guard;
        this.guard = false;
        for (const o of live) { o.flash = 1; o.kick = 1.6; this.damage(o, 3, n / live.length); if (this.phase === 'dying') break; }
        this.guard = was && this.phase === 'fight';
    }
    charge(n) {
        const g = this.g;
        if (g.charge < 100) g.charge = Math.min(99.9, g.charge + n * 0.27);
        if (g.charge > 99) { g.charge = 99; g.wisp(this.b.x, this.b.y, this.b.z, 2); }
    }
    damage(o, f, n) {
        if (!this.active || !o.on || this.phase !== 'fight') return;
        const g = this.g;
        n *= this.weak || 1;
        o.flash = Math.max(o.flash, 0.16); o.kick = Math.min(1, o.kick + 0.12); o.kz = Math.min(1.4, o.kz + 0.25);
        g.addScore(10); this.charge(n);
        if (this.def.onHurt && this.def.onHurt(this, o)) return;
        let guard = 0;
        while (n > 0 && guard++ < 6) { // spill over to whatever is still dark
            if (o.core) f = 4; else if (f === 4 || o.hp[f] <= 0) f = o.hp.findIndex((h, i) => h > 0 && i < 4);
            if (f < 0) { o.core = true; f = 4; }
            const d = Math.min(n, o.hp[f]);
            o.hp[f] -= d; n -= d;
            if (o.hp[f] <= 0.001) {
                o.hp[f] = 0;
                if (f === 4) { this.fell(o); return; }
                this.cutOut(o, f);
                if (o.done >= 4) return;
            }
        }
        if (!this.mad && this.hpFrac < (this.def.madAt || 0.5)) this.anger();
    }
    cutOut(o, f) {
        const g = this.g, fx = o.x + FEAT[f][0] * o.R, fy = o.y + FEAT[f][1] * o.R, fz = o.z + o.R;
        o.done++;
        o.flash = 0.6; o.kick = 1.3; o.kz = 2; o.roll += (FEAT[f][0] || rand(-0.2, 0.2)) * 1.2;
        g.slow(0.14, 0.26); g.gfx.shake(0.8); g.gfx.flash(0.24, 5); g.gfx.ab = 0.9; g.gfx.punch(14);
        g.audio.bossCarve(o.done); g.audio.roar((this.def.voice || 1) * (1 + o.done * 0.1));
        v3.set(fx, fy, fz + 2); addLight(v3, 1, 0.58, 0.18, 12, 1.5);
        g.fx.burst(fx, fy, fz, 2, o.col, 1.1);
        g.fx.ring(o.x, o.y, fz, o.R * 2.4, 0.6, 1.6, 0.9, 0.3, 0.1);
        g.addScore(750);
        for (const s of g.shots) if (Math.hypot(s.x - fx, s.y - fy, s.z - fz) < 9) g.eatShot(s);
        const cuts = this.bodies.reduce((a, q) => a + q.done, 0);
        if (cuts === 1 || cuts === 3) g.dropCandy(fx, fy, fz);
        this.reel();
        if (this.def.onCut) this.def.onCut(this, o, f);
        if (o.done >= 4) { o.core = true; if (this.bodies.length === 1) g.ui.hint('The core is open!', 1.8); }
        const Q = this.def.quips;
        if (this.mad || this.hpFrac >= (this.def.madAt || 0.5)) this.later(0.35, () => { if (this.active) this.say(Q[(cuts - 1) % Q.length], o); });
    }
    anger() {
        const g = this.g;
        this.mad = true; this.near = false; this.madT = 1.5; this.atk = 1.7; this.jobs.length = 0; g.hazards.length = 0;
        for (const s of g.shots) g.eatShot(s);
        g.audio.roar(0.8 * (this.def.voice || 1)); g.audio.warn(); g.gfx.shake(0.9); g.gfx.flash(0.18, 4, 0xff5030); g.gfx.punch(-10);
        g.audio.bpm = Math.min(168, g.audio.bpm + 12);
        g.fx.ring(this.b.x, this.b.y, this.b.z + this.b.R, this.b.R * 4, 0.7, 1.6, 0.3, 0.15, 0.12);
        this.say(this.def.rage);
        this.loom(1.2); // rage presses closer
        if (this.def.angry) this.def.angry(this, g);
    }
    // One body is out. The fight ends with the last one.
    fell(o) {
        const g = this.g, left = this.bodies.filter((q) => q.on && q !== o);
        if (left.length) {
            o.on = false; o.hide = true; if (o.rig) o.rig.visible = false;
            g.slow(0.2, 0.4); g.gfx.shake(1); g.audio.bossDie(); g.gfx.flash(0.4, 3);
            g.fx.burst(o.x, o.y, o.z, o.R, o.col, 1.2);
            if (this.def.onFall) this.def.onFall(this, o, left);
            return;
        }
        this.phase = 'dying'; this.active = false; this.showBar = false; this.dt = 0; this.pops = 0; this.jobs.length = 0; this.guard = false; this.b = o; this.path = null; this.weak = 0;
        g.hazards.length = 0; g.inv = 9; g.pull = null; g.lock = null;
        for (const s of g.shots) g.eatShot(s);
        g.slow(0.16, 0.6); g.gfx.flash(0.4, 3); g.gfx.shake(1); g.gfx.zoomTarget = 0.12;
        g.audio.level = 0; g.audio.roar(0.7); g.audio.bossCarve(5);
        this.later(0.15, () => this.say(this.def.bye));
        for (const e of g.enemies) if (e.alive) { e.stage = e.max - 1; g.links.push({ x: o.x, y: o.y, z: o.z, e, t: 0, d: 0.3 + rand(0.4), depth: 1 }); }
        if (this.def.fall) this.def.fall(this, g);
        this.x = o.x; this.y = o.y; this.z = o.z;
    }

    // ------------------------------------------------------------ attack vocabulary
    get mx() { return this.b.x; }
    get my() { return this.b.y - this.b.R * 0.35; }
    get mz() { return this.b.z + this.b.R * 0.9; }
    // Fire at the bat, crossing its window dx, dy away from it.
    at(dx = 0, dy = 0, speed = this.sp, o = {}, from) {
        const g = this.g, x = from ? from[0] : this.mx, y = from ? from[1] : this.my, z = from ? from[2] : this.mz;
        g.audio.enemyShot(); this.b.kick = Math.max(this.b.kick, 0.35);
        return g.shoot(x, y, z, ...g.aimAt(x, y, z, speed, dx, dy), o);
    }
    // Fire so that it crosses the window at an absolute spot.
    to(x, y, speed = this.sp, o = {}, from) { return this.at(x - this.g.bx, y - this.g.by, speed, o, from); }
    fan(n, width, speed, o) { for (let i = 0; i < n; i++) this.at(n > 1 ? (i / (n - 1) - 0.5) * width : 0, 0, speed, o); }
    halo(n, r, speed, o, off = 0) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + off; this.at(Math.cos(a) * r, Math.sin(a) * r, speed, o); } }
    // Thrown in an arc that lands on the bat's window after T seconds.
    lob(x, y, T, o = {}, from) {
        const g = this.g, sx = from ? from[0] : this.mx, sy = from ? from[1] : this.b.y, sz = from ? from[2] : this.mz, gr = o.g ?? 16;
        return g.shoot(sx, sy, sz, (x - sx) / T, (y - sy) / T + 0.5 * gr * T, -sz / T, { ...o, g: gr });
    }
    // A flying wall of shots with a hole in it near the bat.
    wall(speed, o = {}, hole = 1.9) {
        const g = this.g, hx = clamp(g.bx + pick([-1, 1]) * rand(1.4, 3), -SP.fw + 1, SP.fw - 1), hy = clamp(g.by + rand(-2, 2), SP.lo + 1, SP.hi - 1), step = SP.fw > 6 ? 2.3 : 1.75;
        const nx = Math.ceil(SP.fw / step), z = this.b.z + 2, D = -z;
        for (let i = -nx; i <= nx; i++) for (let v = SP.lo; v <= SP.hi + 0.2; v += 1.85) {
            const u = i * step;
            if (Math.hypot(u - hx, v - hy) < hole) continue;
            const T = D / speed, sx = u * (1 + SP.ax * D), sy = SP.y0 + (v - SP.y0) * (1 + SP.ay * D);
            g.shoot(sx, sy, z, (u - sx) / T, (v - sy) / T, speed, { r: 0.42, ...(typeof o === 'function' ? o(i, v) : o) });
        }
        g.audio.enemyShot();
    }
    summon(n, line = 'Guards!') {
        const g = this.g;
        if (g.enemies.filter((e) => e.kind === 'guard').length > 3) return false;
        if (line) this.say(line);
        for (let i = 0; i < n; i++) { const e = g.addEnemy('guard', null); e.state = 'guard'; e.ga = (i / n) * Math.PI * 2; e.gr = 0.5; e.x = this.x; e.y = this.y; e.z = this.z; }
        return true;
    }
    // Scripted travel. The body rams whatever it meets while ram is set.
    go(x, y, z, dur, then, ease = 'io') { this.path = { a: [this.x, this.y, this.z], b: [x, y, z], t: 0, dur, then, e: E[ease] }; }
    // Bosses keep a home, but they loom: every so often one presses closer, hangs, and drifts back.
    loom(hold = 0.7) {
        if (this.def.noLoom || this.bodies.length > 1 || this.path || this.ram || this.phase !== 'fight') return;
        const g = this.g, back = () => { this.near = false; };
        this.near = true; // it holds its fire up close: this is your chance at its face
        g.audio.whoosh(0, 0.8); g.audio.nearing(0); g.gfx.shake(0.35);
        this.go(this.x * 0.5, this.home.y - 1, Math.min(this.home.z + 12, -9 - this.R * 0.9), 2, () => {
            this.b.kick = 0.8; g.audio.roar(0.9 * (this.def.voice || 1));
            this.go(this.x, this.y, this.z, hold + 0.5, () => { back(); this.go(this.home.x, this.home.y, this.home.z, 2.4, null, 'out'); }, 'lin');
        });
    }
    // A finished cut while it is in your face sends it reeling home.
    reel() { if (!this.near || this.ram || this.z < this.home.z + 8) return; this.near = false; this.go(this.home.x, this.home.y + 1, this.home.z - 3, 0.9, null, 'out'); }
    stay(t) { this.go(this.x, this.y, this.z, t); }
    charging(x, y, warn = 0.8, fly = 0.55, then) { // back up, mark the spot, come through it
        const g = this.g, o = this.b, r = o.R * 0.62;
        g.audio.warn();
        const h = g.strike(x, y, r, warn + fly * 0.86, { dmg: 0, only: 'mark' }); h.dmg = 0; h.r = r;
        this.go(this.x * 0.7 + x * 0.3, y + 3, this.z - 7, warn, () => {
            this.ram = true; g.audio.whoosh(0); g.audio.roar(1.4);
            const k = 1.75; // keep going, out past the camera
            this.go(this.x + (x - this.x) * k, this.y + (y - this.y) * k, this.z + (0 - this.z) * k, fly * k, () => {
                this.ram = false; this.x = clamp(-this.x, -8, 8); this.y = 26; this.z = -70;
                this.go(this.home.x, this.home.y, this.home.z, 1.3, then, 'out');
            }, 'lin');
        });
        return warn + fly * 1.75 + 1.3;
    }

    // ------------------------------------------------------------ frame
    update(dt) {
        const g = this.g, d = this.def;
        this.t += dt;
        for (const q of this.batches) q.begin();
        for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; if (!j) continue; j.t -= dt; if (j.t <= 0) { this.jobs.splice(i, 1); j.fn(); if (this.gone) return; } }
        const ox = this.x, oy = this.y, oz = this.z, pulse = G.uPulse.value;
        if (this.phase === 'intro') {
            const u = clamp(this.t / this.introT, 0, 1);
            if (d.intro) d.intro(this, u, dt, g); else { const k = E.out(u); this.x = Math.sin(u * 3.14) * 4; this.y = lerp(30, this.home.y, k); this.z = lerp(-90, this.home.z, k); this.b.roll = (1 - k) * 2; }
            if (u >= 1) {
                this.phase = 'fight'; this.active = true; this.showBar = true; this.b.roll = 0; this.b.kick = 1.2;
                g.gfx.shake(0.7); g.audio.laugh(0.8 * (d.voice || 1)); this.say(d.hello);
                g.ui.hint(d.tip || 'Aim for the eyes, nose and mouth', 2.8);
            }
        } else if (this.phase === 'fight') {
            this.mt += dt * (this.mad ? 1.25 : 1);
            if (this.madT > 0) this.madT -= dt;
            if (this.path) {
                const p = this.path; p.t += dt;
                const u = clamp(p.t / p.dur, 0, 1), k = p.e(u);
                this.x = lerp(p.a[0], p.b[0], k); this.y = lerp(p.a[1], p.b[1], k); this.z = lerp(p.a[2], p.b[2], k);
                if (u >= 1) { this.path = null; if (p.then) p.then(); }
            } else if (d.move) d.move(this, dt, g);
            else this.roam(dt, 0.55, 1);
            if (!this.path) this.near = false;
            if (g.state === 'play' && g.dead <= 0 && !(this.madT > 0) && !this.near) {
                this.atk -= dt;
                if (this.atk <= 0) {
                    const M = this.mad && d.mad ? d.mad : d.moves, w = M[this.moveI++ % M.length](this, g) || 0;
                    this.atk = (d.every || 2.4) * (this.mad ? 0.78 : 1) * (1.1 - this.slot * 0.05) + w;
                }
                if (!this.path && !this.ram && !this.jobs.length && this.atk > 0.5) {
                    this.loomT -= dt;
                    if (this.loomT <= 0) { this.loomT = rand(9, 14); this.loom(); }
                }
            }
        } else { this.dying(dt); if (this.gone) return; }
        if (d.tick) d.tick(this, dt, g);
        if (this.gone) return;

        if (this.bodies.length === 1) { this.b.x = this.x; this.b.y = this.y; this.b.z = this.z; }
        this.targets.length = 0;
        for (const p of this.parts) if (p.on) { p.flash = Math.max(0, p.flash - dt * 6); this.targets.push(p); }
        const vk = 1 - Math.exp(-10 * dt);
        const covered = this.guard && this.parts.some((p) => p.on && !p.block); // aim leans to the bodyguards while they shield the face
        for (const o of this.bodies) {
            if (o.hide) continue;
            if (dt > 0) { o.wx += ((o.x - (o.px ?? o.x)) / dt - o.wx) * vk; o.wy += ((o.y - (o.py ?? o.y)) / dt - o.wy) * vk; o.wz += ((o.z - (o.pz ?? o.z)) / dt - o.wz) * vk; }
            o.px = o.x; o.py = o.y; o.pz = o.z;
            this.drawBody(o, dt, pulse);
            for (const t of o.targets) {
                const F = t.f === 4 ? [0, -0.05] : FEAT[t.f];
                t.x = o.x + F[0] * o.R * o.sx * o.sc; t.y = o.y + F[1] * o.R * o.sy * o.sc; t.z = o.z + o.R * 0.45; t.r = o.R * (t.f === 4 ? 0.5 : t.f === 3 ? 0.3 : 0.2) * o.sc;
                t.wx = o.wx; t.wy = o.wy; t.wz = o.wz;
                t.on = o.on && o.ghost < 0.5 && !this.hideFace && !covered && (o.core ? t.f === 4 : t.f < 4 && o.hp[t.f] > 0);
                if (d.target) d.target(this, t);
                if (t.on) this.targets.push(t);
            }
            // Ramming
            if (this.ram && g.dead <= 0 && Math.abs(o.z) < o.R * 0.7 + 0.8 && Math.hypot(o.x - g.bx, o.y - g.batYNow) < o.R * 0.68 + 0.4) g.hurt(30);
        }
        if (this.madT > 0 || (this.mad && Math.random() < dt * 5)) for (const s of [-1, 1]) if (Math.random() < 0.5) g.fx.spawn({ k: K.SMOKE, x: this.b.x + s * this.b.R, y: this.b.y + this.b.R * 0.5, z: this.b.z, vx: s * rand(5, 10), vy: rand(1, 4), life: 0.6, s0: 0.5, s1: 2.2, r: 0.7, gg: 0.62, b: 0.66, a: 0.4, cover: 0.25, drag: 2 });
    }
    flush() { for (const q of this.batches) q.end(); }
    roam(dt, rate = 0.55, amp = 1, ry = 2.2) {
        const W = Math.max(2.5, Math.min(12, SP.fw * (1 + SP.ax * 26) - this.R * 0.75)) * amp;
        this.x = damp(this.x, this.home.x + Math.sin(this.mt * rate) * W, 3, dt); this.y = damp(this.y, this.home.y + Math.sin(this.mt * rate * 1.7) * ry, 3, dt); this.z = damp(this.z, this.home.z + Math.sin(this.mt * rate * 0.8 + 1) * 4, 3, dt);
    }
    drawBody(o, dt, pulse) {
        const g = this.g, d = this.def;
        o.flash = Math.max(0, o.flash - dt * 4); o.kick = damp(o.kick, 0, 7, dt); o.kz = damp(o.kz, 0, 8, dt); if (this.phase !== 'intro' && !o.hold) o.roll = damp(o.roll, 0, 3, dt);
        for (let i = 0; i < 4; i++) { const f = 1 - o.hp[i] / o.max[i]; o.carveV[i] = damp(o.carveV[i], o.hp[i] <= 0 ? 1.01 : f > 0 ? 0.16 + f * 0.6 : 0, o.hp[i] <= 0 ? 7 : 12, dt); if (o.carveV[i] > 1) o.carveV[i] = 1; }
        const c = o.carveV, lit = ((c[0] + c[1] + c[2] + c[3]) / 4) * (o.done / 4), core = o.core;
        o.glow = damp(o.glow, (core ? 0.5 + pulse * 0.35 : o.done * 0.09) + o.crack, 6, dt);
        const jit = (core ? 0.07 : 0) + (this.madT > 0 ? 0.16 : 0) + o.crack * 0.2 + (o.jit || 0);
        const px = o.x + rand(-jit, jit), py = o.y + o.kick * 0.5 + pulse * 0.12 + rand(-jit, jit), pz = o.z - o.kz;
        const s = o.R * o.sc * (1 + pulse * 0.014 + o.crack * 0.14), sq = o.kick * 0.06, pass = clamp((o.z - 1) / 5, 0, 0.9), gh = Math.max(o.ghost, pass);
        const rx = 0.08 - o.kick * 0.1 + o.rx, ry = clamp(Math.atan2(g.bx - o.x, 14 - o.z), -0.6, 0.6) + o.ry, rz = o.roll + Math.sin(this.t * 1.3) * 0.05;
        // Rage warms the skin
        const m = this.mad ? 0.25 + 0.15 * Math.sin(this.t * 7) : 0, col = o.tint || (o.tint = [0, 0, 0]);
        col[0] = lerp(o.col[0], 1.15, m); col[1] = lerp(o.col[1], 0.16, m * 0.7); col[2] = lerp(o.col[2], 0.06, m * 0.7);
        const sx = s * o.sx * (1 + sq), sy = s * o.sy * (1 - sq), sz = s * o.sx;
        if (!o.bare) g.big.add(px, py, pz, sx, sy, sz, rx, ry, rz, c, o.face, o.flash, o.glow, 0.37, col, 0, gh, o.crack);
        const r = o.rig || (o === this.b ? this.rig : null);
        if (r) { r.position.set(px, py, pz); r.rotation.set(rx, ry, rz); r.scale.set(sx, sy, sz); r.visible = gh < 0.6 && !this.noRig; }
        o.at = [px, py, pz, rx, ry, rz, s];
        g.S.pool(px, pz, s * 1.4, lit * 0.3, lit * 0.13, lit * 0.03, 0.4 * (1 - gh));
        if (!o.bare) for (let i = 0; i < 4; i++) if (o.hp[i] <= 0) { // light pours out of every finished cut
            const hx = px + FEAT[i][0] * sx, hy = py + FEAT[i][1] * sy, a = (0.5 + o.glow * 0.3) * (1 - gh), w = i === 3 ? 1.5 : 1.05;
            g.S.at(K.HALO, hx, hy, pz + s * 0.95, s * w * 0.9, s * w * 0.9, i + this.t * 0.06, a * 0.38, a * 0.17, a * 0.035, 0, i * 0.23);
        }
        if (lit > 0.05) {
            g.S.at(K.HALO, px, py, pz - s * 0.6, s * 2.6, s * 2.6, this.t * 0.03, lit * 0.85, lit * 0.36, lit * 0.07, 0, 0.7);
            this.lt = (this.lt || 0) - dt; if (this.lt <= 0) { this.lt = 0.14; v3.set(px, py - s - 1.5, pz + s); addLight(v3, 1, 0.52, 0.15, 3 * lit, 5); }
        }
        if (d.dress) d.dress(this, o, dt);
    }

    dying(dt) {
        const g = this.g, d = this.def, o = this.b, T = d.endT || 2.2;
        this.dt += dt; g.inv = 9;
        const t = this.dt;
        if (d.defeat) d.defeat(this, t, dt, g);
        else { o.crack = clamp(t / 1.7, 0, 1); this.settle(dt); this.spears(t); }
        this.popT = (this.popT ?? 0.25) - dt;
        if (!d.noPops && this.popT <= 0 && t < T - 0.3) { this.popT = 0.24; const a = rand(6.3); g.fx.burst(o.x + Math.cos(a) * o.R * 0.7, o.y + Math.sin(a) * o.R * 0.6, o.z + o.R * 0.6, 1.3, o.col, 0.55); g.audio.burst(this.pops++, 0.9); g.gfx.addShake(0.2); v3.set(o.x, o.y, o.z + 6); addLight(v3, 1, 0.6, 0.2, 3, 3); }
        if (t > T && !this.boomed) {
            this.boomed = true;
            const c = d.boom || o.col, big = d.softEnd ? 0.45 : 1;
            g.audio.bossDie();
            if (!d.noBoom) { g.fx.burst(o.x, o.y, o.z, o.R * 1.05 * big, c, 1.4); g.fx.burst(o.x, o.y + 0.6, o.z, o.R * 0.7 * big, [1, 0.75, 0.3], 1); }
            const x = o.x, y = o.y, z = o.z;
            for (let i = 0; i < 3; i++) g.after(0.05 + i * 0.12, () => g.fx.ring(x, y, z, (22 + i * 5) * big, 1, 1.6, 0.9, 0.35, 0.07));
            for (let i = 0; i < 24; i++) { g.wisp(x + rand(-4, 4), y + rand(-4, 4), z, 2, -rand(0.5)); }
            v3.set(x, y, z + 4); addLight(v3, 1, 0.66, 0.26, 20 * big, 1.1);
            g.gfx.flash(0.85 * big, 1.9); g.gfx.shake(1.2 * big); g.gfx.ab = 1.6 * big; g.gfx.punch(-30 * big); g.gfx.zoomTarget = 0;
            g.world.uSky.uFlash.value = 1.2 * big;
            g.slow(0.22, 0.5);
            g.inv = 3;
            if (this.id === 'moon') g.world.setHour(5);
            g.bossDown();
        }
    }
    settle(dt, x = 0, y = 9, z = -20, k = 2) { this.x = damp(this.x, x, k, dt); this.y = damp(this.y, y, k, dt); this.z = damp(this.z, z, k, dt); this.b.x = this.x; this.b.y = this.y; this.b.z = this.z; }
    spears(t, col = [1, 0.5, 0.14]) { // light breaks through the shell
        const g = this.g, o = this.b, n = Math.min(14, Math.floor(t * 9));
        for (let i = 0; i < n; i++) {
            const a = i * 2.4 + t * 0.25, L = (5 + t * 14) * (0.7 + 0.3 * Math.sin(i * 7)), f = clamp(t - i * 0.1, 0, 1);
            g.S.line(K.STREAK, o.x + Math.cos(a) * L, o.y + Math.sin(a) * L, o.z + 6, o.x, o.y, o.z + 5, 2.4 * f, col[0] * 0.7 * f, col[1] * 0.7 * f, col[2] * 0.7 * f);
        }
        g.S.at(K.DOT, o.x, o.y, o.z + 5, 8 + o.crack * 7, 8 + o.crack * 7, 0, o.crack * 0.32, o.crack * 0.17, o.crack * 0.05);
    }
}
export { unU, unV };
