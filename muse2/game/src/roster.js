// Who shows up tonight. Eleven of the twenty-two bosses live here, the rest in roster2.js.
import { SP, rand, clamp, lerp, damp, pick } from './gfx.js';
import { K } from './fx.js';
import { FACE } from './pumpkins.js';
import { W } from './kit.js';
import { MORE, MOON } from './roster2.js';
const smoothEdge = (t) => { const u = Math.max(0, Math.min(1, Math.min(6.5 - t, t - 2.5) * 0.9)); return u * u * (3 - 2 * u); };

const TAU = Math.PI * 2;
const mid = () => (SP.lo + SP.hi) / 2;
export const smoke = (g, x, y, z, n, c = [0.9, 0.9, 0.95], s = 1.6, v = 5) => { for (let i = 0; i < n; i++) g.fx.spawn({ k: K.SMOKE, x: x + rand(-1, 1), y: y + rand(-1, 1), z, vx: rand(-v, v), vy: rand(-v * 0.3, v), vz: rand(-2, 3), life: rand(0.6, 1.4), s0: s, s1: s * 2.6, r: c[0] * 0.6, gg: c[1] * 0.6, b: c[2] * 0.6, a: 0.7, cover: 0.5, drag: 1.5, rot: rand(6), keep: i < 4 }); };
const CONF = [[1.3, 0.3, 0.6], [0.3, 1.1, 1.3], [1.3, 1.0, 0.2], [0.4, 1.3, 0.5], [0.9, 0.4, 1.4]];
export const confetti = (g, x, y, z, n = 30, v = 9) => { for (let i = 0; i < n; i++) { const c = pick(CONF); g.fx.spawn({ k: K.STAR, x, y, z, vx: rand(-v, v), vy: rand(0, v * 1.4), vz: rand(-3, 6), g: -9, drag: 0.6, life: rand(1, 2.2), s0: 0.5, s1: 0.25, r: c[0], gg: c[1], b: c[2], vr: rand(-8, 8), keep: i < 12 }); } };
export const thud = (g, x, z, s = 8, a = 0.6) => { g.audio.thunk(); g.audio.bounce(); g.gfx.shake(a); g.fx.ring(x, 0.6, z, s, 0.5, 0.8, 0.6, 0.5, 0.1); smoke(g, x, 0.8, z, 5, [0.6, 0.5, 0.7], 1.4, 7); };
const stars = (b, o, n = 5) => { const g = b.g; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + b.t * 4; g.S.at(K.STAR, o.x + Math.cos(a) * o.R * 0.9, o.y + o.R * 1.05 + Math.sin(a * 2) * 0.3, o.z + Math.sin(a) * o.R * 0.9, 1.1, 1.1, a, 1.4, 1.2, 0.4); } };
const drawer = (q, rgb = [1, 1, 1], glow = 0.15, spin = 2) => (s, r, k) => q.add(s.x, s.y, s.z, r, r, r, s.rot * spin, s.rot * spin * 0.6, 0, rgb[0], rgb[1], rgb[2], 1 - k, 0, glow);

