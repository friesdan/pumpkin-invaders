// The rules. Every cut lets light out; light jumps to the neighbours; chains are everything.
import { G, addLight, toWorld, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K, CANDY } from './fx.js';
import { PumpkinBatch, pumpkinGeometry, FACE } from './pumpkins.js';
import { makeBats, makeKnives, makeBooks, witch } from './models.js';
import { Boss, BOSSES } from './bosses.js';
import { POWER, clock } from './ui.js';
import * as THREE from 'three';

export const TOP = 15.6;
const KNIFE_V = 27;
const CHAIN_R = 2.45;
const SKIN = {
    plain: [[1.0, 0.42, 0.07], [0.98, 0.35, 0.05], [1.0, 0.5, 0.1]],
    diver: [[1.0, 0.2, 0.1]],
    ghost: [[0.78, 0.86, 1.0]],
    iron: [[0.86, 0.33, 0.08]],
    split: [[0.5, 0.72, 0.18]],
    hex: [[0.68, 0.3, 0.95]],
    mini: [[0.72, 0.8, 0.2]],
    guard: [[1.0, 0.72, 0.16]],
};
const MAXHP = { split: 5, mini: 2, guard: 2 };
const QUIPS = {
    1: ['7 PM', 'Trick or treat'], 2: ['8 PM', 'The patch wakes up'], 4: ['10 PM', 'Things that fade'], 5: ['11 PM', 'Iron rations'],
    7: ['1 AM', 'Two heads, then three'], 8: ['2 AM', 'Hexed'], 10: ['4 AM', 'Nobody sleeps'], 11: ['5 AM', 'The last dark hour'],
};
const v3 = new THREE.Vector3();
const ease = (t) => 1 - (1 - t) ** 3;
const tri = (t) => { const f = ((t % 4) + 4) % 4; return f < 2 ? f - 1 : 3 - f; };

export class Game {
    constructor(o) {
        Object.assign(this, o); // gfx, world, fx, audio, ui, input
        const P = this.gfx.play;
        this.pumps = new PumpkinBatch(P, pumpkinGeometry(50, 18), 76);
        this.big = new PumpkinBatch(P, pumpkinGeometry(150, 60), 1);
        this.bats = makeBats(P, 34);
        this.knifeB = makeKnives(P, 90, false);
        this.cleaverB = makeKnives(P, 40, true);
        this.books = makeBooks(P, 40);
        this.witchM = witch(); P.add(this.witchM);
        this.S = this.fx.sprites;
        this.state = 'title';
        this.best = 0;
        this.enemies = []; this.knives = []; this.shots = []; this.candies = []; this.links = []; this.hazards = []; this.wisps = []; this.timers = [];
        this.ts = 1; this.slowT = 0; this.slowS = 1; this.freeze = 0;
        this.power = Object.fromEntries(['laser', 'clone', 'rapid', 'pierce', 'wild'].map((k) => [k, { t: 0, max: 10 }]));
        this.bx = 0; this.bvx = 0; this.t = 0;
        this.comboMax = 2.4;
        this.reset(1);
        this.initTitle();
    }

    after(t, fn) { this.timers.push({ t, fn }); }

    // ------------------------------------------------------------ title
    initTitle() {
        this.state = 'title';
        this.clearField();
        this.title = { cuts: 0, carve: [0, 0, 0, 0], goal: [0, 0, 0, 0], flash: 0, t: 0, glow: 0, kick: 0, gone: false };
        this.bx = 0; this.batY = -9;
        this.gfx.dollyTarget = 1.5; this.gfx.dolly = 1.5;
        this.gfx.grayTarget = 0;
        this.world.setHour(0, this.world.hour > 4.2);
        this.world.moonOnTarget = 1; this.world.moonRib = 0.12;
        this.audio.level = 0; this.audio.song = 0; this.audio.bpm = 112; this.audio.duckTarget = 1;
    }
    titleTap(startLevel) {
        const T = this.title;
        if (T.gone) return;
        T.cuts++;
        const slashAt = (x0, y0, x1, y1) => { T.slash = { x0, y0, x1, y1, t: 0 }; };
        toWorld(v3, this.titleX(), 1.5, 6);
        if (T.cuts === 1) {
            T.goal = [1, 1, 0, 0]; slashAt(-4.6, 7.2, 4.6, 8.4);
            this.audio.carve(1); this.audio.bossCarve(0); this.audio.level = 1; this.audio.restart();
            this.gfx.shake(0.35); addLight(v3, 1, 0.55, 0.15, 5, 1.6);
            this.chipLine(-2, 7.6, 2, 8);
        } else if (T.cuts === 2) {
            T.goal = [1, 1, 1, 1]; slashAt(4.6, 6.4, -4.6, 5.2);
            this.audio.bossCarve(1); this.audio.level = 2; this.after(0.3, () => { if (this.state === 'title') this.audio.laugh(0.8); });
            this.gfx.shake(0.45); addLight(v3, 1, 0.55, 0.15, 5, 2);
            this.chipLine(-2.4, 5.6, 2.4, 5.6);
        } else {
            T.gone = true;
            this.fx.burst(this.titleX(), 7, 3.6, SKIN.plain[0], 0.7);
            this.audio.burst(4, 1.6); this.audio.bossCarve(2);
            addLight(v3, 1, 0.6, 0.2, 12, 1.8);
            this.gfx.shake(1); this.gfx.flash(0.45, 4.5); this.gfx.ab = 1; this.gfx.punch(-26);
            this.world.uSky.uFlash.value = 0.8;
            this.start(startLevel, true);
        }
        T.flash = 0.5; T.kick = 1;
        this.gfx.punch(9);
    }
    chipLine(x0, y0, x1, y1) { for (let i = 0; i < 7; i++) { const u = i / 6; this.fx.chip(this.titleX() + lerp(x0, x1, u), lerp(y0, y1, u), SKIN.plain[0], 5, 1.5); } }

