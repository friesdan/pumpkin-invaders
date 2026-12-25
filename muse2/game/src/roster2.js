// The other half of the cast: three old friends from the first night, seven more guests, and the Moon.
import * as THREE from 'three';
import { SP, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K } from './fx.js';
import { FACE } from './pumpkins.js';
import { W } from './kit.js';
import { glasses, cape } from './models.js';

const TAU = Math.PI * 2, INK = 0x17101f, GOLD = 0xffc53a;
const mid = () => (SP.lo + SP.hi) / 2;
const smoke = (g, x, y, z, n, c = [0.9, 0.9, 0.95], s = 1.6, v = 5) => { for (let i = 0; i < n; i++) g.fx.spawn({ k: K.SMOKE, x: x + rand(-1, 1), y: y + rand(-1, 1), z, vx: rand(-v, v), vy: rand(-v * 0.3, v), vz: rand(-2, 3), life: rand(0.6, 1.4), s0: s, s1: s * 2.6, r: c[0] * 0.6, gg: c[1] * 0.6, b: c[2] * 0.6, a: 0.7, cover: 0.5, drag: 1.5, rot: rand(6), keep: i < 4 }); };
const PARTY = [[1.3, 0.3, 0.6], [0.3, 1.1, 1.3], [1.3, 1.0, 0.2], [0.4, 1.3, 0.5], [0.9, 0.4, 1.4]];
const confetti = (g, x, y, z, n = 30, v = 9, cols = PARTY) => { for (let i = 0; i < n; i++) { const c = pick(cols); g.fx.spawn({ k: K.STAR, x, y, z, vx: rand(-v, v), vy: rand(0, v * 1.4), vz: rand(-3, 6), g: -9, drag: 0.6, life: rand(1, 2.2), s0: 0.5, s1: 0.25, r: c[0], gg: c[1], b: c[2], vr: rand(-8, 8), keep: i < 12 }); } };
const thud = (g, x, z, s = 8, a = 0.6) => { g.audio.thunk(); g.audio.bounce(); g.gfx.shake(a); g.fx.ring(x, 0.6, z, s, 0.5, 0.8, 0.6, 0.5, 0.1); smoke(g, x, 0.8, z, 5, [0.6, 0.5, 0.7], 1.4, 7); };
const once = (b, k, fn) => { if (!b[k]) { b[k] = true; fn(); } };
const seat = (m, o, s = 1) => { const a = o.at; if (!a) return; m.position.set(a[0], a[1], a[2]); m.rotation.set(a[3], a[4], a[5]); m.scale.setScalar(a[6] * s); };
const BOOKS = [[0.75, 0.16, 0.2], [0.16, 0.4, 0.75], [0.12, 0.55, 0.35], [0.6, 0.25, 0.7]];
const vol = (h) => ({ kind: 'book', r: 0.55, hp: h, col: pick(BOOKS), dmg: 22 });

const LIB = {
    id: 'librarian', name: 'The Pumpkin Librarian', short: 'The Librarian', title: 'The library is closed', face: FACE.librarian, R: 4.3, col: [1, 0.8, 0.13], every: 2.3, tune: 2, voice: 1.2, introT: 2.9,
    hello: 'Do you have a card?', quips: ['My reading glasses!', 'No running!', 'That is a LATE FEE!', 'Put that BACK!'], rage: 'QUIET! QUIET! QUIET!', bye: 'The... end.', tip: 'Aim for the eyes, nose and mouth',
    build(b) {
        b.wear(W.bun); b.spec = glasses(); b.rig.add(b.spec);
        const C = [0xa83a4a, 0x2f6ab0, 0x2f8a5a, 0x8a4aa8, 0xc88a2a, 0x3a3a6a];
        b.shelf = [-1, 1].map((s) => { const m = b.prop((k) => { k.box(7, 16, 1.4, 0x3c2418, 0, 8, -0.5); for (let r = 0; r < 5; r++) { k.box(6.7, 0.25, 1.9, 0x5a3622, 0, 0.6 + r * 3.1, 0); let x = -3; while (x < 3) { const w = 0.3 + Math.random() * 0.4, h = 1.6 + Math.random() * 0.8; if (Math.random() < 0.9) k.box(w * 0.9, h, 1.2, C[(Math.random() * 6) | 0], x + w / 2, 0.75 + r * 3.1 + h / 2, 0.2, 0, 0, Math.random() < 0.12 ? 0.2 : 0, 0.18); x += w; } } k.ball(0.5, 0xffd98a, 0, 16.6, 0.4, 1, 1, 1, 1); }); m.position.set(s * 40, 0, -35); m.rotation.y = -s * 0.35; return m; });
        b.cover = [-1, 1].map((s) => { const m = b.prop((k) => { k.box(9, 12, 0.6, 0x8a1a2a, s * 4.5, 0, -0.3); k.box(8.6, 11.4, 1.1, 0xf6ead0, s * 4.4, 0, 0.5, 0, 0, 0, 0.3); for (let i = 0; i < 7; i++) k.box(5.6, 0.18, 0.05, 0x8a7a6a, s * 4.4, 3.8 - i * 1.2, 1.08, 0, 0, 0, 0.1); k.box(6, 0.8, 0.05, GOLD, s * 4.5, 2, -0.65, 0, 0, 0, 0.5); }); m.visible = false; return m; });
    },
    intro(b, u, dt, g) { const k = 1 - (1 - Math.min(1, u * 1.6)) ** 3; b.shelf.forEach((m, i) => { m.position.x = (i ? 1 : -1) * lerp(42, Math.max(11, SP.fw * 2.1), k); }); if (u > 0.3) once(b, 'i1', () => thud(g, 0, -34, 14, 0.4)); const q = clamp(u * 1.7 - 0.7, 0, 1); b.x = 0; b.z = -26; b.y = lerp(-6, 10, 1 - (1 - q) ** 3); if (u > 0.8) once(b, 'i2', () => g.audio.shush()); },
    books(b, g) { b.repeat(3 + (b.slot > 1 ? 1 : 0) + (b.mad ? 1 : 0), 0.26, () => { b.at(rand(-1.7, 1.7), rand(-1.4, 1.4), b.sp, vol(1), [b.x + rand(-4, 4), b.y + rand(-2, 2), b.z + 4]); g.audio.throwKnife(true); }); },
    shush(b, g) { b.say('SHHHHH!'); g.audio.shush(); g.audio.duckTarget = 0.08; b.b.rx = 0.25; b.repeat(b.mad ? 3 : 2, 0.62, () => { g.hoop(g.bx * 0.7, g.by, b.z + 4, 17, 1.5, 2.5, { half: 0.45, col: [0.5, 1.1, 1.3] }); b.b.kick = 0.6; }, 0.6); b.later(2.2, () => { g.audio.duckTarget = 1; b.b.rx = 0; }); return 1.1; },
    overdue(b, g) { b.say('OVERDUE!'); g.audio.warn(); b.repeat(b.mad ? 4 : 3, 0.45, (i) => { g.strike(g.bx + (i ? rand(-2, 2) : 0), clamp(g.by + (i ? rand(-1.5, 1.5) : 0), SP.lo, SP.hi), 1.35, 1.1, { dmg: 24, col: [1.5, 0.3, 0.25], fn: (h) => { g.audio.thunk(); g.gfx.addShake(0.3); g.ui.pop('OVERDUE', h.x, h.y, 0, '#ff5a4a', 0.9); g.fx.ring(h.x, h.y, 0, 3, 0.3, 1.5, 0.3, 0.25); } }); }); return 1; },
    stacks(b, g) { b.say('History section!'); b.wall(b.sp * 0.72, () => vol(1), 2); g.audio.throwKnife(true); return 0.5; },
    onCut(b, o) { if (o.hp[0] <= 0 && o.hp[1] <= 0 && !b.specFly) { b.specFly = { v: 9, t: 0 }; b.g.gfx.play.attach(b.spec); b.objs.push(b.spec); b.g.audio.clank(); } },
    tick(b, dt) { const f = b.specFly; if (f) { f.t += dt; f.v -= 16 * dt; b.spec.position.x += 6 * dt; b.spec.position.y += f.v * dt; b.spec.position.z += 8 * dt; b.spec.rotation.z += 5 * dt; b.spec.visible = f.t < 2.2; } },
    moves: ['books', 'shush', 'books', 'overdue', 'stacks'], mad: ['stacks', 'books', 'overdue', 'shush', 'books'],
    endT: 2.7, noPops: true, noBoom: true, softEnd: true,
    defeat(b, t, dt, g) { // shut in her own book
        b.settle(dt, 0, 9, -19, 4); const u = clamp((t - 1) / 0.35, 0, 1), sh = clamp((t - 1.9) / 0.7, 0, 1);
        b.cover.forEach((m, i) => { m.visible = t > 0.35; const s = i ? 1 : -1, op = lerp(1.35, 0.0, 0); m.position.set(b.x, lerp(24, b.y, clamp((t - 0.35) * 2.6, 0, 1)) , b.z - 3 + u * 2); m.rotation.set(0, -s * lerp(op * 0.12, 1.5, u * u), sh * 0.3); m.scale.setScalar(lerp(1, 0.08, sh * sh)); });
        b.b.sx = lerp(1, 0.2, u); if (u >= 1) { b.b.bare = true; b.noRig = true; once(b, 'd1', () => { g.audio.thunk(); g.audio.bossDie(); g.gfx.shake(1); smoke(g, b.x, b.y, b.z + 3, 22, [1, 0.9, 0.7], 1.6, 13); g.ui.pop('THE END', b.x, b.y + 8, b.z, '#ffe28a', 1.8); for (let i = 0; i < 12; i++) g.fx.spawn({ k: K.STAR, x: b.x, y: b.y, z: b.z + 3, vx: rand(-9, 9), vy: rand(-3, 9), life: 1.4, s0: 0.7, s1: 0.2, r: 1.2, gg: 1.1, b: 0.7 }); }); }
    },
};