const HERE = [
    {
        id: 'leboss', name: 'LeBoss James', title: 'Tip-off', face: FACE.leboss, R: 4.3, col: [0.95, 0.4, 0.1], every: 2.2, tune: 1, introT: 3,
        hello: 'I am taking my talents to YOUR patch.', quips: ['Ref! REF!', 'That was a flop!', 'Travelling? ME?', 'Hey, not the beard!'], rage: 'Not four! Not five! Not SIX!', bye: 'Nothing but... net.', tip: 'Cut his basketballs and send them back!',
        build(b) {
            b.wear(W.headband);
            b.balls = b.ammo((k) => { k.ball(1, 0xe0651c, 0, 0, 0, 1, 1, 1, 0.1, 16); k.ring(1, 0.035, 0x1a0d08, 0, 0, 0); k.ring(1, 0.035, 0x1a0d08, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) k.ring(0.86, 0.035, 0x1a0d08, s * 0.5, 0, 0, 0, Math.PI / 2); }, 16);
            b.hoop = b.prop((k) => { k.box(3.4, 2.3, 0.12, 0x5a5a86, 0, 1.2, -0.9, 0, 0, 0, 0.12); k.box(1.2, 0.08, 0.05, 0xff5030, 0, 1.5, -0.8, 0, 0, 0, 0.6); k.box(1.2, 0.08, 0.05, 0xff5030, 0, 0.7, -0.8, 0, 0, 0, 0.6); for (const s of [-1, 1]) k.box(0.08, 0.88, 0.05, 0xff5030, s * 0.56, 1.1, -0.8, 0, 0, 0, 0.6); k.ring(0.85, 0.07, 0xff6a2a, 0, 0.2, 0, Math.PI / 2, 0, 0, 0.6); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.cyl(0.02, 0.02, 1.15, 0xffffff, Math.cos(a) * 0.7, -0.35, Math.sin(a) * 0.7, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3, 0.5, 4); } k.cyl(0.13, 0.16, 9, 0x3a3448, 0, -3.4, -1.3); });
            b.hoop.scale.setScalar(2.3); b.hoop.position.set(0, 40, -40);
            const dr = drawer(b.balls); b.ball = { r: 0.85, hp: 99, back: 1, dmg: 20, draw: dr, col: [1, 0.5, 0.2] };
        },
        intro(b, u, dt, g) {
            const n = 4, p = u * n, i = Math.floor(p), f = p - i;
            b.x = Math.sin(u * 5) * 6 * (1 - u); b.z = lerp(-95, -26, u); b.y = b.R * 0.9 + Math.abs(Math.sin(f * Math.PI)) * (12 - u * 4) + u * 4; b.b.roll = -u * 9 * (1 - u);
            if (i !== b.hop && i < n) { b.hop = i; if (i) { thud(g, b.x, b.z, 9, 0.5); g.audio.boing(0.7); } }
            b.hoop.position.y = lerp(44, 15.5, clamp(u * 1.6 - 0.5, 0, 1));
            if (u > 0.94 && !b.chalk) { b.chalk = 1; for (const s of [-1, 1]) smoke(g, b.x + s * 5, b.y + 5, b.z + 3, 12, [1.4, 1.4, 1.5], 1.2, 8); g.audio.cackle(); }
        },
        tick(b, dt) { if (b.phase !== 'dying') b.hoop.position.x = damp(b.hoop.position.x, -b.x * 0.4, 1, dt); },
        pass(b) { b.repeat(b.mad ? 4 : 3, 0.42, () => { const g = b.g, T = 26 / 16; g.shoot(b.mx, b.my, b.mz, (g.bx + rand(-1.5, 1.5) - b.mx) / T, 1, 16, { ...b.ball, g: 24, bounce: 12 }); g.audio.boing(0.8); b.b.kick = 0.7; }); },
        three(b, g) { b.say(pick(['For three!', 'Bang!', 'Curry who?'])); b.repeat(2 + (b.slot > 2 ? 1 : 0), 0.5, () => { const x = clamp(g.bx + rand(-0.6, 0.6), -SP.fw, SP.fw), y = g.by; g.strike(x, y, 1.25, 2, { dmg: 0, col: [1.3, 0.6, 0.15] }); b.lob(x, y, 2, { ...b.ball, g: 19 }); g.audio.boing(1.2); }); return 0.6; },
        dunk(b, g) {
            g.audio.warn(); g.audio.slide(200, 900, 0.6); b.go(g.bx * 1.5, 27, -17, 0.65, () => b.go(g.bx * 1.4, 4.6, -11, 0.32, () => {
                thud(g, b.x, b.z, 14, 1); g.audio.zap(); b.say('BOOMSHAKALAKA!');
                g.bar('h', SP.lo + 0.5, -10, 19, { half: 1.35, col: [1.2, 0.5, 0.15] });
                b.go(b.home.x, b.home.y, b.home.z, 0.9);
            }, 'in'), 'out'); return 1.5;
        },
        onReturn(b) { if (Math.random() < 0.6) b.say(pick(['Goaltending!', 'My own ball?!', 'Who taught you THAT?'])); },
        moves: ['pass', 'three', 'pass', 'dunk'], mad: ['dunk', 'pass', 'three', 'pass', 'dunk'],
        endT: 2.5, softEnd: true, noPops: true,
        defeat(b, t, dt, g) { // dunks himself
            const h = b.hoop.position, o = b.b;
            if (t < 1.1) { const u = t / 1.1; if (!b.f0) { b.f0 = [b.x, b.y, b.z]; g.audio.slide(220, 1100, 1); } b.x = lerp(b.f0[0], h.x, u); b.z = lerp(b.f0[2], h.z, u); b.y = lerp(b.f0[1], h.y + 6, u) + Math.sin(u * 3.14) * 5; o.sc = lerp(1, 0.42, u); o.roll = u * 12; o.hold = true; } else {
                const u = t - 1.1; b.y = h.y + 6 - u * u * 24; o.sc = 0.42; o.hold = true;
                if (!b.sw && b.y < h.y) { b.sw = 1; g.audio.shush(); g.audio.ding(3); g.ui.pop('SWISH!', h.x, h.y - 2, h.z, '#ffd23a', 2); confetti(g, h.x, h.y, h.z + 2, 50, 12); }
                b.y = Math.max(b.y, 2);
            }
        },
    },
    {
        id: 'hog', name: 'Boss Hog', title: 'Old money', face: FACE.hog, R: 4.5, col: [1.05, 0.5, 0.56], every: 2.2, tune: 2, voice: 1.3, introT: 3,
        hello: 'Do you know what I am WORTH?', quips: ['My good monocle!', 'I shall speak to my piggy banker!', 'How uncouth!', 'This suit is RENTED!'], rage: 'This little piggy is going to MARKET!', bye: 'Wee wee wee...', tip: 'When he charges, slip aside. Then he is dizzy!',
        build(b) {
            b.wear(W.hog); b.hat = b.prop(W.tophat);
            const coin = b.ammo((k) => { k.cyl(1, 1, 0.22, 0xffc53a, 0, 0, 0, Math.PI / 2, 0, 0, 0.45, 20); k.cyl(0.72, 0.72, 0.26, 0xffe28a, 0, 0, 0, Math.PI / 2, 0, 0, 0.6, 20); k.box(0.16, 0.8, 0.3, 0xd8901a, 0, 0, 0, 0, 0, 0, 0.3); }, 40);
            b.coin = { r: 0.5, col: [1, 0.75, 0.2], draw: (s, r, k) => coin.add(s.x, s.y, s.z, r, r, r, 0, s.rot * 2.4, 0.2, 1, 1, 1, 1 - k, 0, 0.3) }; b.coinQ = coin; b.rain = [];
            const pig = b.ammo((k) => { k.ball(1, 0xff9ab0, 0, 0, 0, 1, 0.9, 1.1, 0.12); k.cyl(0.36, 0.4, 0.3, 0xff7a98, 0, -0.05, 1.05, Math.PI / 2, 0, 0, 0.15); for (const s of [-1, 1]) { k.cone(0.28, 0.5, 0xff8aa4, s * 0.55, 0.85, 0.2, 0, 0, -s * 0.4, 0.1, 4); k.ball(0.12, 0x201018, s * 0.36, 0.25, 0.92); k.ball(0.2, 0xe07088, s * 0.45, -0.9, 0.4); } }, 10);
            b.pig = { r: 0.75, hp: 1, dmg: 18, col: [1, 0.5, 0.6], draw: (s, r, k) => pig.add(s.x, s.y + Math.abs(Math.sin(s.t * 11)) * 0.5, s.z, r, r, r, 0, 0, Math.sin(s.t * 11) * 0.2, 1, 1, 1, 1 - k, 0, 0.1) };
        },
        intro(b, u, dt, g) { b.z = lerp(-95, -26, u); b.x = Math.sin(u * 8) * 5 * (1 - u); b.y = lerp(4.2, 9.5, u * u) + Math.abs(Math.sin(u * 26)) * 1.6; b.b.roll = Math.sin(u * 26) * 0.12; if (Math.random() < dt * 14) b.rain.push({ x: b.x + rand(-9, 9), y: 22, z: b.z + rand(-3, 6), v: 0, r: rand(6) }); if (Math.random() < dt * 9) g.audio.ding(); },
        tick(b, dt, g) {
            const a = b.b.at; if (a) { if (!b.hatOff) { b.hat.position.set(a[0], a[1], a[2]); b.hat.rotation.set(a[3], a[4], a[5]); b.hat.scale.setScalar(a[6]); b.hat.visible = b.z < 3; } else { const h = b.hatOff; h.v -= 14 * dt; b.hat.position.x += 7 * dt; b.hat.position.y += h.v * dt; b.hat.rotation.z -= 5 * dt; b.hat.visible = b.hat.position.y > -3; } }
            for (let i = b.rain.length - 1; i >= 0; i--) { const c = b.rain[i]; c.v -= 16 * dt; c.y += c.v * dt; c.r += dt * 7; if (c.y < 0.3) { b.rain.splice(i, 1); continue; } b.coinQ.add(c.x, c.y, c.z, 0.55, 0.55, 0.55, 0, c.r, 0.3, 1, 1, 1, 0, 0, 0.3); }
            if (b.stun > 0) { b.stun -= dt; stars(b, b.b); b.b.roll = Math.sin(b.t * 5) * 0.25; b.weak = 1.7; } else b.weak = 1;
        },
        charge2(b, g) { b.say(pick(['CHARGE it!', 'Put it on my TAB!', 'Out of my way!'])); const w = b.charging(g.bx, g.by, 0.95, 0.55, () => { b.stun = 2.4; b.stay(2.4); g.audio.slide(700, 300, 0.5, 0.15); }); return w + 1.8; },
        coins(b) { b.repeat(b.mad ? 3 : 2, 0.45, (i) => { b.fan(b.mad ? 6 : 5, 6.5, b.sp * 0.9, b.coin); b.g.audio.ding(); if (!i) b.say('Keep the change!'); }); },
        piglets(b, g) { b.repeat(3 + (b.slot > 2 ? 1 : 0), 0.3, () => { b.lob(clamp(g.bx + rand(-1.6, 1.6), -SP.fw, SP.fw), g.by + rand(-0.8, 0.8), 1.9, { ...b.pig, g: 9 }, [b.x + rand(-4, 4), 1.2, b.z + 3]); g.audio.boing(1.6); }); },
        angry(b) { b.hatOff = { v: 11 }; }, moves: ['coins', 'charge2', 'piglets', 'coins', 'charge2'], mad: ['charge2', 'coins', 'piglets', 'charge2'],
        endT: 3.1, softEnd: true, noPops: true, noBoom: true,
        defeat(b, t, dt, g) { // a slow puncture
            const o = b.b, u = t / 3.1; if (!b.f0) { b.f0 = [b.x, b.y, b.z]; g.audio.slide(1500, 260, 3, 0.13); b.hatOff = b.hatOff || { v: 11 }; }
            o.hold = true; o.roll = Math.sin(t * 9) * 1.4 + t * 5; o.sc = lerp(1, 0.16, u); const q = u * u;
            b.x = lerp(b.f0[0], 9, q) + Math.sin(t * 6.3) * 8 * (1 - u); b.y = lerp(b.f0[1], 22, q) + Math.sin(t * 8.1) * 5 * (1 - u); b.z = lerp(b.f0[2], -85, q) + Math.sin(t * 4) * 7 * (1 - u);
            if (Math.random() < dt * 26) b.rain.push({ x: b.x, y: b.y, z: b.z, v: rand(2, 9), r: rand(6) }); smoke(g, b.x, b.y, b.z, 1, [1, 0.8, 0.85], 0.7, 4);
        },
    },
    {
        id: 'pieson', name: 'Mike Pieson', title: 'Round one', face: FACE.pieson, R: 4.2, col: [0.72, 0.36, 0.14], every: 1.9, tune: 3, voice: 1.5, introT: 2.8, tough: 0.78,
        hello: 'Everybody has a plan until they get pied in the face.', quips: ['Lucky punch!', 'My mom hits harder!', 'I felt a crumb!', 'Ding dong!'], rage: 'NOW you ruined my DESSERT!', bye: 'I never... skip... pie...', tip: 'His gloves block. Cut him when he swings!', blockHint: 'Blocked by the gloves! Hit him when he swings',
        build(b) {
            b.wear(W.belt);
            b.gl = [-1, 1].map((s) => ({ s, m: b.prop((k) => { k.ball(1, 0xd81e2a, 0, 0, 0, 1, 0.92, 1.1, 0.12, 18); k.ball(0.5, 0xd81e2a, -s * 0.82, 0.1, 0.1, 0.8, 0.7, 1.1, 0.12); k.cyl(0.62, 0.68, 0.6, 0xfff0e0, 0, -0.05, -1.05, Math.PI / 2, 0, 0, 0.15, 18); k.box(0.9, 0.08, 0.05, 0xffffff, 0, 0.3, 0.98, -0.3, 0, 0, 0.4); }), x: s * 5, y: 8, z: -20, tx: 0, ty: 0, tz: 0, k: 7 }));
            const pie = b.ammo((k) => { k.cyl(1, 0.75, 0.42, 0xc8ccd8, 0, 0, 0, Math.PI / 2, 0, 0, 0.15, 20); k.ball(0.9, 0xfff6e6, 0, 0, 0.2, 1, 1, 0.45, 0.35); k.ball(0.16, 0xff3040, 0, 0, 0.66, 1, 1, 1, 0.5); }, 12);
            b.pie = { r: 0.8, hp: 1, dmg: 20, col: [1, 0.9, 0.8], draw: (s, r, k) => pie.add(s.x, s.y, s.z, r, r, r, -0.2, 0, s.rot, 1, 1, 1, 1 - k, 0, 0.15) };
        },
        intro(b, u, dt, g) { b.x = Math.sin(u * 14) * 4 * (1 - u * 0.6); b.y = 9.5 + Math.abs(Math.sin(u * 22)) * 1.3; b.z = lerp(-80, -26, Math.min(1, u * 1.5)); if (u > 0.05 && !b.bell) { b.bell = 1; g.audio.ding(3); } if (u > 0.6 && Math.random() < dt * 12) { const q = pick(b.gl); q.z += 6; g.audio.whoosh(q.s); } },
        tick(b, dt, g) {
            const S = g.S, o = b.b;
            for (const q of b.gl) {
                if (!q.busy) { const c = b.guard ? 0.36 : 1.2; q.tx = b.x + q.s * b.R * c; q.ty = b.y - (b.guard ? 0.2 : 1.4) + Math.sin(b.t * 7 + q.s) * 0.5; q.tz = b.z + b.R * (b.guard ? 1.15 : 0.9); q.k = 9; }
                if (b.phase === 'dying') { q.tx = b.x + q.s * b.R * 1.5; q.ty = Math.max(1.4, b.y - 3); q.tz = b.z + 1; }
                q.x = damp(q.x, q.tx, q.k, dt); q.y = damp(q.y, q.ty, q.k, dt); q.z = damp(q.z, q.tz, q.k, dt);
                q.m.position.set(q.x, q.y, q.z); q.m.rotation.set(0, 0, q.s * -0.25); q.m.scale.setScalar(1.75); q.m.visible = q.z < 4;
                S.pool(q.x, q.z, 2.2, 0, 0, 0, 0.35);
            }
            if (b.phase !== 'intro') for (let i = 0; i < 3; i++) for (const s of [-1, 1]) S.line(K.BEAM, s * 26, 4 + i * 3.4, -44, s * 13, 4 + i * 3.4, 4, 0.16, 0.8, 0.25, 0.3, 0, 0.1, 0.2);
        },
        punch(b, g, q, warn) { q.busy = true; q.k = 6; q.tx = b.x + q.s * b.R * 1.4; q.ty = b.y + 1; q.tz = b.z - 5; const h = g.strike(g.bx, g.by, 1.45, warn, { follow: 7, dmg: 26, col: [1.5, 0.25, 0.2] }); b.later(warn - 0.17, () => { q.k = 26; q.tx = h.x; q.ty = h.y; q.tz = 0.5; g.audio.whoosh(q.s * 0.5); }); b.later(warn + 0.22, () => { q.k = 5; q.busy = false; }); },
        jab(b, g) { const s = Math.random() < 0.5 ? 0 : 1; this.punch(b, g, b.gl[s], 0.95); b.later(0.55, () => this.punch(b, g, b.gl[1 - s], 0.95)); if (Math.random() < 0.4) b.say(pick(['Jab!', 'Left! No, other left!', 'Pow!'])); return 0.9; },
        flurry(b, g) { b.say('Ding ding DING!'); for (let i = 0; i < 6; i++) b.later(i * 0.42, () => this.punch(b, g, b.gl[i % 2], 0.8)); return 2.6; },
        pies(b, g) { b.repeat(b.mad ? 4 : 3, 0.35, () => { b.lob(g.bx + rand(-1.8, 1.8), g.by + rand(-1, 1), 1.55, { ...b.pie, g: 12 }); g.audio.throwKnife(true); }); },
        shell(b) { b.guard = true; b.later(1.5, () => { b.guard = false; }); return 0.4; },
        moves: ['jab', 'shell', 'pies', 'jab', 'shell', 'jab'], mad: ['flurry', 'pies', 'jab', 'shell', 'flurry'],
        endT: 3.3, softEnd: true, noPops: true,
        defeat(b, t, dt, g) {
            const o = b.b; o.hold = true;
            if (t < 1.5) { b.x += Math.sin(t * 6) * 6 * dt; o.roll = Math.sin(t * 5) * 0.4; stars(b, o); } else { const u = clamp((t - 1.5) / 0.45, 0, 1); o.roll = lerp(o.roll, 1.57, u * 0.4); b.y = lerp(b.y, 3.6, u * u * 0.5); if (u >= 1 && !b.down) { b.down = 1; thud(g, b.x, b.z, 14, 1); } }
            const n = Math.floor((t - 1.9) / 0.26) + 1; if (n > (b.cnt || 0) && n < 5) { b.cnt = n; g.ui.pop(['1', '2', '3', 'K.O.'][n - 1], 0, mid() + 2, 0, '#ffd23a', n === 4 ? 3 : 2); if (n === 4) g.audio.ding(5); else g.audio.thunk(); }
        },
    },
    {
        id: 'zilla', name: 'Pumpzilla', title: 'Run for your lives', face: FACE.zilla, R: 6, y: 9.5, z: -29, col: [0.46, 0.6, 0.16], every: 2.5, tune: 4, voice: 0.55, tough: 1.1, introT: 3.6,
        hello: 'SKREEEEONK! (Hello.)', quips: ['Skreeonk! (Ow.)', 'Grrrr. (Rude.)', 'RAWR! (My nose.)', 'Skronk. (I had a permit.)'], rage: 'SKREEEE! (I skipped lunch!)', bye: 'Hic. (Uh oh.)', tip: 'Fly over his tail, under his breath',
        build(b) {
            b.wear(W.zilla);
            const house = (k, h) => { k.box(1.6, h, 1.6, 0x3a3458, 0, h / 2, 0); for (let y = 0.5; y < h - 0.3; y += 0.62) for (const x of [-0.45, 0, 0.45]) if (Math.random() < 0.75) k.box(0.24, 0.32, 0.05, 0xffc860, x, y, 0.81, 0, 0, 0, 0.95); };
            b.city = Array.from({ length: 12 }, (_, i) => { const h = 2.4 + (i * 7 % 5) * 0.9, m = b.prop((k) => house(k, h)); m.position.set((i - 5.5) * 3.1 + (i % 2) * 0.8, 0, -20 - (i * 5 % 9)); m.scale.setScalar(1.25); m.up2 = 1; return m; });
            const rub = b.ammo((k) => { k.box(1.3, 1.9, 1.3, 0x4a4468); for (const y of [-0.5, 0.1, 0.6]) for (const x of [-0.35, 0.35]) k.box(0.26, 0.3, 0.04, 0xffc860, x, y, 0.67, 0, 0, 0, 0.9); }, 10);
            b.rub = { r: 1.05, hp: 2, dmg: 24, col: [0.9, 0.7, 0.4], draw: drawer(rub, [1, 1, 1], 0.05, 1) };
        },
        crush(b, x) { for (const m of b.city) if (Math.abs(m.position.x - x) < 3.4 && m.up2 > 0.3) { m.up2 = 0.16; smoke(b.g, m.position.x, 1.5, m.position.z, 6, [0.6, 0.55, 0.7], 1.4, 5); } },
        intro(b, u, dt, g) {
            const n = 5, p = u * n, i = Math.floor(p); b.z = lerp(-100, -29, (i + Math.min(1, (p - i) * 2)) / n); b.y = 6 + Math.abs(Math.sin(p * Math.PI)) * 2 + u * 2.5; b.x = (i % 2 ? 2 : -2) * (1 - u); b.b.roll = (i % 2 ? 1 : -1) * 0.1;
            if (i !== b.step) { b.step = i; thud(g, b.x, b.z, 12, 0.5 + u * 0.5); this.crush(b, b.x + (i % 2 ? 5 : -5)); } if (u > 0.8 && !b.sk) { b.sk = 1; g.audio.roar(1.9); g.audio.slide(900, 300, 0.9, 0.2); }
        },
        tick(b, dt) {
            for (const m of b.city) { m.scale.y = damp(m.scale.y, 1.25 * m.up2, 12, dt); }
            if (b.heat > 0) { b.heat -= dt; const c = b.mad ? [1.3, 0.4, 1.4] : [0.3, 1.0, 1.5], S = b.g.S, f = 1 - b.heat; for (let i = 0; i < 6; i++) S.at(K.HALO, b.x, b.y + b.R * (0.9 - i * 0.05), b.z - i, 2 + f * 5, 2 + f * 5, i + b.t, c[0] * f * 0.5, c[1] * f * 0.5, c[2] * f * 0.5, 0, i * 0.1); }
        },
        breath(b, g) {
            const c = b.mad ? [1.2, 0.35, 1.3] : [0.25, 0.9, 1.4], from = () => [b.mx, b.my, b.mz], one = (dirY) => { const s = g.bx > 0 ? 1 : -1; if (dirY) g.lance(clamp(g.bx, -SP.fw, SP.fw), SP.hi + 0.5, 0.95, 1.1, 0.95, c, { vy: -(SP.hi - SP.lo) * 0.62, from }); else g.lance(s * (SP.fw + 0.4), g.by, 0.95, 1.2, 0.95, c, { vx: -s * SP.fw * 1.05, from }); b.heat = 1; g.audio.slide(120, 700, 0.9, 0.14); };
            one(false); if (b.mad) { b.later(1.5, () => one(true)); return 2.6; } return 1.6;
        },
        tail(b, g) { const low = Math.random() < 0.6 || g.by < mid(); b.say(low ? 'Swish! (Jump.)' : 'Swish! (Duck.)'); g.audio.warn(); b.b.ry = 1.2; b.later(0.5, () => { b.b.ry = 0; g.audio.whoosh(0); g.bar('h', low ? SP.lo + 0.9 : SP.hi - 0.9, b.z + 4, 21, { half: 1.8, col: [0.5, 1.1, 0.25], dmg: 26 }); }); return 0.9; },
        toss(b, g) { b.repeat(3, 0.5, (i) => { const m = b.city[(b.tn = ((b.tn || 0) + 5) % 12)]; this.crush(b, m.position.x); b.lob(g.bx + (i - 1) * 1.6, g.by + rand(-1, 1), 1.7, { ...b.rub, g: 13 }, [m.position.x, 3, m.position.z]); g.audio.boing(0.5); }); thud(g, b.x, b.z, 10, 0.5); },
        moves: ['breath', 'tail', 'toss', 'breath', 'tail'], mad: ['breath', 'tail', 'tail', 'toss', 'breath'],
        endT: 3, noPops: true, boom: [1, 0.85, 0.5],
        defeat(b, t, dt, g) { // swallows his own fire
            const o = b.b; b.settle(dt, 0, 10, -24, 1.5); const u = clamp(t / 2.9, 0, 1), h = Math.floor(t / 0.62); if (h !== b.hic) { b.hic = h; o.kick = 1.6; g.audio.boing(1.4 + h * 0.2); g.ui.pop(h < 4 ? 'HIC' : 'BUUURP', o.x + rand(-4, 4), o.y + 6, o.z, '#9ae8ff', 1 + h * 0.35); }
            o.sx = 1 + u * 0.42 + Math.sin(t * 24) * 0.03 * u; o.sy = 1 + u * 0.3; o.crack = u * 0.7; o.jit = u * 0.15; b.heat = 1 - u; b.spears(t * 0.6, [0.4, 0.8, 1.3]);
            if (t > 2.88 && !b.pc) { b.pc = 1; for (let i = 0; i < 40; i++) g.fx.spawn({ k: K.DOT, x: o.x, y: o.y, z: o.z, vx: rand(-20, 20), vy: rand(-3, 24), vz: rand(-5, 16), g: -20, life: rand(1, 2), s0: 0.9, s1: 0.7, r: 1, gg: 0.94, b: 0.75, a: 0.9, cover: 0.9, keep: true }); }
        },
    },
    {
        id: 'don', name: 'The Gourdfather', title: 'He wants a word', face: FACE.don, R: 4.3, col: [0.66, 0.3, 0.1], every: 2.3, tune: 2, voice: 0.7, quiet: true, introT: 3, tough: 0.7,
        hello: 'I will make you an offer you cannot re-FUSE.', quips: ['You come into my patch...', 'On the night of my daughter\'s HALLOWEEN...', 'It is not personal. It is strictly pie.', 'My good hat!'], rage: 'Leave the bat. Take the CANNOLI!', bye: 'I sleep... with the squashes.', tip: 'His boys protect him. Get them first!', blockHint: 'His boys are covering him. Cut them first!',
        build(b) {
            b.wear((k) => { W.fedora(k); W.rose(k); });
            b.hats = b.ammo((k) => W.fedora(k, 0x1c1826, 0x3a6ab8), 4); b.goons = [];
            const box = b.ammo((k) => { k.box(1.5, 1.5, 1.5, 0xb02a48, 0, 0, 0, 0, 0, 0, 0.15); k.box(0.3, 1.56, 1.56, 0xffd76a, 0, 0, 0, 0, 0, 0, 0.4); k.box(1.56, 0.3, 1.56, 0xffd76a, 0, 0, 0, 0, 0, 0, 0.4); for (const s of [-1, 1]) k.ring(0.3, 0.09, 0xffd76a, s * 0.3, 0.95, 0, 0, 0, s * 0.5, 0.4, 12); }, 6);
            b.box = { r: 0.95, hp: 2, dmg: 26, col: [1, 0.4, 0.5], home: 0.8, draw: drawer(box, [1, 1, 1], 0.1, 0.8) };
            b.car = b.prop((k) => { k.box(5, 1.1, 2, 0x14111c, 0, 0.9, 0); k.box(2.7, 1.0, 1.8, 0x14111c, -0.2, 1.9, 0); k.box(2.2, 0.66, 1.86, 0xffd98a, -0.2, 1.95, 0, 0, 0, 0, 0.55); for (const x of [-1.7, 1.7]) for (const z of [-1, 1]) { k.cyl(0.62, 0.62, 0.3, 0x0c0a12, x, 0.5, z, Math.PI / 2, 0, 0, 0, 16); k.cyl(0.32, 0.32, 0.34, 0xe8e0f0, x, 0.5, z, Math.PI / 2, 0, 0, 0.2, 12); } for (const z of [-0.6, 0.6]) k.ball(0.28, 0xfff2c0, 2.55, 1.0, z, 1, 1, 1, 1); });
            b.car.visible = false; b.block2 = b.prop((k) => { k.box(3, 1.4, 2.4, 0x3e3e4c, 0, 0, 0); }); b.block2.visible = false;
        },
        hire(b, g, n) { for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, p = b.part({ r: 1.7, hp: 7 + b.slot, col: [0.98, 0.35, 0.05], s, i, up: 0, face: (i * 3 + 1) % 8, seed: rand(), gun: 1.2 + i * 0.7 }); b.goons.push(p); } b.guard = true; b.hires = (b.hires || 0) + 1; g.audio.boing(0.8); },
        intro(b, u, dt, g) { b.x = 0; b.y = lerp(-4, 9.5, Math.min(1, u * 1.4)); b.z = -26; if (!b.org) { b.org = 1; g.audio.organ(); smoke(g, 0, 2, -24, 14, [0.5, 0.45, 0.6], 2.5, 5); } if (u > 0.75 && !b.hired) { b.hired = 1; this.hire(b, g, 2); } },
        tick(b, dt, g) {
            let live = 0;
            for (const p of b.goons) if (p.on) {
                live++; p.up = Math.min(1, p.up + dt * 2); const far = 1 + Math.floor(p.i / 2) * 0.5; const ox = p.x, oy = p.y;
                const reach = SP.fw * (1 + SP.ax * -(b.z + 5)) - 0.4; p.x = clamp(b.x + p.s * (b.R + 2.4) * far * (0.4 + 0.6 * p.up), -reach, reach); // never out of your reach p.y = 4.5 + p.up * 3 + Math.sin(b.t * 1.8 + p.i * 2) * 2.2; p.z = b.z + 5; p.wx = (p.x - ox) / Math.max(dt, 0.001); p.wy = (p.y - oy) / Math.max(dt, 0.001);
                const f = 1 - p.hp / p.max; g.pumps.add(p.x, p.y, p.z, 1.7, 1.7, 1.7, 0.1, -p.s * 0.2, Math.sin(b.t * 8 + p.i) * 0.08, [f > 0.2 ? 1 : 0, f > 0.4 ? 1 : 0, f > 0.7 ? 1 : 0, f > 0.7 ? 1 : 0], p.face, p.flash * 0.5, 0, p.seed, p.col);
                b.hats.add(p.x, p.y, p.z, 1.7, 1.7, 1.7, 0.1, -p.s * 0.2, Math.sin(b.t * 8 + p.i) * 0.08); g.S.pool(p.x, p.z, 2.4, 0, 0, 0, 0.35);
                if (b.active && !b.near) { p.gun -= dt; if (p.gun <= 0) { p.gun = 2.6 - b.slot * 0.1; g.audio.tat(4); const dx = rand(-1.6, 1.6); b.repeat(4, 0.09, (j) => { if (p.on) b.at(dx + (j - 1.5) * 0.8 * p.s, rand(-0.4, 0.4), b.sp * 1.05, { r: 0.32, col: [1.3, 0.8, 0.25] }, [p.x, p.y, p.z + 1.7]); }); } }
            }
            if (b.phase === 'dying') for (const p of b.goons) if (p.on && p.up > -9) { p.up = -9; const s = p.s; p.on = false; smoke(g, p.x, p.y, p.z, 6); for (let i = 0; i < 5; i++) g.fx.bit(false, p.x, p.y, p.z, s * rand(4, 12), rand(4, 12), rand(-4, 4), 0.6, [0.2, 0.16, 0.25]); g.ui.pop('RUN!', p.x, p.y + 2, p.z, '#ffe28a', 1); }
            if (b.guard && !live && b.phase === 'fight') { b.guard = false; b.open = b.hires > 1 ? 999 : 11; b.say(pick(['Fuhgeddaboutit...', 'My boys! My BOYS!'])); }
            if (!b.guard && b.phase === 'fight') { b.open -= dt; if (b.open <= 0) { this.hire(b, g, b.mad ? 3 : 2); b.say('Boys! A little help?'); } }
            if (b.car.visible) { b.car.position.x += b.carV * dt; b.car.position.y = 0.2 + Math.abs(Math.sin(b.t * 20)) * 0.12; if (Math.abs(b.car.position.x) > 34) b.car.visible = false; }
        },
        offer(b, g) { b.say(pick(['A gift. From the family.', 'For your mother.'])); b.repeat(2 + (b.mad ? 1 : 0), 0.7, (i) => b.at((i - 0.5) * 3, 0, b.sp * 0.62, b.box)); },
        drive(b, g) { const s = Math.random() < 0.5 ? -1 : 1; b.car.visible = true; b.car.position.set(-s * 30, 0.2, -13); b.car.rotation.y = s > 0 ? 0 : Math.PI; b.car.scale.setScalar(1.35); b.carV = s * 24; g.audio.warn(); g.audio.slide(140, 90, 2, 0.14); b.repeat(9, 0.17, () => { if (Math.abs(b.car.position.x) < 14) { b.at(rand(-2, 2), rand(-1.6, 1.6), b.sp * 0.9, { r: 0.32, col: [1.3, 0.8, 0.25] }, [b.car.position.x, 3, -12]); g.audio.tat(1); } }, 0.5); return 1; },
        talk(b) { b.fan(3, 3.4, b.sp); },
        moves: ['talk', 'offer', 'drive', 'talk'], mad: ['drive', 'offer', 'talk', 'drive', 'offer'],
        endT: 3.4, softEnd: true, noPops: true, noBoom: true,
        defeat(b, t, dt, g) { // cement shoes
            if (t < 0.7) b.settle(dt, 0, 8, -22, 5); else { b.y -= dt * (t - 0.7) * 5; b.b.y = b.y; } const m = b.block2; m.visible = t > 0.5; m.position.set(b.x, b.y - b.R * 0.95, b.z); m.scale.setScalar(1.3); b.b.hold = true; b.b.roll = Math.sin(t * 4) * 0.06;
            if (t > 0.5 && !b.cl) { b.cl = 1; g.audio.clank(); g.audio.thunk(); } if (Math.random() < dt * 24 && t > 1) g.fx.spawn({ k: K.RING, x: b.x + rand(-4, 4), y: Math.max(1, b.y), z: b.z + 4, vy: rand(3, 8), life: 1, s0: 0.3, s1: 0.8, r: 0.5, gg: 0.9, b: 1.1, p1: 0.2, keep: true }); if (t > 2.6 && !b.gl) { b.gl = 1; g.audio.slide(500, 120, 0.6); g.ui.pop('GLUG', b.x, 6, b.z, '#9ae8ff', 1.8); }
        },
    },
    {
        id: 'hazel', name: 'Witch Hazel', title: 'She is brewing something', face: FACE.hazel, R: 3.5, col: [0.42, 0.72, 0.2], every: 1.9, tune: 4, voice: 1.7, tough: 0.85, introT: 2.8,
        hello: 'Eye of newt! Wing of BAT!', quips: ['My good side is my OTHER side!', 'Not the wart!', 'I just had this broom detailed!', 'Eeeek!'], rage: 'I will get you, my pretty, and your little KNIVES too!', bye: 'I am melting! MELTING! ...into soup?', tip: 'She never sits still. Lead her!',
        build(b) {
            b.wear((k) => { W.witchhat(k); k.ball(0.08, 0x7a3a1a, 0.16, -0.18, 1.02); k.cyl(0.06, 0.06, 3.6, 0x8a5a34, 0, -0.86, 0, Math.PI / 2, 0, 0, 0.1, 7); for (let i = 0; i < 12; i++) k.cone(0.12, 1.1, 0xd89a4a, Math.cos(i * 2.4) * 0.16, -0.86 + Math.sin(i * 2.4) * 0.16, -2.2, -Math.PI / 2 + Math.sin(i * 2.4) * 0.2, 0, Math.cos(i * 2.4) * 0.2, 0.2, 4); });
            b.pot = b.prop((k) => { k.ball(1.5, 0x1c1828, 0, 1.3, 0, 1, 0.86, 1, 0, 20); k.ring(1.25, 0.16, 0x2c2838, 0, 2.3, 0, Math.PI / 2); k.cyl(1.2, 1.2, 0.05, 0x7aff5a, 0, 2.28, 0, 0, 0, 0, 1, 20); for (let i = 0; i < 3; i++) k.cone(0.2, 0.7, 0x1c1828, Math.cos(i * 2.1) * 0.9, 0.15, Math.sin(i * 2.1) * 0.9, Math.PI); }); b.pot.position.set(0, -4, -27); b.pot.scale.setScalar(1.7);
            const fl = b.ammo((k) => { k.tint = 1; k.ball(0.72, 0xffffff, 0, -0.2, 0, 1, 1, 1, 0.6); k.cyl(0.2, 0.26, 0.6, 0xffffff, 0, 0.6, 0, 0, 0, 0, 0.5); k.tint = 0; k.cyl(0.24, 0.24, 0.16, 0x9a6a3a, 0, 0.95, 0); }, 12);
            b.flask = (c) => ({ r: 0.75, hp: 1, dmg: 20, col: c, draw: (s, r, k, S) => { fl.add(s.x, s.y, s.z, r, r, r, s.rot, 0, s.rot * 1.4, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1 - k, 0, 0.1); S.at(K.DOT, s.x, s.y, s.z, r * 2.6 * k, r * 2.6 * k, 0, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6); } });
            b.hat = b.prop(W.witchhat); b.hat.visible = false;
        },
        orbit(b, a) { return [Math.sin(a) * Math.min(12, SP.fw * 1.9), 9.5 + Math.sin(a * 2) * 3.2, -25 + Math.cos(a) * 11]; },
        intro(b, u, dt, g) { const p = this.orbit(b, u * 6.283 * 1.25 - 1.57), k = Math.min(1, u * 1.3); b.x = lerp(20, p[0], k); b.y = lerp(26, p[1], k); b.z = lerp(-90, p[2], k); b.mt = u * 6.283 * 1.25 - 1.57; b.pot.position.y = lerp(-6, 0, clamp(u * 2 - 0.8, 0, 1)); if (Math.random() < dt * 2) g.audio.cackle(); this.trail(b, dt); },
        trail(b, dt) { if (Math.random() < dt * 50) b.g.fx.spawn({ k: Math.random() < 0.4 ? K.STAR : K.DOT, x: b.x + rand(-1, 1), y: b.y - 3, z: b.z - 5, vx: rand(-2, 2), vy: rand(-2, 1), life: 0.9, s0: 0.7, s1: 0.1, r: 0.5, gg: 1.2, b: 0.3 }); },
        move(b, dt) { b.oa = (b.oa ?? b.mt) + dt * (b.mad ? 1.15 : 0.85); const p = this.orbit(b, b.oa), ox = b.x; b.x = damp(b.x, p[0], 6, dt); b.y = damp(b.y, p[1], 6, dt); b.z = damp(b.z, p[2], 6, dt); b.b.roll = damp(b.b.roll, clamp(-(b.x - ox) / Math.max(dt, 0.001) * 0.03, -0.5, 0.5), 8, dt); this.trail(b, dt); },
        tick(b, dt, g) { const S = g.S; S.at(K.HALO, 0, 5, -27, 5, 4, b.t * 0.2, 0.2, 0.8, 0.15, 0, 0.4); if (Math.random() < dt * 16) g.fx.spawn({ k: K.RING, x: rand(-2, 2), y: 4.3, z: -26, vy: rand(1, 4), life: 0.9, s0: 0.15, s1: 0.5, r: 0.5, gg: 1.3, b: 0.4, p1: 0.3 }); },
        potions(b, g) { b.repeat(b.mad ? 5 : 3, 0.3, (i) => { const c = pick([[1.3, 0.3, 0.9], [0.4, 1.3, 0.5], [0.4, 0.7, 1.5], [1.3, 0.8, 0.2]]); b.lob(clamp(g.bx + rand(-2.2, 2.2), -SP.fw, SP.fw), g.by + rand(-1.4, 1.4), 1.6, { ...b.flask(c), g: 13 }); g.audio.throwKnife(true); }); },
        hex(b, g) { g.audio.cackle(); b.halo(6, 1.9, b.sp * 0.85, { col: [0.95, 0.35, 1.3] }); b.at(0, 0, b.sp * 0.85, { col: [0.95, 0.35, 1.3] }); if (b.mad) b.later(0.6, () => b.halo(6, 3.1, b.sp * 0.85, { col: [0.95, 0.35, 1.3] }, 0.5)); },
        brew(b, g) { b.say(pick(['Double, double, toil and BUBBLE!', 'Soup is served!'])); b.repeat(4 + (b.mad ? 2 : 0), 0.3, () => { g.audio.boing(1.8); g.shoot(rand(-2, 2), 5, -26, rand(-4, 4), 5, 9, { r: 1, hp: 1, home: 1.3, wob: 2, dmg: 18, col: [0.45, 1.25, 0.35], draw: (s, r, k, S) => { S.at(K.RING, s.x, s.y, s.z, r * 1.25, r * 1.25, 0, 0.5 * k, 1.3 * k, 0.4 * k, 0, 0.35); S.at(K.DOT, s.x, s.y, s.z, r * 1.6, r * 1.6, 0, 0.1 * k, 0.4 * k, 0.1 * k); S.at(K.STAR, s.x - r * 0.4, s.y + r * 0.4, s.z, 0.6, 0.6, 0, k, 1.2 * k, k); } }); }); },
        rush(b, g) { b.say('Tally-HO!'); return b.charging(g.bx, g.by, 0.85, 0.5, () => { b.oa = Math.atan2(b.x, b.z + 25); }) - 0.8; },
        moves: ['potions', 'hex', 'brew', 'potions', 'hex'], mad: ['rush', 'potions', 'brew', 'hex'],
        endT: 3, softEnd: true, noPops: true,
        defeat(b, t, dt, g) { const o = b.b, u = clamp(t / 2.4, 0, 1); b.settle(dt, 0, lerp(8, 1.2, u * u), -18, 3); o.sy = lerp(1, 0.13, u * u); o.sx = lerp(1, 1.7, u * u); b.noRig = true; const h = b.hat; h.visible = true; h.scale.setScalar(b.R); h.position.set(b.x, b.y + b.R * 0.84 * o.sy - b.R * 0.55 + 0.2, b.z); h.rotation.z = Math.sin(t * 5) * 0.15; if (!b.ml) { b.ml = 1; g.audio.slide(900, 110, 2.4, 0.2); } if (Math.random() < dt * 30) smoke(g, b.x + rand(-3, 3), b.y + 1, b.z + 2, 1, [0.4, 1.2, 0.4], 0.8, 3); if (t > 2.5 && !b.sp2) { b.sp2 = 1; g.ui.pop('SOUP', b.x, 6, b.z, '#9aff7a', 2.2); g.audio.slurp(); } },
    },
    {
        id: 'spice', name: 'Pumpkin Spice', title: 'It is only September', face: FACE.spice, R: 3.9, y: 11, col: [0.86, 0.46, 0.2], every: 2, tune: 1, voice: 1.6, introT: 2.6,
        hello: 'Hiiii! One bat latte for... BATHANIEL?', quips: ['That is SO not cute.', 'I am literally shaking!', 'Do you know how many followers I have?', 'One star review!'], rage: 'Somebody gave me TRIPLE ESPRESSO!', bye: 'Unsubscribe... me...', tip: 'Pop the whipped cream before it lands',
        build(b) {
            b.wear((k) => { W.cup(k); W.cream(k); });
            const st = b.ammo((k) => { k.cyl(0.16, 0.16, 2.6, 0x9a4a1e, -0.1, 0, 0, Math.PI / 2, 0, 0, 0.2, 9); k.cyl(0.16, 0.16, 2.6, 0xb05a26, 0.16, 0.05, 0, Math.PI / 2, 0, 0, 0.2, 9); }, 20);
            b.stick = { r: 0.5, col: [1.1, 0.5, 0.2], draw: (s, r, k, S) => { st.add(s.x, s.y, s.z, r * 1.5, r * 1.5, r * 1.5, Math.atan2(-s.vy, s.vz), Math.atan2(s.vx, s.vz), s.rot * 3, 1, 1, 1, 1 - k, 0, 0.35); S.line(K.STREAK, s.x - s.vx * 0.12, s.y - s.vy * 0.12, s.z - s.vz * 0.12, s.x, s.y, s.z, 0.4, 0.9 * k, 0.4 * k, 0.12 * k); } };
            const cr = b.ammo((k) => { for (let i = 0; i < 12; i++) { const u = i / 12, a = i * 1.1; k.ball(0.52 * (1 - u * 0.6), 0xfff8ea, Math.cos(a) * 0.5 * (1 - u), -0.5 + u * 1.3, Math.sin(a) * 0.5 * (1 - u), 1, 0.8, 1, 0.45, 8); } }, 12);
            b.dollop = { r: 1, hp: 2, home: 1.1, wob: 1.5, dmg: 20, col: [1.1, 1, 0.85], draw: (s, r, k, S) => { cr.add(s.x, s.y, s.z, r, r, r, 0, s.t * 2, Math.sin(s.t * 3) * 0.3, 1, 1, 1, 1 - k, 0, 0.15); S.at(K.DOT, s.x, s.y, s.z - 0.5, r * 2 * k, r * 2 * k, 0, 0.3, 0.26, 0.2); } };
        },
        intro(b, u, dt, g) { b.x = 0; b.z = -26; b.y = lerp(34, 11, 1 - (1 - u) ** 2) ; b.b.roll = (1 - u) * 12; if (Math.random() < dt * 30) g.fx.spawn({ x: rand(-6, 6), y: b.y + 5, z: -25, vy: -4, life: 1.2, s0: 0.2, s1: 0.1, r: 1, gg: 0.5, b: 0.2 }); if (u > 0.95 && !b.camF) { b.camF = 1; g.gfx.flash(0.6, 5); g.audio.click(); } },
        tick(b, dt) { b.b.jit = b.mad && b.phase === 'fight' ? 0.12 : 0; },
        sticks(b) { b.repeat(b.mad ? 8 : 5, b.mad ? 0.14 : 0.2, () => { b.at(rand(-1.2, 1.2), rand(-1.2, 1.2), b.sp * 1.25, b.stick); b.g.audio.throwKnife(false); }); },
        whip(b, g) { b.say(pick(['Extra WHIP!', 'Oat milk is extra!'])); b.repeat(b.mad ? 4 : 3, 0.35, () => { g.audio.shush(); g.shoot(b.x, b.y + 4, b.z + 2, rand(-7, 7), rand(0, 5), 10, b.dollop); }); },
        swirl(b) { const n = b.mad ? 26 : 18, a0 = rand(6); b.repeat(n, 0.075, (i) => { const a = a0 + i * 0.62, r = 0.6 + (i / n) * 3.6; b.at(Math.cos(a) * r, Math.sin(a) * r, b.sp * 0.85, { r: 0.36, col: [1.2, 0.75, 0.35] }); }); return 0.8; },
        moves: ['sticks', 'whip', 'swirl', 'sticks'], mad: ['swirl', 'sticks', 'whip', 'sticks', 'swirl'],
        endT: 2.9, softEnd: true, noPops: true,
        defeat(b, t, dt, g) { const o = b.b, u = clamp((t - 0.5) / 2, 0, 1); b.settle(dt, 0, 10, -18, 3); if (t > 0.5 && !b.sl) { b.sl = 1; g.audio.slurp(); later2(b, 1.1, () => g.audio.slurp()); } o.sx = lerp(1, 0.25, u) + Math.sin(t * 40) * 0.04 * u; o.sy = lerp(1, 1.5, Math.min(1, u * 2)) * (1 - Math.max(0, u - 0.6) * 2); if (u > 0) for (let i = 0; i < 2; i++) g.S.line(K.STREAK, b.x + 2 * o.sx, b.y + 4, b.z, b.x + 6, 24, b.z + 4, 0.5, 0.9, 0.5, 0.2); if (t > 2.6 && !b.rc) { b.rc = 1; g.ui.pop('EMPTY', b.x, b.y, b.z, '#ffe0b0', 1.8); } },
    },
];
const later2 = (b, t, fn) => b.g.after(t, fn);