    // ------------------------------------------------------------ flow
    reset(level) {
        this.level = level; this.startLevel = level;
        this.score = 0; this.lives = 3; this.shield = 100;
        this.combo = 0; this.comboT = 0; this.mult = 1; this.bestChain = 0; this.popped = 0;
        this.charge = 0; this.fireT = 0; this.gun = 0; this.inv = 0; this.dead = 0;
        this.killsSinceCandy = 0; this.superTaught = false; this.superOn = null;
        for (const k in this.power) this.power[k].t = 0;
        this.clearField();
    }
    clearField() {
        this.enemies.length = this.knives.length = this.shots.length = this.candies.length = 0;
        this.links.length = this.hazards.length = this.wisps.length = this.timers.length = 0;
        if (this.boss) this.boss.dispose();
        this.boss = null; this.wave = null; this.waves = []; this.waveI = 0; this.witchT = 0; this.superOn = null;
        if (this.witchM) this.witchM.visible = false;
        this.wo = null;
    }
    start(level, fromTitle = false) {
        this.reset(level);
        this.state = 'play';
        this.bx = 0; this.targetX = 0; this.batY = fromTitle ? -6 : -5;
        parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
        this.ts = 1; this.slowT = 0;
        this.gfx.dollyTarget = 0; this.gfx.grayTarget = 0;
        this.input.dx = 0;
        this.ui.noBanner(); this.ui.mode('play');
        this.audio.duckTarget = 1;
        this.beginLevel(level);
        if (level === 1) this.after(2.4, () => this.ui.hint('Drag to fly. Hold to throw.', 3.4));
    }
    beginLevel(l) {
        this.level = l;
        const L = (l - 1) % 12 + 1, night = Math.floor((l - 1) / 12);
        this.diff = l + night * 2;
        this.waveI = 0; this.wave = null; this.wavePause = 1.5; this.state = 'play'; this.witchDone = L % 3 !== 2; this.levelT = 0;
        this.world.setHour([0, 0.5, 1, 1.2, 1.6, 2, 2.2, 2.6, 3, 3.3, 3.8, 4][L - 1]);
        this.world.moonOnTarget = L === 12 ? 0 : 1;
        this.world.moonRib = 0.12 + L * 0.075;
        this.world.speedTarget = 7 + L * 0.5;
        this.gfx.dollyTarget = 0;
        this.audio.bpm = Math.min(150, 114 + l * 2.6);
        const c = clock(l);
        if (L % 3 === 0) {
            this.waves = [];
            this.audio.level = 1; this.audio.song = 0;
            const def = BOSSES[L / 3 - 1];
            this.audio.bell(c.h === 12 ? 6 : Math.min(c.h, 4));
            this.ui.banner(c.label, def.title, 2);
            this.after(1.6, () => { this.boss = new Boss(this, def); this.audio.song = L / 3; this.audio.level = 4; this.audio.restart(); });
        } else {
            this.waves = this.makeWaves(night ? { 1: 7, 2: 8, 4: 10, 5: 11, 7: 8, 8: 10, 10: 11, 11: 11 }[L] : L);
            this.audio.song = 0; this.audio.level = l === 1 ? 3 : 4;
            this.audio.bell(1, 0.8);
            const q = QUIPS[L];
            this.ui.banner(q[0], night ? `Night ${night + 1}` : q[1], 1.5);
        }
    }
    makeWaves(L) {
        const wide = this.gfx.fieldW > 7 ? 2 : 0;
        const m = (form, cols, rows, mix = {}, o = {}) => ({ form, cols: cols + (form === 'ring' || form === 'snake' ? 0 : wide), rows, mix, n: o.n, ...o });
        switch (L) {
            case 1: return [m('march', 4, 2, {}, { gentle: true }), m('sway', 5, 2, {}, { gentle: true, candy: 'rapid' }), m('march', 5, 3, {}, { candy: 'clone' })];
            case 2: return [m('vee', 5, 2, {}, { dive: true }), m('ring', 0, 0, { diver: 0.2 }, { n: 13, candy: 'wild' }), m('sway', 5, 3), m('march', 5, 3, { diver: 0.25 }, { dive: true })];
            case 4: return [m('sway', 5, 3, { ghost: 0.35 }), m('snake', 0, 0, { diver: 0.15 }, { n: 16, dive: true, candy: 'laser' }), m('vee', 5, 3, { diver: 0.2 }, { dive: true }), m('ring', 0, 0, { ghost: 0.3 }, { n: 16, dive: true }), m('march', 5, 4, { ghost: 0.25, diver: 0.1 }, { dive: true })];
            case 5: return [m('breath', 5, 3, { iron: 0.35 }, { dive: true }), m('ring', 0, 0, { iron: 0.25, diver: 0.2 }, { n: 16, dive: true, candy: 'pierce' }), m('snake', 0, 0, { diver: 0.3 }, { n: 18, dive: true }), m('vee', 5, 4, { diver: 0.2, ghost: 0.2 }, { dive: true }), m('march', 5, 4, { iron: 0.3, ghost: 0.15 }, { dive: true })];
            case 7: return [m('vee', 5, 3, { split: 0.2, diver: 0.2 }, { dive: true }), m('ring', 0, 0, { split: 0.2, ghost: 0.2 }, { n: 17, dive: true }), m('snake', 0, 0, { iron: 0.25, diver: 0.2 }, { n: 19, dive: true }), m('sway', 5, 4, { split: 0.12, ghost: 0.2 }, { dive: true }), m('breath', 5, 4, { split: 0.15, iron: 0.2 }, { dive: true, candy: 'wild' })];
            case 8: return [m('sway', 5, 4, { hex: 0.3 }, { dive: true }), m('snake', 0, 0, { hex: 0.25, diver: 0.2 }, { n: 20, dive: true, candy: 'laser' }), m('march', 5, 4, { hex: 0.25, iron: 0.25 }, { dive: true }), m('breath', 5, 4, { split: 0.15, hex: 0.2 }, { dive: true }), m('ring', 0, 0, { hex: 0.3, ghost: 0.2 }, { n: 18, dive: true })];
            case 10: return [m('snake', 0, 0, { iron: 0.2, hex: 0.2 }, { n: 22, dive: true }), m('vee', 5, 4, { split: 0.2, ghost: 0.2 }, { dive: true, candy: 'pierce' }), m('ring', 0, 0, { hex: 0.3, split: 0.15 }, { n: 18, dive: true }), m('sway', 5, 4, { hex: 0.35, diver: 0.2 }, { dive: true }), m('snake', 0, 0, { ghost: 0.3, diver: 0.3 }, { n: 24, dive: true }), m('march', 5, 5, { iron: 0.3, hex: 0.2 }, { dive: true })];
            default: return [m('breath', 5, 4, { hex: 0.25, iron: 0.25 }, { dive: true }), m('ring', 0, 0, { split: 0.3, ghost: 0.2 }, { n: 18, dive: true, candy: 'clone' }), m('snake', 0, 0, { hex: 0.3, diver: 0.3 }, { n: 24, dive: true }), m('vee', 5, 5, { iron: 0.25, ghost: 0.2 }, { dive: true }), m('ring', 0, 0, { hex: 0.5 }, { n: 18, dive: true }), m('march', 5, 5, { iron: 0.25, hex: 0.2, split: 0.12, ghost: 0.12 }, { dive: true, candy: 'laser' })];
        }
    }

    spawnWave(def) {
        const w = { ...def, t: 0, drop: 0, shotT: def.gentle ? 3.2 : this.diff >= 4 ? 1.1 : 1.9, diveT: this.diff >= 4 ? 2 : 3.6, age: 0 };
        this.wave = w;
        if (this.level === 1 && this.waveI === 1) this.after(1.6, () => this.ui.hint('A burst throws its light into the neighbours', 3.6));
        if (this.level === 1 && this.waveI === 2) this.after(1.6, () => this.ui.hint('Cut many, then burst one: chain!', 3.6));
        const list = [];
        if (def.n) for (let i = 0; i < def.n; i++) list.push({ i });
        else for (let r = 0; r < def.rows; r++) for (let c = 0; c < def.cols; c++) list.push({ r, c });
        w.total = list.length;
        const candyAt = def.candy ? (Math.random() * list.length) | 0 : -1;
        list.forEach((s, i) => {
            let kind = 'plain', roll = Math.random();
            for (const k in def.mix) { if (roll < def.mix[k]) { kind = k; break; } roll -= def.mix[k]; }
            const e = this.addEnemy(kind, s);
            e.delay = i * 0.055; e.enter = 0;
            e.ex = 0.8 + rand(-0.5, 0.5); e.ey = 21; e.arc = (i % 2 ? 1 : -1) * rand(3, 5);
            if (i === candyAt) e.candy = def.candy;
        });
    }
    addEnemy(kind, slot) {
        const max = MAXHP[kind] || (this.diff >= 7 ? 4 : 3); // shells thicken after 1 AM
        const s = kind === 'split' ? 1.22 : kind === 'mini' ? 0.66 : kind === 'guard' ? 0.76 : 0.92;
        const e = {
            kind, slot, max, stage: 0, alive: true, x: 0, y: 30, z: 0, s, r: s * 0.95, state: 'enter', t: 0, delay: 0, enter: 0,
            carve: [0, 0, 0, 0], goal: [0, 0, 0, 0], face: kind === 'split' ? FACE.splitter : kind === 'hex' ? 8 : kind === 'ghost' ? 9 : (Math.random() * 8) | 0,
            flash: 0, kx: 0, ky: 0, vx: 0, vy: 0, rz: 0, spin: 0, seed: Math.random(), col: pick(SKIN[kind]), iron: kind === 'iron' ? 3 : 0, ghost: 0, ghT: rand(4), squash: 0, tall: rand(0.92, 1.1), glow: 0,
        };
        this.enemies.push(e);
        return e;
    }

