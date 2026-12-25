// Bosses are huge uncarved pumpkins. Aim to cut each eye, the mouth and the nose;
// once the whole face burns, the core is open.
import { G, addLight, toWorld, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K } from './fx.js';
import { FACE } from './pumpkins.js';
import { glasses, crown, cape } from './models.js';
import * as THREE from 'three';

const v3 = new THREE.Vector3();
const FEAT = [[-0.35, 0.19], [0.35, 0.19], [0, -0.04], [0, -0.35]]; // eyeL eyeR nose mouth
const BOOKS = [[0.75, 0.16, 0.2], [0.16, 0.4, 0.75], [0.12, 0.55, 0.35], [0.6, 0.25, 0.7]];

export const BOSSES = [
    {
        id: 'librarian', name: 'The Pumpkin Librarian', title: 'The library is closed', face: FACE.librarian, R: 2.75, y: 11.6,
        col: [1.0, 0.8, 0.13], hp: [21, 21, 16, 24], core: 34, make: glasses, every: 2.5,
        hello: 'Do you have a card?', quips: ['My reading glasses!', 'No running!', 'That is a LATE FEE!', 'Put that BACK!'], rage: 'QUIET! QUIET! QUIET!', bye: 'The... end.',
        moves: ['books', 'shush', 'books', 'overdue'],
    },
    {
        id: 'count', name: 'Count Gourdula', title: 'Midnight', face: FACE.count, R: 2.75, y: 11.8,
        col: [0.74, 0.1, 0.17], hp: [38, 38, 28, 44], core: 62, make: cape, every: 2.15,
        hello: 'Good eeevening.', quips: ['My good side!', 'You bite!', 'Fangs a lot.', 'How rude!'], rage: 'I vant to SQUASH you!', bye: 'Fangs... for coming.',
        moves: ['fangs', 'vanish', 'swarm', 'swoop', 'vanish', 'fangs'],
    },
    {
        id: 'king', name: 'The Pumpkin King', title: 'The witching hour', face: FACE.king, R: 3.1, y: 11.7,
        col: [1.0, 0.36, 0.05], hp: [56, 56, 42, 64], core: 88, make: crown, every: 2.0,
        hello: 'KNEEL.', quips: ['My royal face!', 'Guards!', 'Treason!', 'Off with your wings!'], rage: 'I AM THE HARVEST!', bye: 'Long live... pie.',
        moves: ['guards', 'stomp', 'decree', 'crownfire', 'stomp', 'decree'],
    },
    {
        id: 'moon', name: 'The Moon', title: 'Look up', face: FACE.moon, R: 4.1, y: 12.2,
        col: [1.0, 0.92, 0.72], hp: [76, 76, 58, 88], core: 130, make: null, every: 1.85,
        hello: 'I watched you all night.', quips: ['Ow. My sea!', 'No dawn for you!', 'I pull the tides!', 'Stay in the DARK!'], rage: 'THERE IS NO MORNING!', bye: 'Oh. It is... beautiful.',
        moves: ['meteors', 'spiral', 'sweep', 'tide', 'stomp', 'meteors', 'decree'],
    },
];

