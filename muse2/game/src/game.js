// The rules. Every cut lets light out; light jumps to the neighbours; chains are everything.
// Played in real depth: the bat steers a window at z = 0, pumpkins come at it out of the dark.
import { G, SP, CAM_D, ray, unU, unV, addLight, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K, CANDY } from './fx.js';
import { PumpkinBatch, pumpkinGeometry, FACE } from './pumpkins.js';
import { makeBats, makeKnives, makeBooks, witch } from './models.js';
import { Boss } from './bosses.js';
import { nextBoss } from './roster.js';
import { Day } from './day.js';
import { POWER, HOURS, clock } from './ui.js';
import * as THREE from 'three';

const KNIFE_V = 64;
const COMMIT = 11; // from here in a pumpkin flies dead straight, so a dodge always works
const CHAIN_R = 2.05;
const SKIN = {
    plain: [[1.0, 0.42, 0.07], [0.98, 0.35, 0.05], [1.0, 0.5, 0.1]],
    diver: [[1.0, 0.2, 0.1]],
    ghost: [[0.78, 0.86, 1.0]],
    iron: [[0.86, 0.33, 0.08]],
    split: [[0.5, 0.72, 0.18]],
    hex: [[0.68, 0.3, 0.95]],
    mini: [[0.72, 0.8, 0.2]],
    guard: [[1.0, 0.72, 0.16]],
    gold: [[1.35, 1.0, 0.25]],
};
const MAXHP = { split: 5, mini: 2, guard: 2 };
const QUIPS = ['Trick or treat', 'Things that fade', 'Iron rations', 'Hexed', 'Nobody sleeps', 'The last dark hour'];
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const ease = (t) => 1 - (1 - t) ** 3;
const tri = (t) => { const f = ((t % 4) + 4) % 4; return f < 2 ? f - 1 : 3 - f; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Pumpkins cannot be hit while they are still pouring out of the moon.
const arriving = (e) => e.state === 'enter' && e.enter < 0.72;

export class Game {
    constructor(o) {
        Object.assign(this, o); // gfx, world, fx, audio, ui, input
        const P = this.gfx.play;
        this.pumps = new PumpkinBatch(P, pumpkinGeometry(50, 18), 96);
        this.big = new PumpkinBatch(P, pumpkinGeometry(120, 48), 6);
        this.bats = makeBats(P, 60);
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
        this.bx = 0; this.by = 5; this.bvx = 0; this.bvy = 0; this.t = 0;
        this.aimP = new THREE.Vector3(0, 6, -30); this.lock = null; this.lockK = 0; this.retR = 1;
        this.comboMax = 2.6;
        this.day = new Day(this);
        this.reset(1);
        this.initTitle();
    }
    get batYNow() { return this.by + this.batY; }
    // How far knives carry. Past this they fade, so the carving happens where you can see the faces; it grows as the night fills up.
    get reach() { return this.boss ? 90 : Math.min(35, 26 + this.diff); }
    midY() { return (SP.lo + SP.hi) / 2; }

    after(t, fn) { this.timers.push({ t, fn }); }

    // ------------------------------------------------------------ title
    initTitle() {
        this.state = 'title';
        this.clearField();
        this.title = { cuts: 0, carve: [0, 0, 0, 0], goal: [0, 0, 0, 0], flash: 0, t: 0, glow: 0, kick: 0, gone: false };
        this.bx = 0; this.by = this.midY(); this.batY = -9;
        this.gfx.dollyTarget = 1.5; this.gfx.dolly = 1.5; this.gfx.look = null;
        this.gfx.grayTarget = 0;
        this.world.manual = false;
        this.world.setHour(0, this.world.hour > 4.2);
        this.world.moonOnTarget = 1; this.world.moonRib = 0.12;
        this.audio.level = 0; this.audio.song = 0; this.audio.bpm = 112; this.audio.duckTarget = 1;
    }
    titleTap(startLevel) {
        const T = this.title;
        if (T.gone) return;
        T.cuts++;
        const slashAt = (x0, y0, x1, y1) => { T.slash = { x0, y0, x1, y1, t: 0 }; };
        const Y = T.y || 6;
        v3.set(this.titleX(), Y - 5, 4);
        if (T.cuts === 1) {
            T.goal = [1, 1, 0, 0]; slashAt(-4.6, Y, 4.6, Y + 1.2);
            this.audio.carve(1); this.audio.bossCarve(0); this.audio.level = 1; this.audio.restart();
            this.gfx.shake(0.35); addLight(v3, 1, 0.55, 0.15, 5, 1.6);
            this.chipLine(-2, Y + 0.5, 2, Y + 0.9);
        } else if (T.cuts === 2) {
            T.goal = [1, 1, 1, 1]; slashAt(4.6, Y - 0.6, -4.6, Y - 1.8);
            this.audio.bossCarve(1); this.audio.level = 2; this.after(0.3, () => { if (this.state === 'title') this.audio.laugh(0.8); });
            this.gfx.shake(0.45); addLight(v3, 1, 0.55, 0.15, 5, 2);
            this.chipLine(-2.4, Y - 1.4, 2.4, Y - 1.4);
        } else {
            T.gone = true;
            this.fx.burst(this.titleX(), Y, 0, 3.6, SKIN.plain[0], 0.7);
            this.audio.burst(4, 1.6); this.audio.bossCarve(2);
            addLight(v3, 1, 0.6, 0.2, 12, 1.8);
            this.gfx.shake(1); this.gfx.flash(0.45, 4.5); this.gfx.ab = 1; this.gfx.punch(-26);
            this.world.uSky.uFlash.value = 0.8;
            this.start(startLevel, true);
        }
        T.flash = 0.5; T.kick = 1;
        this.gfx.punch(9);
    }
    chipLine(x0, y0, x1, y1) { for (let i = 0; i < 7; i++) { const u = i / 6; this.fx.chip(this.titleX() + lerp(x0, x1, u), lerp(y0, y1, u), 2.5, SKIN.plain[0], 5, 1.5); } }

    // ------------------------------------------------------------ flow
    reset(level) {
        this.level = level; this.startLevel = level;
        this.score = 0; this.lives = 3; this.shield = 100;
        this.combo = 0; this.comboT = 0; this.mult = 1; this.bestChain = 0; this.popped = 0;
        this.charge = 0; this.fireT = 0; this.gun = 0; this.inv = 0; this.dead = 0;
        this.killsSinceCandy = 0; this.superTaught = false; this.superOn = null; this.golds = 0;
        for (const k in this.power) this.power[k].t = 0;
        this.clearField();
    }
    clearField() {
        this.enemies.length = this.knives.length = this.shots.length = this.candies.length = 0;
        this.links.length = this.hazards.length = this.wisps.length = this.timers.length = 0;
        if (this.boss) this.boss.dispose();
        this.boss = null; this.wave = null; this.waves = []; this.waveI = 0; this.witchT = 0; this.superOn = null; this.bossDue = false;
        if (this.day) this.day.stop();
        if (this.witchM) this.witchM.visible = false;
        this.wo = null; this.lock = null; this.pull = null;
    }
    start(level, fromTitle = false) {
        this.reset(level);
        this.state = 'play';
        this.bx = 0; this.targetX = 0; this.batY = fromTitle ? -6 : -5;
        parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
        this.by = this.targetY = lerp(SP.lo, SP.hi, 0.36);
        this.ts = 1; this.slowT = 0; this.gfx.look = null; this.gfx.zoomTarget = 0;
        this.gfx.dollyTarget = 3; this.gfx.grayTarget = 0; // in close behind the bat, so things loom past
        this.input.dx = this.input.dy = 0;
        this.ui.noBanner(); this.ui.mode('play');
        this.audio.duckTarget = 1; this.audio.mood = 0;
        this.beginLevel(level);
        if (level === 1) {
            const mouse = this.input.kbd || this.input.mouseX !== null;
            this.after(2.2, () => this.ui.hint(mouse ? 'Steer with the mouse or arrows, up and down too. Hold click or Space to throw.' : 'Drag to fly: left, right, up and down', 3.8));
            this.after(6.6, () => { if (this.popped < 3) this.ui.hint('Put the ring on a pumpkin', 3); });
        }
    }
    beginLevel(l) {
        this.level = l;
        const n = (l - 1) % HOURS, night = Math.floor((l - 1) / HOURS);
        this.diff = 1 + n * 1.75 + night * 4; // the number everything else is scaled by
        this.waveI = 0; this.wave = null; this.wavePause = 1.4; this.state = 'play'; this.witchDone = n % 2 !== 1; this.levelT = 0; this.bossDue = false;
        this.world.manual = false;
        this.world.setHour([0, 1, 2, 2.6, 3.2, 3.9][n], this.world.hour > 6.5);
        this.world.moonOnTarget = 1;
        this.world.moonRib = 0.12 + n * 0.17;
        this.world.speedTarget = 8 + n * 0.8; // slow enough that pumpkins visibly outrun the ground: that is what reads as coming at you
        this.gfx.dollyTarget = 3; this.gfx.look = null;
        this.audio.bpm = Math.min(150, 114 + n * 5 + night * 4);
        this.audio.song = 0; this.audio.level = l === 1 ? 3 : 4;
        const c = clock(l);
        this.audio.bell(c.h === 12 ? 4 : 1, 0.8);
        this.waves = this.makeWaves(n, night);
        this.ui.banner(c.label, night && n === 0 ? `Night ${night + 1}` : QUIPS[n], 1.5);
        // Pumpkins you grew by day turn up gilded: they pop like fireworks and always carry candy.
        this.goldLeft = this.golds > 0 ? Math.ceil(this.golds / (HOURS - n)) : 0;
        this.golds -= this.goldLeft;
    }
    makeWaves(n, night) {
        const wide = SP.fw > 6 ? 2 : 0;
        const grid = (form, cols, rows, mix = {}, o = {}) => ({ form, cols: cols + wide, rows, mix, ...o });
        const loop = (form, count, mix = {}, o = {}) => ({ form, n: count, mix, ...o });
        const d = { dive: true };
        const S = [
            [grid('march', 3, 2, {}, { gentle: true }), grid('sway', 5, 2, {}, { gentle: true, candy: 'rapid' }), loop('wheel', 12, {}, { gentle: true, dive: true, candy: 'clone' })],
            [grid('wedge', 5, 2, { diver: 0.2 }, d), loop('snake', 16, { ghost: 0.25 }, { ...d, candy: 'laser' }), loop('tube', 18, { ghost: 0.2, diver: 0.15 }, d)],
            [grid('march', 5, 3, { iron: 0.3, diver: 0.1 }, d), loop('helix', 18, { diver: 0.3 }, { ...d, candy: 'pierce' }), loop('ball', 18, { iron: 0.2, ghost: 0.2 }, d)],
            [grid('sway', 5, 3, { hex: 0.25, diver: 0.2 }, d), loop('tube', 20, { split: 0.15, hex: 0.15 }, { ...d, candy: 'wild' }), loop('snake', 22, { hex: 0.2, ghost: 0.2 }, d)],
            [loop('ball', 20, { split: 0.15, iron: 0.25 }, d), grid('wedge', 5, 3, { hex: 0.25, ghost: 0.2 }, { ...d, candy: 'laser' }), loop('helix', 22, { diver: 0.35, hex: 0.2 }, d)],
            [grid('march', 5, 3, { iron: 0.25, hex: 0.2, ghost: 0.15 }, { ...d, candy: 'clone' }), loop('wheel', 20, { split: 0.2, diver: 0.2 }, { ...d, candy: 'shield' })],
        ];
        const out = S[n].map((w) => ({ ...w }));
        if (night) for (const w of out) { // later nights deal the same cards in new shapes
            if (w.n) { w.form = pick(['wheel', 'snake', 'tube', 'helix', 'ball']); w.n = Math.min(24, w.n + 3); } else { w.form = pick(['march', 'sway', 'wedge']); w.rows = Math.min(3, w.rows + 1); }
            w.gentle = false; w.dive = true;
            if (!w.mix.hex) w.mix = { ...w.mix, hex: 0.15, diver: (w.mix.diver || 0) + 0.1 };
        }
        return out;
    }

    spawnWave(def) {
        const D = this.diff;
        const pace = { march: 1, sway: 1, wedge: 1.05, wheel: 0.95, tube: 0.95, helix: 1, ball: 0.95, snake: 1.1 }[def.form] || 1;
        // Every wave travels: it sails in from far beyond knife range at its own steady speed and never holds still.
        const w = { ...def, t: 0, shotT: def.gentle ? 3 : 1.6, diveT: def.gentle ? 4 : D >= 4 ? 2 : 3.2, age: 0, ph: rand(6.3), spread: 0,
            speed: (def.gentle ? 4.3 + this.waveI * 0.25 : 4.9 + Math.min(2, D * 0.12)) * pace, front: this.reach + 13 };
        this.wave = w;
        if (this.level === 1 && this.waveI === 1) this.after(1.6, () => this.ui.hint('A burst throws its light into the neighbours', 3.6));
        if (this.level === 1 && this.waveI === 2) this.after(1.6, () => this.ui.hint('Cut many, then burst one: chain!', 3.6));
        const list = [];
        if (def.n) for (let i = 0; i < def.n; i++) list.push({ i });
        else for (let r = 0; r < def.rows; r++) for (let c = 0; c < def.cols; c++) list.push({ r, c });
        w.total = list.length;
        const candyAt = def.candy ? (Math.random() * list.length) | 0 : -1;
        const goldAt = this.goldLeft > 0 ? (Math.random() * list.length) | 0 : -1;
        list.forEach((s, i) => {
            let kind = 'plain', roll = Math.random();
            for (const k in def.mix) { if (roll < def.mix[k]) { kind = k; break; } roll -= def.mix[k]; }
            if (i === goldAt) { kind = 'gold'; this.goldLeft--; }
            const e = this.addEnemy(kind, s);
            e.delay = i * 0.06; e.enter = 0;
            e.arc = (i % 2 ? 1 : -1) * rand(5, 11);
            e.hurry = kind === 'diver' ? 1.25 : !def.gentle && Math.random() < 0.12 ? 1.35 : 1; // a few hurry ahead
            const off = this.slotOff(w, s);
            e.appr = w.front + off; // each pumpkin's own depth: it only ever shrinks
            w.spread = Math.max(w.spread, off);
            if (i === candyAt) e.candy = def.candy;
        });
    }
    addEnemy(kind, slot) {
        const max = MAXHP[kind] || (this.diff >= 9 && kind !== 'gold' ? 4 : 3); // shells thicken late in the night
        const s = kind === 'split' ? 1.75 : kind === 'mini' ? 0.9 : kind === 'guard' ? 1.25 : kind === 'gold' ? 1.55 : 1.4;
        const e = {
            kind, slot, max, stage: 0, alive: true, x: 0, y: 0, z: -110, ox: 0, oy: 0, oz: 0, wx: 0, wy: 0, wz: 0, s, r: s * 0.95, state: 'enter', t: 0, delay: 0, enter: 0,
            appr: 30, hurry: 1, cued: false,
            carve: [0, 0, 0, 0], goal: [0, 0, 0, 0], face: kind === 'split' ? FACE.splitter : kind === 'hex' ? 8 : kind === 'ghost' ? 9 : (Math.random() * 8) | 0,
            flash: 0, kx: 0, ky: 0, kz: 0, vx: 0, vy: 0, vz: 0, rz: 0, spin: 0, seed: Math.random(), col: pick(SKIN[kind]), iron: kind === 'iron' ? 3 : 0, ghost: 0, ghT: rand(4), squash: 0, tall: rand(0.92, 1.1), glow: 0,
        };
        if (kind === 'gold') e.glint = 0;
        this.enemies.push(e);
        return e;
    }

    // How far behind the wave's front this slot rides. Rows and rings sit at clearly
    // different depths, so the near ones are big and the far ones small.
    slotOff(w, s) {
        if (s.r !== undefined) {
            const mid = ((w.cols || 1) - 1) / 2;
            if (w.form === 'march') return s.r * 5.5 + s.c * 1.1;
            if (w.form === 'sway') return s.r * 5 + s.c * 1;
            return Math.abs(s.c - mid) * 4 + s.r * 3; // wedge: the point leads
        }
        const i = s.i || 0;
        if (w.form === 'wheel') { const o = Math.ceil(w.n * 0.66); return i >= o ? 9 : 4 * (1 + Math.sin((i / o) * Math.PI * 2)); } // tilted, so the rim comes past in turn
        if (w.form === 'tube') return Math.floor(i / 6) * 6.5;
        if (w.form === 'helix') return i;
        if (w.form === 'ball') { const k = 1 - (2 * (i + 0.5)) / w.n; return (1 - Math.sin(i * 2.39996) * Math.sqrt(Math.max(0, 1 - k * k))) * 4; }
        if (w.form === 'snake') return i * 1.4;
        return 0;
    }
    // Where a pumpkin of this wave belongs right now, in window coordinates (u, v) and depth.
    // The depth is the pumpkin's own and only ever shrinks: formations travel, they never hover.
    slotPos(w, e, out) {
        const W = SP.fw, s = e.slot, t = w.t || 0, spd = 0.75 + this.diff * 0.035, vc = this.midY() + 0.35, H = (SP.hi - SP.lo) / 2;
        const sp = 1.62, rs = 1.75;
        const mid = ((w.cols || 1) - 1) / 2, cx = s.c !== undefined ? (s.c - mid) * sp : 0;
        const rowV = s.r !== undefined ? ((w.rows - 1) / 2 - s.r) * rs : 0;
        const room = Math.max(0.4, W + 0.1 - mid * sp);
        switch (w.form) {
            case 'march': { // the old invaders, marching out of the dark and on towards you
                const ph = t * 0.42 * spd * (2 / room) + 1;
                out.x = cx + tri(ph) * room; out.y = vc + rowV; break;
            }
            case 'sway': out.x = cx + Math.sin(t * spd * 0.9) * room; out.y = vc + rowV + Math.sin(t * 1.5 + s.c * 0.9) * 0.45; break;
            case 'wedge': out.x = cx + Math.sin(t * spd * 0.7) * room; out.y = vc + rowV + Math.sin(t * 0.8) * 0.9; break;
            case 'wheel': { // two wheels turning against each other as the pair sails in
                const o = Math.ceil(w.n * 0.66), inner = s.i >= o, n = inner ? w.n - o : o, i = inner ? s.i - o : s.i;
                const a = (i / n) * Math.PI * 2 + t * 0.55 * spd * (inner ? -1.3 : 1), R = inner ? 0.44 : 0.92;
                out.x = Math.cos(a) * R * Math.min(W, 4.6) + Math.sin(t * 0.5) * Math.max(0, W - 4.6); out.y = vc + Math.sin(a) * R * H; break;
            }
            case 'tube': { // rings behind rings: a tunnel rolling at you
                const per = 6, k = Math.floor(s.i / per), a = ((s.i % per) / per) * Math.PI * 2 + t * 0.6 * spd * (k % 2 ? -1 : 1) + k * 0.4;
                out.x = Math.cos(a) * Math.min(W, 4.6) * 0.86 + Math.sin(t * 0.6 + k * 0.5) * (W - 3.6) * 0.6; out.y = vc + Math.sin(a) * H * 0.86; break;
            }
            case 'helix': {
                const a = s.i * 0.42 + (s.i % 2) * Math.PI + t * 1.0 * spd;
                out.x = Math.cos(a) * Math.min(W, 5) * 0.8 + Math.sin(t * 0.5 + s.i * 0.12) * (W - 3.8) * 0.6; out.y = vc + Math.sin(a) * H * 0.8; break;
            }
            case 'ball': { // a globe of pumpkins, spinning and breathing as it sails in
                const k = 1 - (2 * (s.i + 0.5)) / w.n, r = Math.sqrt(Math.max(0, 1 - k * k)), a0 = s.i * 2.39996, A = t * 0.8 * spd;
                const x0 = Math.cos(a0) * r, y0 = k, q = 0.95 + 0.12 * Math.sin(t * 1.4);
                out.x = (x0 * Math.cos(A) - y0 * Math.sin(A)) * Math.min(W, 4.4) * q + Math.sin(t * 0.55) * Math.max(0, W - 4.4);
                out.y = vc + (x0 * Math.sin(A) + y0 * Math.cos(A)) * H * q; break;
            }
            case 'snake': { // one long procession winding out of the moon, straight at you
                const kk = (80 - e.appr) * 2.4 + (w.ph || 0);
                out.x = Math.sin(kk * 0.1) * W * 0.95; out.y = vc + Math.sin(kk * 0.143 + 0.6) * H * 0.9; break;
            }
            default: out.x = unU(e.x, e.appr); out.y = unV(e.y, e.appr);
        }
        out.d = Math.max(e.appr, 3);
        return out;
    }

    // ------------------------------------------------------------ hits
    carve(e, n, src, depth = 0) {
        if (!e.alive) return;
        e.flash = 0.55;
        if (e.iron > 0) {
            if (src === 'knife') {
                e.iron--; this.audio.clank(); e.kz -= 0.5;
                this.fx.chip(e.x, e.y - e.r * 0.4, e.z + e.r, [0.7, 0.75, 0.9], 5);
                if (e.iron <= 0) this.shed(e);
                return;
            }
            e.iron = 0; this.shed(e); // light melts iron at once
        }
        e.stage += n;
        e.kx += rand(-0.4, 0.4); e.ky += rand(-0.1, 0.35); e.kz -= src === 'knife' ? 1.3 : 0.6; e.spin += rand(-2.4, 2.4); e.squash = 1;
        if (e.stage >= e.max) { this.pop(e, depth); return; }
        const f = e.stage / (e.max - 1);
        e.goal = e.max === 3 ? (e.stage === 1 ? [1, 1, 0, 0] : [1, 1, 1, 1]) : e.max === 2 ? [1, 1, 1, 1] : [1, f >= 0.5 ? 1 : 0, f >= 0.75 ? 1 : 0, f >= 1 ? 1 : 0];
        this.audio.carve(e.stage);
        this.fx.chip(e.x, e.y, e.z + e.r, e.col, 7, 1.4);
        v3.set(e.x, e.y, e.z + 2.4); addLight(v3, 1, 0.55, 0.16, 1.7, 6);
        this.addScore(10);
        if (this.level === 1 && this.popped < 1 && e.stage === 2) this.ui.hint('It burns now. One more cut!', 2.2);
    }
    shed(e) {
        this.audio.clank();
        for (let i = 0; i < 6; i++) this.fx.bit(false, e.x, e.y, e.z, rand(-9, 9), rand(2, 9), rand(2, 9), 0.55, [0.6, 0.65, 0.8]);
    }
    pop(e, depth) {
        e.alive = false;
        const size = e.s * 1.12, D = -e.z, near = clamp(1.4 - D / 40, 0.4, 1.3); // close bursts hit harder
        this.combo++; this.comboT = this.comboMax; this.popped++;
        const old = this.mult;
        this.mult = Math.min(12, 1 + Math.floor(this.combo / 4));
        this.bestChain = Math.max(this.bestChain, this.combo);
        this.addScore((e.kind === 'plain' ? 100 : e.kind === 'gold' ? 500 : 150) * this.mult);
        this.fx.burst(e.x, e.y, e.z, size * (0.62 + 0.38 * smooth(4, 18, D)), e.col, 0.6 + 0.4 * smooth(3, 14, D)); // close ones must not blind you
        this.audio.burst(Math.min(19, this.combo - 1), 1);
        v3.set(e.x, e.y, e.z + 2);
        addLight(v3, 1, 0.55, 0.16, 4 + Math.min(3, depth * 0.4), 3.4);
        this.gfx.addShake((0.13 + Math.min(0.2, depth * 0.03)) * near); this.gfx.punch(2.2 + Math.min(5, depth));
        this.gfx.ab = Math.max(this.gfx.ab, 0.12 + depth * 0.06);
        this.freeze = Math.max(this.freeze, 0.022);
        this.world.uSky.uFlash.value = Math.min(0.5, this.world.uSky.uFlash.value + 0.05);
        if (this.mult > old && this.mult > 2) this.gfx.punch(5);
        this.lastPop = { x: e.x, y: e.y, z: e.z };
        if (depth > 0) { this.chainN = (this.chainN || 1) + 1; this.chainT = 0.42; }
        // Light jumps to the neighbours. Distances are measured the way you see them.
        const R = e.kind === 'gold' ? 3.6 : this.power.wild.t > 0 ? 2.7 : CHAIN_R, q = 1 + SP.ax * D;
        for (const o of this.enemies) {
            if (!o.alive || arriving(o)) continue;
            // Your own burst cracks closed shells open; a chain only runs through lit ones.
            if (o.stage === 0 && depth > 0 && this.power.wild.t <= 0 && e.kind !== 'gold') continue;
            const d = Math.hypot(o.x - e.x, o.y - e.y, (o.z - e.z) * 0.55) / q;
            if (d < R + (o.r - 1.33) / q) this.links.push({ x: e.x, y: e.y, z: e.z, e: o, t: 0, d: 0.07 + d * 0.04, depth: depth + 1 });
        }
        if (this.boss && this.boss.active) {
            const b = this.boss.nearest(e.x, e.y, e.z);
            if (b.dist < b.t.r + R * q) this.links.push({ x: e.x, y: e.y, z: e.z, e: b.t, t: 0, d: 0.12, depth: depth + 1, boss: true });
        }
        // Light eats ghost fire
        for (const s of this.shots) if (s.alive && Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) < 5.5) this.eatShot(s);
        // Freed flames fly to the lantern
        const wn = 1 + (depth > 1 ? 1 : 0);
        for (let i = 0; i < wn; i++) this.wisp(e.x, e.y, e.z, 1.85);
        // Candy
        this.killsSinceCandy++;
        if (e.candy) this.dropCandy(e.x, e.y, e.z, e.candy);
        else if (e.kind === 'gold') this.dropCandy(e.x, e.y, e.z);
        else if (e.kind !== 'mini' && e.kind !== 'guard' && this.killsSinceCandy > 9 && Math.random() < 0.11 + (this.killsSinceCandy - 9) * 0.02) this.dropCandy(e.x, e.y, e.z);
        if (e.kind === 'split') for (let i = -1; i <= 1; i++) {
            const m = this.addEnemy('mini', null);
            m.x = e.x + i * 1.2; m.y = e.y; m.z = e.z; m.state = 'dive'; m.vx = i * 7; m.vy = i ? 3 : 7; m.vz = 2; m.free = true; m.safe = 0.35;
        }
    }
    wisp(x, y, z, v, t = 0) { if (this.wisps.length < 40) this.wisps.push({ x, y, z, vx: rand(-12, 12), vy: rand(0, 13), vz: rand(-4, 10), t, v }); }
    dropCandy(x, y, z, type) {
        this.killsSinceCandy = 0;
        if (!type) {
            const pool = ['laser', 'rapid', 'pierce', 'wild', 'clone'].filter((k) => this.power[k].t < 2);
            if (this.shield < 70) pool.push('shield', 'shield');
            type = pick(pool.length ? pool : ['shield']);
        }
        this.candies.push({ x, y, z: Math.min(z, -4), type, t: 0, u: clamp(unU(x, -z), -SP.fw + 0.5, SP.fw - 0.5), v: clamp(unV(y, -z), SP.lo + 0.4, SP.hi - 0.4) });
    }
    takeCandy(c) {
        const [name, col] = POWER[c.type];
        this.audio.power();
        this.ui.pop(name, this.bx, this.by + 2, 0, col, 1.05);
        this.gfx.punch(6);
        const C = new THREE.Color(col);
        this.fx.ring(this.bx, this.by, 0.3, 3, 0.45, C.r * 1.4, C.g * 1.4, C.b * 1.4);
        this.addScore(50 * this.mult);
        this.give(c.type);
    }
    give(type) {
        if (type === 'shield') this.shield = Math.min(100, this.shield + 60);
        else if (type === 'life') this.lives = Math.min(6, this.lives + 1);
        else { const p = this.power[type]; p.max = { laser: 6, clone: 14, rapid: 9, pierce: 9, wild: 8 }[type]; p.t = p.max; }
    }
    eatShot(s) {
        s.alive = false;
        this.fx.spawn({ k: K.STAR, x: s.x, y: s.y, z: s.z, s0: 1.5, s1: 0.2, life: 0.25, r: 1.4, gg: 1, b: 0.4 });
        this.wisp(s.x, s.y, s.z, 0.8);
        this.score += 5;
    }
    addScore(n) { this.score += n; }
    slow(scale, dur) { this.slowS = scale; this.slowT = dur; }

    // ------------------------------------------------------------ enemy fire
    shoot(x, y, z, vx, vy, vz, o = {}) {
        if (this.shots.length > 130) return null;
        const s = { x, y, z, vx, vy, vz, r: o.r ?? 0.42, kind: o.kind || 'fire', hp: o.hp || 0, dmg: o.dmg || Math.min(36, 16 + this.diff * 1.1), home: o.home || 0, t: 0, alive: true, seed: Math.random(), rot: rand(6), col: o.col || [0.3, 1, 0.35], g: o.g || 0, wob: o.wob || 0, bounce: o.bounce || 0, back: o.back || 0, draw: o.draw || null, wx: 0, wy: 0, wz: 0 };
        this.shots.push(s);
        return s;
    }
    // Velocity that crosses the bat's window at (bat + dx, bat + dy).
    aimAt(x, y, z, speed, dx = 0, dy = 0) {
        const ax = clamp(this.bx + dx, -SP.fw - 2, SP.fw + 2) - x, ay = this.by + dy - y, az = -z, l = Math.hypot(ax, ay, az) || 1;
        return [(ax / l) * speed, (ay / l) * speed, (az / l) * speed];
    }
    shotV() { return Math.min(27, 15 + this.diff * 0.9); }

    hurt(dmg) {
        if (this.inv > 0 || this.state !== 'play' || this.dead > 0 || this.superOn) return false;
        this.shield -= dmg;
        this.gfx.hurt = 1; this.gfx.ab = 0.9; this.gfx.shake(0.65); this.freeze = 0.05;
        this.combo = Math.floor(this.combo / 2); this.mult = 1 + Math.floor(this.combo / 4);
        this.inv = 0.9; this.hitT = 0.6;
        this.fx.ring(this.bx, this.by, 0.4, 2.6, 0.35, 0.5, 1.5, 0.7);
        if (this.shield > 0) { this.audio.hurt(); return true; }
        // Down
        this.lives--;
        this.shield = 0;
        this.audio.death();
        this.fx.burst(this.bx, this.by, 0, 1.5, [0.42, 0.3, 0.8], 0.8);
        v3.set(this.bx, this.by, 1); addLight(v3, 0.7, 0.5, 1, 7, 2);
        this.gfx.shake(1); this.gfx.flash(0.4, 4, 0xbfa0ff); this.slow(0.22, 0.75);
        for (const s of this.shots) this.eatShot(s);
        this.hazards.length = 0; this.pull = null;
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
        if (this.state !== 'play' || this.dead > 0 || this.charge < 100 || this.superOn || this.day.on) return false;
        this.charge = 0; this.superTaught = true;
        this.superOn = { d: 0.5, t: 0, hit: new Set(), bossHit: false };
        this.slow(0.3, 0.32);
        this.audio.scythe();
        this.gfx.shake(0.8); this.gfx.flash(0.3, 4); this.gfx.ab = 1; this.gfx.punch(-14);
        this.ui.pop('LET IT OUT!', 0, this.midY() + 2, 0, '#ffe28a', 1.5);
        this.inv = 1.6;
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
        for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; if (!q) continue; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
        this.S.begin(); this.pumps.begin(); this.big.begin(); this.big.ink(this.boss ? 1 : 0); this.bats.begin(); this.knifeB.begin(); this.cleaverB.begin(); this.books.begin();
        G.uPulse.value = this.audio.pulse();
        this.world.glow(this.S, K);
        if (this.state === 'title') this.updateTitle(dt);
        else {
            if (this.day.on) this.day.update(dt, rdt);
            else this.updatePlayer(dt, rdt);
            this.updateWaves(dt);
            this.updateEnemies(dt);
            if (this.boss) this.boss.update(dt);
            this.updateAim(rdt);
            this.updateKnives(dt);
            this.updateSuper(dt);
            this.updateShots(dt);
            this.updateHazards(dt);
            this.updateWitch(dt);
            this.updateLinks(dt);
            this.updateCandy(dt);
        }
        this.updateWisps(dt);
        if (this.boss) this.boss.flush();
        this.fx.update(dt);
        this.S.end(); this.pumps.end(); this.big.end(); this.bats.end(); this.knifeB.end(); this.cleaverB.end(); this.books.end();
    }

    titleX() { return this.gfx.camera.aspect > 1.2 ? Math.min(6.4, this.gfx.camera.aspect * 3.1) : 0; } // beside the logo when the phone lies down
    updateTitle(dt) {
        const T = this.title;
        T.t += dt; T.flash = Math.max(0, T.flash - dt * 2.5); T.kick = damp(T.kick, 0, 7, dt);
        for (let i = 0; i < 4; i++) T.carve[i] = Math.min(T.goal[i], T.carve[i] + dt * 3.2);
        const lit = (T.carve[0] + T.carve[3]) / 2, port = this.gfx.camera.aspect < 1.2;
        T.glow = damp(T.glow, lit * 0.12, 4, dt);
        T.y = this.gfx.camera.position.y - (port ? 2.1 : 1.6);
        const y = T.y + Math.sin(T.t * 1.3) * 0.18 + T.kick * 0.5, s = (port ? 3.35 : 3.3) * (1 + 0.02 * G.uPulse.value * lit + T.kick * 0.03);
        const rz = Math.sin(T.t * 0.8) * 0.04, tx = this.titleX(), z = -1.5;
        this.big.add(tx, y, z, s, s * (1 - T.kick * 0.05), s, 0.16, Math.sin(T.t * 0.6) * 0.16, rz, T.carve, FACE.title, T.flash, T.glow, 0.4, SKIN.plain[0]);
        if (lit > 0.01) {
            this.S.at(K.HALO, tx, y, z - 2.5, 11, 11, T.t * 0.02, 0.9 * lit, 0.38 * lit, 0.07 * lit, 0, 0.3);
            this.S.at(K.HALO, tx, y - 0.4, z + 3.7, 5, 5, T.t * 0.05, 0.1 * lit, 0.045 * lit, 0.01 * lit, 0, 0.6);
            v3.set(tx, y - 4.5, 3);
            if (T.kick < 0.05 && G.uLP.value[0].w < 1.0) addLight(v3, 1, 0.5, 0.14, 1.5 * lit, 1.2);
            if (Math.random() < dt * 14) this.fx.spawn({ x: tx + rand(-3, 3), y: y + rand(-2, 2), z: 1, vy: rand(1, 3), vx: rand(-1, 1), life: rand(0.8, 1.8), s0: 0.13, s1: 0.03, r: 1.6, gg: 0.7, b: 0.15 });
        }
        if (T.slash) {
            const q = T.slash; q.t += dt * 6;
            const a = clamp(q.t, 0, 1), f = clamp(2.2 - q.t, 0, 1);
            if (f > 0) this.S.line(K.STREAK, tx + q.x0, q.y0, 2.6, tx + lerp(q.x0, q.x1, a), lerp(q.y0, q.y1, a), 2.6, 0.32, 1.7 * f, 1.8 * f, 2 * f); else T.slash = null;
        }
    }

    // Reads whichever device is in use and moves the point the bat is chasing.
    steer(rdt) {
        const I = this.input, W = SP.fw, cam = this.gfx.camera, tan = this.gfx.baseTan;
        const [px, py] = I.take(), unit = (2 * tan * CAM_D) / this.gfx.h * 1.5;
        this.targetX += px * unit; this.targetY -= py * unit;
        if (I.mouseX !== null && !I.kbd) {
            // The reticle belongs under the pointer, so solve backwards for the bat.
            const D = 30, dist = D + cam.position.z, p = cam.rotation.x;
            const nx = (I.mouseX * 2 - 1) * tan * cam.aspect, ny = Math.tan(Math.atan((1 - I.mouseY * 2) * tan) + p);
            this.targetX = unU(cam.position.x + nx * dist, D);
            this.targetY = unV(cam.position.y + ny * dist, D);
        }
        const ax = I.axisX, ay = I.axisY, n = ax && ay ? 0.8 : 1;
        this.kv = damp(this.kv || 0, ax * 12.5 * n * (W > 6 ? 1.3 : 1), ax ? 14 : 20, rdt); this.kw = damp(this.kw || 0, ay * 11 * n, ay ? 14 : 20, rdt);
        this.targetX = clamp(this.targetX + this.kv * rdt, -W, W);
        this.targetY = clamp(this.targetY + this.kw * rdt, SP.lo, SP.hi);
        const ox = this.bx, oy = this.by;
        this.bx = damp(this.bx, this.targetX, 26, rdt); // controls stay sharp in slow motion
        this.by = damp(this.by, this.targetY, 26, rdt);
        this.bvx = damp(this.bvx, (this.bx - ox) / Math.max(rdt, 0.001), 16, rdt);
        this.bvy = damp(this.bvy, (this.by - oy) / Math.max(rdt, 0.001), 16, rdt);
    }

    updatePlayer(dt, rdt) {
        const I = this.input;
        if (this.dead > 0) {
            if (this.state === 'over') return;
            this.dead -= dt;
            if (this.dead <= 0) { this.shield = 100; this.inv = this.blinkT = 2.6; this.batY = -5; this.bx *= 0.4; this.targetX = this.bx; this.targetY = this.by = lerp(SP.lo, SP.hi, 0.4); }
            I.take();
            return;
        }
        this.batY = damp(this.batY, 0, 4.5, dt);
        this.inv = Math.max(0, this.inv - dt);
        if (this.pull) { this.targetX += this.pull[0] * dt; this.targetY += this.pull[1] * dt; }
        this.steer(rdt);
        this.comboT -= dt * (this.boss ? 0.5 : 1);
        if (this.comboT <= 0 && this.combo > 0) { this.combo = 0; this.mult = 1; this.comboT = 0; }
        if (this.chainT > 0) {
            this.chainT -= dt;
            if (this.chainT <= 0) {
                const n = this.chainN;
                if (n >= 3) {
                    const p = this.lastPop;
                    this.ui.pop(`CHAIN x${n}`, p.x, p.y, p.z, n >= 8 ? '#fff0b0' : '#ffb03a', clamp(0.85 + n * 0.07, 1, 1.9));
                    this.addScore(n * n * 20);
                    if (n >= 8) { this.slow(0.35, 0.22); this.gfx.shake(0.6); }
                }
                this.chainN = 0;
            }
        }
        for (const k in this.power) if (this.power[k].t > 0) this.power[k].t -= dt;
        // Fire
        this.fireT -= dt;
        const wing = this.power.clone.t > 0 ? 2 : 0, laser = this.power.laser.t > 0, y0 = this.batYNow;
        if (I.firing && this.batY > -1.5 && !this.superOn && this.fireT <= 0) {
            this.fireT = this.power.rapid.t > 0 ? 0.085 : 0.158;
            this.gun ^= 1;
            const pierce = this.power.pierce.t > 0;
            if (!laser) {
                this.knife(this.bx + (this.gun ? 0.2 : -0.2), y0 + 0.35, pierce);
                this.audio.throwKnife(pierce);
                this.recoil = 1;
            }
            this.volley = (this.volley || 0) + 1;
            if (wing && this.volley % (this.power.rapid.t > 0 ? 4 : 2) === 0) for (const s of [-1, 1]) this.knife(this.bx + s * 1.5, y0, false);
        }
        if (laser) this.fireLaser(dt, I.firing && !this.superOn);
        this.recoil = damp(this.recoil || 0, 0, 18, dt);
        this.drawBat(dt, wing);
        if (this.charge >= 100 && !this.superTaught && this.state === 'play') { this.superNag = (this.superNag || 0) - dt; if (this.superNag <= 0) { this.superNag = 5; this.ui.hint(this.input.kbd ? 'Lantern full. Press Shift!' : this.input.mouseX !== null ? 'Lantern full. Right-click!' : 'Lantern full. Tap once, or tap the lantern!', 2.8); } }
    }
    drawBat(dt, wing = 0) {
        const flap = this.t * (9 + Math.abs(this.bvx) * 0.35 + Math.max(0, this.bvy) * 0.8), bank = clamp(-this.bvx * 0.05, -0.8, 0.8), climb = clamp(this.bvy * 0.045, -0.5, 0.5);
        const y = this.batYNow - (this.recoil || 0) * 0.06 + Math.sin(this.t * 2.4) * 0.07, z = (this.recoil || 0) * 0.35;
        this.blinkT = Math.max(0, (this.blinkT || 0) - dt);
        const blink = this.blinkT > 0 && Math.sin(this.t * 34) > 0.2 ? 0.55 : 0;
        const S = this.S, ch = this.charge / 100;
        this.bats.add(this.bx, y, z, 0.76, 0.76, 0.76, -0.12 - climb, bank * 0.8, bank * 0.6, 1.05, 0.95, 1.1, blink, flap, 0.15);
        if (wing) for (const s of [-1, 1]) {
            const f = clamp(this.power.clone.t * 0.8, 0, 1);
            this.bats.add(this.bx + s * 1.5 - this.bvx * 0.02, y - 0.35 + Math.sin(this.t * 3 + s) * 0.1, 0.4, 0.46, 0.46, 0.46, -climb, bank * 0.9, bank * 0.5, 0.45, 1.3, 1.4, 0.35 + (1 - f) * 0.5, flap * 1.2 + s, 0.5);
        }
        // Lantern on a string; it carries your charge
        this.sway = damp(this.sway || 0, clamp(-this.bvx * 0.05, -0.7, 0.7), 7, dt);
        const lx = this.bx + this.sway * 0.8, ly = y - 0.95, pulse = this.charge >= 100 ? 0.35 + 0.35 * Math.sin(this.t * 13) : 0;
        S.at(K.HALO, lx, ly, 0.5, 1.3 + ch * 1.8 + pulse, 1.3 + ch * 1.8 + pulse, this.t * 0.3, 0.5 + ch * 0.5, 0.25 + ch * 0.25, 0.06, 0, 0.7);
        S.at(K.FLAME, lx, ly + 0.1, 0.55, 0.22 + ch * 0.22, 0.36 + ch * 0.38, this.sway * -0.6, 1, 1, 1, 0, 0.3);
        // Its light on the ground shows how high you are
        S.pool(this.bx, 0, 2.2 + this.by * 0.12, 0.17, 0.09, 0.03);
        G.uBat.value.set(this.bx, y - 0.6, 0.6, 0.6 + ch * 0.4 + pulse * 0.35);
        // Shield ring
        this.hitT = Math.max(0, (this.hitT || 0) - dt);
        const sh = clamp(this.shield / 100, 0, 1), hit = this.hitT / 0.6;
        const cr = sh > 0.5 ? lerp(1, 0.25, (sh - 0.5) * 2) : 1, cg = sh > 0.5 ? 1 : lerp(0.2, 1, sh * 2);
        const calm = sh > 0.99 ? 0.13 : lerp(0.75, 0.32, sh); // a whole shield keeps out of the way
        if (!this.day.on) S.at(K.ARC, this.bx, y, 0.6, 1.3, 1.3, bank * 0.3, cr * (calm + hit), cg * (calm + hit), 0.45 * (calm + hit), 0, sh, 0.12 + hit * 1.5);
    }

    // ------------------------------------------------------------ aiming
    // The reticle sits where your knives will go and leans onto the nearest thing worth cutting.
    updateAim(rdt) {
        if (this.day.on) return;
        const on = this.dead <= 0 && this.batY > -2 && this.state === 'play';
        let best = null, bs = 1;
        const consider = (t, bias = 0) => {
            const d = -t.z;
            if (d < 3 || d > Math.min(70, this.reach)) return;
            ray(v3, this.bx, this.by, d);
            const tol = t.r + 0.45 + 0.034 * d, off = Math.hypot(t.x - v3.x, t.y - v3.y) / tol;
            if (off > 1) return;
            const s = off * 0.9 + d * 0.0035 + bias - (t === this.lock ? 0.16 : 0);
            if (s < bs) { bs = s; best = t; }
        };
        if (on) {
            for (const e of this.enemies) if (e.alive && e.ghost < 0.45 && !e.safe && !arriving(e)) consider(e);
            for (const s of this.shots) if (s.alive && s.hp > 0) consider(s, 0.12);
            if (this.wo) consider(this.wo, 0.05);
            if (this.boss && this.boss.active) for (const t of this.boss.targets) if (t.on) consider(t, t.bias || 0.1);
        }
        this.lock = best;
        this.lockK = damp(this.lockK, best ? 1 : 0, 16, rdt);
        if (best) v3.set(best.x, best.y, best.z + best.r * 0.9); else ray(v3, this.bx, this.by, 32);
        const k = 1 - Math.exp(-(best ? 20 : 26) * rdt);
        this.aimP.lerp(v3, k);
        this.retR = damp(this.retR, best ? best.r * 1.22 : 1.15, 14, rdt);
        if (!on) return;
        const S = this.S, A = this.aimP, q = this.lockK, y = this.batYNow, r = lerp(0.75, 1.5, q), g = lerp(0.95, 1.1, q), b = lerp(1.15, 0.45, q);
        S.at(K.AIM, A.x, A.y, A.z, this.retR, this.retR, this.t * (0.5 + q * 1.2), r, g, b, 0, q * 0.55, 0.05);
        // A few sparks between bat and reticle: the line your knives will take
        for (let i = 1; i <= 4; i++) { const u = (i / 5) ** 1.5, f = 0.3 * (1 - u * 0.4); S.at(K.DOT, lerp(this.bx, A.x, u), lerp(y + 0.4, A.y, u), lerp(0, A.z, u), 0.13 + u * 0.35, 0.13 + u * 0.35, 0, r * f, g * f, b * f); }
    }
    knife(x, y, pierce) {
        if (this.knives.length > 110) return;
        const A = this.aimP, t = this.lock, k = { x, y, z: -0.5, vx: 0, vy: 0, vz: 0, pierce, t: 0, alive: true, seen: pierce ? [] : null, to: t };
        let ax = A.x, ay = A.y, az = A.z;
        if (t) { const T = -t.z / (KNIFE_V + (t.wz || 0)); ax = t.x + (t.wx || 0) * T; ay = t.y + (t.wy || 0) * T; az = t.z + (t.wz || 0) * T; }
        const dx = ax - x, dy = ay - y, dz = Math.min(az, -2) + 0.5, l = Math.hypot(dx, dy, dz);
        k.vx = (dx / l) * KNIFE_V; k.vy = (dy / l) * KNIFE_V; k.vz = (dz / l) * KNIFE_V;
        this.knives.push(k);
    }

    fireLaser(dt, on) {
        this.lzT = (this.lzT || 0) - dt;
        if (!on) return;
        const x = this.bx, y = this.batYNow + 0.3, A = this.aimP, tick = this.lzT <= 0, L = Math.hypot(A.x - x, A.y - y, A.z), far = 85 / L;
        if (tick) { this.lzT = 0.2; this.audio.laserTick(); }
        const fl = 0.9 + 0.1 * Math.sin(this.t * 50), ex = x + (A.x - x) * far, ey = y + (A.y - y) * far, ez = A.z * far;
        this.S.line(K.BEAM, x, y, -0.6, ex, ey, ez, 0.7 * fl, 0.25, 0.85, 1.25, 0, 2.2, 1.3);
        this.S.at(K.STAR, x, y, -0.4, 1.3, 1.3, this.t * 3, 0.7, 1.2, 1.5);
        this.S.at(K.DOT, A.x, A.y, A.z, 2.2, 2.2, 0, 0.3, 0.9, 1.2);
        if (tick) { v3.set(A.x, A.y, A.z + 3); addLight(v3, 0.25, 0.8, 1, 1.6, 5); }
        if (!tick) return;
        const near = (o) => { const u = o.z / A.z; return u > 0 && Math.hypot(x + (A.x - x) * u - o.x, y + (A.y - y) * u - o.y) < o.r + 0.6; };
        for (const e of this.enemies) if (e.alive && e.ghost < 0.5 && !arriving(e) && near(e)) this.carve(e, 1, 'light');
        for (const s of this.shots) if (s.alive && near(s)) this.eatShot(s);
        if (this.boss && this.boss.active) for (const t of this.boss.targets) if (t.on && near(t)) { this.boss.hit(t, 1.9); break; }
        if (this.wo && near(this.wo)) this.hitWitch(1);
    }

    updateWaves(dt) {
        if (this.state !== 'play' || this.day.on) return;
        this.levelT += dt;
        if (this.boss || this.bossDue) return;
        const w = this.wave;
        if (w) {
            const alive = this.enemies.length, last = this.waveI >= this.waves.length - 1;
            // The last few go berserk, and later on the next wave does not wait for them.
            if (this.diff >= 2 && alive <= (this.diff >= 4 ? 4 : 2) && w.age > 3) for (const e of this.enemies) if (e.state === 'form') { e.state = 'shake'; e.free = true; e.t = rand(-0.5, 0.2); }
            // Early on the last couple simply come straight in, so nobody waits for them.
            else if (this.diff < 2 && alive <= 2 && w.age > 6) for (const e of this.enemies) if (e.state === 'form') { e.free = true; this.commit(e, w.speed * 1.5); }
            if (alive === 0 || (!last && this.diff >= 4 && alive <= 3 && w.age > 3 && this.enemies.every((e) => e.free))) {
                this.wave = null; this.waveI++;
                this.wavePause = 0.55;
                if (this.waveI >= this.waves.length) this.callBoss();
            }
            return;
        }
        this.wavePause -= dt;
        if (this.wavePause <= 0 && this.waveI < this.waves.length) this.spawnWave(this.waves[this.waveI]);
    }
    callBoss() {
        this.bossDue = true;
        this.audio.levelUp();
        const bonus = 250 * this.level;
        this.addScore(bonus);
        this.shield = Math.min(100, this.shield + 40);
        this.gfx.punch(8);
        this.ui.pop(`+${bonus}`, 0, this.midY() + 2, 0, '#ffe28a', 1.4);
        const def = nextBoss(this);
        this.after(1.1, () => {
            this.audio.warn(); this.audio.duckTarget = 0.3;
            this.ui.banner(def.short || def.name, def.title, 2.1, 'boss');
        });
        this.after(2.0, () => { this.boss = new Boss(this, def); this.audio.song = 1 + ((def.tune ?? this.level) % 4); this.audio.level = 4; this.audio.duckTarget = 1; this.audio.restart(); });
    }

    // From here on a pumpkin flies one straight line through your window, a little towards you.
    commit(e, v) {
        const D = Math.max(1, -e.z), W = SP.fw, k = this.diff < 2 ? 0.2 : Math.min(0.6, 0.3 + this.diff * 0.03);
        const u = clamp(unU(e.x, D) + clamp(e.wx * 0.12, -0.8, 0.8), -W, W), q = clamp(unV(e.y, D), SP.lo, SP.hi);
        e.state = 'pass'; e.passed = false; e.vz = v; e.rush = v * 1.45;
        e.kdx = (lerp(u, this.bx, k) - e.x) / D; e.kdy = (lerp(q, this.by, k) - e.y) / D; // sideways per unit of approach
        e.vx = e.kdx * v; e.vy = e.kdy * v;
        if (Math.abs(lerp(u, this.bx, k) - this.bx) < 3) this.audio.nearing(clamp((u - this.bx) / 4, -1, 1));
    }
    // A miss swings round for another pass from far away. Returns false when done for good.
    recycle(e, w, W) {
        if (e.free || !w) {
            e.life = (e.life || 0) + 1;
            if (e.life > (this.diff < 2 ? 1 : 3)) { e.alive = false; return false; }
            ray(v3, rand(-W, W), rand(SP.lo + 1, SP.hi), 62); e.x = v3.x; e.y = v3.y; e.z = v3.z; e.vz = 6; e.vx = e.vy = 0; e.passed = false; e.wx = e.wy = 0;
            if (e.state === 'pass') this.commit(e, 9);
        } else {
            e.appr = (this.enemies.length <= 4 ? this.reach + 5 : w.front) + rand(0, 7); e.cued = false; // few left: they turn round sooner
            e.state = 'enter'; e.enter = 0; e.arc = rand(-9, 9); e.rz = 0; e.x = 5; e.y = 30; e.z = -120;
        }
        e.ox = e.x; e.oy = e.y; e.oz = e.z;
        return true;
    }
    // Is this close pumpkin hiding something that is about to reach you? Then it turns see-through.
    hides(e) {
        const c = this.gfx.camera.position, d = c.z - e.z, sx = (e.x - c.x) / d, sy = (e.y - c.y) / d, r = (e.r * 1.15) / d;
        const behind = (o, reach) => { const q = c.z - o.z; return o.z < e.z - 0.5 && -o.z < reach && Math.hypot((o.x - c.x) / q - sx, (o.y - c.y) / q - sy) < r; };
        if (e.z > 0.3 && Math.hypot((this.bx - c.x) / c.z - sx, (this.batYNow - c.y) / c.z - sy) < r + 0.7 / c.z) return true; // or hiding you
        for (const s of this.shots) if (s.alive && s.vz > 0 && behind(s, s.vz * 1.5)) return true;
        for (const o of this.enemies) if (o !== e && o.alive && o.state === 'dive' && behind(o, 28)) return true;
        return false;
    }

    updateEnemies(dt) {
        const w = this.wave, W = SP.fw, E = this.enemies, D = this.diff, out = { x: 0, y: 0, d: 30 };
        if (w) {
            w.t += dt; w.age += dt;
            const left = E.length / w.total;
            if (w.age > 1.5 && this.state === 'play') {
                w.shotT -= dt;
                if (w.shotT <= 0) {
                    // Carved pumpkins are awake and shoot more: greed for a big chain has a price.
                    let sum = 0; const c = [];
                    for (const e of E) if (e.alive && e.state === 'form' && e.z < -17 && e.z > -46 && e.ghost < 0.4) { const k = e.kind === 'hex' ? 3 : e.stage === 0 ? 0.35 : e.stage; sum += k; c.push([sum, e]); }
                    if (c.length) {
                        const r = Math.random() * sum, e = c.find((q) => q[0] >= r)[1];
                        this.enemyFire(e, this.shotV());
                        if (D >= 4 && c.length > 3 && Math.random() < Math.min(0.55, D * 0.045)) this.after(0.2, () => { const q = pick(c)[1]; if (q.alive && q.state === 'form' && this.state === 'play') this.enemyFire(q, this.shotV()); });
                    }
                    w.shotT = (w.gentle ? 2.4 : Math.max(0.5, 1.5 - D * 0.085)) * rand(0.65, 1.3) * (left < 0.3 ? 1.2 : 1);
                }
                w.diveT -= dt;
                if (w.diveT <= 0 && (w.dive || w.age > 40)) {
                    const all = E.filter((e) => e.alive && e.state === 'form');
                    const near = all.filter((e) => e.appr < 38);
                    const c = near.length ? near : all;
                    if (c.length) {
                        const dv = c.filter((e) => e.kind === 'diver'), e = pick(dv.length ? dv : c);
                        e.state = 'shake'; e.t = 0;
                    }
                    w.diveT = w.age > 40 ? 0.7 : Math.max(0.85, 3.9 - D * 0.28) * rand(0.8, 1.2) * (w.gentle ? 1.5 : 1);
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
            e.ox = e.x; e.oy = e.y; e.oz = e.z;
            if (e.state === 'enter') {
                if (w) e.appr -= w.speed * e.hurry * dt; // already on its way
                if (e.delay > 0) { e.delay -= dt; continue; }
                e.enter += dt / 1.3;
                const u = Math.min(1, e.enter), k = ease(u);
                this.slotPos(w || {}, e, out); ray(v3, out.x, out.y, out.d);
                // They spill out of the moon, wheel wide, and fall into place.
                e.x = lerp(5, v3.x, k) + Math.sin(u * Math.PI) * e.arc * (1 - u * 0.4);
                e.y = Math.max(1.4, lerp(30, v3.y, k) - Math.sin(u * Math.PI) * 5);
                e.z = lerp(-120, v3.z, k);
                sc = 0.25 + 0.75 * k; e.rz = (1 - k) * 7 * Math.sign(e.arc);
                if (u >= 1) { e.state = 'form'; e.rz = 0; e.squash = 0.8; }
            } else if (e.state === 'form') {
                if (w) e.appr -= w.speed * e.hurry * dt; // the approach never stops
                this.slotPos(w || {}, e, out); ray(v3, out.x, out.y, out.d);
                e.x = v3.x; e.y = v3.y + pulse * 0.2; e.z = v3.z;
                if (!e.cued && out.d < 16 && Math.abs(e.x - this.bx) < 3.5) { e.cued = true; this.audio.whoosh(clamp((e.x - this.bx) / 4, -1, 1), 0.3); }
                if (e.kind === 'diver') { if (out.d < 20) { e.state = 'shake'; e.t = 0.2; } } else if (out.d < COMMIT) this.commit(e, w ? w.speed * e.hurry : 5);
            } else if (e.state === 'shake') {
                if (!e.free && w) { e.appr -= w.speed * e.hurry * dt; this.slotPos(w, e, out); ray(v3, out.x, out.y, out.d); e.x = damp(e.x, v3.x, 6, dt); e.y = damp(e.y, v3.y, 6, dt); e.z += w.speed * e.hurry * dt; }
                else e.z += 5 * dt; // even winding up, it keeps coming
                e.x += Math.sin(this.t * 60) * 0.12;
                if (e.t > 0.6) { e.state = 'dive'; e.t = 0; e.vx = (this.bx > e.x ? -1 : 1) * 7; e.vy = 4; e.vz = 5; e.passed = false; this.audio.enemyShot(); }
            } else if (e.state === 'dive') {
                const v = Math.min(27, 15.5 + D * 0.75) * (e.kind === 'mini' ? 0.8 : 1);
                e.vz = Math.min(v, e.vz + 34 * dt);
                const left = -e.z;
                if (left > 7) { // commits to its line in the last half second, so a late dodge always works
                    const T = Math.max(0.4, left / Math.max(8, e.vz));
                    e.vx = damp(e.vx, clamp((this.bx - e.x) / T, -v * 0.7, v * 0.7), 3, dt); e.vy = damp(e.vy, clamp((this.by - e.y) / T, -v * 0.6, v * 0.6), 3, dt);
                }
                e.x += e.vx * dt; e.y = Math.max(1.2, e.y + e.vy * dt); e.z += e.vz * dt; e.rz += dt * -e.vx * 0.3;
                if (this.dead <= 0 && Math.abs(e.z) < 1.3 && Math.hypot(e.x - this.bx, e.y - this.batYNow) < e.r + 0.4) {
                    if (this.hurt(this.diff < 2 ? 18 : 25)) { e.stage = e.max; this.pop(e, 0); continue; }
                }
                if (!e.passed && e.z > 1.3) { e.passed = true; this.passBy(e.x, e.y, e.r); }
                if (e.z > 11 && !this.recycle(e, w, W)) continue;
            } else if (e.state === 'pass') {
                // Straight through, the way it came: only a real mid-air touch hurts.
                if (e.z > -COMMIT) e.vz = Math.min(e.rush, e.vz + e.rush * 0.5 * dt); // a last rush
                e.vx = e.kdx * e.vz; e.vy = e.kdy * e.vz;
                e.x += e.vx * dt; e.y = Math.max(1.2, e.y + e.vy * dt); e.z += e.vz * dt; e.rz += dt * -e.vx * 0.2;
                if (this.dead <= 0 && Math.abs(e.z) < 1.3 && Math.hypot(e.x - this.bx, e.y - this.batYNow) < e.r + 0.4) {
                    if (this.hurt(this.diff < 2 ? 18 : 25)) { e.stage = e.max; this.pop(e, 0); continue; }
                }
                if (!e.passed && e.z > 1.3) { e.passed = true; this.passBy(e.x, e.y, e.r); }
                if (e.z > 11 && !this.recycle(e, w, W)) continue;
            } else if (e.state === 'guard') {
                const b = this.boss;
                if (!b) { e.state = 'dive'; e.free = true; } else {
                    e.ga += dt * 1.1; const R = b.R + 2.2;
                    e.gr = damp(e.gr || 0, R, 3, dt);
                    e.x = b.x + Math.cos(e.ga) * e.gr; e.y = Math.max(1.5, b.y + Math.sin(e.ga) * e.gr * 0.6); e.z = b.z + 1 + Math.sin(e.ga + 1) * e.gr * 0.8;
                }
            }
            if (dt > 0) { const q = 1 - Math.exp(-14 * dt); e.wx += ((e.x - e.ox) / dt - e.wx) * q; e.wy += ((e.y - e.oy) / dt - e.wy) * q; e.wz += ((e.z - e.oz) / dt - e.wz) * q; }
            // Phantoms fade in and out
            if (e.kind === 'ghost' && e.state !== 'enter') { e.ghT += dt; const g = smooth(0.15, 0.55, Math.sin(e.ghT * 1.5)); e.ghost = damp(e.ghost, g * 0.78, 9, dt); }
            // Springs and carving
            e.kx = damp(e.kx, 0, 11, dt); e.ky = damp(e.ky, 0, 10, dt); e.kz = damp(e.kz, 0, 10, dt); e.flash = Math.max(0, e.flash - dt * 5); e.squash = damp(e.squash, 0, 9, dt);
            e.spin = damp(e.spin, 0, 6, dt); e.wob = (e.wob || 0) + (-(e.wob || 0) * 14 + e.spin * 3) * dt;
            for (let k = 0; k < 4; k++) if (e.carve[k] < e.goal[k]) e.carve[k] = Math.min(e.goal[k], e.carve[k] + dt * 6.5);
            const lit = (e.carve[0] + e.carve[1] + e.carve[2] + e.carve[3]) / 4;
            const last = e.stage === e.max - 1;
            e.glow = damp(e.glow, last ? 0.35 + pulse * 0.4 : 0, 9, dt);
            const s = e.s * sc * (1 + (last ? 0.035 * Math.sin(this.t * 16 + e.seed * 9) : 0)), q = e.squash * 0.16 * Math.cos(e.squash * 9);
            const ex = e.x + e.kx, ey = e.y + e.ky, ez = e.z + e.kz;
            // Faces keep looking at you, wherever you both are.
            const ry = Math.atan2(this.bx - e.x, 14 - e.z) * 0.8, rx = 0.13 - Math.atan2(this.by - e.y, 14 - e.z) * 0.7;
            // Things about to pass the camera fade instead of filling the screen.
            const pass = clamp((e.z - 0.8) / 4.5, 0, 0.9);
            e.see = damp(e.see || 0, e.z > -20 && e.state !== 'enter' && this.hides(e) ? 0.72 : 0, 16, dt);
            const thin = Math.max(pass, e.see > 0.02 ? e.see : 0);
            this.pumps.add(ex, ey, ez, s * (1 + q), s * e.tall * (1 - q), s, rx, ry, e.rz + e.wob * 0.35 + Math.sin(this.t * 2 + e.seed * 20) * 0.05, e.carve, e.face, e.flash, e.glow, e.seed, e.col, e.iron / 3, Math.max(e.ghost, thin), thin >= e.ghost ? -1 : 0);
            const pnear = clamp(1 - (-ez) / 55, 0.12, 1); // its pool on the ground swells as it comes at you
            this.S.pool(ex, ez, s * 1.5 * (0.65 + 0.85 * pnear), lit * 0.2, lit * 0.085, lit * 0.015, 0.34 * (1 - e.ghost) * (0.5 + 0.9 * pnear));
            if (lit > 0.01) {
                const a = lit * (last ? 0.85 : 0.5) * (1 - e.ghost * 0.8) * (1 - thin), hs = s * (last ? 2.9 : 2.3);
                this.S.at(K.HALO, ex, ey, ez - 0.9, hs, hs, e.seed * 6 + this.t * 0.1, a, a * 0.4, a * 0.07, 0, e.seed);
                this.S.at(K.DOT, ex, ey - 0.15, ez + 1.4, s * 1.3, s * 1.1, 0, a * 0.2, a * 0.085, a * 0.015);
            }
            if (e.state === 'dive' || e.state === 'pass') {
                if (ez < 0 && Math.random() < dt * (e.state === 'pass' ? 16 : 40)) this.fx.spawn({ x: ex + rand(-0.6, 0.6), y: ey + rand(-0.3, 0.8), z: ez - 1, life: 0.5, s0: 0.62, s1: 0.05, r: 0.9, gg: 0.32, b: 0.06 });
                if (!e.free || e.t < 9) this.warnAt(e.x, e.y, e.z, e.vx, e.vy, e.vz, e.r + 0.3, 1.25, 0.45, 0.1, 1.25);
            }
            if (e.kind === 'gold') { this.S.at(K.HALO, ex, ey, ez - 1, s * 2.6, s * 2.6, this.t * 0.4, 0.9, 0.62, 0.15, 0, e.seed); if (Math.random() < dt * 12) this.fx.spawn({ k: K.STAR, x: ex + rand(-1.4, 1.4), y: ey + rand(-1.2, 1.4), z: ez + 1.4, life: 0.6, s0: 0.1, s1: 0.8, r: 1.4, gg: 1.1, b: 0.4, vy: 1 }); }
            if (e.candy && Math.random() < dt * 9) this.fx.spawn({ k: K.STAR, x: ex + rand(-1.2, 1.2), y: ey + rand(-0.9, 1.2), z: ez + 1.4, life: 0.5, s0: 0.15, s1: 0.75, r: 1, gg: 0.95, b: 0.7, vy: 0.8 });
        }
    }
    // Something just flew past the bat's wing: a rush of air, and a lick of flame for the nerve of it.
    passBy(x, y, r) {
        if (this.dead > 0 || this.state !== 'play') return;
        const d = Math.hypot(x - this.bx, y - this.batYNow) - r;
        if (d > 2.6) return;
        this.audio.whoosh(clamp((x - this.bx) / 4, -1, 1));
        if (r > 1) this.gfx.addShake(0.16 * clamp(1.6 - d * 0.5, 0.4, 1));
        if (d < 1.15 && this.inv <= 0) { this.addScore(25 * this.mult); this.charge = Math.min(99.9, this.charge + 1.5); this.comboT = Math.max(this.comboT, 1); this.S.at(K.STAR, this.bx, this.batYNow, 0.8, 2.4, 2.4, this.t, 0.9, 0.9, 0.6); }
    }
    // A ring where something will cross your window, closing as it arrives.
    warnAt(x, y, z, vx, vy, vz, r, cr = 1.3, cg = 0.3, cb = 0.25, lead = 0.85) {
        if (vz < 1.2 || z > 0) return; // lead: seconds of warning
        const T = -z / vz;
        if (T > lead) return;
        const px = x + vx * T, py = y + vy * T, d = Math.hypot(px - this.bx, py - this.by);
        if (d > 3.4 + r) return;
        const k = 1 - T / lead, a = k * (d < r + 0.7 ? 0.95 : 0.35), s = r * (1 + (1 - k) * 1.8);
        this.S.at(K.RING, px, py, 0, s, s, 0, cr * a, cg * a, cb * a, 0, 0.13);
    }
    enemyFire(e, v) {
        this.audio.enemyShot(); e.squash = 1; e.flash = 0.25;
        const z = e.z + e.r;
        if (e.kind === 'hex') { for (const a of [-1, 0, 1]) this.shoot(e.x, e.y - 0.3, z, ...this.aimAt(e.x, e.y, z, v * 0.82, a * 2.4, Math.abs(a) * 0.8), { col: [0.85, 0.35, 1.2] }); return; }
        const near = Math.random() < Math.min(0.85, 0.35 + this.diff * 0.06), o = near ? 0 : 2.6;
        this.shoot(e.x, e.y - 0.3, z, ...this.aimAt(e.x, e.y, z, v, rand(-o, o), rand(-o, o)));
    }

    updateKnives(dt) {
        const N = this.knives, b = this.boss;
        for (let i = N.length - 1; i >= 0; i--) {
            const k = N[i], t = k.to;
            k.t += dt;
            if (t && k.t < 1.2 && t.alive !== false && t.on !== false && t.z < k.z - 1) { // gentle homing
                const T = (k.z - t.z) / (KNIFE_V + (t.wz || 0)), q = 1 - Math.exp(-9 * dt);
                k.vx += ((t.x + (t.wx || 0) * T - k.x) / T - k.vx) * q; k.vy += ((t.y + (t.wy || 0) * T - k.y) / T - k.vy) * q;
            }
            const oz = k.z;
            k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
            if (k.z < -this.reach - 5 || k.y < 0) k.alive = false;
            const crosses = (o, pad) => o.z - o.r - pad < oz && o.z + o.r + pad > k.z && (o.x - k.x) ** 2 + (o.y - k.y) ** 2 < (o.r + pad) ** 2;
            if (k.alive) for (const e of this.enemies) {
                if (!e.alive || e.ghost > 0.45 || e.safe || arriving(e)) continue;
                if (crosses(e, 0.25)) {
                    if (k.pierce) { if (k.seen.includes(e)) continue; k.seen.push(e); this.carve(e, 1, 'knife'); } else { k.alive = false; this.carve(e, 1, 'knife'); break; }
                }
            }
            if (k.alive) for (const s of this.shots) if (s.alive && s.hp > 0 && crosses(s, 0.4)) {
                if (!k.pierce) k.alive = false;
                this.fx.chip(s.x, s.y, s.z + s.r, s.kind === 'seed' ? SKIN.plain[0] : [0.9, 0.8, 0.6], 4); this.audio.thunk();
                if (s.back) { this.boss?.returned(s); break; }
                s.hp--;
                if (s.hp <= 0) { s.alive = false; this.addScore(25 * this.mult); this.fx.burst(s.x, s.y, s.z, s.r * 1.3, s.kind === 'seed' ? SKIN.plain[0] : [0.9, 0.85, 0.7]); this.audio.burst(this.combo % 5, 0.7); this.wisp(s.x, s.y, s.z, 1.6); }
                break;
            }
            if (k.alive && this.wo && crosses(this.wo, 0.3)) { k.alive = false; this.hitWitch(1); }
            if (k.alive && b && b.active) b.knife(k, oz);
            if (!k.alive) { N[i] = N[N.length - 1]; N.pop(); continue; }
            const grow = Math.min(1, 0.4 + k.t * 9) * (1 + clamp(-k.z / 30, 0, 1.2)) * clamp((this.reach + 5 + k.z) / 6, 0, 1); // they swell a little with distance so you can follow them
            const pitch = -Math.PI / 2 + Math.atan2(k.vy, -k.vz) + 0.35, yaw = Math.atan2(k.vx, -k.vz);
            (k.pierce ? this.cleaverB : this.knifeB).add(k.x, k.y, k.z, grow * (k.pierce ? 1.2 : 0.85), grow * (k.pierce ? 1.1 : 0.9), 1, pitch, k.pierce ? this.t * 14 : Math.sin(k.t * 22) * 0.9, -yaw);
            const L = 0.055 * clamp((this.reach + 5 + k.z) / 6, 0, 1), w = k.pierce ? 0.5 : 0.24, c = k.pierce ? [1.0, 0.25, 0.6] : [0.42, 0.55, 0.92];
            this.S.line(K.STREAK, k.x - k.vx * L, k.y - k.vy * L, Math.min(0, k.z - k.vz * L), k.x, k.y, k.z, w * (1 - k.z * 0.02), c[0], c[1], c[2]);
        }
    }

    updateSuper(dt) {
        const s = this.superOn;
        if (!s) return;
        s.t += dt; s.d += (14 + s.t * 95) * dt;
        const S = this.S, n = 30, f = clamp((95 - s.d) / 30, 0, 1);
        // A wheel of candlelight rolling out into the dark
        for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + s.t * (ring ? -2 : 2), R = (ring ? 0.55 : 1) * (SP.fw + 0.6);
            ray(v3, Math.cos(a) * R, this.midY() + Math.sin(a) * R * 0.72, s.d); ray(v4, Math.cos(a - 0.12) * R, this.midY() + Math.sin(a - 0.12) * R * 0.72, Math.max(0, s.d - 11));
            if (v3.y < 0.3) continue;
            S.at(K.DOT, v3.x, v3.y, v3.z, 1.5 + s.d * 0.045, 1.5 + s.d * 0.045, 0, 1.0 * f, 0.56 * f, 0.15 * f);
            S.line(K.STREAK, v4.x, v4.y, v4.z, v3.x, v3.y, v3.z, 0.7 + s.d * 0.02, 1.0 * f, 0.42 * f, 0.09 * f);
        }
        G.uLP.value[0].set(0, 5, -s.d, 11); G.uLC.value[0].set(1, 0.6, 0.2);
        for (const e of this.enemies) if (e.alive && !s.hit.has(e) && !arriving(e) && -e.z < s.d) { s.hit.add(e); e.ghost = 0; this.carve(e, 2, 'light', 1); }
        for (const q of this.shots) if (q.alive && -q.z < s.d) this.eatShot(q);
        for (const h of this.hazards) if (h.z !== undefined && -h.z < s.d) h.dead = true;
        if (this.wo && s.d > -this.wo.z) this.hitWitch(9);
        if (this.boss && this.boss.active && !s.bossHit && s.d > -this.boss.z - 1) { s.bossHit = true; this.boss.lantern(); }
        this.gfx.addShake(dt * 1.4);
        if (s.d > 95) this.superOn = null;
    }

    updateShots(dt) {
        const L = this.shots, W = SP.fw + 5, S = this.S;
        for (let i = L.length - 1; i >= 0; i--) {
            const s = L[i]; if (!s) continue;
            if (s.alive) {
                s.t += dt;
                if (s.home && s.z < -9) { const [ax, ay] = this.aimAt(s.x, s.y, s.z, Math.hypot(s.vx, s.vy, s.vz)); s.vx = damp(s.vx, ax, s.home, dt); s.vy = damp(s.vy, ay, s.home, dt); }
                s.vy -= s.g * dt;
                const oz = s.z;
                s.x += s.vx * dt + (s.wob ? Math.cos(s.t * 5 + s.seed * 6) * s.wob * dt : 0); s.y += s.vy * dt + (s.wob ? Math.sin(s.t * 4 + s.seed * 9) * s.wob * 0.7 * dt : 0); s.z += s.vz * dt; s.rot += dt * 3;
                s.wx = s.vx; s.wy = s.vy; s.wz = s.vz;
                if (s.bounce && s.y < s.r && s.vy < 0) { s.y = s.r; s.vy = Math.max(-s.vy * 0.92, s.bounce); this.audio.bounce(); this.fx.ring(s.x, 0.3, s.z, 2.4, 0.3, 0.6, 0.4, 0.3); }
                if (s.z > 12 || s.z < -100 || s.y < -1 || (Math.abs(s.x) > W && s.z > -4) || s.t > 9) s.alive = false;
                if (s.alive && !s.sent && s.vz > 0 && oz <= 0.5 && s.z >= -0.5 && !s.missed) {
                    const d = Math.hypot(s.x - this.bx, s.y - this.batYNow);
                    if (this.dead <= 0 && d < s.r + 0.42) { if (this.hurt(s.dmg)) s.alive = false; } else if (s.z > 0.4) { s.missed = true; this.passBy(s.x, s.y, s.r); }
                }
            }
            if (!s.alive) { if (i < L.length) { L[i] = L[L.length - 1]; L.pop(); } continue; }
            const c = s.col, far = 1 + clamp(-s.z / 40, 0, 0.8), r = s.r * far, k = 1 - clamp((s.z - 0.3) / 3.6, 0, 1); // gone before it can fill the screen
            this.warnAt(s.x, s.y, s.z, s.vx, s.vy, s.vz, s.r + 0.2);
            if (s.draw) s.draw(s, r, k, S, dt);
            else if (s.kind === 'book') {
                const f = Math.sin(s.t * 9) * 0.5;
                this.books.add(s.x, s.y, s.z, r * 1.25, r * 1.25, r * 1.25, 0.3, s.t * 5 + f, s.rot, c[0], c[1], c[2], 1 - k, 0, 0.3);
                S.at(K.DOT, s.x, s.y, s.z - 0.6, r * 3 * k, r * 3 * k, 0, 0.08, 0.42, 0.14);
            } else if (s.kind === 'seed') {
                this.pumps.add(s.x, s.y, s.z, r * 1.1, r * 1.1, r * 1.1, 0.3, 0, s.rot * (s.seed > 0.5 ? 1 : -1), [1, 1, 1, 1], (s.seed * 8) | 0, 0, 0.3, s.seed, s.col === undefined ? [0.55, 0.8, 0.2] : c, 0, 1 - k);
                S.at(K.DOT, s.x, s.y, s.z - 0.4, r * 2.6 * k, r * 2.6 * k, 0, c[0] * 0.3, c[1] * 0.5, c[2] * 0.4);
            } else if (s.kind === 'bat') {
                this.bats.add(s.x, s.y, s.z, r * 1.2, r * 1.2, r * 1.2, 0, 0, Math.sin(s.t * 5) * 0.3, 1.8, 0.25, 0.4, 1 - k, s.t * 24, 0.45);
                S.at(K.DOT, s.x, s.y, s.z - 0.2, 1.4, 1.4, 0, 0.1, 0.5 * k, 0.14);
            } else S.at(K.GHOST, s.x, s.y, s.z, r * 2.5, r * 3.2, 0, c[0], c[1], c[2], k, s.seed);
            S.pool(s.x, s.z, r * 1.7, c[0] * 0.13 * k, c[1] * 0.13 * k, c[2] * 0.13 * k, s.hp ? 0.3 : 0);
        }
    }

    // ------------------------------------------------------------ hazards
    // lance: a beam straight down the lane at one spot   bar: a pillar or rail of light flying at you
    // hoop:  a ring flying at you; the rim burns         strike: something lands on a marked spot of your window
    lance(x, y, warn = 0.9, dur = 0.5, w = 0.95, col = [0.25, 1.1, 0.4], o = {}) { this.hazards.push({ kind: 'lance', x, y, warn, dur, w, t: 0, col, fired: false, vx: o.vx || 0, vy: o.vy || 0, from: o.from || null }); }
    bar(dir, at, z, v, o = {}) { this.hazards.push({ kind: 'bar', dir, at, z, v, half: o.half ?? 0.8, col: o.col || [0.25, 1.1, 0.4], a: o.a ?? null, b: o.b ?? null, move: o.move || 0, dmg: o.dmg || 24, t: 0 }); }
    hoop(x, y, z, v, r0, r1, o = {}) { this.hazards.push({ kind: 'hoop', x, y, z, z0: z, v, r0, r1, half: o.half ?? 0.5, col: o.col || [0.4, 0.9, 1.4], dmg: o.dmg || 22, t: 0 }); }
    strike(x, y, r, warn, o = {}) { const h = { kind: 'strike', x, y, r, warn, dmg: o.dmg || 28, t: 0, col: o.col || [1.4, 0.35, 0.2], follow: o.follow || 0, fn: o.fn || null, only: o.only || null, wide: o.wide || 2.6 }; this.hazards.push(h); return h; }
    updateHazards(dt) {
        const S = this.S, H = this.hazards, bx = this.bx, by = this.batYNow, live = this.dead <= 0;
        for (let i = H.length - 1; i >= 0; i--) {
            const h = H[i]; if (!h) continue; // a hit can clear the whole list
            const c = h.col;
            h.t += dt;
            let gone = h.dead;
            if (h.kind === 'lance') {
                h.x += h.vx * dt; h.y += h.vy * dt;
                ray(v3, h.x, h.y, 60);
                const f = h.from ? h.from() : null;
                if (f) v3.set(f[0], f[1], f[2]);
                const nx = h.x + (h.x - v3.x) * 0.12, ny = h.y + (h.y - v3.y) * 0.12, nz = -v3.z * 0.12;
                if (h.t < h.warn) {
                    const k = h.t / h.warn, a = 0.35 + 0.35 * Math.sin(h.t * (18 + k * 30));
                    S.line(K.STREAK, v3.x, v3.y, v3.z, nx, ny, nz, 0.14 + 0.1 * k, c[0] * a, c[1] * a, c[2] * a);
                    S.at(K.RING, h.x, h.y, 0, h.w * (2.4 - k * 1.4), h.w * (2.4 - k * 1.4), 0, c[0] * a * 1.5, c[1] * a * 1.5, c[2] * a * 1.5, 0, 0.12);
                } else {
                    if (!h.fired) { h.fired = true; this.audio.zap(); this.gfx.shake(0.45); }
                    const u = (h.t - h.warn) / h.dur, w = h.w * Math.min(1, u * 9) * Math.min(1, (1 - u) * 6);
                    if (u >= 1) gone = true;
                    else {
                        S.line(K.BEAM, v3.x, v3.y, v3.z, nx, ny, nz, w * 1.6, c[0], c[1], c[2], 0, 2.6, 1);
                        S.at(K.DOT, h.x, h.y, 0, w * 1.8, w * 1.8, 0, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6);
                        if (live && w > h.w * 0.6 && Math.hypot(bx - h.x, by - h.y) < h.w + 0.25) this.hurt(26);
                    }
                }
            } else if (h.kind === 'bar') {
                const oz = h.z; h.z += h.v * dt; h.at += h.move * dt;
                const D = Math.max(0, -h.z), near = clamp((-h.z + 8) / 8, 0, 1), k = clamp(h.t * 3, 0, 1) * near;
                const lo = h.a ?? (h.dir === 'v' ? -2 : -SP.fw - 2.5), hi = h.b ?? (h.dir === 'v' ? SP.hi + 3 : SP.fw + 2.5);
                if (h.dir === 'v') { ray(v3, h.at, lo, D); ray(v4, h.at, hi, D); } else { ray(v3, lo, h.at, D); ray(v4, hi, h.at, D); }
                v3.y = Math.max(0, v3.y);
                const wd = h.half * (1 + SP.ax * D) * 1.25;
                S.line(K.BEAM, v3.x, v3.y, h.z, v4.x, v4.y, h.z, wd, c[0] * k, c[1] * k, c[2] * k, 0, 1.4, 0.9 * k);
                S.pool((v3.x + v4.x) / 2, h.z, wd * 2.5, c[0] * 0.2 * k, c[1] * 0.2 * k, c[2] * 0.2 * k);
                if (live && oz < 0.6 && h.z > -0.6) { const p = h.dir === 'v' ? bx : by, q = h.dir === 'v' ? by : bx; if (Math.abs(p - h.at) < h.half + 0.3 && q > lo - 0.3 && q < hi + 0.3) this.hurt(h.dmg); }
                if (h.z > 9) gone = true;
            } else if (h.kind === 'hoop') {
                const oz = h.z; h.z += h.v * dt;
                const D = Math.max(0, -h.z), u = clamp(h.z / h.z0, 0, 1), R = lerp(h.r1, h.r0, u), k = clamp(h.t * 4, 0, 1) * clamp((-h.z + 7) / 7, 0, 1);
                const wx = lerp(h.x, h.x * (1 + SP.ax * D), 0.5), n = 22;
                for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2 + h.t, b = a + (Math.PI * 2) / n * 1.1; S.line(K.BEAM, wx + Math.cos(a) * R, h.y + Math.sin(a) * R, h.z, wx + Math.cos(b) * R, h.y + Math.sin(b) * R, h.z, h.half * (1 + D * 0.012), c[0] * k, c[1] * k, c[2] * k, 0, 0.6, 0.6 * k); }
                if (live && oz < 0.5 && h.z > -0.5 && Math.abs(Math.hypot(bx - wx, by - h.y) - R) < h.half + 0.3) this.hurt(h.dmg);
                if (h.z > 8) gone = true;
            } else { // strike
                const k = clamp(h.t / h.warn, 0, 1), a = 0.5 + 0.5 * Math.sin(h.t * (14 + k * 34));
                if (h.follow && k < 0.6) { h.x = damp(h.x, bx, h.follow, dt); h.y = damp(h.y, this.by, h.follow, dt); }
                S.at(K.RING, h.x, h.y, 0, h.r * 1.1, h.r * 1.1, 0, c[0] * (0.35 + a * 0.5), c[1] * (0.35 + a * 0.5), c[2] * (0.35 + a * 0.5), 0, 0.09);
                S.at(K.RING, h.x, h.y, 0, h.r * lerp(h.wide, 1.1, k), h.r * lerp(h.wide, 1.1, k), 0, c[0] * k, c[1] * k, c[2] * k, 0, 0.05);
                S.at(K.DOT, h.x, h.y, 0, h.r * 1.4, h.r * 1.4, 0, c[0] * 0.13, c[1] * 0.13, c[2] * 0.13);
                if (h.t >= h.warn) { gone = true; if (h.fn) h.fn(h); if (live && h.dmg && Math.hypot(bx - h.x, by - h.y) < h.r + 0.2) this.hurt(h.dmg); }
            }
            if (gone) { const j = H.indexOf(h); if (j >= 0) H.splice(j, 1); }
        }
    }

    updateWitch(dt) {
        if (!this.witchDone && this.wave && this.waveI === 1 && this.wave.age > 3 && this.state === 'play') {
            this.witchDone = true;
            this.wo = { x: -24, y: 17, z: -36, r: 2.4, hp: 5, t: 0, flash: 0, wx: 0, wy: 0, wz: 0 };
            this.audio.cackle();
        }
        const w = this.wo;
        this.witchM.visible = !!w;
        if (!w) return;
        w.t += dt;
        w.wx = 5.4 + this.diff * 0.15; w.x += w.wx * dt;
        w.z = -this.reach + 7 + Math.sin(w.t * 0.7) * 6; w.y = 12 + Math.sin(w.t * 1.1) * 2.5; // always within a knife's throw
        this.witchM.position.set(w.x, w.y, w.z);
        this.witchM.rotation.set(0.1, 0, 0.12 + Math.sin(w.t * 2.2) * 0.08);
        this.witchM.scale.setScalar(2 + w.flash * 0.2);
        w.flash = Math.max(0, w.flash - dt * 5);
        if (Math.random() < dt * 34) this.fx.spawn({ k: Math.random() < 0.4 ? K.STAR : K.DOT, x: w.x - 4.6, y: w.y - 1.2, z: w.z, vx: rand(-3, 0), vy: rand(-2, 0.5), life: 0.9, s0: 0.55, s1: 0.06, r: 0.9, gg: 0.5, b: 1.3 });
        if (w.x > 26) this.wo = null;
    }
    hitWitch(n) {
        const w = this.wo;
        if (!w || w.dead) return;
        w.hp -= n; w.flash = 1; this.audio.thunk(); this.fx.chip(w.x, w.y, w.z + 1, [0.5, 0.3, 0.8], 6);
        if (w.hp <= 0) {
            w.dead = true;
            this.fx.burst(w.x, w.y, w.z, 2, [0.45, 0.2, 0.7]); this.audio.burst(6, 1.2); this.audio.cackle();
            this.addScore(1000 * this.mult); this.ui.pop('1000', w.x, w.y - 1, w.z, '#c79bff', 1.3);
            this.dropCandy(w.x, w.y - 0.5, w.z, this.lives < 5 ? 'life' : 'shield');
            this.gfx.shake(0.5); this.wo = null;
        }
    }

    updateLinks(dt) {
        for (let i = this.links.length - 1; i >= 0; i--) {
            const l = this.links[i];
            l.t += dt;
            const u = clamp(l.t / l.d, 0, 1), e = l.e, u0 = Math.max(0, u - 0.55);
            this.S.line(K.STREAK, lerp(l.x, e.x, u0), lerp(l.y, e.y, u0), lerp(l.z, e.z, u0) + 1, lerp(l.x, e.x, u), lerp(l.y, e.y, u), lerp(l.z, e.z, u) + 1, 0.62, 2, 1.15, 0.4);
            if (u >= 1) {
                this.links[i] = this.links[this.links.length - 1]; this.links.pop();
                if (l.boss) { if (this.boss && this.boss.active) this.boss.hit(e, 2.4); } else if (e.alive) this.carve(e, 1, 'light', l.depth);
            }
        }
    }

    updateCandy(dt) {
        for (let i = this.candies.length - 1; i >= 0; i--) {
            const c = this.candies[i], y = this.batYNow;
            c.t += dt;
            c.z += Math.min(17, 5 + c.t * 12) * dt;
            const D = Math.max(0, -c.z), k = 1 - Math.exp(-2.6 * dt);
            // Candy floats down its own lane, then leans towards you if you come anywhere near.
            const near = this.dead <= 0 && D < 13 && Math.hypot(c.u - this.bx, c.v - this.by) < 4.2;
            if (near) { const q = 1 - Math.exp(-5.5 * dt); c.u += (this.bx - c.u) * q; c.v += (this.by - c.v) * q; }
            ray(v3, c.u, c.v, D);
            c.x += (v3.x - c.x) * Math.max(k, near ? 0.25 : 0); c.y += (v3.y - c.y) * Math.max(k, near ? 0.25 : 0);
            if (c.z > 6) { this.candies.splice(i, 1); continue; }
            if (this.dead <= 0 && Math.abs(c.z) < 1.2 && Math.hypot(c.x - this.bx, c.y - y) < 1.6) { this.candies.splice(i, 1); this.takeCandy(c); continue; }
            const col = POWER[c.type][1], r = parseInt(col.slice(1, 3), 16) / 255, g = parseInt(col.slice(3, 5), 16) / 255, b = parseInt(col.slice(5, 7), 16) / 255, f = 1 + D * 0.03;
            this.S.at(K.HALO, c.x, c.y, c.z, 2.4 * f, 2.4 * f, c.t, r * 0.7, g * 0.7, b * 0.7, 0, 0.2);
            const s = (0.95 + 0.07 * Math.sin(c.t * 8)) * f;
            this.S.at(K.CANDY, c.x, c.y, c.z + 0.1, s, s, Math.sin(c.t * 4) * 0.25, 1, 1, 1, 1, CANDY.indexOf(c.type));
            this.S.pool(c.x, c.z, 1.6, r * 0.2, g * 0.2, b * 0.2);
        }
    }

    updateWisps(dt) {
        for (let i = this.wisps.length - 1; i >= 0; i--) {
            const w = this.wisps[i];
            w.t += dt;
            const k = clamp((w.t - 0.18) * 3, 0, 1), dx = this.bx - w.x, dy = this.batYNow - 0.8 - w.y, dz = 0.4 - w.z, d = Math.hypot(dx, dy, dz) || 1, v = 26 + w.t * 50, q = k * Math.min(1, dt * 14), h = 1 - dt * 3;
            w.vx = lerp(w.vx * h, (dx / d) * v, q); w.vy = lerp(w.vy * h, (dy / d) * v, q); w.vz = lerp(w.vz * h, (dz / d) * v, q);
            w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
            const s = 0.06, f = 0.24 + clamp(-w.z * 0.012, 0, 0.4);
            this.S.line(K.STREAK, w.x - w.vx * s, w.y - w.vy * s, w.z - w.vz * s, w.x, w.y, w.z, f, 1.5, 0.75, 0.18);
            if (d < 1.3 || w.t > 2.4 || w.z > 2) {
                this.wisps[i] = this.wisps[this.wisps.length - 1]; this.wisps.pop();
                if (this.state === 'play' && this.dead <= 0) {
                    const was = this.charge;
                    this.charge = Math.min(100, this.charge + w.v);
                    if (was < 100 && this.charge >= 100) { this.audio.full(); this.superNag = 0; this.fx.ring(this.bx, this.by - 0.8, 0.5, 4, 0.6, 1.5, 0.9, 0.3); }
                }
            }
        }
    }
    bossDown() { // called when the light has finished pouring out
        const next = this.level + 1, def = this.boss.def;
        this.boss.dispose(); this.boss = null;
        if (this.state !== 'play') return;
        this.lives = Math.min(6, this.lives + 1); this.shield = 100;
        this.addScore(3000 + this.level * 500);
        this.onBeaten(def.id);
        this.onProgress(next);
        if (this.level % HOURS === 0) this.after(1.2, () => { if (this.state === 'play') this.day.begin(next); });
        else this.after(1.6, () => { if (this.state === 'play') this.beginLevel(next); });
    }
}