    snakeV() { return 2.3 + this.diff * 0.09; }
    slotPos(w, e, out) {
        const W = this.gfx.fieldW, s = e.slot, t = w.t, spd = 0.75 + this.diff * 0.045;
        const sp = 1.92, rs = 1.98, top = TOP - w.drop;
        const cx = s.c !== undefined ? (s.c - (w.cols - 1) / 2) * sp : 0;
        const room = Math.max(0.4, W - 0.35 - ((w.cols || 1) - 1) / 2 * sp);
        out.end = false;
        switch (w.form) {
            case 'march': out.x = cx + tri(t * 0.42 * spd * (2 / room) + 1) * room; out.y = top - s.r * rs; break;
            case 'sway': out.x = cx + Math.sin(t * spd * 0.9) * room; out.y = top - s.r * rs + Math.sin(t * 1.7 + s.c * 0.9) * 0.4; break;
            case 'vee': out.x = cx + Math.sin(t * spd * 0.7) * room; out.y = top - s.r * rs - Math.abs(s.c - (w.cols - 1) / 2) * 0.75 - (1 - Math.cos(t * 0.8)) * 1.3; break;
            case 'breath': { const k = 0.9 + 0.12 * Math.sin(t * 1.5); out.x = cx * k + Math.sin(t * spd * 0.6) * room * 0.8; out.y = top - s.r * rs * (k + 0.05); break; }
            case 'ring': {
                const inner = s.i >= Math.ceil(w.n * 0.66), n = inner ? w.n - Math.ceil(w.n * 0.66) : Math.ceil(w.n * 0.66), i = inner ? s.i - Math.ceil(w.n * 0.66) : s.i;
                const a = (i / n) * Math.PI * 2 + t * 0.55 * spd * (inner ? -1.3 : 1), R = inner ? 1.75 : 3.5;
                out.x = Math.cos(a) * R + Math.sin(t * 0.5) * (W - 4.4); out.y = top - 3.3 + Math.sin(a) * R; break;
            }
            default: { // snake
                const d = t * this.snakeV() - (s.off ?? s.i * 1.8), A = W - 0.9, len = A * 2 + 1.9;
                if (d < 0) { const k = Math.min(1, -d / 9); out.x = lerp(-A, 0.8, k); out.y = TOP + 3.4 * k; break; } // queueing down from the moon
                const row = Math.floor(d / len), f = d % len, dir = row % 2 ? -1 : 1;
                if (row > 4) { out.x = -A; out.y = TOP - 9.5; out.end = true; break; } // end of the line: peel off and dive
                if (f < A * 2) { out.x = dir * (-A + f); out.y = TOP - row * 1.9; } else { out.x = dir * A; out.y = TOP - row * 1.9 - (f - A * 2); }
            }
        }
        return out;
    }

    // ------------------------------------------------------------ hits
    carve(e, n, src, depth = 0) {
        if (!e.alive) return;
        e.flash = 0.55;
        if (e.iron > 0) {
            if (src === 'knife') {
                e.iron--; this.audio.clank(); e.ky += 0.12;
                this.fx.chip(e.x, e.y - e.r * 0.6, [0.7, 0.75, 0.9], 5);
                if (e.iron <= 0) this.shed(e);
                return;
            }
            e.iron = 0; this.shed(e); // light melts iron at once
        }
        e.stage += n;
        e.kx += rand(-0.25, 0.25); e.ky += src === 'knife' ? 0.34 : 0.18; e.spin += rand(-2.4, 2.4); e.squash = 1;
        if (e.stage >= e.max) { this.pop(e, depth); return; }
        const f = e.stage / (e.max - 1);
        e.goal = e.max === 3 ? (e.stage === 1 ? [1, 1, 0, 0] : [1, 1, 1, 1]) : e.max === 2 ? [1, 1, 1, 1] : [1, f >= 0.5 ? 1 : 0, f >= 0.75 ? 1 : 0, f >= 1 ? 1 : 0];
        this.audio.carve(e.stage);
        this.fx.chip(e.x, e.y, e.col, 7, 1.2);
        toWorld(v3, e.x, e.y, 1.4); addLight(v3, 1, 0.55, 0.16, 1.5, 6);
        this.addScore(10);
        if (this.level === 1 && this.popped < 1 && e.stage === 2) this.ui.hint('It burns now. One more cut!', 2.2);
    }
    shed(e) {
        this.audio.clank();
        toWorld(v3, e.x, e.y, 0);
        for (let i = 0; i < 6; i++) this.fx.bit(false, v3.x, v3.y, v3.z, rand(-7, 7), rand(2, 7), rand(2, 7), 0.35, [0.6, 0.65, 0.8]);
    }
    pop(e, depth) {
        e.alive = false;
        const size = e.s * 1.12;
        this.combo++; this.comboT = this.comboMax; this.popped++;
        const old = this.mult;
        this.mult = Math.min(12, 1 + Math.floor(this.combo / 4));
        this.bestChain = Math.max(this.bestChain, this.combo);
        this.addScore((e.kind === 'plain' ? 100 : 150) * this.mult);
        this.fx.burst(e.x, e.y, size, e.col);
        this.audio.burst(Math.min(19, this.combo - 1), size);
        toWorld(v3, e.x, e.y, 1.2);
        addLight(v3, 1, 0.55, 0.16, 3.6 + Math.min(3, depth * 0.4), 3.4);
        this.gfx.addShake(0.13 + Math.min(0.2, depth * 0.03)); this.gfx.punch(2.2 + Math.min(5, depth));
        this.gfx.ab = Math.max(this.gfx.ab, 0.12 + depth * 0.06);
        this.freeze = Math.max(this.freeze, 0.022);
        this.world.uSky.uFlash.value = Math.min(0.5, this.world.uSky.uFlash.value + 0.05);
        if (this.mult > old && this.mult > 2) this.gfx.punch(5);
        if (depth >= 2) this.chainLen = Math.max(this.chainLen || 0, depth + 1);
        this.lastPop = { x: e.x, y: e.y };
        if (depth > 0) { this.chainN = (this.chainN || 1) + 1; this.chainT = 0.42; }
        // Light jumps to the neighbours
        const R = this.power.wild.t > 0 ? 3.0 : CHAIN_R;
        for (const o of this.enemies) {
            if (!o.alive || arriving(o)) continue;
            // Your own burst cracks closed shells open; a chain only runs through lit ones.
            if (o.stage === 0 && depth > 0 && this.power.wild.t <= 0) continue;
            const d = Math.hypot(o.x - e.x, o.y - e.y);
            if (d < R + (o.r - 0.9)) this.links.push({ x: e.x, y: e.y, e: o, t: 0, d: 0.07 + d * 0.035, depth: depth + 1 });
        }
        if (this.boss && this.boss.active) {
            const b = this.boss, d = Math.hypot(b.x - e.x, b.y - e.y);
            if (d < b.R + R) this.links.push({ x: e.x, y: e.y, e: b, t: 0, d: 0.12, depth: depth + 1, boss: true });
        }
        // Light eats ghost fire
        for (const s of this.shots) if (s.alive && Math.hypot(s.x - e.x, s.y - e.y) < 2.6) this.eatShot(s);
        // Freed flames fly to the lantern
        const wn = 1 + (depth > 1 ? 1 : 0);
        for (let i = 0; i < wn; i++) if (this.wisps.length < 40) this.wisps.push({ x: e.x, y: e.y, vx: rand(-7, 7), vy: rand(1, 8), t: 0, v: 1.75 });
        // Candy
        this.killsSinceCandy++;
        if (e.candy) this.dropCandy(e.x, e.y, e.candy);
        else if (e.kind !== 'mini' && e.kind !== 'guard' && this.killsSinceCandy > 9 && Math.random() < 0.11 + (this.killsSinceCandy - 9) * 0.02) this.dropCandy(e.x, e.y);
        if (e.kind === 'split') for (let i = -1; i <= 1; i++) {
            const m = this.addEnemy('mini', null);
            m.x = e.x + i * 0.7; m.y = e.y; m.state = 'dive'; m.vx = i * 3.6; m.vy = 4.5; m.free = true; m.safe = 0.35;
        }
    }
    dropCandy(x, y, type) {
        this.killsSinceCandy = 0;
        if (!type) {
            const pool = ['laser', 'rapid', 'pierce', 'wild', 'clone'].filter((k) => this.power[k].t < 2);
            if (this.shield < 70) pool.push('shield', 'shield');
            type = pick(pool.length ? pool : ['shield']);
        }
        this.candies.push({ x: clamp(x, -this.gfx.fieldW + 0.6, this.gfx.fieldW - 0.6), y, type, t: 0, vy: 3 });
    }
    takeCandy(c) {
        const [name, col] = POWER[c.type];
        this.audio.power();
        this.ui.pop(name, this.bx, 2.6, col, 1.05);
        this.gfx.punch(6);
        const C = new THREE.Color(col);
        this.fx.ring(this.bx, 0, 0.3, 3, 0.45, C.r * 1.4, C.g * 1.4, C.b * 1.4);
        this.addScore(50 * this.mult);
        if (c.type === 'shield') this.shield = Math.min(100, this.shield + 60);
        else if (c.type === 'life') this.lives = Math.min(6, this.lives + 1);
        else { const p = this.power[c.type]; p.max = { laser: 6, clone: 14, rapid: 9, pierce: 9, wild: 8 }[c.type]; p.t = p.max; }
    }
    eatShot(s) {
        s.alive = false;
        toWorld(v3, s.x, s.y, 0.3);
        this.fx.spawn({ k: K.STAR, x: v3.x, y: v3.y, z: v3.z, s0: 0.9, s1: 0.1, life: 0.25, r: 1.4, gg: 1, b: 0.4 });
        if (this.wisps.length < 40) this.wisps.push({ x: s.x, y: s.y, vx: rand(-3, 3), vy: rand(0, 4), t: 0, v: 0.8 });
        this.score += 5;
    }
    addScore(n) { this.score += n; }
    slow(scale, dur) { this.slowS = scale; this.slowT = dur; }