const COUNT = {
    id: 'count', name: 'Count Gourdula', title: 'He is up early', face: FACE.count, R: 4.2, col: [0.74, 0.1, 0.17], every: 2, tune: 4, voice: 0.85, introT: 3,
    hello: 'Good eeevening.', quips: ['My good side!', 'You bite!', 'Fangs a lot.', 'How rude!'], rage: 'I vant to SQUASH you!', bye: 'Fangs... for coming.', tip: 'When he vanishes, look for the bats',
    build(b) {
        b.rig.add(cape());
        const box = (k, c, d) => k.cut([[-1.5, -4.6], [1.5, -4.6], [2.9, 2.2], [1.7, 4.6], [-1.7, 4.6], [-2.9, 2.2]], c, d);
        b.cof = b.prop((k) => { box(k, 0x3a1c14, 1); k.cut([[-1.2, -4.2], [1.2, -4.2], [2.5, 2.1], [1.5, 4.2], [-1.5, 4.2], [-2.5, 2.1]], 0x7a1030, 0.1, 0, 0, 1, 0, 0, 0, 0.25); }); b.lid = b.prop((k) => { box(k, 0x4a2418, 0.5); k.box(0.4, 3.4, 0.2, GOLD, 0, 1, 0.6, 0, 0, 0, 0.4); k.box(1.9, 0.4, 0.2, GOLD, 0, 1.7, 0.6, 0, 0, 0, 0.4); });
        for (const m of [b.cof, b.lid]) { m.scale.setScalar(1.45); m.position.set(0, -12, -29); }
        b.hid = 0;
    },
    swirl(b, n, k) { const g = b.g; for (let i = 0; i < n; i++) { const a = i * 0.7 + b.t * 5, r = 1.5 + (i % 3) * 1.6 + k * 2; g.bats.add(b.x + Math.cos(a) * r, b.y + Math.sin(a * 1.3) * r * 0.7, b.z + Math.sin(a) * r, 0.9, 0.9, 0.9, 0, 0, Math.sin(a) * 0.4, 1.7, 0.25, 0.4, 0, b.t * 26 + i, 0.4); } },
    intro(b, u, dt, g) {
        const up = 1 - (1 - clamp(u * 2.4, 0, 1)) ** 3, y = lerp(-10, 8.5, up); b.cof.position.y = b.lid.position.y = y; b.lid.position.z = -27.4; if (u < 0.45) g.gfx.addShake(dt);
        const o = clamp((u - 0.5) / 0.2, 0, 1); b.lid.position.x = o * 16; b.lid.rotation.z = -o * 1.4; b.lid.position.y = y - o * o * 13; if (u > 0.5) once(b, 'i1', () => { g.audio.thunk(); g.audio.cackle(); smoke(g, 0, 7, -25, 16, [0.7, 0.3, 0.4], 2.4, 7); });
        b.b.ghost = clamp(1 - (u - 0.55) * 4, 0, 1); b.x = 0; b.y = 9; b.z = lerp(-28, -25, u); if (u > 0.4 && u < 0.85) this.swirl(b, 9, u);
    },
    tick(b, dt, g) {
        if (b.phase === 'fight' || b.phase === 'dying') { b.cof.position.y = damp(b.cof.position.y, -14, 1.3, dt); b.lid.visible = false; }
        if (b.phase !== 'fight') return;
        if (b.hid > 0) { b.hid -= dt; b.b.ghost = damp(b.b.ghost, b.hid > 0.35 ? 0.98 : 0, 14, dt); this.swirl(b, 9, b.b.ghost); } else b.b.ghost = damp(b.b.ghost, 0, 12, dt);
    },
    fangs(b, g) { b.repeat(b.mad ? 5 : 3, 0.32, () => { for (const s of [-0.65, 0.65]) b.at(s, 0, b.sp * 1.15, { r: 0.36, col: [1.3, 0.3, 0.4] }, [b.x + s * 2.4, b.my, b.mz]); }); },
    vanish(b, g) { b.hid = 1.35; g.audio.cackle(); b.later(0.5, () => { const near = Math.random() < 0.5; b.x = -Math.sign(b.x || 1) * rand(1, SP.fw * (near ? 0.8 : 1.6)); b.y = rand(6, 12); b.z = near ? -15 : -30; b.go(b.x, b.y, b.z, 1.9); }); b.later(1.35, () => { b.halo(7, 2.1, b.sp * 0.85, { col: [1.3, 0.3, 0.5] }); b.say(pick(['Boo.', 'Behind you! No, in front!', 'Peekaboo!'])); }); return 1.4; },
    swarm(b, g) { b.say(pick(['Dinner bell!', 'Children of the night!'])); g.audio.meow(); b.repeat(b.mad ? 10 : 7, 0.15, () => b.at(rand(-2.6, 2.6), rand(-2, 2), b.sp * 0.95, { kind: 'bat', r: 0.48, hp: 1, wob: 4, dmg: 16 }, [b.x + rand(-5, 5), b.y + rand(-2, 4), b.z])); return 0.4; },
    swoop(b, g) { return b.charging(g.bx, g.by, 0.9, 0.5) - 0.6; },
    moves: ['fangs', 'vanish', 'swarm', 'fangs', 'vanish', 'swoop'], mad: ['swoop', 'swarm', 'vanish', 'fangs'],
    endT: 2.9, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { // poof: one very small bat
        const o = b.b; if (t < 0.9) { b.settle(dt, 0, 9, -18, 5); o.jit = t * 0.4; o.sc = 1 - t * 0.2; return; }
        once(b, 'd1', () => { smoke(g, b.x, b.y, b.z + 3, 26, [0.8, 0.3, 0.5], 2.6, 9); g.audio.burst(4, 1.4); g.gfx.flash(0.4, 5); b.after = [b.x, b.y]; });
        o.bare = true; b.noRig = true; const u = t - 0.9; b.x = Math.sin(u * 5) * 2 + u * u * 1.4; b.y = 8 + u * 1.7 + Math.sin(u * 9); b.z = -16;
        g.bats.add(b.x, b.y, b.z, 0.85, 0.85, 0.85, 0, 0, Math.sin(u * 8) * 0.4, 1.7, 0.3, 0.5, 0, u * 38, 0.5); if (u > 0.7) once(b, 'd2', () => { g.audio.meow(); g.ui.pop('SQUEAK', b.x, b.y + 1.6, b.z, '#ffb0c4', 1.1); });
    },
};

const KING = {
    id: 'king', name: 'The Pumpkin King', title: 'Kneel', face: FACE.king, R: 4.8, y: 10.5, col: [1, 0.36, 0.05], every: 2.2, tune: 3, voice: 0.8, introT: 3.2, tough: 0.95,
    hello: 'KNEEL.', quips: ['My royal face!', 'Guards!', 'Treason!', 'Off with your wings!'], rage: 'I AM THE HARVEST!', bye: 'Who turned off the lights?', tip: 'Low flames roll in after he stomps. Fly up!',
    build(b) {
        b.cr = b.prop((k) => { k.cyl(0.64, 0.58, 0.28, GOLD, 0, 0, 0, 0, 0, 0, 0.12, 22); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 1.57, x = Math.cos(a) * 0.6, z = Math.sin(a) * 0.6; k.cone(0.17, 0.46, GOLD, x, 0.34, z, 0, -a, 0, 0.12, 4); k.ball(0.075, i % 2 ? 0x5cf0ff : 0xff3b6a, x, 0.6, z, 1, 1, 1, 0.6, 8); } });
        b.wear((k) => { for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; k.ball(0.2, i % 3 ? 0xfff4ea : 0x2a2030, Math.cos(a) * 0.98, -0.62, Math.sin(a) * 0.98, 1, 0.9, 1, 0.12, 8); } k.cut([[-0.9, -0.5], [0.9, -0.5], [1.5, -1.7], [-1.5, -1.7]], 0xa81838, 0.1, 0, 0, -0.75, 0, 0, 0, 0.15); });
        b.rug = b.prop((k) => { k.box(7, 0.12, 80, 0xa01830, 0, 0.12, -40, 0, 0, 0, 0.12); for (const s of [-1, 1]) k.box(0.35, 0.14, 80, GOLD, s * 3.1, 0.13, -40, 0, 0, 0, 0.35); }); b.rug.scale.z = 0.01; b.rug.position.z = -96; b.crownT = 0;
        const cq = b.ammo((k) => { k.cyl(0.64, 0.58, 0.28, GOLD, 0, 0, 0, 0, 0, 0, 0.3, 18); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.cone(0.17, 0.46, GOLD, Math.cos(a) * 0.6, 0.34, Math.sin(a) * 0.6, 0, -a, 0, 0.3, 4); } }, 3); b.cq = cq;
    },
    intro(b, u, dt, g) { once(b, 'i0', () => g.audio.fanfare()); const r = clamp(u * 2.4, 0, 1); b.rug.scale.z = Math.max(0.01, r); b.rug.position.z = lerp(-96, -8, r); b.z = lerp(-100, -26, 1 - (1 - u) ** 2); b.y = lerp(6, 10.5, u) + Math.abs(Math.sin(u * 16)) * 1.1; b.x = 0; if (Math.random() < dt * 24) confetti(g, rand(-10, 10), rand(10, 18), -26, 2, 5); },
    tick(b, dt, g) {
        const o = b.b, a = o.at; if (!a) return;
        if (b.phase === 'fight') b.rug.position.y = damp(b.rug.position.y, -0.5, 0.7, dt);
        const m = b.cr; if (b.crownT > 0) { b.crownT -= dt; m.visible = false; return; }
        if (b.phase === 'dying') return; m.visible = b.z < 3; m.rotation.set(a[3], a[4], a[5]); m.scale.setScalar(a[6]); const h = a[6] * 0.86; m.position.set(a[0] - Math.sin(a[5]) * h, a[1] + Math.cos(a[5]) * h, a[2] + Math.sin(a[3]) * h);
    },
    guards(b, g) { if (!b.summon(5 + Math.min(3, b.slot))) return this.stomp(b, g); },
    stomp(b, g) { g.audio.warn(); b.go(b.x, 18, -24, 0.55, () => b.go(b.x, 5, -21, 0.24, () => { thud(g, b.x, b.z, 16, 1); g.bar('h', SP.lo + 0.2, -20, 17, { half: 1.5, col: [1.3, 0.55, 0.12] }); if (b.mad) b.later(0.75, () => g.bar('h', SP.lo + 0.2, -20, 17, { half: 1.5, col: [1.3, 0.55, 0.12] })); b.go(b.home.x, b.home.y, b.home.z, 0.9); }, 'in'), 'out'); return 1.6; },
    decree(b, g) { b.say('By royal decree!'); g.audio.warn(); b.repeat(b.mad ? 4 : 3, 0.55, (i) => { const d = (i % 2 ? 1 : -1) * (i ? rand(0.3, 1) : 0); g.bar(Math.random() < 0.72 ? 'v' : 'h', 0, b.z + 3, 21, { half: 0.72, col: [1.3, 0.8, 0.2] }); const q = g.hazards[g.hazards.length - 1]; q.at = q.dir === 'v' ? clamp(g.bx + d, -SP.fw, SP.fw) : clamp(g.by + d, SP.lo, SP.hi); g.audio.zap(); }); return 1; },
    crownfire(b, g) { b.say('CATCH!'); b.crownT = 2.4; const q = { r: 1.25, dmg: 26, home: 1.5, col: [1.3, 0.9, 0.2], draw: (s, r, k, S) => { b.cq.add(s.x, s.y, s.z, r * 1.6, r * 1.6, r * 1.6, 1.2, 0, s.t * 13, 1, 1, 1, 1 - k, 0, 0.4); S.at(K.HALO, s.x, s.y, s.z - 0.5, r * 2.4 * k, r * 2.4 * k, s.t * 5, 0.6, 0.4, 0.08); } }; b.at(0, 0, b.sp, q, [b.x, b.y + b.R, b.z + 2]); g.audio.whoosh(0); b.repeat(6, 0.16, (i) => b.at(Math.sin(i * 1.05) * 3, 1.4, b.sp * 0.9), 0.5); },
    moves: ['decree', 'crownfire', 'stomp', 'guards'], mad: ['stomp', 'decree', 'crownfire', 'stomp', 'guards'],
    endT: 3, noPops: true, boom: [1, 0.6, 0.1],
    defeat(b, t, dt, g) { // the crown is suddenly several sizes too big
        const o = b.b, m = b.cr; b.settle(dt, 0, 8.5, -20, 4); m.visible = true; const u = clamp(t / 0.8, 0, 1), dr = clamp((t - 0.9) / 0.25, 0, 1);
        m.scale.set(b.R * lerp(1, 1.95, u), b.R * lerp(1, 2.6, u), b.R * lerp(1, 1.95, u)); m.position.set(b.x + (t > 1.2 ? Math.sin(t * 9) * 0.7 : 0), b.y + lerp(b.R * 0.86, b.R * 1.9, u) - dr * dr * b.R * 1.75, b.z); m.rotation.set(0.1, t > 1.2 ? Math.sin(t * 7) * 0.6 : 0, t > 1.2 ? Math.sin(t * 9) * 0.14 : 0);
        if (dr >= 1) { once(b, 'd1', () => { g.audio.clank(); g.audio.thunk(); g.audio.ding(2); g.gfx.shake(0.8); g.ui.pop('CLANG', b.x, b.y + 7, b.z, '#ffd23a', 2); }); b.x += Math.sin(t * 9) * 6 * dt; o.crack = clamp((t - 1.4) / 1.4, 0, 1); b.spears(Math.max(0, t - 1.6)); }
    },
};