export class Boss {
    constructor(g, def) {
        this.g = g; this.def = def; this.id = def.id;
        const night = Math.floor((g.level - 1) / 12);
        const k = 1 + night * 0.6;
        this.hp = def.hp.map((h) => h * k); this.max = this.hp.slice();
        this.core = this.coreMax = def.core * k;
        this.total = this.max.reduce((a, b) => a + b, 0) + this.core;
        this.R = def.R; this.x = 0; this.y = 21; this.t = 0; this.sc = 0.12;
        this.carveV = [0, 0, 0, 0]; this.done = 0;
        this.flash = 0; this.kick = 0; this.glow = 0; this.ghost = 0; this.ghostT = 0; this.crack = 0; this.roll = 0; this.lean = 0;
        this.phase = 'intro'; this.active = false; this.showBar = false;
        this.moveI = 0; this.atk = 1.4; this.tx = 0; this.ty = def.y; this.mt = 0; this.jobs = [];
        this.acc = def.make ? def.make() : null;
        if (this.acc) g.gfx.play.add(this.acc);
        this.accFly = null;
        g.ui.bossName(def.name);
        g.audio.roar(1); g.audio.duckTarget = 1;
        g.gfx.shake(0.5);
    }
    dispose() {
        if (this.acc) { this.g.gfx.play.remove(this.acc); this.acc.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.acc = null; }
        this.gone = true;
        this.g.audio.duckTarget = 1;
    }
    later(t, fn) { this.jobs.push({ t, fn }); }
    say(s) { this.g.ui.say(s, this.x + (this.x > 0 ? -1.4 : 1.4), this.y + this.R * 1.3); }
    get hpFrac() { return Math.max(0, (this.hp.reduce((a, b) => a + Math.max(0, b), 0) + Math.max(0, this.core)) / this.total); }

    // ------------------------------------------------------------ being hit
    column(dx) { return dx < -0.17 ? 0 : dx > 0.17 ? 1 : this.hp[3] > 0 ? 3 : 2; }
    knife(k) {
        const dx = (k.x - this.x) / this.R, dy = (k.y - this.y) / (this.R * 0.84), q = dx * dx + dy * dy;
        if (q > 1) return;
        k.z = Math.sqrt(1 - q) * this.R * 0.95 + 0.2;
        const f = this.column(dx), open = this.hp[f] > 0;
        const at = this.phase === 'core' ? -0.1 : open ? FEAT[f][1] * 1.2 : 0.05;
        if (dy < at && q < 0.97) return;
        if (dy < at - 0.35) return;
        k.alive = false;
        const straight = open && Math.abs(dx - FEAT[f][0]) < (f === 3 ? 0.4 : 0.27);
        this.damage(f, (k.pierce ? 2 : 1) * (straight || this.phase === 'core' ? 1 : 0.55));
        this.g.audio.bossHit();
        this.g.fx.chip(k.x, k.y, this.def.col, straight ? 6 : 3, 1.3);
    }
    beam(x) {
        const dx = (x - this.x) / this.R;
        if (Math.abs(dx) > 1) return;
        this.damage(this.column(dx), 1.8); this.g.fx.chip(x, this.y, this.def.col, 3, 1.4);
    }
    light(n) { this.damage(this.column(rand(-1, 1)), n); }
    lantern() {
        const n = Math.max(15, this.total * 0.1);
        this.g.gfx.shake(1); this.g.audio.roar(1.25); this.flash = 1; this.kick = 1.6;
        this.damage(this.column(clamp((this.g.bx - this.x) / this.R, -0.9, 0.9)), n);
    }
    damage(f, n) {
        if (!this.active) return;
        this.flash = Math.max(this.flash, 0.16); this.kick = Math.min(1, this.kick + 0.12);
        this.g.addScore(10);
        if (this.g.charge < 100) this.g.charge = Math.min(99.9, this.g.charge + n * 0.24);
        if (this.g.charge > 99) { this.g.charge = 99; if (this.g.wisps.length < 40) this.g.wisps.push({ x: this.x, y: this.y, vx: rand(-5, 5), vy: 5, t: 0, v: 2 }); }
        if (this.phase === 'core') { this.core -= n; if (this.core <= 0) this.die(); return; }
        // Spill over to whatever is still dark
        let guard = 0;
        while (n > 0 && guard++ < 5) {
            if (this.hp[f] <= 0) { f = this.hp.findIndex((h) => h > 0); if (f < 0) break; }
            const d = Math.min(n, this.hp[f]);
            this.hp[f] -= d; n -= d;
            if (this.hp[f] <= 0.001) { this.hp[f] = 0; this.cutOut(f); if (this.phase !== 'fight') break; }
        }
    }
    cutOut(f) {
        const g = this.g, fx = this.x + FEAT[f][0] * this.R, fy = this.y + FEAT[f][1] * this.R;
        this.done++;
        this.flash = 0.6; this.kick = 1.3; this.roll += (FEAT[f][0] || rand(-0.2, 0.2)) * 1.2;
        g.slow(0.14, 0.3); g.gfx.shake(0.85); g.gfx.flash(0.28, 5); g.gfx.ab = 0.9; g.gfx.punch(14);
        g.audio.bossCarve(this.done); g.audio.roar(1 + this.done * 0.12);
        toWorld(v3, fx, fy, 3); addLight(v3, 1, 0.58, 0.18, 12, 1.5);
        g.fx.burst(fx, fy, 1.4, this.def.col, 1.1);
        g.fx.ring(this.x, this.y, 1, this.R * 2.6, 0.6, 1.6, 0.9, 0.3, 0.1);
        g.addScore(1000);
        for (const s of g.shots) if (Math.hypot(s.x - fx, s.y - fy) < 6) g.eatShot(s);
        if (this.done === 1 || this.done === 3) g.dropCandy(fx, fy);
        if (this.id === 'librarian' && this.hp[0] <= 0 && this.hp[1] <= 0 && this.acc && !this.accFly) { this.accFly = { vx: 4, vy: 7, t: 0 }; g.audio.clank(); }
        if (this.done >= 4) {
            this.phase = 'core'; this.atk = 1.2; this.jobs.length = 0; this.ghostT = 0;
            g.ui.hint('The core is open!', 1.8);
            setTimeout(() => { if (!this.gone && this.active) this.say(this.def.rage); }, 500);
        } else setTimeout(() => { if (!this.gone && this.active) this.say(this.def.quips[this.done - 1]); }, 350);
    }
    die() {
        const g = this.g;
        this.phase = 'dying'; this.active = false; this.showBar = false; this.dt = 0; this.pops = 0; this.jobs.length = 0; this.ghostT = 0;
        g.hazards.length = 0; g.inv = 9;
        for (const s of g.shots) g.eatShot(s);
        g.slow(0.16, 0.7); g.gfx.flash(0.4, 3); g.gfx.shake(1); g.gfx.zoomTarget = 0.16;
        g.audio.level = 0; g.audio.roar(0.7); g.audio.bossCarve(5);
        this.say(this.def.bye);
        for (const e of g.enemies) if (e.alive) { e.stage = e.max - 1; g.links.push({ x: this.x, y: this.y, e, t: 0, d: 0.3 + rand(0.4), depth: 1 }); }
    }

    // ------------------------------------------------------------ attacks
    mouth() { return [this.x, this.y - this.R * 0.4]; }
    fan(n, spread, speed, o = {}) {
        const g = this.g, [mx, my] = this.mouth();
        for (let i = 0; i < n; i++) { const a = n > 1 ? (i / (n - 1) - 0.5) * spread : 0; const [vx, vy] = g.aim(mx, my, speed, a); g.shoot(mx, my, vx, vy, o); }
        g.audio.enemyShot(); this.kick = Math.max(this.kick, 0.5);
    }
    ring(n, speed, off = 0, o = {}) {
        const g = this.g, [mx, my] = this.mouth();
        for (let i = 0; i < n; i++) { const a = -Math.PI + ((i + 0.5) / n) * Math.PI + off; g.shoot(mx, my, Math.cos(a) * speed, Math.sin(a) * speed, o); }
        g.audio.enemyShot(); this.kick = Math.max(this.kick, 0.6);
    }
    wall(speed, o = {}) { // a row of fire with one door
        const g = this.g, W = g.gfx.fieldW, gap = clamp(g.bx + pick([-1, 1]) * rand(1.6, 3.6), -W + 1.3, W - 1.3), hw = 1.45;
        for (let x = -W; x <= W + 0.01; x += 1.0) if (Math.abs(x - gap) > hw) g.shoot(x, this.y - this.R * 0.8, 0, -speed, { r: 0.36, ...o });
        g.audio.enemyShot();
    }
    attack(name) {
        const g = this.g, W = g.gfx.fieldW, D = Math.min(18, g.diff), k = this.done, rage = this.phase === 'core', sp = 5.6 + D * 0.22;
        switch (name) {
            case 'books': {
                const n = 2 + Math.min(3, k) + (rage ? 1 : 0);
                for (let i = 0; i < n; i++) this.later(i * 0.24, () => { const [mx, my] = this.mouth(), [vx, vy] = g.aim(mx, my, sp + 0.8, rand(-0.22, 0.22)); g.shoot(mx + rand(-1.5, 1.5), my, vx, vy, { kind: 'book', r: 0.46, hp: 1, col: pick(BOOKS), dmg: 22 }); g.audio.throwKnife(true); this.kick = 0.4; });
                break;
            }
            case 'shush':
                this.say('SHHHHH!'); g.audio.shush(); g.audio.duckTarget = 0.06; this.lean = 0.5;
                this.later(0.7, () => this.ring(9 + k, sp * 0.62));
                this.later(1.5, () => this.ring(10 + k, sp * 0.62, 0.17));
                this.later(2.1, () => { g.audio.duckTarget = 1; });
                break;
            case 'overdue': {
                this.say('OVERDUE!'); g.audio.warn();
                const xs = [clamp(g.bx, -W + 0.6, W - 0.6)]; for (let i = 0; i < 1 + (k > 1 ? 1 : 0); i++) xs.push(rand(-W + 0.6, W - 0.6));
                for (const x of xs) {
                    g.hazards.push({ x, warn: 0.95, dur: 0.01, w: 0, vx: 0, t: 0, col: [1, 0.35, 0.3], fired: true });
                    for (let i = 0; i < 4; i++) this.later(0.75 + i * 0.1, () => g.shoot(x + rand(-0.12, 0.12), 20, 0, -17, { kind: 'book', r: 0.5, hp: 2, col: pick(BOOKS), dmg: 24 }));
                }
                break;
            }
            case 'fangs': for (let i = 0; i < (rage ? 4 : 3); i++) this.later(i * 0.28, () => this.fan(k > 1 ? 3 : 2, 0.36, sp + 1.6)); break;
            case 'vanish': this.ghostT = 1.15; g.audio.cackle(); this.later(0.45, () => { this.tx = clamp(-Math.sign(this.x || 1) * rand(0.5, 3.4), -W + 2, W - 2); this.x = this.tx; }); this.later(1.2, () => this.ring(8 + k * 2, sp * 0.75, 0.1)); break;
            case 'swarm':
                this.say(pick(['Fly, my pretties!', 'Dinner bell!']));
                for (let i = 0; i < 6 + k * 2; i++) this.later(i * 0.16, () => g.shoot(this.x + rand(-2, 2), this.y - 1, clamp((g.bx - this.x) * 0.3, -2, 2) + rand(-1, 1), -sp * 0.85, { kind: 'bat', r: 0.42, hp: 1, wob: 5.5, dmg: 18 }));
                break;
            case 'swoop': this.ty = 7.2; this.tx = clamp(g.bx, -W + 2.4, W - 2.4); g.audio.roar(1.4); this.later(0.8, () => this.fan(5, 1.2, sp)); this.later(1.7, () => { this.ty = this.def.y; }); break;
            case 'guards': {
                const n = 6 + Math.min(4, k), have = g.enemies.filter((e) => e.kind === 'guard').length;
                if (have > 3) { this.attack('stomp'); break; }
                this.say('Guards!');
                for (let i = 0; i < n; i++) { const e = g.addEnemy('guard', null); e.state = 'guard'; e.ga = (i / n) * Math.PI * 2; e.gr = 0.5; e.x = this.x; e.y = this.y; }
                break;
            }
            case 'stomp':
                this.ty = this.def.y + 1.6; g.audio.warn();
                this.later(0.45, () => { this.ty = this.def.y - 0.8; });
                this.later(0.62, () => { this.ty = this.def.y; this.kick = 1.4; g.gfx.shake(0.8); g.audio.thunk(); this.wall(sp); });
                if (k > 1 || rage) this.later(1.45, () => this.wall(sp));
                break;
            case 'decree': {
                g.audio.warn(); if (Math.random() < 0.5) this.say(this.id === 'king' ? 'By royal decree!' : 'Moonlight!');
                const n = 2 + (k > 1 ? 1 : 0), base = clamp(g.bx, -W + 1, W - 1);
                for (let i = 0; i < n; i++) this.later(i * 0.5, () => g.lane(i === 0 ? base : clamp(g.bx + rand(-0.8, 0.8), -W + 0.6, W - 0.6), 0.85, 0.5, 0.72));
                break;
            }
            case 'crownfire': for (let i = 0; i < 9; i++) this.later(i * 0.11, () => { const a = -Math.PI / 2 + Math.sin(i * 0.75) * 0.95, [mx, my] = this.mouth(); g.shoot(mx, my, Math.cos(a) * sp, Math.sin(a) * sp); g.audio.enemyShot(); }); break;
            case 'meteors': for (let i = 0; i < 3 + Math.min(3, k); i++) this.later(i * 0.34, () => { g.shoot(this.x + rand(-3, 3), this.y - 2, rand(-3, 3), -rand(4.4, 6), { kind: 'seed', r: 0.6, hp: 2, home: 5, dmg: 24 }); g.audio.throwKnife(true); }); break;
            case 'spiral': for (let i = 0; i < 16; i++) this.later(i * 0.1, () => { const [mx, my] = this.mouth(); for (const s of [0, Math.PI]) { const a = i * 0.42 + s; if (Math.sin(a) < 0.25) g.shoot(mx, my, Math.cos(a) * sp * 0.8, Math.sin(a) * sp * 0.8 - 1.4, { col: [0.55, 0.8, 1.3] }); } g.audio.enemyShot(); }); break;
            case 'sweep': { const s = g.bx > 0 ? 1 : -1; g.audio.warn(); g.lane(s * (W + 0.2), 1.0, 1.35, 0.7, -s * (W * 1.05), [0.6, 0.9, 1.4]); if (rage) this.later(1.6, () => this.fan(3, 0.5, sp)); break; }
            case 'tide': this.say('Feel the tide!'); this.tideV = (g.bx > 0 ? -1 : 1) * 4.6; this.later(2.4, () => { this.tideV = 0; }); for (let i = 0; i < 7; i++) this.later(0.3 + i * 0.3, () => g.shoot(rand(-W, W), 19, 0, -sp)); break;
        }
    }

    // ------------------------------------------------------------ frame
    update(dt) {
        const g = this.g, W = g.gfx.fieldW, d = this.def;
        this.t += dt;
        for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; j.t -= dt; if (j.t <= 0) { this.jobs.splice(i, 1); j.fn(); } }
        const pulse = G.uPulse.value;
        if (this.phase === 'intro') {
            const u = clamp(this.t / 1.9, 0, 1), k = 1 - (1 - u) ** 3;
            this.y = lerp(20.5, d.y, k); this.x = Math.sin(u * Math.PI) * 1.5; this.sc = lerp(d.id === 'moon' ? 0.55 : 0.12, 1, k); this.roll = (1 - k) * 2;
            if (u >= 1) { this.phase = 'fight'; this.active = true; this.showBar = true; this.roll = 0; this.kick = 1.2; g.gfx.shake(0.7); g.audio.laugh(this.id === 'moon' ? 0.55 : 0.8); this.say(d.hello); g.ui.hint('Aim for the eyes, nose and mouth', 2.6); }
        } else if (this.phase !== 'dying') {
            this.mt += dt * (0.55 + this.done * 0.07 + (this.phase === 'core' ? 0.25 : 0));
            const roam = Math.max(0.6, W - this.R * 0.82);
            if (this.ty === d.y && !this.ghostT) this.tx = Math.sin(this.mt) * roam;
            this.x = damp(this.x, this.tx, 3, dt); this.y = damp(this.y, this.ty + Math.sin(this.t * 1.7) * 0.25, 5, dt);
            if (g.state === 'play' && g.dead <= 0) {
                this.atk -= dt;
                if (this.atk <= 0) {
                    this.attack(d.moves[this.moveI++ % d.moves.length]);
                    this.atk = Math.max(1.05, d.every - this.done * 0.12 - (this.phase === 'core' ? 0.35 : 0)) + 0.6;
                }
            }
            if (this.tideV) {
                g.targetX += this.tideV * dt;
                const y = rand(-1.5, 8), x = rand(-W, W), s = Math.sign(this.tideV);
                g.S.line(K.STREAK, x - s * 2.6, y, x, y, 0.2, 0.09, 0.35, 0.5, 0.9);
            }
            if (this.ghostT > 0) { this.ghostT -= dt; this.ghost = damp(this.ghost, this.ghostT > 0.3 ? 0.97 : 0, 14, dt); this.active = this.ghost < 0.5; if (this.ghostT <= 0) { this.ghostT = 0; this.active = true; } } else { this.ghost = damp(this.ghost, 0, 12, dt); this.active = true; }
            if (this.ghost > 0.3) for (let i = 0; i < 9; i++) { const a = i * 0.7 + this.t * 5, r = 1 + (i % 3) + this.ghost; g.bats.add(this.x + Math.cos(a) * r, this.y + Math.sin(a * 1.3) * r * 0.7, 1, 0.55, 0.55, 0.55, 0, 0, Math.sin(a) * 0.4, 1.7, 0.25, 0.4, 0, this.t * 26 + i, 0.4); }
        } else this.dying(dt);
        if (this.gone) return;

        this.flash = Math.max(0, this.flash - dt * 4); this.kick = damp(this.kick, 0, 7, dt); this.lean = damp(this.lean, 0, 1.6, dt);
        this.roll = damp(this.roll, 0, 3, dt);
        for (let i = 0; i < 4; i++) { const f = 1 - this.hp[i] / this.max[i]; this.carveV[i] = damp(this.carveV[i], this.hp[i] <= 0 ? 1.01 : f > 0 ? 0.16 + f * 0.6 : 0, this.hp[i] <= 0 ? 7 : 12, dt); if (this.carveV[i] > 1) this.carveV[i] = 1; }
        const c = this.carveV, lit = (c[0] + c[1] + c[2] + c[3]) / 4 * (this.done / 4);
        const core = this.phase === 'core' || this.phase === 'dying';
        this.glow = damp(this.glow, (core ? 0.55 + pulse * 0.35 : this.done * 0.09) + this.crack, 6, dt);
        const shake = core ? 0.05 + this.crack * 0.16 : 0;
        const px = this.x + rand(-shake, shake), py = this.y + this.kick * 0.55 + pulse * 0.08 + rand(-shake, shake);
        const s = this.R * this.sc * (1 + pulse * 0.012 + this.crack * 0.14), sq = this.kick * 0.06;
        const rx = 0.36 - this.kick * 0.12 + this.lean * 0.4, ry = clamp((g.bx - this.x) * 0.06, -0.4, 0.4), rz = this.roll + Math.sin(this.t * 1.3) * 0.05;
        g.big.add(px, py, 0, s * (1 + sq), s * (1 - sq), s, rx, ry, rz, c, d.face, this.flash, this.glow, 0.37, d.col, 0, this.ghost, this.crack);
        if (this.acc) {
            const a = this.acc;
            if (this.accFly) { const f = this.accFly; f.t += dt; f.vy -= 14 * dt; a.position.x += f.vx * dt; a.position.y += f.vy * dt; a.position.z += 5 * dt; a.rotation.z += dt * 5; a.rotation.x += dt * 3; if (f.t > 2.5) a.visible = false; } else { a.position.set(px, py, 0); a.rotation.set(rx, ry, rz); a.scale.setScalar(s); a.visible = this.ghost < 0.5; }
        }
        // Light pours out of every finished cut
        for (let i = 0; i < 4; i++) if (this.hp[i] <= 0) {
            const hx = px + FEAT[i][0] * s, hy = py + FEAT[i][1] * s, a = (0.5 + this.glow * 0.3) * (1 - this.ghost), w = i === 3 ? 1.5 : 1.05;
            g.S.at(K.HALO, hx, hy, s * 0.95, s * w * 0.95, s * w * 0.95, i + this.t * 0.06, a * 0.42, a * 0.19, a * 0.04, 0, i * 0.23);
        }
        if (lit > 0.05) {
            g.S.at(K.HALO, px, py, -this.R * 0.6, s * 3, s * 3, this.t * 0.03, lit * 0.95, lit * 0.4, lit * 0.08, 0, 0.7);
            this.lt = (this.lt || 0) - dt; if (this.lt <= 0) { this.lt = 0.14; toWorld(v3, px, py - this.R - 1.5, this.R); addLight(v3, 1, 0.52, 0.15, 2.4 * lit, 5); }
        }
    }

    dying(dt) {
        const g = this.g;
        this.dt += dt;
        g.inv = 9;
        this.crack = clamp(this.dt / 1.7, 0, 1);
        this.x = damp(this.x, 0, 2, dt); this.y = damp(this.y, 10.5, 2, dt);
        // Spears of light break through the shell
        const n = Math.min(14, Math.floor(this.dt * 9));
        for (let i = 0; i < n; i++) {
            const a = i * 2.4 + this.dt * 0.25, L = (3 + this.dt * 9) * (0.7 + 0.3 * Math.sin(i * 7)), f = clamp(this.dt - i * 0.1, 0, 1);
            g.S.line(K.STREAK, this.x + Math.cos(a) * L, this.y + Math.sin(a) * L, this.x + Math.cos(a) * 0.4, this.y + Math.sin(a) * 0.4, 2.2, 1.5 * f, 0.7 * f, 0.36 * f, 0.1 * f);
        }
        g.S.at(K.DOT, this.x, this.y, 3, 5 + this.crack * 5, 5 + this.crack * 5, 0, this.crack * 0.32, this.crack * 0.17, this.crack * 0.05);
        this.popT = (this.popT || 0.25) - dt;
        if (this.popT <= 0 && this.dt < 1.9) { this.popT = 0.17; const a = rand(6.3); g.fx.burst(this.x + Math.cos(a) * this.R * 0.7, this.y + Math.sin(a) * this.R * 0.6, 0.9, this.def.col, 0.55); g.audio.burst(this.pops++, 0.9); g.gfx.shake(0.5 + this.crack * 0.4); toWorld(v3, this.x, this.y, 3); addLight(v3, 1, 0.6, 0.2, 3, 3); }
        if (this.dt > 2.05 && !this.boomed) {
            this.boomed = true;
            g.audio.bossDie();
            g.fx.burst(this.x, this.y, this.R * 1.05, this.def.col, 1.4);
            g.fx.burst(this.x, this.y + 0.6, this.R * 0.7, [1, 0.75, 0.3], 1);
            for (let i = 0; i < 3; i++) g.after(0.05 + i * 0.12, () => g.fx.ring(0, 10.5, 1, 13 + i * 3, 1, 1.6, 0.9, 0.35, 0.07));
            for (let i = 0; i < 26; i++) g.wisps.push({ x: this.x + rand(-2, 2), y: this.y + rand(-2, 2), vx: rand(-14, 14), vy: rand(-6, 14), t: -rand(0.5), v: 2 });
            toWorld(v3, this.x, this.y, 3); addLight(v3, 1, 0.66, 0.26, 20, 1.1);
            g.gfx.flash(0.9, 1.9); g.gfx.shake(1.2); g.gfx.ab = 1.6; g.gfx.punch(-30); g.gfx.zoomTarget = 0;
            g.world.uSky.uFlash.value = 1.4;
            g.slow(0.22, 0.55);
            if (this.id === 'moon') g.world.setHour(5);
            g.inv = 3;
            g.bossDown();
        }
    }
}