    shoot(x, y, vx, vy, o = {}) {
        if (this.shots.length > 130) return null;
        const s = { x, y, vx, vy, r: o.r ?? 0.34, kind: o.kind || 'fire', hp: o.hp || 0, dmg: o.dmg || Math.min(42, 17 + this.diff * 1.9), home: o.home || 0, t: 0, alive: true, seed: Math.random(), rot: rand(6), col: o.col || [0.3, 1, 0.35], g: o.g || 0, wob: o.wob || 0 };
        this.shots.push(s);
        return s;
    }
    aim(x, y, speed, spread = 0) {
        const dx = this.bx - x, dy = 0 - y, a = Math.atan2(dy, dx) + spread;
        return [Math.cos(a) * speed, Math.sin(a) * speed];
    }

    hurt(dmg) {
        if (this.inv > 0 || this.state !== 'play' || this.dead > 0 || this.superOn) return false;
        this.shield -= dmg;
        this.gfx.hurt = 1; this.gfx.ab = 0.9; this.gfx.shake(0.65); this.freeze = 0.05;
        this.combo = Math.floor(this.combo / 2); this.mult = 1 + Math.floor(this.combo / 4);
        this.inv = 0.7; this.hitT = 0.6;
        this.fx.ring(this.bx, 0, 0.4, 2.6, 0.35, 0.5, 1.5, 0.7);
        if (this.shield > 0) { this.audio.hurt(); return true; }
        // Down
        this.lives--;
        this.shield = 0;
        this.audio.death();
        this.fx.burst(this.bx, 0, 1.7, [0.42, 0.3, 0.8], 0.8);
        toWorld(v3, this.bx, 0, 1); addLight(v3, 0.7, 0.5, 1, 7, 2);
        this.gfx.shake(1); this.gfx.flash(0.4, 4, 0xbfa0ff); this.slow(0.22, 0.75);
        for (const s of this.shots) this.eatShot(s);
        this.hazards.length = 0;
        this.combo = 0; this.mult = 1;
        for (const k in this.power) this.power[k].t *= 0.5;
        this.power.laser.t = 0;
        if (this.lives <= 0) { this.gameOver(); return true; }
        this.dead = 1.05;
        return true;
    }
    gameOver() {
        this.state = 'over';
        this.dead = 99;
        this.gfx.grayTarget = 0.55;
        this.audio.level = 1; this.audio.duckTarget = 0.6;
        this.after(0.9, () => { this.audio.laugh(0.75); for (const e of this.enemies) e.goal = [1, 1, 1, 1]; });
        this.onOver();
        parent.postMessage({ type: 'pumpkin-over', score: this.score }, location.origin); // [site scores]
    }

    // ------------------------------------------------------------ the lantern
    super() {
        if (this.state !== 'play' || this.dead > 0 || this.charge < 100 || this.superOn) return false;
        this.charge = 0; this.superTaught = true;
        this.superOn = { y: 0.5, t: 0, hit: new Set(), bossHit: false };
        this.slow(0.3, 0.32);
        this.audio.scythe();
        this.gfx.shake(0.8); this.gfx.flash(0.3, 4); this.gfx.ab = 1; this.gfx.punch(-14);
        this.ui.pop("LET IT OUT!", 0, 6, '#ffe28a', 1.5);
        this.inv = 1.4;
        return true;
    }

    // ------------------------------------------------------------ update
    update(rdt) {
        // Time control
        if (this.freeze > 0) { this.freeze -= rdt; rdt *= 0.12; }
        if (this.slowT > 0) { this.slowT -= rdt; this.ts = damp(this.ts, this.slowS, 22, rdt); } else this.ts = damp(this.ts, 1, 5, rdt);
        this.audio.slow = clamp(1 - this.ts, 0, 1);
        const dt = rdt * this.ts;
        this.t += dt;
        for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
        this.S.begin(); this.pumps.begin(); this.big.begin(); this.bats.begin(); this.knifeB.begin(); this.cleaverB.begin(); this.books.begin();
        G.uPulse.value = this.audio.pulse();
        if (this.state === 'title') this.updateTitle(dt);
        else {
            this.updatePlayer(dt, rdt);
            this.updateWaves(dt);
            this.updateEnemies(dt);
            if (this.boss) this.boss.update(dt);
            this.updateKnives(dt);
            this.updateSuper(dt);
            this.updateShots(dt);
            this.updateHazards(dt);
            this.updateWitch(dt);
            this.updateLinks(dt);
            this.updateCandy(dt);
        }
        this.updateWisps(dt);
        this.fx.update(dt);
        this.S.end(); this.pumps.end(); this.big.end(); this.bats.end(); this.knifeB.end(); this.cleaverB.end(); this.books.end();
    }

    titleX() { return this.gfx.camera.aspect > 1.2 ? 4 : 0; } // beside the logo when the phone lies down
    updateTitle(dt) {
        const T = this.title;
        T.t += dt; T.flash = Math.max(0, T.flash - dt * 2.5); T.kick = damp(T.kick, 0, 7, dt);
        for (let i = 0; i < 4; i++) T.carve[i] = Math.min(T.goal[i], T.carve[i] + dt * 3.2);
        const lit = (T.carve[0] + T.carve[3]) / 2;
        T.glow = damp(T.glow, lit * 0.12, 4, dt);
        const y = 6.9 + Math.sin(T.t * 1.3) * 0.18 + T.kick * 0.5, s = 3.75 * (1 + 0.02 * G.uPulse.value * lit + T.kick * 0.03);
        const rz = Math.sin(T.t * 0.8) * 0.04;
        const tx = this.titleX();
        this.big.add(tx, y, 0, s, s * (1 - T.kick * 0.05), s, 0.42, Math.sin(T.t * 0.6) * 0.16, rz, T.carve, FACE.title, T.flash, T.glow, 0.4, SKIN.plain[0]);
        if (lit > 0.01) {
            this.S.at(K.HALO, tx, y, -2.5, 11, 11, T.t * 0.02, 0.9 * lit, 0.38 * lit, 0.07 * lit, 0, 0.3);
            this.S.at(K.HALO, tx, y - 0.4, 3.7, 5, 5, T.t * 0.05, 0.1 * lit, 0.045 * lit, 0.01 * lit, 0, 0.6);
            toWorld(v3, tx, y - 5, 4);
            if (T.kick < 0.05 && G.uLP.value[0].w < 1.0) addLight(v3, 1, 0.5, 0.14, 1.5 * lit, 1.2);
            if (Math.random() < dt * 14) { toWorld(v3, tx + rand(-3, 3), y + rand(-2, 2), 2); this.fx.spawn({ x: v3.x, y: v3.y, z: v3.z, vy: rand(1, 3), vx: rand(-1, 1), life: rand(0.8, 1.8), s0: 0.13, s1: 0.03, r: 1.6, gg: 0.7, b: 0.15 }); }
        }
        if (T.slash) {
            const q = T.slash; q.t += dt * 6;
            const a = clamp(q.t, 0, 1), f = clamp(2.2 - q.t, 0, 1);
            if (f > 0) this.S.line(K.STREAK, tx + q.x0, q.y0, tx + lerp(q.x0, q.x1, a), lerp(q.y0, q.y1, a), 4.2, 0.32, 1.7 * f, 1.8 * f, 2 * f); else T.slash = null;
        }
    }