const BAND = {
    id: 'band', name: 'The Smashing Pumpkins', title: 'One night only', bodies: [{ R: 3.1, face: FACE.rocker, col: [0.95, 0.3, 0.12] }, { R: 3.3, face: FACE.drummer, col: [1, 0.62, 0.14] }, { R: 3.1, face: FACE.rocker, col: [0.75, 0.24, 0.5] }], R: 3.2, col: [1, 0.4, 0.1], every: 1.7, tune: 1, introT: 2.6, tough: 1.05,
    hello: 'HELLO, PUMPKINVILLE!', quips: ['My solo!', 'Wrong key!', 'You cut the BRIDGE!', 'Who booked this gig?'], rage: 'ENCORE!', bye: 'Thank you! Goodnight!', tip: 'Break up the band', madAt: 0.45,
    build(b) {
        [W.guitar, W.drums, W.bass].forEach((f, i) => b.wearOn(b.bodies[i], f)); b.b = b.bodies[1];
        const nt = b.ammo((k) => { k.tint = 1; k.ball(0.5, 0xffffff, -0.1, -0.5, 0, 1.25, 0.9, 0.7, 0.5); k.box(0.12, 1.5, 0.12, 0xffffff, 0.42, 0.25, 0, 0, 0, 0, 0.5); k.box(0.6, 0.2, 0.12, 0xffffff, 0.68, 0.85, 0, 0, 0, -0.5, 0.5); }, 40);
        b.note = (c) => ({ r: 0.6, col: c, wob: 3.4, draw: (s, r, k, S) => { nt.add(s.x, s.y, s.z, r, r, r, 0, 0, Math.sin(s.t * 6) * 0.3, c[0] * 0.9, c[1] * 0.9, c[2] * 0.9, 1 - k, 0, 0.1); S.at(K.DOT, s.x, s.y, s.z - 0.2, r * 3 * k, r * 3 * k, 0, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5); } });
    },
    // The band takes turns: one of them steps right up to the edge of the stage.
    lay(b, k, dt) {
        if (b.phase === 'fight') { b.starT = (b.starT ?? 3) - dt; if (b.starT <= 0) { const on = b.bodies.filter((o) => o.on); b.star = on[(on.indexOf(b.star) + 1) % on.length]; b.starT = 6.5; b.g.audio.nearing(0); } } else b.star = null;
        const step = b.star ? smoothEdge(b.starT) : 0, w = Math.min(7.4, SP.fw * 1.45); b.bodies.forEach((o, i) => { if (o.hide || !o.on && b.phase !== 'dying') return; const s = i - 1, beat = Math.abs(Math.sin(b.t * 3.9 + i)); o.x = damp(o.x, (s * w + Math.sin(b.t * 0.8 + i * 2) * 1.6) * (o === b.star ? 1 - 0.45 * step : 1), 5, dt); o.y = damp(o.y, 8.5 + (i === 1 ? 3.4 : 0) + beat * 1.2 - (1 - k) * 14, 9, dt); o.z = damp(o.z, (i === 1 ? -31 : -25) + Math.sin(b.t * 0.6 + i) * 2 + (o === b.star ? 11 * step : 0), 3, dt); }); b.x = 0; b.y = 10; b.z = -27; },
    intro(b, u, dt, g) { this.lay(b, clamp(u * 1.5, 0, 1), dt); for (const s of [-1, 1]) g.S.line(K.BEAM, s * 14, 24, -40, Math.sin(b.t * 3 + s) * 6, 2, -22, 1.6 * u, 0.5, 0.15, 0.6, 0, 0.6, 0.1); if (u > 0.55 && !b.strum) { b.strum = 1; g.audio.bossCarve(2); smoke(g, 0, 2, -24, 12, [0.7, 0.4, 0.9], 2.5, 8); } },
    move(b, dt) { this.lay(b, 1, dt); },
    tick(b, dt, g) { if (b.phase === 'fight') for (const s of [-1, 1]) g.S.line(K.BEAM, s * 16, 26, -44, Math.sin(b.t * 1.3 + s) * 9, 2, -24, 1.5, s > 0 ? 0.35 : 0.1, 0.1, 0.35, 0, 0.6, 0.06); },
    play(b, g) {
        const L = b.bodies.map((o, i) => (o.on && !(o === b.star && o.z > -21) ? i : -1)).filter((i) => i >= 0); if (!L.length) return 0; b.turn = ((b.turn || 0) + 1) % L.length; const i = L[b.turn], o = b.bodies[i], from = [o.x, o.y - 1, o.z + o.R], solo = b.bodies.filter((q) => q.on).length === 1; // whoever is up close is showing off, not shooting
        o.kick = 1;
        if (i === 0 || solo) { const n = solo ? 14 : 6; b.repeat(n, solo ? 0.12 : 0.17, (j) => { b.at(Math.sin(j * 1.2) * 2.8, Math.cos(j * 0.9) * 1.8, b.sp * 0.95, b.note([1.3, 0.4, 0.9]), [o.x, o.y - 1, o.z + o.R]); g.audio.blip(330 * 2 ** ((j * 5 % 12) / 12)); }); }
        if (i === 1 || solo) b.repeat(2 + (b.mad ? 1 : 0), 0.52, () => { o.kick = 1.2; g.audio.bounce(); g.audio.clank(); g.hoop(g.bx * 0.8, g.by, o.z + 3, 19, 1.4, 2.5, { half: 0.5, col: [1.3, 0.8, 0.25] }); });
        if (i === 2 || solo) { g.audio.warn(); const hi = g.by > mid(); b.later(0.25, () => { g.bar('h', hi ? SP.hi - 0.8 : SP.lo + 0.7, o.z + 3, 19, { half: 1.4, col: [0.3, 0.6, 1.5] }); g.audio.slide(70, 55, 0.6, 0.3); }); }
        return solo ? 1.2 : 0.2;
    },
    onFall(b, o, left) { b.say(left.length === 1 ? 'I ALWAYS wanted to go solo!' : 'We are down a member!', left[0]); },
    moves: ['play'], endT: 2.6, defeat(b, t, dt, g) { const o = b.b; b.x = o.x; b.y = o.y; b.z = o.z; b.settle(dt, 0, 9, -20); o.crack = clamp(t / 2.2, 0, 1); o.hold = true; o.roll = Math.sin(t * 10) * 0.5; b.spears(t * 0.55, [[0.5, 0.12, 0.32], [0.14, 0.3, 0.5], [0.5, 0.34, 0.08]][Math.floor(t * 4) % 3]); if (Math.random() < dt * 9) { confetti(g, rand(-9, 9), rand(10, 18), -20, 14, 10); g.audio.burst((Math.random() * 12) | 0, 0.8); } if (!b.fl) { b.fl = 1; g.audio.bossCarve(4); } },
};