const CINDER = {
    id: 'cinderella', name: 'Cinderella Pumpkin', short: 'Cinderella', title: 'Home by midnight', face: FACE.cinderella, R: 4, y: 10.5, col: [1, 0.62, 0.32], every: 2.1, tune: 1, voice: 1.7, introT: 3,
    hello: 'Bibbidi. Bobbidi. BOOM.', quips: ['My carriage had RIGHT OF WAY!', 'This gown is a rental!', 'Mice! Do something!', 'Where is my godmother?'], rage: 'It is almost MIDNIGHT!', bye: 'Oh no. What time is it?', tip: 'Count the chimes, then slip through the gap',
    build(b) {
        b.wear(W.carriage);
        const sl = b.ammo((k) => { k.cut([[-0.8, 0.1], [-0.75, 0.62], [-0.2, 0.3], [0.7, -0.15], [1, -0.32], [0.95, -0.46], [0.3, -0.42], [-0.3, 0.0], [-0.55, 0.05]], 0xbdf2ff, 0.5, 0, 0, -0.25, 0, 0, 0, 0.6); k.cone(0.1, 0.75, 0xe6fbff, -0.68, -0.18, 0, Math.PI, 0, 0, 0.7, 6); }, 14); b.slq = sl;
        b.shoe = { r: 0.72, hp: 1, dmg: 20, col: [0.5, 1.1, 1.4], draw: (s, r, k, S) => { sl.add(s.x, s.y, s.z, r * 1.2, r * 1.2, r * 1.2, 0, s.t * 6, s.rot, 1, 1, 1, 1 - k, 0, 0.4); S.at(K.STAR, s.x, s.y, s.z, r * 1.5 * k, r * 1.5 * k, s.t * 3, 0.4, 0.7, 0.9); } };
        b.clk = b.prop((k) => { k.cyl(6, 6, 0.6, 0xfff0d0, 0, 0, 0, Math.PI / 2, 0, 0, 0.4, 40); k.ring(6, 0.4, GOLD, 0, 0, 0.1, 0, 0, 0, 0.3, 40); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.box(i % 3 ? 0.25 : 0.5, i % 3 ? 0.7 : 1.2, 0.15, INK, Math.sin(a) * 4.9, Math.cos(a) * 4.9, 0.4, 0, 0, -a); } }); b.clk.position.set(0, 58, -44); b.hand = [[4.3, 0.3], [2.9, 0.5]].map(([h, w]) => b.prop((k) => { k.box(w, h, 0.18, 0x5a1a4a, 0, h / 2, 0); k.ball(0.45, GOLD, 0, 0, 0.1); })); b.hr = 9; b.tiny = false;
    },
    dust(b, dt, n = 34) { if (Math.random() < dt * n) b.g.fx.spawn({ k: K.STAR, x: b.x + rand(-4, 4), y: b.y - 3 + rand(-1, 2), z: b.z - 4, vy: rand(-1, 2), life: 1.1, s0: 0.15, s1: 0.7, r: 0.8, gg: 1, b: 1.4 }); },
    intro(b, u, dt, g) { const a = u * TAU * 1.2; b.x = lerp(-34, 0, u) + Math.sin(a) * 6 * (1 - u); b.y = lerp(4, 10.5, u) + Math.sin(a * 2) * 2 * (1 - u); b.z = lerp(-70, -26, u); b.b.ry = (1 - u) * 1.3; this.dust(b, dt, 90); if (Math.random() < dt * 8) g.audio.blip(900 + rand(900)); },
    tick(b, dt, g) {
        if (b.phase === 'fight') { this.dust(b, dt); b.b.roll = Math.sin(b.t * 6) * 0.05; } const c = b.clk; c.position.y = damp(c.position.y, b.phase === 'intro' ? 58 : 18, 1.6, dt);
        const hr = b.phase === 'dying' ? 12 : lerp(12, 9, b.hpFrac); b.hr = damp(b.hr, hr, 3, dt); b.hand.forEach((m, i) => { m.position.set(c.position.x, c.position.y, c.position.z + 0.6 + i * 0.1); m.rotation.z = -(i ? b.hr / 12 : b.hr % 1) * TAU; });
    },
    slippers(b, g) { b.repeat(b.mad ? 5 : 3, 0.3, (i) => { b.lob(g.bx + rand(-2, 2), g.by + rand(-1.4, 1.4), 1.5, { ...b.shoe, g: 13 }); g.audio.blip(1400 + i * 120); }); if (Math.random() < 0.5) b.say('Does it fit?'); },
    chimes(b, g) { const cx = clamp(g.bx, -SP.fw + 2, SP.fw - 2), cy = clamp(g.by, SP.lo + 1.5, SP.hi - 1.5), gap = (Math.random() * 12) | 0, r = 2.3; b.say('Bong! Bong! Bong!'); for (let i = 0; i < 12; i++) b.later(i * 0.11, () => { const a = (i / 12) * TAU; if ((i - gap + 12) % 12 > 1) b.to(cx + Math.sin(a) * r, cy + Math.cos(a) * r, b.sp * 0.8, { r: 0.4, col: [1.2, 0.9, 0.4] }, [b.clk.position.x * 0.6 + Math.sin(a) * 6, 14 + Math.cos(a) * 5, -36]); if (i % 3 === 0) g.audio.bell(1, 0.4); }); b.later(1.5, () => b.at(0, 0, b.sp, { r: 0.55, col: [1.3, 0.6, 0.9] })); return 1.2; },
    waltz(b, g) { b.say('One two three, one two three!'); const n = b.mad ? 24 : 18; b.repeat(n, 0.1, (i) => { const a = i * 0.52, r = 3.2 * (1 - i / n) + 0.5; for (const s of [0, Math.PI]) b.at(Math.cos(a + s) * r, Math.sin(a + s) * r, b.sp * 0.9, { r: 0.34, col: s ? [0.6, 1, 1.4] : [1.4, 0.7, 1.2] }); if (i % 3 === 0) g.audio.blip([523, 659, 784][(i / 3) % 3]); }); return 1; },
    ride(b, g) { b.say('Giddy up, mice!'); return b.charging(g.bx, g.by, 0.95, 0.55) - 0.6; },
    moves: ['slippers', 'chimes', 'waltz', 'slippers', 'ride'], mad: ['chimes', 'ride', 'waltz', 'slippers'],
    endT: 3.1, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { // midnight
        const o = b.b, n = Math.floor(t / 0.13); if (n !== b.bg && n < 12) { b.bg = n; if (n % 2 === 0) g.audio.bell(1, 0.7); g.ui.pop(String(n + 1), rand(-3, 3), mid() + 4, -10, '#ffe28a', 1.1); }
        if (t < 1.6) { b.settle(dt, 0, 9, -19, 3); o.jit = t * 0.12; return; } once(b, 'd1', () => { g.gfx.flash(0.6, 4); g.audio.zap(); g.audio.ding(3); smoke(g, b.x, b.y, b.z + 2, 24, [0.7, 0.9, 1.4], 2.4, 9); confetti(g, b.x, b.y, b.z, 30, 11, [[0.8, 1, 1.5], [1.4, 0.8, 1.2]]); b.v = 6; b.lx = b.x + 3; });
        o.bare = true; b.noRig = true; b.v -= 24 * dt; b.y = Math.max(1.1, b.y + b.v * dt); if (b.y <= 1.1 && b.v < -4) { b.v = -b.v * 0.45; g.audio.boing(1.6); } b.z = damp(b.z, -13, 2, dt);
        g.pumps.add(b.x, b.y, b.z, 1.3, 1.3, 1.3, 0.1, 0, Math.sin(t * 5) * 0.2, [1, 1, 1, 1], 2, 0, 0.1, 0.4, [1, 0.45, 0.08]); b.slq.add(b.lx, 1 + Math.max(0, Math.sin((t - 1.6) * 3)) * 3 * clamp(2.6 - t, 0, 1), -12, 1.1, 1.1, 1.1, 0, 0.5, 0, 1, 1, 1, 0, 0, 0.5); g.S.at(K.STAR, b.lx, 1.6, -11.5, 1.6 + Math.sin(t * 9) * 0.5, 1.6, t, 0.8, 1.2, 1.4);
    },
};