    updatePlayer(dt, rdt) {
        const W = this.gfx.fieldW, I = this.input;
        if (this.dead > 0) {
            if (this.state === 'over') return;
            this.dead -= dt;
            if (this.dead <= 0) { this.shield = 100; this.inv = this.blinkT = 2.6; this.batY = -5; this.bx *= 0.4; this.targetX = this.bx; }
            I.takeDx();
            return;
        }
        this.batY = damp(this.batY, 0, 4.5, dt);
        this.inv = Math.max(0, this.inv - dt);
        const px = I.takeDx();
        this.targetX += (px / this.gfx.w) * (this.gfx.baseTan * this.gfx.camera.aspect * 44) * 1.32;
        if (I.mouseX !== null && !I.kbd) this.targetX = (I.mouseX * 2 - 1) * (this.gfx.baseTan * this.gfx.camera.aspect * 22) * 1.05 + this.gfx.camX * 0.2;
        if (I.axis) { this.kv = damp(this.kv || 0, I.axis * 15.5, 16, rdt); } else this.kv = damp(this.kv || 0, 0, 22, rdt);
        this.targetX = clamp(this.targetX + this.kv * rdt, -W + 0.35, W - 0.35);
        const old = this.bx;
        this.bx = damp(this.bx, this.targetX, 30, rdt); // controls stay sharp in slow motion
        this.bvx = damp(this.bvx, (this.bx - old) / Math.max(rdt, 0.001), 16, rdt);
        this.comboT -= dt;
        if (this.comboT <= 0 && this.combo > 0) { this.combo = 0; this.mult = 1; this.comboT = 0; }
        if (this.chainT > 0) {
            this.chainT -= dt;
            if (this.chainT <= 0) {
                const n = this.chainN;
                if (n >= 3) {
                    this.ui.pop(`CHAIN x${n}`, this.lastPop.x, this.lastPop.y, n >= 8 ? '#fff0b0' : '#ffb03a', clamp(0.85 + n * 0.07, 1, 1.9));
                    this.addScore(n * n * 20);
                    if (n >= 8) { this.slow(0.35, 0.22); this.gfx.shake(0.6); }
                }
                this.chainN = 0;
            }
        }
        for (const k in this.power) if (this.power[k].t > 0) this.power[k].t -= dt;
        // Fire
        this.fireT -= dt;
        const wing = this.power.clone.t > 0 ? 2 : 0;
        const laser = this.power.laser.t > 0;
        if (I.firing && this.batY > -1.5 && !this.superOn) {
            if (this.fireT <= 0) {
                this.fireT = this.power.rapid.t > 0 ? 0.085 : 0.158;
                this.gun ^= 1;
                const pierce = this.power.pierce.t > 0;
                if (!laser) {
                    this.knife(this.bx + (this.gun ? 0.17 : -0.17), 0.8, pierce);
                    this.audio.throwKnife(pierce);
                    this.recoil = 1;
                }
                this.volley = (this.volley || 0) + 1;
                if (wing && this.volley % (this.power.rapid.t > 0 ? 4 : 2) === 0) for (const s of [-1, 1]) this.knife(this.bx + s * 1.75, 0.2, false);
            }
        }
        if (laser) this.fireLaser(dt, I.firing && !this.superOn);
        this.recoil = damp(this.recoil || 0, 0, 18, dt);
        // Draw the bat
        const flap = this.t * (9 + Math.abs(this.bvx) * 0.35), bank = clamp(-this.bvx * 0.045, -0.75, 0.75);
        const y = this.batY - this.recoil * 0.13 + Math.sin(this.t * 2.4) * 0.07;
        this.blinkT = Math.max(0, (this.blinkT || 0) - dt);
        const blink = this.blinkT > 0 && Math.sin(this.t * 34) > 0.2 ? 0.55 : 0;
        const S = this.S, ch = this.charge / 100;
        this.bats.add(this.bx, y, 0.2, 0.92, 0.92, 0.92, -0.05, bank * 0.9, bank * 0.55, 1.05, 0.95, 1.1, blink, flap, 0.15);
        if (wing) for (const s of [-1, 1]) {
            const f = clamp(this.power.clone.t * 0.8, 0, 1);
            this.bats.add(this.bx + s * 1.75 - this.bvx * 0.02, y - 0.55 + Math.sin(this.t * 3 + s) * 0.1, 0, 0.55, 0.55, 0.55, 0, bank * 0.9, bank * 0.5, 0.45, 1.3, 1.4, 0.35 + (1 - f) * 0.5, flap * 1.2 + s, 0.5);
        }
        // Lantern on a string; it carries your charge
        this.sway = damp(this.sway || 0, clamp(-this.bvx * 0.05, -0.7, 0.7), 7, dt);
        const lx = this.bx + this.sway * 0.9, ly = y - 1.12, pulse = this.charge >= 100 ? 0.35 + 0.35 * Math.sin(this.t * 13) : 0;
        S.at(K.HALO, lx, ly, 0.5, 1.5 + ch * 2 + pulse, 1.5 + ch * 2 + pulse, this.t * 0.3, 0.5 + ch * 0.5, 0.25 + ch * 0.25, 0.06, 0, 0.7);
        S.at(K.FLAME, lx, ly + 0.12, 0.55, 0.26 + ch * 0.24, 0.42 + ch * 0.42, this.sway * -0.6, 1, 1, 1, 0, 0.3);
        toWorld(v3, this.bx, y - 0.6, 0.6); G.uBat.value.set(v3.x, v3.y, v3.z, 0.6 + ch * 0.4 + pulse * 0.35);
        // Shield ring
        this.hitT = Math.max(0, (this.hitT || 0) - dt);
        const sh = clamp(this.shield / 100, 0, 1), hit = this.hitT / 0.6;
        const cr = sh > 0.5 ? lerp(1, 0.25, (sh - 0.5) * 2) : 1, cg = sh > 0.5 ? 1 : lerp(0.2, 1, sh * 2);
        S.at(K.ARC, this.bx, y, 0.6, 1.55, 1.55, bank * 0.3, cr * (0.55 + hit), cg * (0.55 + hit), 0.45 * (0.5 + hit), 0, sh, 0.18 + hit * 1.5);
        if (this.charge >= 100 && !this.superTaught && this.state === 'play') { this.superNag = (this.superNag || 0) - dt; if (this.superNag <= 0) { this.superNag = 5; this.ui.hint(this.input.kbd || this.input.mouseX !== null ? 'Lantern full. Press Up!' : 'Lantern full. Flick up!', 2.6); } }
    }
    knife(x, y, pierce) {
        if (this.knives.length > 110) return;
        this.knives.push({ x, y, z: 0.2, pierce, t: 0, alive: true, seen: pierce ? [] : null, vx: 0 });
    }

    fireLaser(dt, on) {
        this.lzT = (this.lzT || 0) - dt;
        if (!on) return;
        const x = this.bx, tick = this.lzT <= 0;
        if (tick) { this.lzT = 0.2; this.audio.laserTick(); }
        const fl = 0.9 + 0.1 * Math.sin(this.t * 50);
        this.S.line(K.BEAM, x, 0.9, x, 22, 0.6, 0.85 * fl, 0.25, 0.85, 1.25, 0, 2.2, 1.3);
        this.S.at(K.STAR, x, 1, 0.7, 1.3, 1.3, this.t * 3, 0.7, 1.2, 1.5);
        toWorld(v3, x, 8, 1.5); if (tick) addLight(v3, 0.25, 0.8, 1, 1.4, 5);
        if (!tick) return;
        for (const e of this.enemies) if (e.alive && e.ghost < 0.5 && !arriving(e) && Math.abs(e.x - x) < e.r + 0.3 && e.y > 1) this.carve(e, 1, 'light');
        for (const s of this.shots) if (s.alive && Math.abs(s.x - x) < s.r + 0.35) this.eatShot(s);
        if (this.boss && this.boss.active) this.boss.beam(x);
        if (this.wo && Math.abs(this.wo.x - x) < 1.2) this.hitWitch(1);
    }

    updateWaves(dt) {
        if (this.state !== 'play') return;
        this.levelT += dt;
        if (this.boss || (this.waves.length === 0 && this.level % 3 === 0)) return;
        const w = this.wave;
        if (w) {
            const alive = this.enemies.length, last = this.waveI >= this.waves.length - 1;
            // The last few go berserk, and from 10 PM the next wave does not wait for them.
            if (this.diff >= 2 && alive <= (this.diff >= 4 ? 4 : 2) && w.age > 3) for (const e of this.enemies) if (e.state === 'form') { e.state = 'shake'; e.free = true; e.t = rand(-0.5, 0.2); }
            if (alive === 0 || (!last && this.diff >= 4 && alive <= 3 && w.age > 3 && this.enemies.every((e) => e.free))) {
                this.wave = null; this.waveI++;
                this.wavePause = this.waveI >= this.waves.length ? 1.1 : 0.55;
                if (this.waveI >= this.waves.length) this.clearLevel();
            }
            return;
        }
        this.wavePause -= dt;
        if (this.wavePause <= 0 && this.waveI < this.waves.length) this.spawnWave(this.waves[this.waveI]);
    }
    clearLevel() {
        this.audio.levelUp();
        const bonus = 250 * this.level;
        this.addScore(bonus);
        this.shield = Math.min(100, this.shield + 30);
        this.gfx.punch(8);
        this.ui.pop(`+${bonus}`, 0, 9, '#ffe28a', 1.4);
        this.onProgress(this.level + 1);
        const next = this.level + 1;
        this.after(1.3, () => { if (this.state === 'play') this.beginLevel(next); });
    }