const DIG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const SEG = { a: [0, 1, 1, 0], b: [0.5, 0.5, 0, 1], c: [0.5, -0.5, 0, 1], d: [0, -1, 1, 0], e: [-0.5, -0.5, 0, 1], f: [-0.5, 0.5, 0, 1], g: [0, 0, 1, 0] };
const PIDIG = '31415926535897932384626433832795028841971693993751';
const PI = {
    id: 'pi', name: 'Pumpkin Pi', title: 'Show your work', face: FACE.pi, R: 4.4, col: [0.98, 0.5, 0.13], every: 2.1, tune: 3, introT: 2.7,
    hello: 'I have been going on for AGES.', quips: ['That is irrational!', 'Carry the one!', 'You cannot divide ME!', 'Round DOWN? How dare you!'], rage: 'I go on FOREVER!', bye: 'And so... on...', tip: 'Each digit flies to its own place: 0 on the left, 9 on the right',
    build(b) {
        b.wear(W.crust);
        b.dq = Array.from({ length: 10 }, (_, d) => b.ammo((k) => { for (const s of DIG[d]) { const [x, y, h] = SEG[s]; k.box(h ? 1.05 : 0.24, h ? 0.24 : 1.05, 0.26, 0xffe9b0, x, y, 0, 0, 0, 0, 0.75); } }, 6));
        b.digit = (d) => ({ r: 0.62, col: [1.3, 0.75, 0.2], draw: (s, r, k, S) => { b.dq[d].add(s.x, s.y, s.z, r, r, r, 0, 0, Math.sin(s.t * 4) * 0.12, 1, 1, 1, 1 - k, 0, 0.3); S.at(K.DOT, s.x, s.y, s.z - 0.3, r * 2.6 * k, r * 2.6 * k, 0, 0.5, 0.25, 0.06); } });
        b.di = 0; b.wedges = Array.from({ length: 8 }, (_, i) => { const m = b.prop((k) => { const a = Math.PI / 4; k.put(new THREE.CylinderGeometry(1, 0.86, 0.5, 6, 1, false, 0, a), 0xe08a3a, 0, 0, 0, 0, 0, 0, 0.12); for (const q of [0, a]) k.box(0.02, 0.5, 0.96, 0xd86a1a, Math.sin(q) * 0.48, 0, Math.cos(q) * 0.48, 0, q, 0, 0.35); for (let j = 0; j < 3; j++) { const q = (j / 2) * a; k.ball(0.14, 0xf0c070, Math.sin(q), 0.26, Math.cos(q), 1, 0.8, 1, 0.1, 7); } k.ball(0.17, 0xfff8ea, Math.sin(a / 2) * 0.6, 0.34, Math.cos(a / 2) * 0.6, 1, 0.9, 1, 0.4, 8); }); m.visible = false; return m; });
    },
    intro(b, u, dt, g) { const a = u * TAU * 1.5; b.x = Math.cos(a) * 8 * (1 - u); b.y = 10 + Math.sin(a) * 7 * (1 - u); b.z = lerp(-100, -26, u); b.b.roll = -a; const n = Math.floor(u * 9); if (n !== b.in && n < 8) { b.in = n; g.audio.blip(300 + PIDIG[n] * 70); g.ui.pop(n === 1 ? '.' : PIDIG[n > 1 ? n - 1 : 0], (n - 3.5) * 2.2, 17, -26, '#ffe28a', 1.3); } },
    recite(b) { const n = b.mad ? 12 : 8; b.say(b.di ? pick(['...and THEN...', 'Next digits!']) : 'Three point one four one five...'); b.repeat(n, b.mad ? 0.19 : 0.27, () => { const d = +PIDIG[b.di++ % PIDIG.length]; b.to(lerp(-SP.fw, SP.fw, d / 9), b.g.by + rand(-0.5, 0.5), b.sp, b.digit(d)); b.g.audio.blip(300 + d * 70); }); return b.mad ? 1.6 : 1.4; },
    circle(b, g) { b.say(pick(['Two pi ARRR!', 'Mind the circumference!'])); const n = 6, safe = (Math.random() * n) | 0, R = Math.min(SP.fw * 0.68, 3.4); g.audio.warn(); for (let i = 0; i < n; i++) if (i === safe) { const a = (i / n) * TAU; g.strike(Math.cos(a) * R, mid() + Math.sin(a) * R * 0.9, 1.3, 1.25, { dmg: 0, col: [0.3, 1.8, 0.6] }); } else { const a = (i / n) * TAU; g.strike(Math.cos(a) * R, mid() + Math.sin(a) * R * 0.9, 1.55, 1.25, { dmg: 24, col: [1.4, 0.7, 0.15], fn: (h) => { g.fx.burst(h.x, h.y, -0.5, 0.8, [0.95, 0.6, 0.2], 0.7); g.audio.thunk(); } }); } g.strike(0, mid(), 1.2, 1.25, { dmg: 24, col: [1.4, 0.7, 0.15] }); return 0.8; },
    proof(b) { b.wall(b.sp * 0.72, () => b.digit((Math.random() * 10) | 0), 1.95); return 0.5; },
    moves: ['recite', 'circle', 'recite', 'proof'], mad: ['recite', 'proof', 'circle', 'recite', 'proof'],
    endT: 2.7, softEnd: true, noPops: true,
    defeat(b, t, dt, g) { // served in eight
        b.settle(dt, 0, 9, -18, 3); const o = b.b; if (t < 0.9) { o.roll = t * t * 14; o.hold = true; o.jit = 0.1; return; } if (!b.cut8) { b.cut8 = 1; o.bare = true; b.noRig = true; g.gfx.flash(0.5, 5); g.audio.scythe(); g.gfx.shake(0.8); g.ui.pop('SERVES EIGHT', 0, 15, -18, '#ffe28a', 1.6); }
        const u = t - 0.9; b.wedges.forEach((m, i) => { const a = (i / 8) * TAU + u * 0.8, r = 0.3 + u * 4.5; m.visible = true; m.position.set(b.x + Math.sin(a + 0.39) * r, b.y + Math.sin(u * 3 + i) * 0.7 + Math.cos(a + 0.39) * r * 0.75, b.z); m.rotation.set(1.05, a, Math.sin(u * 4 + i) * 0.2); m.scale.setScalar(4 * (1 - Math.max(0, u - 1.2) * 0.9)); });
    },
};