const INV = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
const PAD = {
    id: 'controller', name: 'The Pumpkin Controller', short: 'Controller', title: 'Player two has entered', face: FACE.controller, R: 4, col: [0.95, 0.46, 0.12], every: 2.1, tune: 3, voice: 1.4, introT: 2.7, tough: 0.95,
    hello: 'PRESS START TO CRY.', quips: ['Lag! That was LAG!', 'My cousin works at Nintendough!', 'You are button mashing!', 'Blow on the cartridge!'], rage: 'HARD MODE ACTIVATED', bye: 'My save file!', tip: 'He calls his moves: up, down, left, right',
    build(b) {
        b.wear((k) => { for (const s of [-1, 1]) { k.ball(0.62, 0x4a4660, s * 1.22, -0.22, 0.05, 1, 0.95, 0.8); k.ball(0.42, 0x3a3650, s * 1.42, -0.78, 0.15, 0.85, 1.35, 0.9); k.cyl(0.2, 0.2, 0.5, 0x2a2638, s * 1.1, 0.42, -0.1, 0, 0, Math.PI / 2, 0, 12); } k.box(0.46, 0.15, 0.12, INK, -1.25, -0.12, 0.56); k.box(0.15, 0.46, 0.12, INK, -1.25, -0.12, 0.56); [[0, 0.17, 0x4dff8f], [0.17, 0, 0xff4f5a], [-0.17, 0, 0x4f9aff], [0, -0.17, 0xffd23a]].forEach(([x, y, c]) => k.ball(0.1, c, 1.25 + x, -0.12 + y, 0.56, 1, 1, 0.7, 0.95, 10)); k.cyl(0.03, 0.03, 0.8, INK, 0.2, 1.1, 0); k.ball(0.1, 0xff4f5a, 0.2, 1.5, 0, 1, 1, 1, 1, 8); k.cyl(1.01, 1.01, 0.1, 0x4a4660, 0, 0.56, 0, 0, 0, 0, 0.1, 26); });
        const q = b.ammo((k) => { k.tint = 1; INV.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') k.box(0.19, 0.19, 0.24, 0xffffff, (x - 5) * 0.19, (3.5 - y) * 0.19, 0, 0, 0, 0, 0.55); })); }, 40);
        b.inv = (c) => ({ r: 0.72, hp: 1, dmg: 16, col: c, draw: (s, r, k, S) => { const st = Math.floor(s.t * 3) % 2 ? 0.25 : -0.25; q.add(s.x + st, s.y, s.z, r, r, r, 0, 0, st * 0.4, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1 - k, 0, 0.1); S.at(K.DOT, s.x, s.y, s.z - 0.4, r * 2 * k, r * 2 * k, 0, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3); } });
        b.arc = b.prop((k) => { k.box(44, 24, 0.2, 0x080414, 0, 11, 0); for (let i = 0; i < 12; i++) k.box(44, 0.09, 0.1, 0xb03aff, 0, i * 1.9, 0.2, 0, 0, 0, 0.6); for (let i = 0; i < 15; i++) k.box(0.09, 24, 0.1, 0xb03aff, (i - 7) * 3, 11, 0.2, 0, 0, 0, 0.6); }); b.arc.position.set(0, -30, -52);
    },
    intro(b, u, dt, g) { b.arc.position.y = lerp(-28, 0, clamp(u * 2, 0, 1)); const st = Math.floor(u * 10) / 10; b.x = Math.round(Math.sin(st * 9) * 3) * 2 * (1 - st); b.y = 10; b.z = lerp(-80, -26, st); if (st !== b.st) { b.st = st; g.audio.blip(st > 0.85 ? 1320 : 220 + st * 500); } if (u > 0.25) once(b, 'i1', () => g.ui.pop('READY?', 0, 17, -26, '#5cf0ff', 1.6)); },
    tick(b, dt) { if (b.phase === 'fight') b.arc.position.y = damp(b.arc.position.y, -28, 0.5, dt); },
    invaders(b, g) { b.say(pick(['Insert SQUASH coin!', 'Classic!'])); const c = pick([[0.4, 1.4, 0.6], [1.4, 0.5, 1.1], [0.4, 1, 1.5]]), cols = SP.fw > 6 ? 7 : 4, rows = b.mad ? 3 : 2; for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) b.later(r * 0.35, () => b.to((i / (cols - 1) - 0.5) * SP.fw * 1.7, SP.lo + 0.8 + r * 2.4, b.sp * 0.6, b.inv(c), [(i / (cols - 1) - 0.5) * 18, 6 + r * 4, b.z + 3])); [0, 1, 2, 3].forEach((i) => b.later(i * 0.3, () => g.audio.blip(130 - i * 12))); return 0.7; },
    combo(b, g) { const n = b.mad ? 5 : 3; b.repeat(n, 0.7, () => { const d = pick(['UP', 'DOWN', 'LEFT', 'RIGHT']), v = d === 'LEFT' || d === 'RIGHT', s = d === 'UP' || d === 'RIGHT' ? 1 : -1; g.audio.blip({ UP: 880, DOWN: 440, LEFT: 554, RIGHT: 659 }[d]); g.ui.pop(d, b.x, b.y + 5, b.z, '#5cf0ff', 1.4); const at = v ? -s * SP.fw * 0.52 : mid() - s * 1.9; g.bar(v ? 'v' : 'h', at, b.z + 3, 21, { half: v ? SP.fw * 0.5 : 1.8, col: { UP: [0.3, 1.2, 0.5], DOWN: [1.2, 0.9, 0.2], LEFT: [0.3, 0.6, 1.4], RIGHT: [1.4, 0.3, 0.35] }[d] }); }); return n * 0.7 - 0.4; },
    turbo(b, g) { b.say('TURBO!'); b.repeat(b.mad ? 16 : 11, 0.085, (i) => { b.at(Math.sin(i * 0.9) * 1.6, Math.cos(i * 1.3) * 1.2, b.sp * 1.2, { r: 0.32, col: pick([[0.4, 1.4, 0.6], [1.4, 0.4, 0.5], [0.4, 0.7, 1.5], [1.4, 1, 0.3]]) }, [b.x + b.R * 1.2, b.y - 0.5, b.z + 3]); g.audio.blip(700 + (i % 4) * 110); }); },
    moves: ['invaders', 'combo', 'turbo', 'invaders', 'combo'], mad: ['combo', 'invaders', 'turbo', 'combo'],
    endT: 3, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { // switched off
        const o = b.b, S = g.S; b.settle(dt, 0, 9.5, -19, 4); if (t < 1) { o.jit = 0.35; if (Math.random() < dt * 20) g.audio.blip(rand(100, 1500)); return; }
        const u = clamp((t - 1) / 0.28, 0, 1), w = clamp((t - 1.5) / 0.3, 0, 1); o.sy = lerp(1, 0.03, u); o.sx = lerp(1, 1.5, u) * (1 - w); b.noRig = u > 0.3; if (u >= 1) o.bare = true; S.line(K.BEAM, -11 * u * (1 - w), 9.5, -18, 11 * u * (1 - w), 9.5, -18, 0.5 * (1 - w), 1.2, 1.3, 1.5, 0, 2, 1); S.at(K.STAR, 0, 9.5, -17, 5 * (1 - w), 5 * (1 - w), 0, 1, 1, 1.2);
        once(b, 'd1', () => { g.audio.slide(2400, 60, 0.5, 0.2); g.gfx.ab = 1.6; }); if (t > 1.8) once(b, 'd2', () => { g.ui.pop('GAME OVER', 0, 12, -19, '#ff5a6a', 1.8); g.audio.slide(400, 100, 0.8, 0.15); }); if (t > 2.4) once(b, 'd3', () => g.ui.pop('INSERT COIN', 0, 8, -19, '#ffe28a', 1.1));
    },
};

const EYE = {
    id: 'overseer', name: 'The Pumpkin Overseer', short: 'The Overseer', title: 'It never blinks', face: FACE.overseer, R: 4.9, y: 11, col: [0.52, 0.3, 0.62], every: 2.6, tune: 4, voice: 0.6, introT: 2.8, tough: 0.72, noNag: true,
    hello: 'I SEE YOU.', quips: ['Something in my EYE!', 'I saw that!', 'Eye object!', 'Contact! I lost my contact!'], rage: 'I SEE EVERYTHING!', bye: 'I... blinked.', tip: 'Strike when the eye is open', blockHint: 'The eyelid is shut. Wait for it to open',
    build(b) {
        b.eye = b.prop((k) => { k.ball(1, 0xfff2e4, 0, 0, 0, 1, 1, 1, 0.3, 26); k.cyl(0.52, 0.6, 0.12, 0xff8a1f, 0, 0, 0.84, Math.PI / 2, 0, 0, 0.7, 26); k.ball(0.32, 0x0c0612, 0, 0, 0.86, 0.6, 1.2, 0.3); k.ball(0.1, 0xffffff, 0.22, 0.26, 0.96, 1, 1, 0.5, 1); for (let i = 0; i < 9; i++) { const a = i * 0.7; k.box(0.03, 0.5, 0.03, 0xe0405a, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.68, 0, 0, a - 1.57 + (i % 2) * 0.4, 0.2); } });
        const lid = () => b.prop((k) => { k.put(new THREE.SphereGeometry(1.08, 26, 12, 0, TAU, 0, Math.PI / 2), 0x6a3a86, 0, 0, 0, 0, 0, 0, 0.04); for (let i = 0; i < 7; i++) { const a = 0.5 + i * 0.36; k.cone(0.05, 0.42, INK, Math.cos(a) * 1.14, 0.02, Math.sin(a) * 1.14, Math.PI / 2, 0, -a + 1.57, 0, 5); } }); b.lids = [lid(), lid()];
        b.wear((k) => { for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475, h = 0.7 + (i % 2) * 0.25; k.cyl(0.07, 0.12, h, 0x4a2a5e, Math.sin(a) * 0.86, 0.45 + Math.cos(a) * 0.42 + h * 0.3, -0.1, 0, 0, -a * 0.75, 0, 7); k.ball(0.16, 0xfff2e4, Math.sin(a) * (0.86 + h * 0.42), 0.6 + Math.cos(a) * 0.45 + h * 0.62, -0.05, 1, 1, 1, 0.35, 9); k.ball(0.07, 0x0c0612, Math.sin(a) * (0.86 + h * 0.42), 0.6 + Math.cos(a) * 0.45 + h * 0.62, 0.1, 1, 1, 0.5, 0, 7); } }); b.op = 0; b.openT = 0; b.guard = true;
    },
    target(b, t) { const o = t.body; const live = o.core ? 4 : o.hp.findIndex((h, i) => h > 0 && i < 4); t.on = t.on && t.f === live && !b.guard; t.x = o.x; t.y = o.y + o.R * 0.08; t.z = o.z + o.R * 0.7; t.r = o.R * 0.5; },
    intro(b, u, dt, g) { b.x = 0; b.y = 11; b.z = lerp(-60, -26, u * u); b.b.ghost = clamp(1 - u * 2.4, 0, 1); b.op = u > 0.55 ? damp(b.op, 1, 9, dt) : 0; if (u > 0.55) once(b, 'i1', () => { g.audio.roar(0.5); g.gfx.flash(0.35, 4, 0xffa040); g.gfx.shake(0.7); }); if (u > 0.95) b.openT = 3; },
    tick(b, dt, g) {
        const o = b.b, a = o.at; if (b.phase === 'fight') { b.openT -= dt; if (b.openT < -1.3) b.openT = b.mad ? 4.4 : 3.6; b.guard = b.openT < 0; b.op = damp(b.op, b.guard ? 0 : 1, 13, dt); if (b.guard !== b.wasG) { b.wasG = b.guard; g.audio.blip(b.guard ? 160 : 620); } }
        if (!a) return; const s = a[6] * 0.6, cx = a[0] + Math.sin(a[4]) * a[6] * 0.62, cy = a[1] + a[6] * 0.08, cz = a[2] + a[6] * 0.62, e = b.eye, vis = o.ghost < 0.5 && b.z < 2;
        const yaw = Math.atan2(g.bx - cx, 14 - cz), pit = -Math.atan2(g.by - cy, 14 - cz); e.position.set(cx, cy, cz); e.scale.setScalar(s * (b.big || 1)); e.rotation.set(pit * 1.3, yaw * 1.3 + (b.spin || 0), 0); e.visible = vis;
        b.lids.forEach((m, i) => { const q = i ? 1 : -1; m.position.set(cx, cy, cz); m.scale.setScalar(s * (b.big || 1)); m.rotation.set(i ? Math.PI + lerp(0, 0.95, b.op) - 0.02 : -lerp(0, 0.95, b.op) + 0.02, 0, 0); m.visible = vis; if (q) m.rotation.z = a[5]; });
        if (b.op > 0.5) g.S.at(K.HALO, cx, cy, cz + 1, s * 2.2, s * 2.2, b.t * 0.2, 0.35, 0.17, 0.05, 0, 0.5);
    },
    lookAt(b) { return [b.x, b.y + b.R * 0.08, b.z + b.R * 1.2]; },
    gaze(b, g) { b.openT = Math.max(b.openT, 3); b.say(pick(['Look into my eye.', 'Do not look away.'])); const c = [1.4, 0.6, 0.15], s = g.bx > 0 ? 1 : -1, fr = () => this.lookAt(b); b.later(0.3, () => { g.lance(s * SP.fw, g.by, 1, 1.4, 0.85, c, { vx: -s * SP.fw * 1.05, from: fr }); if (b.mad) g.lance(clamp(g.bx, -SP.fw, SP.fw), SP.lo - 1.5, 1, 1.4, 0.85, [1.4, 0.3, 0.8], { vy: 3.6, from: fr }); }); return 1.7; },
    spot(b, g) { b.openT = Math.max(b.openT, 2.5); b.say('Stay in the light.'); g.audio.warn(); b.repeat(b.mad ? 5 : 3, 0.65, () => { const h = g.strike(g.bx, g.by, 1.3, 1, { follow: 5, dmg: 24, col: [1.4, 1.2, 0.4], fn: () => { g.audio.zap(); g.S.line(K.BEAM, ...this.lookAt(b), h.x, h.y, 0, 1.6, 1.4, 1.2, 0.5, 0, 3, 1); } }); }); return 1.6; },
    tears(b, g) { b.openT = Math.max(b.openT, 2.5); b.say('I am NOT crying!'); b.repeat(b.mad ? 22 : 15, 0.09, (i) => { const a = i * 2.4, r = Math.sqrt(i / 15) * 3; b.at(Math.cos(a) * r, Math.sin(a) * r, b.sp * 0.9, { r: 0.38, col: [0.4, 0.9, 1.5] }, this.lookAt(b)); }); return 0.6; },
    minions(b, g) { b.repeat(b.mad ? 5 : 3, 0.3, () => g.shoot(b.x + rand(-5, 5), b.y + rand(2, 5), b.z, rand(-6, 6), 4, 11, { r: 0.75, hp: 1, home: 1.6, dmg: 18, col: [1.3, 0.8, 0.5], draw: (s, r, k, S) => { b.eq.add(s.x, s.y, s.z, r, r, r, 0, Math.sin(s.t * 4) * 0.4, 0, 1, 1, 1, 1 - k, 0, 0.2); S.at(K.DOT, s.x, s.y, s.z - 0.3, r * 2 * k, r * 2 * k, 0, 0.3, 0.2, 0.1); } })); },
    moves: ['gaze', 'tears', 'minions', 'spot'], mad: ['spot', 'gaze', 'tears', 'minions'],
    endT: 3, noPops: true, boom: [0.6, 0.3, 0.8],
    defeat(b, t, dt, g) { b.settle(dt, 0, 10, -20, 3); b.openT = 9; b.spin = t < 1.6 ? t * t * 5 : 0; b.big = 1 + clamp(t / 1.6, 0, 1) * 0.55; b.op = t < 1.7 ? 1.25 : damp(b.op, 0, 16, dt); if (t > 1.7) once(b, 'd1', () => { g.audio.slide(500, 90, 0.5); g.audio.thunk(); g.ui.pop('BLINK', b.x, b.y + 8, b.z, '#ffd98a', 1.8); }); b.b.jit = t * 0.08; b.b.crack = clamp(t - 1.9, 0, 1); },
};
const eyeBuild = EYE.build; EYE.build = (b) => { eyeBuild(b); b.eq = b.ammo((k) => { k.ball(1, 0xfff2e4, 0, 0, 0, 1, 1, 1, 0.3); k.cyl(0.5, 0.58, 0.12, 0xff8a1f, 0, 0, 0.86, Math.PI / 2, 0, 0, 0.7, 16); k.ball(0.3, 0x0c0612, 0, 0, 0.9, 0.7, 1.1, 0.4); }, 8); };