    updateEnemies(dt) {
        const w = this.wave, W = this.gfx.fieldW, E = this.enemies, D = this.diff, out = { x: 0, y: 0 };
        if (w) {
            w.t += dt; w.age += dt;
            const left = E.length / w.total;
            w.drop += dt * (0.09 + D * 0.017) * (w.gentle ? 0.7 : 1);
            if (w.age > 1.5 && this.state === 'play') {
                w.shotT -= dt;
                if (w.shotT <= 0) {
                    // Carved pumpkins are awake and shoot more: greed for a big chain has a price.
                    let sum = 0; const c = [];
                    for (const e of E) if (e.alive && e.state === 'form' && e.y > 4.5 && e.ghost < 0.4) { const k = e.kind === 'hex' ? 3 : e.stage === 0 ? 0.35 : e.stage; sum += k; c.push([sum, e]); }
                    if (c.length) {
                        const r = Math.random() * sum, e = c.find((q) => q[0] >= r)[1], v = Math.min(12, 5 + D * 0.42);
                        this.enemyFire(e, v);
                    }
                    if (D >= 4 && c.length > 3 && Math.random() < Math.min(0.6, D * 0.05)) this.after(0.16, () => { const q = pick(c)[1]; if (q.alive && q.state === 'form' && this.state === 'play') this.enemyFire(q, Math.min(12, 5 + D * 0.42)); });
                    w.shotT = (w.gentle ? 2.2 : D < 4 ? 1.35 - D * 0.08 : Math.max(0.24, 0.88 - D * 0.058)) * rand(0.65, 1.3) * (left < 0.3 ? 1.2 : 1);
                }
                w.diveT -= dt;
                if (w.diveT <= 0 && (w.dive || w.age > 45)) {
                    const c = E.filter((e) => e.alive && e.state === 'form');
                    if (c.length) {
                        const dv = c.filter((e) => e.kind === 'diver'), e = pick(dv.length ? dv : c);
                        e.state = 'shake'; e.t = 0;
                    }
                    w.diveT = w.age > 45 ? 0.7 : Math.max(0.9, 4.4 - D * 0.34) * rand(0.8, 1.2);
                }
            }
        }
        const pulse = G.uPulse.value;
        for (let i = E.length - 1; i >= 0; i--) {
            const e = E[i];
            if (!e.alive) { E[i] = E[E.length - 1]; E.pop(); continue; }
            e.t += dt;
            if (e.safe) e.safe = Math.max(0, e.safe - dt);
            let sc = 1;
            if (e.state === 'enter') {
                if (e.delay > 0) { e.delay -= dt; continue; }
                e.enter += dt / 1.15;
                const u = Math.min(1, e.enter), k = ease(u);
                this.slotPos(w || {}, e, out);
                e.x = lerp(e.ex, out.x, k) + Math.sin(u * Math.PI) * e.arc * (1 - u * 0.4);
                e.y = lerp(e.ey, out.y, k) - Math.sin(u * Math.PI) * 2.4;
                e.x = clamp(e.x, -W + 0.4, W - 0.4);
                sc = 0.15 + 0.85 * k; e.rz = (1 - k) * 7 * Math.sign(e.arc);
                if (u >= 1) { e.state = 'form'; e.rz = 0; e.squash = 0.8; }
            } else if (e.state === 'form') {
                this.slotPos(w || {}, e, out);
                e.x = out.x; e.y = out.y + pulse * 0.12;
                if (e.y < 2.6 || out.end) { e.state = 'shake'; e.t = 0.2; }
            } else if (e.state === 'shake') {
                if (!e.free && w) { this.slotPos(w, e, out); e.x = damp(e.x, out.x, 6, dt); e.y = Math.max(damp(e.y, out.y, 6, dt), 2.6); }
                e.x += Math.sin(this.t * 60) * 0.06;
                if (e.t > 0.55) { e.state = 'dive'; e.t = 0; e.vx = (this.bx > e.x ? -1 : 1) * 4; e.vy = 3.5; this.audio.enemyShot(); }
            } else if (e.state === 'dive') {
                const v = Math.min(13, 7.5 + D * 0.35) * (e.kind === 'mini' ? 0.8 : 1);
                e.vy = Math.max(-v, e.vy - 15 * dt);
                if (e.y > 2) e.vx = damp(e.vx, clamp((this.bx - e.x) * 1.7, -v * 0.62, v * 0.62), 2.6, dt);
                e.x += e.vx * dt; e.y += e.vy * dt; e.rz += dt * -e.vx * 0.5;
                if (Math.abs(e.x) > W) { e.x = clamp(e.x, -W, W); e.vx *= -0.6; }
                if (e.y < -4.5) {
                    if (e.free || !w) { e.y = 18; e.vy = -2; e.x = rand(-W + 1, W - 1); e.life = (e.life || 0) + 1; if (e.life > 5) { e.alive = false; continue; } } else { if (w.form === 'snake' && e.slot) e.slot.off = w.t * this.snakeV() + 2; e.state = 'enter'; e.enter = 0; e.ex = rand(-2, 2); e.ey = 21; e.rz = 0; }
                }
                if (this.dead <= 0 && Math.hypot(e.x - this.bx, (e.y - this.batY) * 1.1) < e.r + 0.42) {
                    if (this.hurt(30)) { e.stage = e.max; this.pop(e, 0); continue; }
                }
            } else if (e.state === 'guard') {
                const b = this.boss;
                if (!b) { e.state = 'dive'; e.free = true; } else {
                    e.ga += dt * 1.1; const R = b.R + 1.35;
                    e.gr = damp(e.gr || 0, R, 3, dt);
                    e.x = clamp(b.x + Math.cos(e.ga) * e.gr, -W, W); e.y = b.y + Math.sin(e.ga) * e.gr * 0.85; e.z = 1;
                }
            }
            // Phantoms fade in and out
            if (e.kind === 'ghost' && e.state !== 'enter') { e.ghT += dt; const g = smooth(0.15, 0.55, Math.sin(e.ghT * 1.5)); e.ghost = damp(e.ghost, g * 0.78, 9, dt); }
            // Springs and carving
            e.kx = damp(e.kx, 0, 11, dt); e.ky = damp(e.ky, 0, 10, dt); e.flash = Math.max(0, e.flash - dt * 5); e.squash = damp(e.squash, 0, 9, dt);
            e.spin = damp(e.spin, 0, 6, dt); e.wob = (e.wob || 0) + (-(e.wob || 0) * 14 + e.spin * 3) * dt;
            for (let k = 0; k < 4; k++) if (e.carve[k] < e.goal[k]) e.carve[k] = Math.min(e.goal[k], e.carve[k] + dt * 6.5);
            const lit = (e.carve[0] + e.carve[1] + e.carve[2] + e.carve[3]) / 4;
            const last = e.stage === e.max - 1;
            e.glow = damp(e.glow, last ? 0.35 + pulse * 0.4 : 0, 9, dt);
            const s = e.s * sc * (1 + (last ? 0.035 * Math.sin(this.t * 16 + e.seed * 9) : 0)), q = e.squash * 0.16 * Math.cos(e.squash * 9);
            const ex = e.x + e.kx, ey = e.y + e.ky;
            this.pumps.add(ex, ey, e.z, s * (1 + q), s * e.tall * (1 - q), s, 0.38, clamp((this.bx - e.x) * 0.045, -0.35, 0.35), e.rz + e.wob * 0.35 + Math.sin(this.t * 2 + e.seed * 20) * 0.05, e.carve, e.face, e.flash, e.glow, e.seed, e.col, e.iron / 3, Math.max(e.ghost, 0));
            if (lit > 0.01) {
                const a = lit * (last ? 0.85 : 0.5) * (1 - e.ghost * 0.8), hs = s * (last ? 2.9 : 2.3);
                this.S.at(K.HALO, ex, ey, -0.7, hs, hs, e.seed * 6 + this.t * 0.1, a, a * 0.4, a * 0.07, 0, e.seed);
                this.S.at(K.DOT, ex, ey - 0.15, 1.0, s * 1.3, s * 1.1, 0, a * 0.2, a * 0.085, a * 0.015);
            }
            if (e.state === 'dive' && Math.random() < dt * 40) { toWorld(v3, e.x, e.y + 0.5, -0.2); this.fx.spawn({ x: v3.x + rand(-0.4, 0.4), y: v3.y, z: v3.z, life: 0.45, s0: 0.42, s1: 0.05, r: 0.9, gg: 0.32, b: 0.06 }); }
            if (e.candy && Math.random() < dt * 9) { toWorld(v3, ex + rand(-0.8, 0.8), ey + rand(-0.6, 0.8), 1); this.fx.spawn({ k: K.STAR, x: v3.x, y: v3.y, z: v3.z, life: 0.5, s0: 0.1, s1: 0.5, r: 1, gg: 0.95, b: 0.7, vy: 0.8 }); }
        }
    }
    enemyFire(e, v) {
        this.audio.enemyShot(); e.squash = 1; e.flash = 0.25;
        if (e.kind === 'hex') { for (const a of [-0.3, 0, 0.3]) { const [vx, vy] = this.aim(e.x, e.y, v * 0.82, a); this.shoot(e.x, e.y - 0.5, vx, vy, { col: [0.85, 0.35, 1.2] }); } return; }
        const aimed = Math.random() < Math.min(0.85, 0.3 + this.diff * 0.07);
        const [vx, vy] = aimed ? this.aim(e.x, e.y, v) : [0, -v];
        this.shoot(e.x, e.y - 0.5, vx, vy);
    }

    updateKnives(dt) {
        const N = this.knives, b = this.boss;
        for (let i = N.length - 1; i >= 0; i--) {
            const k = N[i];
            k.t += dt; k.y += KNIFE_V * dt;
            if (k.y > 21) k.alive = false;
            if (k.alive) for (const e of this.enemies) {
                if (!e.alive || e.ghost > 0.45 || e.safe || arriving(e)) continue;
                const dx = e.x - k.x, dy = e.y - k.y - 0.3;
                if (dx * dx + dy * dy < (e.r + 0.16) ** 2) {
                    if (k.pierce) { if (k.seen.includes(e)) continue; k.seen.push(e); this.carve(e, 1, 'knife'); } else { k.alive = false; this.carve(e, 1, 'knife'); break; }
                }
            }
            if (k.alive) for (const s of this.shots) if (s.alive && s.hp > 0 && Math.abs(s.x - k.x) < s.r + 0.25 && Math.abs(s.y - k.y) < s.r + 0.4) {
                s.hp--; if (!k.pierce) k.alive = false;
                this.fx.chip(s.x, s.y, s.kind === 'seed' ? SKIN.plain[0] : [0.9, 0.8, 0.6], 4); this.audio.thunk();
                if (s.hp <= 0) { s.alive = false; this.addScore(25 * this.mult); this.fx.burst(s.x, s.y, 0.6, s.kind === 'seed' ? SKIN.plain[0] : [0.9, 0.85, 0.7]); this.audio.burst(this.combo % 5, 0.7); this.wisps.push({ x: s.x, y: s.y, vx: rand(-4, 4), vy: 4, t: 0, v: 1.6 }); }
                break;
            }
            if (k.alive && this.wo && Math.abs(this.wo.x - k.x) < 1.5 && Math.abs(this.wo.y - k.y) < 1) { k.alive = false; this.hitWitch(1); }
            if (k.alive && b && b.active) b.knife(k);
            if (!k.alive) { N[i] = N[N.length - 1]; N.pop(); continue; }
            const grow = Math.min(1, 0.4 + k.t * 9);
            (k.pierce ? this.cleaverB : this.knifeB).add(k.x, k.y, k.z, grow * (k.pierce ? 1.35 : 0.95), grow * (k.pierce ? 1.2 : 0.95), 1, 0, k.pierce ? this.t * 14 : Math.sin(k.t * 22) * 0.9, 0);
            if (k.pierce) this.S.line(K.STREAK, k.x, k.y - 3, k.x, k.y + 0.7, k.z, 0.42, 1.0, 0.25, 0.6);
            else this.S.line(K.STREAK, k.x, k.y - 1.9, k.x, k.y + 0.5, k.z, 0.19, 0.38, 0.5, 0.85);
        }
    }

    updateSuper(dt) {
        const s = this.superOn;
        if (!s) return;
        s.t += dt; s.y += (6 + s.t * 34) * dt;
        const W = this.gfx.fieldW + 1.5, S = this.S;
        // A crescent of candlelight, brightest at the middle
        for (let i = 0; i < 26; i++) {
            const u = (i / 25) * 2 - 1, x = u * W, y = s.y - u * u * 3, k = 1 - u * u * 0.55;
            S.at(K.DOT, x, y, 0.5, 1.5 * k, 2.1 * k, 0, 1.1 * k, 0.62 * k, 0.17 * k);
            S.line(K.STREAK, x, y - 4.5 * k, x, y + 1, 0.4, 0.55, 1.0 * k, 0.42 * k, 0.09 * k);
        }
        toWorld(v3, 0, s.y, 2); G.uLP.value[0].set(v3.x, v3.y, v3.z, 9); G.uLC.value[0].set(1, 0.6, 0.2);
        for (const e of this.enemies) if (e.alive && !s.hit.has(e) && e.state !== 'wait' && !arriving(e) && e.y < s.y - (e.x / W) ** 2 * 3 + 0.6) { s.hit.add(e); e.ghost = 0; this.carve(e, 2, 'light', 1); }
        for (const q of this.shots) if (q.alive && q.y < s.y) this.eatShot(q);
        if (this.wo && s.y > this.wo.y) this.hitWitch(9);
        if (this.boss && this.boss.active && !s.bossHit && s.y > this.boss.y - 1) { s.bossHit = true; this.boss.lantern(); }
        this.gfx.addShake(dt * 1.6);
        if (s.y > 23) this.superOn = null;
    }

    updateShots(dt) {
        const L = this.shots, W = this.gfx.fieldW + 2, S = this.S;
        for (let i = L.length - 1; i >= 0; i--) {
            const s = L[i];
            if (s.alive) {
                s.t += dt;
                if (s.home && s.y > 3) { const [ax] = this.aim(s.x, s.y, s.home); s.vx = damp(s.vx, ax, 1.6, dt); }
                s.vy -= s.g * dt;
                s.x += s.vx * dt + (s.wob ? Math.cos(s.t * 5 + s.seed * 6) * s.wob * dt : 0); s.y += s.vy * dt; s.rot += dt * 3;
                if (s.y < -5 || s.y > 24 || Math.abs(s.x) > W) s.alive = false;
                const hr = s.r + 0.3;
                if (s.alive && this.dead <= 0 && Math.abs(s.x - this.bx) < hr && Math.abs(s.y - this.batY) < hr + 0.12 && this.hurt(s.dmg)) { s.alive = false; }
            }
            if (!s.alive) { L[i] = L[L.length - 1]; L.pop(); continue; }
            const c = s.col, r = s.r;
            if (s.kind === 'book') {
                const f = Math.sin(s.t * 9) * 0.5;
                this.books.add(s.x, s.y, 0.3, r * 1.25, r * 1.25, r * 1.25, 0.3, s.t * 5 + f, s.rot, c[0], c[1], c[2], 0, 0, 0.3);
                S.at(K.DOT, s.x, s.y, -0.4, r * 3, r * 3, 0, 0.08, 0.42, 0.14);
            } else if (s.kind === 'seed') {
                this.pumps.add(s.x, s.y, 0.2, r * 1.1, r * 1.1, r * 1.1, 0.3, 0, s.rot * (s.seed > 0.5 ? 1 : -1), [1, 1, 1, 1], (s.seed * 8) | 0, 0, 0.3, s.seed, [0.55, 0.8, 0.2]);
                S.at(K.DOT, s.x, s.y, -0.3, r * 3, r * 3, 0, 0.14, 0.55, 0.14);
            } else if (s.kind === 'bat') {
                this.bats.add(s.x, s.y, 0.3, 0.5, 0.5, 0.5, 0, 0, Math.PI + Math.sin(s.t * 5) * 0.3, 1.8, 0.25, 0.4, 0, s.t * 24, 0.45);
                S.at(K.DOT, s.x, s.y, -0.2, 1.2, 1.2, 0, 0.1, 0.5, 0.14);
            } else {
                S.at(K.GHOST, s.x, s.y, 0.35, r * 2.5, r * 3.2, 0, c[0], c[1], c[2], 1, s.seed);
            }
        }
    }

    // Lanes: a thin flicker of warning, then a column of ghost light.
    lane(x, warn, dur, w = 0.75, vx = 0, col = [0.25, 1.1, 0.4]) { this.hazards.push({ x, warn, dur, w, vx, t: 0, col, fired: false }); }
    updateHazards(dt) {
        for (let i = this.hazards.length - 1; i >= 0; i--) {
            const h = this.hazards[i], c = h.col;
            h.t += dt;
            if (h.t < h.warn) {
                const k = h.t / h.warn, f = 0.35 + 0.35 * Math.sin(h.t * (18 + k * 30));
                this.S.line(K.STREAK, h.x, 21, h.x, -3, 0.1, 0.1 + 0.1 * k, c[0] * f, c[1] * f, c[2] * f);
                this.S.at(K.RING, h.x, 0, 0.1, h.w * 1.5 * (2 - k), h.w * 1.5 * (2 - k), 0, c[0] * f, c[1] * f, c[2] * f, 0, 0.1);
            } else {
                if (!h.fired) { h.fired = true; this.audio.zap(); this.gfx.shake(0.45); }
                h.x += h.vx * dt;
                const u = (h.t - h.warn) / h.dur;
                if (u >= 1) { this.hazards.splice(i, 1); continue; }
                const w = h.w * Math.min(1, u * 9) * Math.min(1, (1 - u) * 6);
                this.S.line(K.BEAM, h.x, 22, h.x, -4, 0.2, w * 1.5, c[0], c[1], c[2], 0, 2.6, 1);
                if (w > h.w * 0.6 && Math.abs(this.bx - h.x) < h.w + 0.1) this.hurt(28);
            }
        }
    }

    updateWitch(dt) {
        if (!this.witchDone && this.wave && this.waveI === 1 && this.wave.age > 3 && this.state === 'play') {
            this.witchDone = true;
            this.wo = { x: -this.gfx.fieldW - 5, y: 17, hp: 5, t: 0, flash: 0 };
            this.audio.cackle();
        }
        const w = this.wo;
        this.witchM.visible = !!w;
        if (!w) return;
        w.t += dt;
        w.x += (2.5 + this.level * 0.08) * dt;
        this.witchM.position.set(w.x, w.y + Math.sin(w.t * 2) * 0.35, 0.3);
        this.witchM.rotation.set(0.5, 0, 0.12 + Math.sin(w.t * 2.2) * 0.08);
        this.witchM.scale.setScalar(1.05 + w.flash * 0.12);
        w.flash = Math.max(0, w.flash - dt * 5);
        if (Math.random() < dt * 34) { toWorld(v3, w.x - 2.4, w.y - 0.6, 0); this.fx.spawn({ k: Math.random() < 0.4 ? K.STAR : K.DOT, x: v3.x, y: v3.y, z: v3.z, vx: rand(-2, 0), vy: rand(-1.5, 0.5), life: 0.9, s0: 0.3, s1: 0.04, r: 0.9, gg: 0.5, b: 1.3 }); }
        if (w.x > this.gfx.fieldW + 6) this.wo = null;
    }
    hitWitch(n) {
        const w = this.wo;
        if (!w || w.dead) return;
        w.hp -= n; w.flash = 1; this.audio.thunk(); this.fx.chip(w.x, w.y, [0.5, 0.3, 0.8], 6);
        if (w.hp <= 0) {
            w.dead = true;
            this.fx.burst(w.x, w.y, 1.4, [0.45, 0.2, 0.7]); this.audio.burst(6, 1.2); this.audio.cackle();
            this.addScore(1000 * this.mult); this.ui.pop('1000', w.x, w.y - 1, '#c79bff', 1.3);
            this.dropCandy(w.x, w.y - 0.5, this.lives < 5 ? 'life' : 'shield');
            this.gfx.shake(0.5); this.wo = null;
        }
    }

    updateLinks(dt) {
        for (let i = this.links.length - 1; i >= 0; i--) {
            const l = this.links[i];
            l.t += dt;
            const u = clamp(l.t / l.d, 0, 1), tx = l.e.x, ty = l.e.y, u0 = Math.max(0, u - 0.55);
            this.S.line(K.STREAK, lerp(l.x, tx, u0), lerp(l.y, ty, u0), lerp(l.x, tx, u), lerp(l.y, ty, u), 0.9, 0.36, 2, 1.15, 0.4);
            if (u >= 1) {
                this.links[i] = this.links[this.links.length - 1]; this.links.pop();
                if (l.boss) { if (l.e.active) l.e.light(2.2); } else if (l.e.alive) this.carve(l.e, 1, 'light', l.depth);
            }
        }
    }

    updateCandy(dt) {
        for (let i = this.candies.length - 1; i >= 0; i--) {
            const c = this.candies[i];
            c.t += dt;
            c.vy = Math.max(-4.6, c.vy - 9 * dt); c.y += c.vy * dt;
            const dx = this.bx - c.x, near = c.y < 6 && this.dead <= 0;
            if (near && Math.abs(dx) < 3.4) c.x += clamp(dx * 5, -9, 9) * dt;
            if (c.y < -4) { this.candies.splice(i, 1); continue; }
            if (this.dead <= 0 && Math.abs(c.x - this.bx) < 1.25 && Math.abs(c.y - this.batY) < 1) { this.candies.splice(i, 1); this.takeCandy(c); continue; }
            const col = POWER[c.type][1], r = parseInt(col.slice(1, 3), 16) / 255, g = parseInt(col.slice(3, 5), 16) / 255, b = parseInt(col.slice(5, 7), 16) / 255;
            this.S.at(K.HALO, c.x, c.y, 0.2, 2.4, 2.4, c.t, r * 0.7, g * 0.7, b * 0.7, 0, 0.2);
            const s = 0.95 + 0.07 * Math.sin(c.t * 8);
            this.S.at(K.CANDY, c.x, c.y, 0.5, s, s, Math.sin(c.t * 4) * 0.25, 1, 1, 1, 1, CANDY.indexOf(c.type));
        }
    }

    updateWisps(dt) {
        for (let i = this.wisps.length - 1; i >= 0; i--) {
            const w = this.wisps[i];
            w.t += dt;
            const k = clamp((w.t - 0.18) * 3, 0, 1), dx = this.bx - w.x, dy = this.batY - 1 - w.y, d = Math.hypot(dx, dy) || 1, v = 14 + w.t * 22;
            w.vx = lerp(w.vx * (1 - dt * 3), (dx / d) * v, k * Math.min(1, dt * 14)); w.vy = lerp(w.vy * (1 - dt * 3), (dy / d) * v, k * Math.min(1, dt * 14));
            w.x += w.vx * dt; w.y += w.vy * dt;
            const l = Math.hypot(w.vx, w.vy) || 1, s = 0.075;
            this.S.line(K.STREAK, w.x - w.vx * s, w.y - w.vy * s, w.x + (w.vx / l) * 0.3, w.y + (w.vy / l) * 0.3, 0.6, 0.24, 1.5, 0.75, 0.18);
            if (d < 0.9 || w.t > 2.2) {
                this.wisps[i] = this.wisps[this.wisps.length - 1]; this.wisps.pop();
                if (this.state === 'play' && this.dead <= 0) {
                    const was = this.charge;
                    this.charge = Math.min(100, this.charge + w.v);
                    if (was < 100 && this.charge >= 100) { this.audio.full(); this.superNag = 0; this.fx.ring(this.bx, -1, 0.5, 4, 0.6, 1.5, 0.9, 0.3); }
                }
            }
        }
    }
    bossDown() { // called when the light has finished pouring out
        const next = this.level + 1;
        this.boss.dispose(); this.boss = null;
        if (this.state !== 'play') return;
        this.lives = Math.min(6, this.lives + 1); this.shield = 100;
        this.addScore(5000 + this.level * 500);
        this.onProgress(next);
        if (this.level % 12 === 0) this.onDawn(next); else this.after(1.4, () => { if (this.state === 'play') this.beginLevel(next); });
    }
}
// Pumpkins cannot be hit while they are still pouring out of the moon.
const arriving = (e) => e.state === 'enter' && e.enter < 0.72;
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