const BUCK = {
    id: 'buckler', name: 'The Squashbuckler', title: 'Ship ahoy', face: FACE.buckler, R: 3.6, col: [0.9, 0.74, 0.2], every: 2.2, tune: 2, voice: 0.9, introT: 3.2,
    hello: 'Avast! Prepare to be SQUASHED!', quips: ['Shiver me stem!', 'Me good eye!', 'Mutiny!', 'That be me lunch hole!'], rage: 'Release the CROOKNECK!', bye: 'Arrr. I walk me own plank.', tip: 'Watch the cannons light up',
    build(b) {
        b.wear(W.pirate);
        b.ship = b.prop((k) => {
            k.cut([[-7, 2.2], [-6.2, 0.6], [-4.4, -1.6], [4.2, -1.6], [6.4, 0.4], [8.6, 2.6], [5.6, 1.7], [-4.6, 1.5]], 0x4a3a5c, 2.6, 0, 0, -1.3); k.cut([[-7.1, 2.5], [-7, 2.1], [-4.5, 1.4], [5.7, 1.6], [8.8, 2.5], [8.6, 2.85], [5.6, 2], [-4.4, 1.8]], 0xc8903a, 2.8, 0, 0, -1.4, 0, 0, 0, 0.15);
            for (const x of [-3.8, 3.6]) { k.cyl(0.13, 0.18, 9, 0x5a4468, x, 5.6, -0.5); k.cut([[-1.9, 0], [1.9, 0], [1.5, 1.4], [1.7, 2.9], [-1.7, 2.9], [-1.5, 1.4]], 0xc8e8d8, 0.08, x, 5.2, 0.1, 0, 0, 0, 0.35); k.cut([[-1.3, 0], [1.3, 0], [1.1, 1.5], [-1.1, 1.5]], 0xc8e8d8, 0.08, x, 8.4, 0.1, 0, 0, 0, 0.35); }
            k.cut([[0, 0], [1.6, 0.3], [1.5, 1.1], [0, 1]], INK, 0.06, 3.7, 9.6, -0.5); k.ball(0.22, 0xf4ead2, 4.5, 10.3, -0.4, 1, 1, 0.5, 0.6);
            for (let i = 0; i < 5; i++) { k.cyl(0.38, 0.44, 0.9, 0x1c1828, -3.6 + i * 1.8, 0.2, 1.6, Math.PI / 2, 0, 0, 0, 12); k.box(0.9, 0.9, 0.1, 0xc8903a, -3.6 + i * 1.8, 0.2, 1.32, 0, 0, 0, 0.1); }
        }); b.ship.scale.setScalar(1.35);
        const cb = b.ammo((k) => { k.ball(1, 0x2a2636, 0, 0, 0, 1, 1, 1, 0, 14); k.ball(0.25, 0xffb04a, 0.2, 0.9, 0, 1, 1, 1, 1, 7); }, 24); b.iron = { r: 0.72, dmg: 22, col: [1.2, 0.5, 0.2], draw: (s, r, k, S) => { cb.add(s.x, s.y, s.z, r, r, r, s.rot, 0, s.rot, 1, 1, 1, 1 - k, 0, 0); S.at(K.DOT, s.x, s.y, s.z - 0.5, r * 2 * k, r * 2 * k, 0, 0.6, 0.22, 0.05); } };
        const sw = b.ammo((k) => { k.cut([[-0.14, 0], [0.14, 0], [0.24, 1.3], [0.5, 2.2], [-0.02, 1.5]], 0xe6f2ff, 0.08, 0, -0.4, 0, 0, 0, 0, 0.6); k.ring(0.3, 0.06, 0xffc53a, 0, -0.55, 0.04, 0, 0, 0, 0.4); k.box(0.14, 0.5, 0.14, 0x7a2a2a, 0, -0.75, 0.04); }, 4); b.sword = { r: 0.8, hp: 3, dmg: 24, col: [0.8, 1, 1.3], draw: (s, r, k, S) => { sw.add(s.x, s.y, s.z, r * 1.4, r * 1.4, r * 1.4, 0, 0, s.t * 14, 1, 1, 1, 1 - k, 0, 0.3); S.at(K.RING, s.x, s.y, s.z, r * 1.8, r * 1.8, 0, 0.3 * k, 0.4 * k, 0.6 * k, 0, 0.3); } };
        b.sx0 = -34;
    },
    deck(b, x, y, z, dt, g) { const m = b.ship; m.position.set(x, y + Math.sin(b.t * 1.3) * 0.8, z); m.rotation.set(0, Math.sin(b.t * 0.5) * 0.15, Math.sin(b.t * 1.1) * 0.07); if (Math.random() < dt * 20) smoke(g, x + rand(-9, 9), 1, z + 3, 1, [0.4, 0.8, 0.8], 1.8, 3); },
    intro(b, u, dt, g) { const k = 1 - (1 - u) ** 2; b.sx0 = lerp(-42, 0, k); this.deck(b, b.sx0, 4.5, -31, dt, g); b.x = b.sx0; b.y = b.ship.position.y + 6; b.z = -28; const n = Math.floor(u * 4); if (n !== b.in && n && n < 4) { b.in = n; g.audio.burst(0, 1.4); g.gfx.shake(0.4); smoke(g, b.x + n * 3 - 5, 5, -27, 6, [0.8, 0.8, 0.9], 1.4, 5); } },
    move(b, dt, g) { const x = Math.sin(b.mt * 0.5) * Math.min(8, SP.fw * 1.3); this.deck(b, x, 4.5, -31 + Math.sin(b.mt * 0.3) * 3, dt, g); b.x = damp(b.x, x + Math.sin(b.mt * 0.9) * 4.5, 4, dt); b.y = damp(b.y, b.ship.position.y + 6.2 + Math.abs(Math.sin(b.mt * 2.2)) * 1.6, 8, dt); b.z = damp(b.z, b.ship.position.z + 3, 4, dt); },
    tick(b, dt, g) { if (b.path && b.phase === 'fight') this.deck(b, damp(b.ship.position.x, 0, 1, dt), 4.5, -31, dt, g); },
    port(b, i) { const p = b.ship.position; return [p.x + (-3.6 + i * 1.8) * 1.35, p.y + 0.3, p.z + 3]; },
    broadside(b, g) {
        b.say(pick(['FIRE!', 'Give \'em the gourds!', 'Fire at will! Who is Will?'])); const gap = (Math.random() * 5) | 0, y = g.by;
        const vol = (t0, gp) => { for (let i = 0; i < 5; i++) { const p = i; if (p === gp) continue; for (let q = 0; q < 6; q++) b.later(t0 + q * 0.1, () => { const w = this.port(b, p); g.fx.spawn({ k: K.STAR, x: w[0], y: w[1], z: w[2] + 0.6, life: 0.12, s0: 0.5 + q * 0.3, s1: 0.4, r: 1.4, gg: 0.7, b: 0.2, keep: true }); }); b.later(t0 + 0.7, () => { const w = this.port(b, p); for (const dy of [-1.2, 1.2]) b.lob(lerp(-SP.fw, SP.fw, p / 4), clamp(y + dy, SP.lo, SP.hi), 1.55, { ...b.iron, g: 7 }, w); smoke(g, w[0], w[1], w[2], 3, [0.8, 0.8, 0.9], 1, 4); }); } b.later(t0 + 0.7, () => { g.audio.burst(1, 1.6); g.gfx.shake(0.5); }); };
        vol(0, gap); if (b.mad) vol(1.0, (gap + 2 + ((Math.random() * 2) | 0)) % 5); return b.mad ? 1.8 : 1.1;
    },
    blade(b, g) { b.repeat(b.mad ? 3 : 2, 0.55, () => { b.at(0, 0, b.sp * 1.1, b.sword); g.audio.whoosh(0); }); },
    parrot(b, g) { b.say('Polly wants a BATTER!'); b.repeat(3, 0.3, () => { g.audio.meow(); g.shoot(b.x + rand(-3, 3), b.y + 3, b.z, rand(-8, 8), 6, 10, { r: 0.6, hp: 1, home: 2, dmg: 16, col: [0.4, 1.3, 0.4], draw: (s, r, k) => g.bats.add(s.x, s.y, s.z, r * 1.2, r * 1.2, r * 1.2, 0, 0, 0, 0.5, 2.2, 0.5, 1 - k, s.t * 22, 0.4) }); }); },
    board(b, g) { b.say('Boarding party!'); return b.charging(g.bx, g.by, 0.95, 0.55) - 0.6; },
    moves: ['broadside', 'blade', 'parrot', 'broadside'], mad: ['board', 'broadside', 'parrot', 'blade'],
    endT: 3.1, softEnd: true, noPops: true, noBoom: true,
    defeat(b, t, dt, g) { const o = b.b, m = b.ship; o.hold = true; if (!b.f0) { b.f0 = [b.x, b.y, b.z]; g.audio.slide(400, 900, 0.8); } if (t < 1) { b.x = lerp(b.f0[0], 7, t); b.z = lerp(b.f0[2], -20, t); b.y = 11 + Math.abs(Math.sin(t * 9)) * 2; o.roll = Math.sin(t * 18) * 0.2; } else { const u = t - 1; b.x = 7 + u * 2; b.y = Math.max(-6, 11 + 9 * u - 22 * u * u); o.roll = u * 6; if (b.y < 1 && !b.spl) { b.spl = 1; g.audio.shush(); thud(g, b.x, b.z, 14, 0.7); smoke(g, b.x, 1, b.z, 26, [0.4, 1.1, 1.1], 2, 11); g.ui.pop('SPLASH', b.x, 5, b.z, '#9ae8ff', 2); } } m.position.y -= dt * t * 1.6; m.rotation.z += dt * 0.16; },
};