const DARTH = {
    id: 'darth', name: 'Darth Pumpkin', title: 'He finds your lack of pie disturbing', face: FACE.darth, R: 4.1, col: [0.34, 0.26, 0.4], every: 2.1, tune: 2, voice: 0.45, quiet: true, introT: 3.2, tough: 0.9,
    hello: 'I am your FARMER.', quips: ['Impressive. Most impressive.', 'I find your lack of pie disturbing.', 'The spice is strong with this one.', 'Nooooooo!'], rage: 'You do not know the power of the DARK MEAT!', bye: 'Take this mask off. It is stuffy.', tip: 'His sword sends knives back. Wait until it drops', blockHint: 'Deflected! Hold your knives while the sword is up',
    build(b) {
        b.helm = b.prop(W.vader); b.saber = b.prop((k) => { k.cyl(0.2, 0.2, 1.7, 0x9a9aaa, 0, -0.9, 0, 0, 0, 0, 0.1, 10); k.cyl(0.24, 0.24, 0.3, INK, 0, -0.3, 0, 0, 0, 0, 0, 10); }); b.up = 0; b.sa = 0.6; b.ln = 0;
    },
    intro(b, u, dt, g) { once(b, 'i0', () => { g.audio.breath(); g.gfx.flash(0.2, 3, 0xff2020); }); b.x = 0; b.y = 9.8; b.z = lerp(-64, -26, clamp(u * 1.5, 0, 1)); if (Math.random() < dt * 34) smoke(g, rand(-9, 9), 1, -28, 1, [0.9, 0.9, 1], 2.4, 3); if (u > 0.68) { once(b, 'i1', () => { g.audio.slide(90, 420, 0.4, 0.3); g.audio.zap(); }); b.ln = damp(b.ln, 1, 9, dt); } },
    tick(b, dt, g) {
        const o = b.b, S = g.S; if (o.at && b.phase !== 'dying') { seat(b.helm, o); b.helm.visible = b.z < 3; }
        b.guard = b.phase === 'fight' && b.up > 0; if (b.up > 0) b.up -= dt; b.sa = damp(b.sa, b.up > 0 ? Math.sin(b.t * 16) * 1.3 : b.swT > 0 ? b.swA : 0.55, b.up > 0 ? 30 : 13, dt); if (b.swT > 0) b.swT -= dt;
        const hx = b.x + b.R * 1.15 * (b.up > 0 ? 0.35 : 1), hy = b.y - b.R * 0.55, hz = b.z + b.R * 1.15, L = 8.5 * b.ln, sx = Math.sin(b.sa), cx = Math.cos(b.sa), fl = 0.92 + Math.random() * 0.16;
        b.saber.position.set(hx, hy, hz); b.saber.rotation.z = -b.sa; b.saber.scale.setScalar(1.2); b.saber.visible = b.z < 3 && !b.noSab; if (b.ln > 0.05 && !b.noSab) { S.line(K.BEAM, hx, hy, hz, hx + sx * L, hy + cx * L, hz, 0.62 * fl, 1.6, 0.12, 0.12, 0, 0.5, 1.4); S.line(K.STREAK, hx, hy, hz, hx + sx * L, hy + cx * L, hz, 1.6 * fl, 0.6, 0.05, 0.05); }
        b.br = (b.br || 3) - dt; if (b.br <= 0 && b.phase === 'fight') { b.br = 4.6; g.audio.breath(); }
    },
    swing(b, g) { b.repeat(b.mad ? 4 : 3, 0.6, (i) => { const v = i % 2 === 0; b.swT = 0.3; b.swA = v ? -0.2 : 1.7; g.audio.whoosh(0); g.audio.slide(160, 90, 0.3, 0.2); g.bar(v ? 'v' : 'h', v ? clamp(g.bx, -SP.fw, SP.fw) : clamp(g.by, SP.lo, SP.hi), b.z + 5, 23, { half: 0.75, col: [1.6, 0.15, 0.15], dmg: 26 }); }); return 1.2; },
    parry(b, g) { b.up = 2; b.say(pick(['All too easy.', 'I sense a knife.'])); return 1.2; },
    onBlock(b, k) { const g = b.g; if ((b.dq || 0) < b.t) { b.dq = b.t + 0.28; b.at(rand(-0.9, 0.9), rand(-0.9, 0.9), b.sp * 1.05, { r: 0.34, col: [1.5, 0.25, 0.25] }, [k.x, k.y, b.z + b.R + 1.5]); } },
    force(b, g) { const s = pick([[0, 1], [0, -1], [1, 0], [-1, 0]]); b.say('Come to the dark side.'); g.audio.slide(70, 130, 1.8, 0.3); g.pull = [s[0] * 4.6, s[1] * 4]; b.later(1.9, () => { g.pull = null; }); b.repeat(6, 0.26, (i) => b.at(s[0] * 1.6 + rand(-1, 1), s[1] * 1.6 + rand(-1, 1), b.sp, { r: 0.7, hp: 1, dmg: 18, kind: 'seed', col: [0.6, 0.4, 0.8] }, [b.x + Math.cos(i * 2) * 8, 4 + (i % 3) * 5, b.z]), 0.2); for (let i = 0; i < 24; i++) b.later(i * 0.07, () => { const y = rand(SP.lo, SP.hi), x = rand(-SP.fw, SP.fw); g.fx.spawn({ k: K.DOT, x: x - s[0] * 3, y: y - s[1] * 3, z: rand(-8, 0), vx: s[0] * 12, vy: s[1] * 12, life: 0.4, s0: 0.3, s1: 0.1, r: 0.9, gg: 0.3, b: 1.2 }); }); return 0.9; },
    throwS(b, g) { b.say('Fetch.'); g.audio.whoosh(0); b.noSab = true; const s = g.bx > 0 ? 1 : -1; g.shoot(b.x + 4, b.y, b.z + 5, ...g.aimAt(b.x + 4, b.y, b.z + 5, b.sp * 0.95), { r: 1.35, home: 1.6, dmg: 28, col: [1.6, 0.2, 0.2], draw: (q, r, k, S) => { const a = q.t * 15 * s; S.line(K.BEAM, q.x - Math.cos(a) * 2.6, q.y - Math.sin(a) * 2.6, q.z, q.x + Math.cos(a) * 2.6, q.y + Math.sin(a) * 2.6, q.z, 0.5, 1.6 * k, 0.15 * k, 0.15 * k, 0, 0.5, 1.2 * k); S.at(K.HALO, q.x, q.y, q.z, 3.6, 3.6, a, 0.35 * k, 0.03, 0.03); } }); b.later(1.8, () => { b.noSab = false; }); },
    moves: ['swing', 'parry', 'force', 'swing', 'throwS'], mad: ['throwS', 'swing', 'force', 'parry', 'swing'],
    endT: 3.2, softEnd: true, noPops: true,
    defeat(b, t, dt, g) { const o = b.b, m = b.helm; b.settle(dt, 0, 9, -17, 4); if (t < 1) { seat(m, o); m.position.y += Math.max(0, t - 0.5) * 3; o.jit = 0.08; return; } b.noSab = true; once(b, 'd1', () => { b.hv = 15; g.audio.boing(1.2); g.audio.breath(); }); b.hv -= 16 * dt; m.position.y += b.hv * dt; m.position.x += 5 * dt; m.rotation.z -= 4 * dt; m.visible = m.position.y > -4; o.sc = damp(o.sc, 0.45, 5, dt); o.col[0] = damp(o.col[0], 1.0, 4, dt); o.col[1] = damp(o.col[1], 0.62, 4, dt); o.col[2] = damp(o.col[2], 0.5, 4, dt); o.sy = 1.15; if (t > 1.7) once(b, 'd2', () => { b.say('...Hi.'); g.audio.meow(); }); },
};

const DALEK = {
    id: 'dalek', name: 'The Pumpkin Dalek', short: 'Pumpkin Dalek', title: 'You will be julienned', face: FACE.dalek, R: 3.5, y: 9.4, col: [0.9, 0.52, 0.12], every: 2, tune: 3, voice: 1.1, introT: 2.7, tough: 0.78,
    hello: 'EX-CARVE-IN-ATE!', quips: ['MY VISION IS IMPAIRED!', 'DO NOT TOUCH THE PLUNGER!', 'EMERGENCY! SEEDS EXPOSED!', 'THIS UNIT WAS ON SALE!'], rage: 'EX-CARVE! EX-CARVE! EX-CARVE!', bye: 'STAIRS! STAIRS!', tip: 'A thin line means a beam is coming. Move off it',
    build(b) {
        b.wear((k) => { W.dalek(k); W.stalk(k); });
        b.st = b.prop((k) => { for (let i = 0; i < 6; i++) k.box(18, 1.3 * (i + 1), 2, i % 2 ? 0x7a7090 : 0x8e84a6, 0, 0.65 * (i + 1), -i * 2, 0, 0, 0, 0.04); }); b.st.position.set(0, -12, -27);
        const pl = b.ammo((k) => { k.cyl(0.12, 0.12, 2.6, 0xc8c8d8, 0, 0, -1.4, Math.PI / 2, 0, 0, 0.1, 8); k.cyl(0.8, 0.2, 0.7, 0xb02a20, 0, 0, 0.1, Math.PI / 2, 0, 0, 0.15, 18); }, 6); b.plq = pl;
    },
    intro(b, u, dt, g) { const st = Math.min(1, u * 1.35); b.x = Math.sin(st * 11) * 7 * (1 - st); b.y = 9.4; b.z = lerp(-95, -26, st); b.b.ry = Math.sin(u * 13) * 0.9 * (1 - u); if (Math.random() < dt * 9) g.audio.blip(rand(200, 900)); g.S.at(K.HALO, b.x, b.y - 9, b.z, 5, 2, 0, 0.2, 0.6, 1); },
    move(b, dt) { const st = Math.floor(b.mt / 2.1), W2 = Math.min(9, SP.fw * 1.5); b.x = damp(b.x, [-1, 0.5, 1, -0.5][st % 4] * W2, 2.6, dt); b.y = damp(b.y, 9.4 + [0, 2.5, -0.6, 1.4][st % 4], 2.6, dt); b.z = damp(b.z, -26 + [0, 5, -4, 6][(st + 1) % 4], 2.6, dt); b.b.ry = Math.sin(b.mt * 2.2) * 0.25; },
    tick(b, dt, g) { if (b.phase === 'fight') { g.S.at(K.HALO, b.x, b.y - b.R * 2.6, b.z, 4.5, 2.2, 0, 0.15, 0.55, 1); if (Math.random() < dt * 20) smoke(g, b.x + rand(-2, 2), Math.max(0.6, b.y - b.R * 2.8), b.z, 1, [0.4, 0.7, 1], 0.9, 5); } },
    eye(b) { return [b.x, b.y + b.R * 0.62, b.z + b.R * 1.7]; },
    beams(b, g) { b.say('EX-CARVE-IN-ATE!'); const n = b.mad ? 5 : 3; b.repeat(n, 0.48, (i) => { g.lance(clamp(g.bx + (i % 2 ? rand(-1.4, 1.4) : 0), -SP.fw, SP.fw), clamp(g.by + (i % 2 ? rand(-1.2, 1.2) : 0), SP.lo, SP.hi), 0.8, 0.3, 0.75, [0.35, 1.1, 1.5], { from: () => this.eye(b) }); g.audio.blip(1200); }); return 1.4; },
    plunge(b, g) { b.say(pick(['PLUNGE! PLUNGE!', 'YOU WILL BE UNCLOGGED!'])); b.repeat(b.mad ? 4 : 2, 0.5, () => { g.audio.boing(0.8); b.at(0, 0, b.sp * 1.1, { r: 0.95, hp: 3, home: 1, dmg: 22, col: [1.2, 0.4, 0.3], draw: (s, r, k, S) => { b.plq.add(s.x, s.y, s.z, r, r, r, Math.atan2(-s.vy, s.vz), Math.atan2(s.vx, s.vz), 0, 1, 1, 1, 1 - k, 0, 0.2); S.at(K.RING, s.x, s.y, s.z, r * 1.5, r * 1.5, 0, 0.5 * k, 0.2 * k, 0.15 * k, 0, 0.2); } }); }); },
    balls(b, g) { b.repeat(3, 0.4, () => { b.halo(5, 2, b.sp * 0.95, { r: 0.42, col: [1.2, 0.9, 0.4] }, rand(6)); g.audio.blip(300); }); },
    scan(b, g) { b.say('SCANNING FOR GRAVY!'); g.audio.warn(); const s = pick([-1, 1]); b.repeat(b.mad ? 3 : 2, 0.8, (i) => g.bar('v', s * (i % 2 ? -1 : 1) * SP.fw, b.z + 4, 19, { half: 0.8, move: -s * (i % 2 ? -1 : 1) * SP.fw * 0.75, col: [0.35, 1.1, 1.5] })); return 0.8; },
    moves: ['beams', 'plunge', 'balls', 'scan'], mad: ['beams', 'scan', 'plunge', 'beams', 'balls'],
    endT: 3.4, softEnd: true, noPops: true,
    defeat(b, t, dt, g) { // the one enemy it could never beat
        const o = b.b; b.st.position.y = damp(b.st.position.y, 0, 5, dt); o.hold = true; if (t < 2.1) { const n = Math.floor(t / 0.55), f = (t % 0.55) / 0.55; b.x = damp(b.x, 0, 4, dt); b.y = damp(b.y, 10.2, 5, dt); b.z = -18.5 - (f < 0.4 ? f * 5 : (1 - f) * 3.3); o.ry = 3.14 * clamp(t * 3, 0, 1) * 0.0; o.roll = f > 0.4 && f < 0.6 ? 0.12 : 0; if (n !== b.bn && n) { b.bn = n; g.audio.thunk(); g.gfx.addShake(0.35); g.ui.pop('BONK', b.x + rand(-3, 3), b.y + 5, b.z, '#5cf0ff', 1.2); } } else { const u = clamp((t - 2.1) / 0.6, 0, 1); o.roll = u * u * 1.6; b.y = lerp(10.2, 4, u * u); b.x = -u * 5; if (u >= 1) once(b, 'd1', () => { thud(g, b.x, b.z, 16, 1); g.audio.ding(2); g.audio.slide(700, 80, 0.9); }); }
    },
};

const MELON = {
    id: 'melon', name: 'The Melon Lord', title: 'He is not a pumpkin', face: FACE.melon, R: 4.5, col: [0.16, 0.56, 0.16], every: 2, tune: 1, voice: 0.9, introT: 2.8,
    hello: 'I am NOT a pumpkin.', quips: ['Respect the RIND!', 'That is my juicy side!', 'I am 92 percent water!', 'I said NOT a pumpkin!'], rage: 'I am the ONE IN A MELON!', bye: 'It was... a good... picnic.', tip: 'Stay in the gap when the slices close',
    build(b) {
        b.wear((k) => { W.lord(k); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.31; k.put(new THREE.TorusGeometry(0.93, 0.05, 4, 16, 2.3), 0x0c3a16, 0, 0, 0, 0, a, 0.42, 0, 1, 0.86, 1); } });
        const sd = b.ammo((k) => { k.ball(1, 0x1a1016, 0, 0, 0, 0.62, 0.95, 0.4, 0.1); k.ball(0.3, 0xffffff, 0.18, 0.35, 0.34, 0.6, 1, 0.4, 0.7, 7); }, 50); b.seed = { r: 0.36, col: [1.2, 0.35, 0.4], draw: (s, r, k, S) => { sd.add(s.x, s.y, s.z, r * 1.7, r * 1.7, r * 1.7, 0, 0, s.t * 7, 1, 1, 1, 1 - k, 0, 0.1); S.at(K.DOT, s.x, s.y, s.z - 0.3, r * 4 * k, r * 4 * k, 0, 0.9, 0.22, 0.28); } };
        const ml = b.ammo((k) => { k.ball(1, 0x2f8a34, 0, 0, 0, 1, 1, 1, 0.08, 18); for (let i = 0; i < 5; i++) k.ring(1, 0.06, 0x0c3a16, 0, 0, 0, 0, (i / 5) * Math.PI, 0, 0); }, 8); b.roll = { r: 1.05, hp: 3, dmg: 24, bounce: 10, col: [0.4, 1, 0.3], draw: (s, r, k) => ml.add(s.x, s.y, s.z, r, r, r, s.t * 7, 0, 0, 1, 1, 1, 1 - k, 0, 0.05) };
        b.ants = b.ammo((k) => { k.ball(0.34, 0x2a1210, 0, 0.5, -0.6, 1, 0.8, 1.3, 0.05); k.ball(0.24, 0x2a1210, 0, 0.5, 0, 1, 1, 1, 0.05); k.ball(0.3, 0x2a1210, 0, 0.55, 0.5, 1, 1, 1, 0.05); for (const s of [-1, 1]) { for (const z of [-0.3, 0, 0.3]) k.cyl(0.04, 0.04, 0.8, 0x2a1210, s * 0.35, 0.28, z, 0, 0, s * 0.8, 0, 4); k.ball(0.09, 0xffffff, s * 0.14, 0.68, 0.74, 1, 1, 1, 0.6, 6); } }, 14);
        b.half = [-1, 1].map((s) => { const m = b.prop((k) => { k.put(new THREE.SphereGeometry(4.6, 26, 12, 0, TAU, 0, Math.PI / 2), 0x2f8a34, 0, 0, 0, 0, 0, s * Math.PI / 2, 0.05); k.cyl(4.55, 4.55, 0.1, 0xeaffd0, s * -0.02, 0, 0, 0, 0, Math.PI / 2, 0.25, 30); k.cyl(4.1, 4.1, 0.2, 0xff4a5a, s * 0.03, 0, 0, 0, 0, Math.PI / 2, 0.35, 30); for (let i = 0; i < 14; i++) k.ball(0.22, INK, s * 0.14, Math.sin(i * 2.4) * (1 + (i % 3)), Math.cos(i * 2.4) * (1 + (i % 3)), 0.5, 1.4, 0.8, 0, 6); }); m.visible = false; return m; });
    },
    intro(b, u, dt, g) { b.z = lerp(-105, -26, u); b.y = lerp(4.2, 10, u ** 3); b.x = Math.sin(u * 7) * 5 * (1 - u); b.b.roll = -u * 14 * (1 - u); g.gfx.addShake(dt * (1 - u)); if (Math.random() < dt * 22) smoke(g, b.x + rand(-3, 3), 0.8, b.z, 1, [0.5, 0.8, 0.4], 1.3, 5); },
    tick(b, dt, g) { const c = b.crush; if (c) { c.t += dt; const u = clamp(c.t / c.d, 0, 1); b.half.forEach((m, i) => { const s = i ? 1 : -1; m.visible = true; const z = lerp(-22, 9, u), D = Math.max(0, -z), k = u < 0.55 ? 1 - (1 - u / 0.55) ** 2 : 1, off = lerp(14, c.gap, k); m.position.set((c.x + s * off) * (1 + SP.ax * D), c.y, z); m.scale.setScalar(z > 1 ? Math.max(0.01, 1 - (z - 1) / 6) : 1); }); if (!c.hit && lerp(-22, 9, u) >= 0) { c.hit = true; g.audio.whoosh(0); g.gfx.addShake(0.4); if (Math.abs(g.bx - c.x) > c.gap - 0.2) g.hurt(28); } if (u >= 1) { b.crush = null; b.half.forEach((m) => { m.visible = false; }); } else { const a = 0.4 + 0.3 * Math.sin(c.t * 20); for (const s of [-1, 1]) if (!c.hit) g.S.line(K.STREAK, c.x + s * c.gap, SP.lo - 2, 0, c.x + s * c.gap, SP.hi + 2, 0, 0.3, 1.2 * a, 0.35 * a, 0.4 * a); } } },
    spit(b, g) { b.repeat(b.mad ? 4 : 3, 0.36, () => { b.b.kick = 0.9; g.audio.tat(2); for (let i = 0; i < 5; i++) b.at(rand(-1.9, 1.9), rand(-1.5, 1.5), b.sp * rand(0.9, 1.15), b.seed); }); },
    bowl(b, g) { b.say(pick(['Strike!', 'Roll out, my melons!'])); b.repeat(b.mad ? 5 : 3, 0.4, () => { const T = 26 / 15; g.shoot(b.mx + rand(-3, 3), 2, b.mz, (g.bx + rand(-1.4, 1.4) - b.mx) / T, 1, 15, { ...b.roll, g: 25 }); g.audio.thunk(); }); },
    slices(b, g) { b.say('FRUIT SALAD!'); g.audio.warn(); b.crush = { t: 0, d: 2.1, x: clamp(g.bx + pick([-1, 1]) * rand(1, 2), -SP.fw + 1.5, SP.fw - 1.5), y: mid() + 1, gap: 1.5 }; return 1.3; },
    spray(b, g) { const n = b.mad ? 28 : 20; b.repeat(n, 0.07, (i) => b.at(Math.sin(i * 0.42) * 3.6, Math.sin(i * 0.77) * 2.4, b.sp, b.seed)); return 0.7; },
    moves: ['spit', 'slices', 'bowl', 'spray'], mad: ['slices', 'spit', 'spray', 'bowl', 'slices'],
    endT: 3.4, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { // it was a picnic, and ants come to picnics
        const o = b.b; o.hold = true; b.half.forEach((m) => { m.visible = false; }); if (!b.f0) { b.f0 = [b.x, b.y]; b.v = 0; } if (t < 0.9) { b.v += 26 * dt; b.y = Math.max(5.1, b.y - b.v * dt); b.z = damp(b.z, -17, 3, dt); o.roll = Math.sin(t * 9) * 0.2; if (b.y <= 5.1) once(b, 'd1', () => { thud(g, b.x, b.z, 14, 1); }); } else { once(b, 'd2', () => { g.ui.pop('PICNIC!', b.x, b.y + 6, b.z, '#c8ff8a', 1.7); }); const u = t - 0.9; b.x += (1 + u * 5) * dt; b.y = 5.3 + Math.abs(Math.sin(t * 14)) * 0.25; o.roll = Math.sin(t * 14) * 0.06; if (Math.random() < dt * 11) g.audio.blip(rand(1200, 1700)); }
        const k = clamp((t - 0.5) * 2, 0, 1); for (let i = 0; i < 12; i++) b.ants.add(lerp(i % 2 ? 24 : -24, b.x + ((i % 6) - 2.5) * 1.35, k), 0.1 + Math.abs(Math.sin(t * 16 + i)) * 0.2, b.z + (i < 6 ? 2.6 : 0.3), 1.25, 1.25, 1.25, 0, 1.57, Math.sin(t * 18 + i) * 0.12);
    },
};

const PINK = [[1.5, 0.4, 0.9], [1.5, 0.8, 1.2], [1, 0.5, 1.5], [1.5, 1.1, 0.5]];
const ARELLA = {
    id: 'arella', name: 'Arella the Final Boss', short: 'Arella', title: 'She has been practising', face: FACE.arella, R: 4.2, col: [1.25, 0.32, 0.62], every: 1.9, tune: 1, voice: 2, introT: 3, tough: 0.85,
    hello: 'I am the FINAL boss. I said so.', quips: ['You messed up my GLITTER!', 'No fair! Time out!', 'You are not invited to my party!', 'I am telling!'], rage: 'MORE! GLITTER!', bye: 'Okay, but I get to do a dance.', tip: 'She teleports. Follow the glitter',
    build(b) {
        b.wear(W.tiara);
        const h = b.ammo((k) => { for (const s of [-1, 1]) k.ball(0.6, 0xff5aa0, s * 0.4, 0.3, 0, 1, 1, 0.6, 0.55, 12); k.cone(0.92, 1.25, 0xff5aa0, 0, -0.5, 0, Math.PI, 0, 0, 0.55, 12); }, 24); b.heart = { r: 0.6, hp: 1, home: 1.2, dmg: 18, col: [1.5, 0.4, 0.8], draw: (s, r, k, S) => { const q = r * (1 + Math.sin(s.t * 12) * 0.1); h.add(s.x, s.y, s.z, q, q, q * 0.6, 0, Math.sin(s.t * 4) * 0.6, 0, 1, 1, 1, 1 - k, 0, 0.3); S.at(K.DOT, s.x, s.y, s.z - 0.4, r * 2.6 * k, r * 2.6 * k, 0, 0.6, 0.12, 0.35); } };
        b.ball = b.prop((k) => { k.ball(1, 0xb8b8d8, 0, 0, 0, 1, 1, 1, 0.2, 16); for (let i = 0; i < 110; i++) { const y = 1 - (2 * (i + 0.5)) / 110, r = Math.sqrt(1 - y * y), a = i * 2.39996; k.put(new THREE.BoxGeometry(0.15, 0.15, 0.04), i % 4 ? 0xffffff : 0xff8ad0, Math.cos(a) * r, y, Math.sin(a) * r, 0, Math.atan2(Math.cos(a), Math.sin(a)), 0, i % 3 ? 0.35 : 0.9); } k.cyl(0.04, 0.04, 14, 0xd8d8e8, 0, 8, 0); }); b.ball.position.set(0, 40, -24); b.ball.scale.setScalar(2.2); b.size = 1; b.cool = 0;
    },
    glit(b, n = 12, v = 7) { confetti(b.g, b.x, b.y, b.z + 2, n, v, PINK); },
    intro(b, u, dt, g) { b.x = Math.sin(u * 14) * 9 * (1 - u); b.y = 10 + Math.cos(u * 14) * 5 * (1 - u); b.z = lerp(-60, -25, u); b.b.sc = lerp(0.1, 1, u); if (Math.random() < dt * 24) this.glit(b, 2, 5); if (Math.random() < dt * 9) g.audio.blip(800 + rand(1200)); },
    tick(b, dt, g) { if (b.phase !== 'fight') return; b.cool -= dt; b.b.R = damp(b.b.R, 4.2 * b.size, 6, dt); if (Math.random() < dt * 14) this.glit(b, 1, 3); if (b.pf > 0) { b.pf -= dt; b.b.ghost = b.pf > 0.18 ? 1 : 0; } else b.b.ghost = 0; },
    onHurt(b) { if (b.cool > 0 || b.path) return; b.took = (b.took || 0) + 1; if (b.took > (b.mad ? 11 : 15)) { b.took = 0; this.hop(b); } },
    hop(b) { const g = b.g; b.cool = 2.2; this.glit(b, 16, 9); g.audio.ding(1); b.pf = 0.45; b.later(0.3, () => { b.x = clamp(-Math.sign(b.x || 1) * rand(2, SP.fw * 1.6), -9, 9); b.y = rand(6, 13); b.z = pick([-18, -25, -32]); b.home = { x: 0, y: rand(8, 12), z: b.z }; b.mt = Math.random() * 9; this.glit(b, 14, 8); if (Math.random() < 0.4) b.say(pick(['Missed me!', 'Over here!', 'Too slow!'])); }); },
    hearts(b, g) { b.repeat(b.mad ? 6 : 4, 0.24, (i) => { g.shoot(b.x + Math.cos(i * 1.6) * 3, b.y + Math.sin(i * 1.6) * 2, b.z + 3, Math.cos(i * 1.6) * 7, Math.sin(i * 1.6) * 6, 12, b.heart); g.audio.blip(700 + i * 90); }); },
    disco(b, g) { b.say('Dance floor!'); const nx = 3, ny = 3, col = PINK, safe = [(Math.random() * 3) | 0, (Math.random() * 3) | 0], rounds = b.mad ? 3 : 2, w = Math.min(SP.fw * 0.72, 3.5); for (let q = 0; q < rounds; q++) b.later(q * 1.15, () => { g.audio.warn(); const sx = (safe[0] + q) % 3, sy = (safe[1] + q * 2) % 3; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (!(i === sx && j === sy)) g.strike((i - 1) * w, mid() + (j - 1) * 2.5, 1.15, 1.1, { wide: 1.35, dmg: 22, col: col[(i + j + q) % 4], fn: (h) => { g.fx.ring(h.x, h.y, 0, 2.4, 0.3, ...h.col); if (i + j === 2) g.audio.burst(q * 3 + i, 0.8); } }); else g.strike((i - 1) * w, mid() + (j - 1) * 2.5, 1.1, 1.1, { wide: 1.1, dmg: 0, col: [0.3, 1.8, 0.6] }); }); return rounds * 1.15 - 0.3; },
    twirl(b, g) { b.size = b.size > 1 ? 0.75 : 1.3; b.b.kick = 1.5; g.audio.slide(b.size > 1 ? 300 : 900, b.size > 1 ? 900 : 300, 0.4, 0.15); b.say(b.size > 1 ? 'I am BIG now!' : 'I am teeny tiny!'); const n = b.mad ? 26 : 18; b.repeat(n, 0.075, (i) => { const a = i * 0.8; b.b.roll = Math.sin(i * 0.6) * 0.5; for (const s of [0, TAU / 3, (2 * TAU) / 3]) if ((i + Math.round(s)) % 2 === 0) b.at(Math.cos(a * 0.5 + s) * (1.2 + (i / n) * 3), Math.sin(a * 0.5 + s) * (1.2 + (i / n) * 3), b.sp * 0.85, { r: 0.34, col: PINK[i % 4] }); }, 0.4); return 1.3; },
    moves: ['hearts', 'disco', 'twirl', 'hearts'], mad: ['twirl', 'disco', 'hearts', 'disco'],
    endT: 3.8, softEnd: true, noPops: true,
    defeat(b, t, dt, g) { const o = b.b, m = b.ball; o.R = damp(o.R, 3.8, 5, dt); b.settle(dt, Math.sin(t * 5) * 3, 6.5 + Math.abs(Math.sin(t * 7.5)) * 2.4, -19, 6); o.hold = true; o.roll = Math.sin(t * 7.5) * 0.4; if (t > 2.4) o.ry = Math.sin(t * 9) * 1.4; m.position.set(0, lerp(38, 18, clamp(t * 1.4, 0, 1)), -22); m.rotation.y = t * 2.4; for (let i = 0; i < 12; i++) { const a = i * 0.524 + t * 1.4, c = PINK[i % 4], L = 30; g.S.line(K.BEAM, 0, m.position.y, -21, Math.cos(a) * L, m.position.y + Math.sin(a) * L, -8, 0.9, c[0] * 0.35, c[1] * 0.35, c[2] * 0.35, 0, 0.4, 0.05); } const n = Math.floor(t / 0.42); if (n !== b.dn) { b.dn = n; confetti(g, rand(-8, 8), rand(9, 17), -18, 16, 9); g.audio.burst(n % 9, 0.8); } if (t > 0.6) once(b, 'd1', () => g.audio.fanfare()); },
};

const NAMES = [['The Moon', [1.5, 1.38, 1.08]], ['The Blood Moon', [1.5, 0.45, 0.28]], ['The Blue Moon', [0.65, 0.98, 1.6]]];
export const MOON = {
    id: 'moon', name: 'The Moon', title: 'Look up', face: FACE.moon, R: 6.2, y: 12, z: -31, col: [1, 0.92, 0.72], every: 2, tune: 4, voice: 0.5, introT: 3.6, tough: 0.9,
    hello: 'I watched you all night.', quips: ['Ow. My sea!', 'No dawn for you!', 'I pull the tides!', 'Stay in the DARK!'], rage: 'THERE IS NO MORNING!', bye: 'Oh. It is... beautiful.', tip: 'One last cut until morning',
    build(b, g) {
        const [n, c] = NAMES[b.night % 3]; b.b.col = c.slice(); g.ui.bossName(n); g.world.moonOnTarget = 0; b.tone = b.night % 3 === 1 ? [1.5, 0.35, 0.2] : [0.55, 0.85, 1.4];
        b.wear((k) => { for (const [x, y, r] of [[-0.62, 0.5, 0.17], [0.2, 0.62, 0.12], [0.72, -0.2, 0.14], [-0.66, -0.36, 0.11], [0.45, -0.58, 0.1]]) { const z = Math.sqrt(Math.max(0, 1 - x * x - (y / 0.86) ** 2)) * 0.96; k.ring(r, 0.035, 0xb8a888, x, y, z, -y * 1.1, x * 1.1, 0, 0.1, 18); } });
        b.cap = b.prop((k) => { k.cone(0.62, 1.1, 0x5a6ae0, 0, 0.5, 0, 0, 0, -0.25, 0.15, 18); k.ring(0.6, 0.14, 0xfff4e6, 0, 0.02, 0, Math.PI / 2, 0, 0, 0.25); k.ball(0.2, 0xfff4e6, 0.2, 1.08, 0, 1, 1, 1, 0.3); for (let i = 0; i < 5; i++) k.ball(0.07, 0xffe28a, Math.cos(i * 1.3) * 0.42, 0.25 + (i % 3) * 0.16, Math.sin(i * 1.3 + 0.8) * 0.42, 1, 1, 1, 0.9, 6); }); b.cap.visible = false;
    },
    intro(b, u, dt, g) { const k = u * u * (3 - 2 * u); b.x = lerp(6, 0, k); b.y = lerp(38, 12, k); b.z = lerp(-118, -31, k); g.gfx.addShake(dt * u); g.S.at(K.HALO, b.x, b.y, b.z - 3, 16, 16, u, 0.4 * u, 0.36 * u, 0.3 * u, 0, 0.6); if (u > 0.3) once(b, 'i1', () => g.audio.roar(0.4)); },
    move(b, dt) { b.roam(dt, 0.4, 0.8, 1.8); },
    tick(b, dt, g) { const S = g.S, T = b.tone; if (b.phase !== 'dying') S.at(K.HALO, b.x, b.y, b.z - 4, b.b.R * 2.5, b.b.R * 2.5, b.t * 0.03, 0.22, 0.2, 0.18, 0, 0.6); const p = g.pull; if (p && b.phase === 'fight') for (let i = 0; i < 2; i++) { const x = rand(-SP.fw, SP.fw), y = rand(SP.lo, SP.hi), z = rand(-16, 0); S.line(K.STREAK, x - p[0] * 0.6, y - p[1] * 0.6, z, x, y, z, 0.22, T[0] * 0.5, T[1] * 0.5, T[2] * 0.5); } },
    meteors(b, g) { b.repeat(4 + (b.mad ? 3 : 0), 0.3, () => { b.at(rand(-1.5, 1.5), rand(-1.2, 1.2), b.sp * 0.85, { kind: 'seed', r: 0.8, hp: 2, home: 1.4, dmg: 22, col: [0.9, 0.8, 0.6] }, [b.x + rand(-9, 9), b.y + rand(-1, 8), b.z]); g.audio.throwKnife(true); }); return 0.4; },
    spiral(b, g) { const n = b.mad ? 30 : 22; b.repeat(n, 0.08, (i) => { const a = i * 0.46, r = 0.7 + (i / n) * 3.4; for (const s of [0, Math.PI]) b.at(Math.cos(a + s) * r, Math.sin(a + s) * r, b.sp * 0.85, { r: 0.36, col: b.tone }); }); return 1; },
    sweep(b, g) { const s = g.bx > 0 ? 1 : -1, fr = () => [b.x, b.y, b.z + b.R]; b.say('Moonlight!'); g.audio.warn(); g.lance(s * (SP.fw + 0.3), g.by, 1, 1.4, 0.95, b.tone, { vx: -s * SP.fw * 1.1, from: fr }); if (b.mad) b.later(1, () => g.lance(-s * (SP.fw + 0.3), clamp(g.by + pick([-2.6, 2.6]), SP.lo, SP.hi), 1, 1.4, 0.95, b.tone, { vx: s * SP.fw * 1.1, from: fr })); return 1.7; },
    tide(b, g) { b.say('Feel the tide!'); g.audio.slide(60, 110, 2.4, 0.3); const s = g.bx > 0 ? -1 : 1, up = Math.random() < 0.5; g.pull = up ? [0, g.by > mid() ? -3.8 : 3.8] : [s * 4.4, 0]; b.later(2.5, () => { g.pull = null; }); b.repeat(8, 0.28, () => b.to(rand(-SP.fw, SP.fw), rand(SP.lo, SP.hi), b.sp * 0.85, { r: 0.42, col: b.tone }), 0.2); return 1.4; },
    phases(b, g) { b.say('Waxing!'); g.audio.warn(); b.repeat(b.mad ? 4 : 3, 0.62, (i) => { const c = i % 2 ? 1 : -1; g.bar('v', c * SP.fw * 0.56, b.z + 6, 20, { half: SP.fw * 0.46, col: b.tone, dmg: 24 }); }); return 1.4; },
    stars(b, g) { b.wall(b.sp * 0.75, { r: 0.42, col: b.tone }, 1.9); if (b.mad) b.later(0.95, () => b.wall(b.sp * 0.75, { r: 0.42, col: b.tone }, 1.9)); return 0.8; },
    moves: ['meteors', 'spiral', 'sweep', 'tide', 'phases', 'stars'], mad: ['stars', 'sweep', 'spiral', 'phases', 'tide', 'meteors'],
    onCut(b, o) { b.x += rand(-1, 1); }, endT: 4.2, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { // it has never stayed up late enough to see one
        const o = b.b, u = clamp(t / 3.8, 0, 1); once(b, 'd0', () => { g.world.setHour(5); g.audio.duckTarget = 0.3; }); o.hold = true; b.x = damp(b.x, -1.5, 1.2, dt); b.y = damp(b.y, t < 2 ? 12 : -9, t < 2 ? 1.2 : 0.65, dt); b.z = damp(b.z, -34, 1, dt); o.roll = Math.sin(t * 1.3) * 0.14 - u * 0.15; if (o.at && t > 1.5) { const a = o.at, h = a[6] * 0.78; once(b, 'd1', () => { g.audio.boing(1.3); }); b.cap.visible = true; b.cap.position.set(a[0] - Math.sin(a[5]) * h, a[1] + Math.cos(a[5]) * h, a[2]); b.cap.rotation.set(a[3], a[4], a[5]); b.cap.scale.setScalar(a[6] * Math.min(1, (t - 1.5) * 5)); }
        const n = Math.floor((t - 2) / 0.6); if (t > 2 && n !== b.zz) { b.zz = n; g.ui.pop('Z' + 'Z'.repeat(n), b.x + 5 + n, b.y + 6 + n, b.z, '#c8d8ff', 1 + n * 0.25); g.audio.tone('sine', 160, 95, 0.55, 0.2, { a: 0.2 }); }
    },
};
export const MORE = [LIB, COUNT, KING, CINDER, PAD, EYE, DARTH, DALEK, MELON, ARELLA];