const KONG = {
    id: 'kong', name: 'Pumpking Kong', title: 'Top of the tower', face: FACE.kong, R: 4.7, y: 13, col: [0.62, 0.32, 0.12], every: 2.2, tune: 4, voice: 0.6, introT: 3.2,
    hello: 'OOK! OOK! (Rent is due.)', quips: ['Ook?!', 'OOK! (My good side.)', 'Eek. (Ook.)', 'Oooook...'], rage: 'OOK OOK OOK OOK OOK!', bye: 'It was not the planes. It was the knives.', tip: 'Cut the barrels or fly around them',
    build(b) {
        b.wear(W.kong);
        b.tower = b.prop((k) => { k.box(5, 13, 5, 0x3a3458, 0, 6.5, 0); k.box(5.8, 0.7, 5.8, 0x5a4a78, 0, 13, 0); for (const y of [3, 6.4, 9.8]) for (const x of [-1.3, 1.3]) k.box(0.9, 1.5, 0.1, 0xffc060, x, y, 2.52, 0, 0, 0, 0.9); k.cyl(0.05, 4, 6, 0x2a2442, 0, 16.4, 0, 0, Math.PI / 4, 0, 0, 4); k.cyl(1.1, 1.1, 0.12, 0xfff0d0, 0, 11.6, 2.55, Math.PI / 2, 0, 0, 0.8, 24); k.box(0.1, 0.8, 0.05, INK, 0, 11.9, 2.66); k.box(0.6, 0.1, 0.05, INK, 0.25, 11.6, 2.66); }); b.tower.position.set(0, -20, -33);
        const br = b.ammo((k) => { k.cyl(0.8, 0.8, 1.6, 0xa0622a, 0, 0, 0, 0, 0, Math.PI / 2, 0.08, 14); k.cyl(0.95, 0.95, 0.7, 0xb4742f, 0, 0, 0, 0, 0, Math.PI / 2, 0.08, 14); for (const s of [-0.55, 0.55]) k.cyl(0.88, 0.88, 0.14, 0x4a4a5a, s, 0, 0, 0, 0, Math.PI / 2, 0.05, 14); }, 14); b.barrel = { r: 1, hp: 2, dmg: 24, bounce: 9, col: [1, 0.55, 0.2], draw: (s, r, k) => br.add(s.x, s.y, s.z, r, r, r, s.t * 9, 0, 0, 1, 1, 1, 1 - k, 0, 0.08) };
        const bn = b.ammo((k) => { k.ring(0.8, 0.22, 0xffe03a, 0, -0.5, 0, 0, 0, 0.5, 0.45, 12, 2.1); }, 16); b.nana = { r: 0.55, dmg: 18, col: [1.2, 1, 0.2], draw: (s, r, k, S) => { bn.add(s.x, s.y, s.z, r * 1.4, r * 1.4, r * 1.4, 0, 0, s.t * 11, 1, 1, 1, 1 - k, 0, 0.35); } };
    },
    intro(b, u, dt, g) { b.tower.position.y = lerp(-22, 0, clamp(u * 2.2, 0, 1)); if (u < 0.45) { b.y = -8; b.x = 0; b.z = -28; g.gfx.addShake(dt * 1.5); } else { const k = (u - 0.45) / 0.55, n = Math.floor(k * 5); b.y = lerp(1, 13, (n + Math.min(1, (k * 5 - n) * 2)) / 5); b.x = (n % 2 ? 1 : -1) * 3 * (1 - k); b.z = -28; if (n !== b.in) { b.in = n; g.audio.thunk(); g.gfx.addShake(0.25); } } },
    move(b, dt) { const a = b.mt * 0.7; b.x = damp(b.x, Math.sin(a) * Math.min(7, SP.fw * 1.25), 4, dt); b.y = damp(b.y, 10.5 + Math.sin(a * 1.6) * 3.8, 4, dt); b.z = damp(b.z, -28 + Math.cos(a) * 1.5, 4, dt); },
    barrels(b, g) { b.repeat(b.mad ? 5 : 3, 0.45, () => { const T = 26 / 14; g.shoot(b.mx, b.y + 2, b.mz, (g.bx + rand(-1.2, 1.2) - b.mx) / T, 2, 14, { ...b.barrel, g: 26 }); g.audio.thunk(); b.b.kick = 0.8; }); },
    nanas(b) { b.repeat(b.mad ? 3 : 2, 0.4, () => { b.fan(4, 7.5, b.sp * 0.95, b.nana); }); },
    chest(b, g) { b.say('OOK! OOK! OOK!'); b.repeat(3, 0.45, (i) => { b.b.kick = 1.2; g.audio.bounce(); g.audio.thunk(); g.gfx.addShake(0.25); g.hoop(b.x * 0.35, mid() + (i - 1) * 0.7, b.z + 5, 20, 1.6, 2.7, { half: 0.5, col: [1.2, 0.6, 0.2] }); }); return 0.9; },
    leap(b, g) { return b.charging(g.bx, g.by, 0.9, 0.6) - 0.6; },
    moves: ['barrels', 'nanas', 'chest', 'barrels'], mad: ['leap', 'barrels', 'chest', 'nanas'],
    endT: 3, softEnd: true, noPops: true,
    defeat(b, t, dt, g) { const o = b.b; o.hold = true; if (t < 1.1) { b.settle(dt, 0, 15, -28, 5); o.roll = Math.sin(t * 9) * 0.3 * t; stars(b, o); } else { const u = t - 1.1; b.x = u * 4; b.y = Math.max(3.4, 15 - 20 * u * u); b.z = -28 + u * 6; o.roll = Math.min(3.1, u * 3.6); if (!b.sl) { b.sl = 1; g.audio.slide(1100, 140, 0.8); } if (b.y <= 3.5 && !b.th) { b.th = 1; thud(g, b.x, b.z, 20, 1.2); g.ui.pop('THUD', b.x, 8, b.z, '#ffd23a', 2.2); } } },
};
import * as THREE from 'three';
const INK = 0x17101f;

export const ROSTER = [...HERE, BAND, PI, BUCK, KONG, ...MORE];
for (const d of [...ROSTER, MOON]) { const link = (k) => { if (d[k]) d[k] = d[k].map((m) => (typeof m === 'function' ? m : (b, g) => d[m](b, g))); }; link('moves'); link('mad'); }
export const ALL = [...ROSTER, MOON];

// A shuffled deck that survives between games: everybody meets everybody, new faces first.
const FIRST = ['leboss', 'count', 'pi', 'hog', 'zilla', 'librarian', 'pieson', 'melon', 'king', 'don'];
export function nextBoss(g) {
    const n = (g.level - 1) % 6;
    if (g.force) return ALL.find((d) => d.id === g.force) || ROSTER[0];
    if (n === 5) return MOON;
    let deck = g.store.get('deck', null);
    const ids = ROSTER.map((d) => d.id);
    if (!Array.isArray(deck)) { const rest = ids.filter((i) => !FIRST.includes(i)); shuffle(rest); deck = FIRST.concat(rest); }
    deck = deck.filter((i) => ids.includes(i));
    if (!deck.length) { deck = ids.slice(); shuffle(deck); if (deck[0] === g.lastBoss) deck.push(deck.shift()); }
    const id = deck.shift();
    g.lastBoss = id; g.store.set('deck', deck);
    return ROSTER.find((d) => d.id === id);
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } }
