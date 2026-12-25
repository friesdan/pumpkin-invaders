// Four bosses with personalities. Each is a giant carved pumpkin (drawn by PumpkinField) wearing
// props built from primitives, plus its own attack patterns and lines.
import * as THREE from 'three';
import { makeDecorMaterial, mergeParts, M } from './glsl.js';
import { view } from './view.js';
import { makeBeam } from './projectiles.js';
import { smoothstep, easeInOutCubic, clamp, rand, TAU } from './util.js';

const GOLD = 0xe0a93f, IRON = 0x6c7391, STRAW = 0xd2a94f, CROW = 0x0c0816;
const _q = new THREE.Quaternion();
const MQ = (x, y, z, axis, ang, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromAxisAngle(axis, ang), new THREE.Vector3(sx, sy, sz));
// push a prop: [list, geometry, colour, position, rotation, scale, emissive]
function P(o, geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, emit = 0) {
  o.push({ geo, color, matrix: M(x, y, z, rx, ry, rz, sx, sy, sz), emit });
}
const cyl = (rt, rb, h, n, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);

export const BOSSES = [
  {
    // ------------------------------------------------------------ 1. Granny Gourd
    id: 'granny', name: 'GRANNY GOURD', title: 'THE PIE WITCH', color: 0xff9a2e, face: 2, sx: 1.18, sy: 0.92, hp: 55, R: 2.0,
    intro: 'Stay for PIE, little bat!', taunts: ['Ooh! Who opened my eyes?', 'Now I SEE you, dearie!'], death: 'My beautiful pies…!',
    build() {
      const top = [], body = [];
      const hat = 0x3a1b66, tilt = 0.14;
      P(top, cyl(1.42, 1.56, 0.07, 18), hat, 0.05, 0.68, 0.04, -0.1, 0, tilt);
      P(top, cyl(0.64, 0.96, 0.95, 14), hat, 0.12, 1.16, 0.0, -0.06, 0, tilt);
      P(top, cyl(0.13, 0.64, 0.9, 14), hat, 0.27, 2.02, -0.04, -0.1, 0, tilt + 0.12);
      P(top, new THREE.ConeGeometry(0.14, 0.34, 8), hat, 0.4, 2.58, -0.08, -0.3, 0, -0.55);
      P(top, cyl(0.99, 1.0, 0.2, 14), 0xff8a2b, 0.09, 0.86, 0.02, -0.06, 0, tilt);
      P(top, new THREE.BoxGeometry(0.32, 0.25, 0.07), GOLD, 0.09, 0.86, 1.0, -0.06, 0, tilt);
      for (let i = 0; i < 7; i++) { // warts
        const a = rand(-1.2, 1.2), b = rand(0.05, 0.5);
        const r = Math.sqrt(1 - b * b);
        P(body, new THREE.SphereGeometry(rand(0.05, 0.08), 6, 5), 0x7fa12e, Math.sin(a) * r * 1.18, b * 0.92 - 0.1, Math.cos(a) * r);
      }
      return { top, body };
    },
    update(s, dt, a) {
      s.x += (Math.sin(s.t * 0.7) * a.Lx * 0.42 - s.x) * Math.min(1, dt * 2.2);
      s.bob = Math.sin(s.t * 1.8) * 0.1;
      if (s.mode === 'spiral') {
        s.acc += dt;
        while (s.acc > 0.13) {
          s.acc -= 0.13;
          s.sw += 0.46;
          const sp = 5.0 + a.lvl * 0.1, ang = Math.sin(s.sw) * 1.15;
          a.shot(0, s.x, s.y - 1.1, Math.sin(ang) * sp, -Math.cos(ang) * sp, 0);
          if (s.stage >= 2) a.shot(0, s.x, s.y - 1.1, Math.sin(ang + 2.1) * sp, -Math.cos(ang + 2.1) * sp * 0.85, 0);
        }
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'idle'; s.timer = 1.5; }
        return;
      }
      s.timer -= dt;
      if (s.timer > 0) return;
      s.atk = (s.atk + 1) % 3;
      if (s.atk === 0) { s.mode = 'spiral'; s.timer = 2.5; s.acc = 0; s.sw = rand(0, 6); a.sfx('whoosh'); }
      else if (s.atk === 1) {
        const n = s.stage >= 2 ? 3 : 2;
        for (let i = 0; i < n; i++) a.shot(1, s.x + (i - (n - 1) / 2) * 0.9, s.y - 0.8, (i - (n - 1) / 2) * 1.6, -2.4, 0, 0, 0, 2.6);
        a.sfx('chirp');
        s.timer = 1.7 - s.rage * 0.4;
      } else {
        const t = 2.2;
        [-1.3, 0, 1.3].forEach((o, i) => a.shot(3, s.x + o * 0.3, s.y - 0.5, (a.px + o - s.x) / t, [4.6, 6.2, 5.2][i], 9));
        a.sfx('pop');
        s.timer = 1.9 - s.rage * 0.4;
      }
    },
  },
  {
    // ------------------------------------------------------------ 2. Sir Jack
    id: 'jack', name: 'SIR JACK', title: 'THE HEADLESS KNIGHT', color: 0xff5a1f, face: 1, sx: 0.96, sy: 1.12, hp: 85, R: 2.0,
    intro: 'NONE SHALL PASS! …anyone seen my head?', taunts: ['Ha! An eye! A start!', 'En garde, you fruit bat!'], death: 'Tell my head… I loved it…',
    build() {
      const top = [], body = [];
      P(top, new THREE.TorusGeometry(0.9, 0.075, 8, 20), GOLD, 0, 0.5, 0, Math.PI / 2);
      P(top, cyl(0.93, 0.9, 0.42, 12), IRON, 0, 0.71, 0);
      P(top, cyl(0.5, 0.93, 0.17, 12), IRON, 0, 1.0, 0);
      P(top, new THREE.SphereGeometry(0.16, 8, 6), GOLD, 0, 1.12, 0);
      for (let i = 0; i < 8; i++) P(top, new THREE.SphereGeometry(0.05, 5, 4), GOLD, Math.cos((i / 8) * TAU) * 0.93, 0.5, Math.sin((i / 8) * TAU) * 0.93);
      P(top, new THREE.ConeGeometry(0.2, 1.5, 6), 0xe0334a, 0, 1.7, -0.42, -0.55, 0, 0, 1, 1, 0.35);
      P(top, new THREE.ConeGeometry(0.15, 1.1, 6), 0xff6b7a, 0.1, 1.55, -0.62, -0.85, 0, 0.15, 1, 1, 0.35);
      P(body, new THREE.TorusGeometry(0.96, 0.1, 8, 20), GOLD, 0, -0.56, 0, Math.PI / 2);
      for (const sd of [1, -1]) {
        P(body, new THREE.SphereGeometry(0.54, 10, 8), IRON, sd * 1.2, -0.26, 0, 0, 0, sd * 0.3);
        P(body, new THREE.ConeGeometry(0.15, 0.5, 6), GOLD, sd * 1.28, 0.34, 0, 0, 0, sd * 0.35);
      }
      return { top, body };
    },
    update(s, dt, a) {
      s.bob = Math.sin(s.t * 1.9) * 0.06;
      const low = a.shipY + 2.5, span = s.yTop - low;
      if (s.mode === 'tele') {
        if (s.timer > 0.32) s.x += (a.px - s.x) * Math.min(1, dt * 4);
        s.bob = 0.55 * smoothstep(0.85, 0.3, s.timer);
        a.glow(s.x, s.y + s.bob, 1, 1, 0.25, 0.15, s.R * 1.9, 0.55);
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'dash'; s.timer = 0.36; a.sfx('whoosh'); a.shake(0.25); }
        return;
      }
      if (s.mode === 'dash') {
        const u = 1 - s.timer / 0.36;
        s.yOff = -span * u * u * (3 - 2 * u) * (0.35 + 0.65 * u);
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'back'; s.timer = 1.25; s.hitPlayer = false; a.shake(0.5); a.sfx('pop'); }
        return;
      }
      if (s.mode === 'back') {
        const u = 1 - s.timer / 1.25;
        s.yOff = -span * (1 - easeInOutCubic(u));
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'idle'; s.yOff = 0; s.timer = 1.2; }
        return;
      }
      s.x += (Math.sin(s.t * 0.9) * a.Lx * 0.4 - s.x) * Math.min(1, dt * 3);
      s.timer -= dt;
      if (s.timer > 0) return;
      s.atk = (s.atk + 1) % 3;
      if (s.atk === 0) { s.mode = 'tele'; s.timer = 0.95 - s.rage * 0.2; a.say('CHAAAARGE!'); a.sfx('roar'); }
      else if (s.atk === 1) {
        const t = 1.9;
        [-1.6, 0, 1.6].forEach((o, i) => a.shot(2, s.x + o * 0.4, s.y - 0.6, (a.px + o - s.x - o * 0.4) / t, [7.5, 9, 7.5][i], 14));
        a.sfx('pop');
        s.timer = 2.1 - s.rage * 0.5;
      } else {
        const sp = 6.5 + a.lvl * 0.08;
        for (let i = -2; i <= 2; i++) a.shot(0, s.x, s.y - 1.1, i * 1.35, -sp * (1 - Math.abs(i) * 0.1), 0);
        a.sfx('chirp');
        s.timer = 1.4 - s.rage * 0.3;
      }
    },
  },
  {
    // ------------------------------------------------------------ 3. Strawbones
    id: 'straw', name: 'STRAWBONES', title: 'THE SCARECROW KING', color: 0xffb347, face: 0, sx: 1.06, sy: 0.94, hp: 105, R: 2.0,
    intro: 'CAW! …I mean… BEGONE, winged vermin!', taunts: ['My eyes! I can see… CROWS?', "You call THAT a face?"], death: "Tell the crows… dinner's off…",
    build() {
      const top = [], body = [];
      P(top, cyl(1.55, 1.68, 0.07, 18), STRAW, 0.04, 0.63, 0.03, -0.08, 0, 0.1);
      P(top, cyl(0.68, 0.8, 0.52, 14), STRAW, 0.02, 0.9, 0, -0.05, 0, 0.06);
      P(top, cyl(0.81, 0.82, 0.15, 14), 0x4a3018, 0.02, 0.74, 0, -0.05, 0, 0.06);
      for (let i = 0; i < 12; i++) { // straw poking out under the brim
        const a = (i / 12) * TAU + 0.2;
        const ax = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        body.push({ geo: new THREE.BoxGeometry(0.045, 0.6, 0.045), color: 0xe8c766, matrix: MQ(Math.sin(a) * 1.25, 0.42, Math.cos(a) * 1.25, ax, 1.25 + (i % 3) * 0.1), emit: 0 });
      }
      P(body, cyl(0.1, 0.13, 2.6, 6), 0x5a3d22, 0, -1.9, -0.2);
      P(body, cyl(0.075, 0.075, 4.1, 6), 0x5a3d22, 0, -1.05, -0.2, 0, 0, Math.PI / 2);
      for (const [sd, col, col2] of [[1, 0x5d4030, 0x8a5a3a], [-1, 0x3f5d3a, 0x2b4028]]) {
        P(body, cyl(0.32, 0.22, 1.6, 7), col, sd * 1.3, -1.05, -0.2, 0, 0, sd * Math.PI / 2);
        P(body, new THREE.BoxGeometry(0.34, 0.05, 0.3), col2, sd * 1.1, -0.93, -0.05, 0, 0, 0.2);
        P(body, new THREE.ConeGeometry(0.24, 0.6, 6), 0xe8c766, sd * 2.2, -1.05, -0.2, 0, 0, sd * -Math.PI / 2);
      }
      P(body, new THREE.SphereGeometry(1, 8, 6).scale(0.17, 0.14, 0.3), CROW, 0.82, 0.78, 0.12);
      P(body, new THREE.SphereGeometry(0.115, 8, 6), CROW, 0.9, 0.9, -0.14);
      P(body, new THREE.ConeGeometry(0.045, 0.2, 4).rotateX(-Math.PI / 2), 0xd9a441, 0.9, 0.88, -0.3);
      P(body, new THREE.SphereGeometry(0.024, 5, 4), 0xffb347, 0.94, 0.93, -0.23, 0, 0, 0, 1, 1, 1, 1);
      P(body, new THREE.SphereGeometry(0.024, 5, 4), 0xffb347, 0.86, 0.93, -0.23, 0, 0, 0, 1, 1, 1, 1);
      return { top, body };
    },
    update(s, dt, a) {
      s.x += (Math.sin(s.t * 0.55) * a.Lx * 0.45 - s.x) * Math.min(1, dt * 1.9);
      s.bob = Math.sin(s.t * 2.3) * 0.08;
      if (s.mode === 'spray') {
        s.acc += dt;
        if (s.acc > 0.34) {
          s.acc = 0;
          s.sw++;
          const base = Math.atan2(a.px - s.x, s.y - a.shipY), sp = 8.6 + a.lvl * 0.1;
          for (let i = -3; i <= 3; i++) a.shot(4, s.x, s.y - 1.2, Math.sin(base + i * 0.1) * sp, -Math.cos(base + i * 0.1) * sp, 0);
          a.sfx('whoosh');
        }
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'idle'; s.timer = 1.6; }
        return;
      }
      s.timer -= dt;
      if (s.timer > 0) return;
      s.atk = (s.atk + 1) % 3;
      if (s.atk === 0) {
        const n = 4 + (s.stage >= 2 ? 2 : 0);
        for (let i = 0; i < n; i++) a.crow(s.x + (i % 2 ? 1 : -1) * 1.4, s.y + 0.6, i % 2 ? 1 : -1, i * 0.28);
        a.say('CAW! CAW!'); a.sfx('chirp');
        s.timer = 3.2 - s.rage * 0.6;
      } else if (s.atk === 1) { s.mode = 'spray'; s.timer = 1.1; s.acc = 0.3; s.sw = 0; }
      else {
        for (let i = -1; i <= 1; i++) a.shot(1, s.x + i * 1.5, s.y - 0.6, i * 1.2, -3.4, 0, 0, 0, 2.2);
        a.sfx('chirp');
        s.timer = 1.8 - s.rage * 0.4;
      }
    },
  },
  {
    // ------------------------------------------------------------ 4. The Hollow King
    id: 'king', name: 'THE HOLLOW KING', title: 'RULER OF THE MIST', color: 0xbfe0ff, face: 1, sx: 1.1, sy: 1.04, hp: 140, R: 2.0, ghost: 1,
    intro: 'I am… hollow inside. JOIN ME.', taunts: ['At last… I can SEE the moon!', 'A mouth! Now I can taste FEAR!'], death: 'At last… I am… full…',
    build() {
      const top = [], body = [];
      P(top, cyl(0.76, 0.82, 0.36, 10), GOLD, 0, 0.82, 0);
      for (let i = 0; i < 6; i++) P(top, new THREE.ConeGeometry(0.13, 0.36, 4), GOLD, Math.cos((i / 6) * TAU) * 0.74, 1.16, Math.sin((i / 6) * TAU) * 0.74);
      P(top, new THREE.SphereGeometry(0.1, 6, 5), 0xff4d6d, 0, 0.9, 0.8, 0, 0, 0, 1, 1, 1, 1);
      P(top, new THREE.SphereGeometry(0.08, 6, 5), 0x5be3ff, 0.68, 0.88, 0.42, 0, 0, 0, 1, 1, 1, 1);
      P(top, new THREE.SphereGeometry(0.08, 6, 5), 0x5be3ff, -0.68, 0.88, 0.42, 0, 0, 0, 1, 1, 1, 1);
      P(body, cyl(1.08, 0.9, 0.16, 16), 0xf2f4ff, 0, -0.7, 0);
      P(body, cyl(0.9, 1.0, 0.14, 16), 0xdfe6ff, 0, -0.84, 0);
      const tail = [[0, -1.25, -0.3, 0.5], [0.05, -1.62, -0.72, 0.38], [0.22, -1.96, -1.12, 0.27], [-0.08, -2.22, -1.5, 0.17]];
      for (const [x, y, z, r] of tail) P(body, new THREE.SphereGeometry(r, 9, 7), 0xbfe3ff, x, y, z, 0, 0, 0, 1, 1, 1, 0.6);
      return { top, body };
    },
    update(s, dt, a) {
      const out = s.mode === 'fade' ? smoothstep(0.2, 0.5, s.timer) : s.mode === 'appear' ? smoothstep(0.4, 0.0, s.timer) : 1;
      s.alpha = out;
      if (s.mode === 'fade') {
        s.timer -= dt;
        if (s.timer <= 0) { s.x = rand(-1, 1) * a.Lx * 0.55; s.mode = 'appear'; s.timer = 0.4; a.sfx('token'); }
        return;
      }
      if (s.mode === 'appear') { s.timer -= dt; if (s.timer <= 0) { s.mode = 'idle'; s.timer = 0.7; } return; }
      if (s.mode === 'aim') {
        if (s.timer > 0.3) s.beamX += (a.px - s.beamX) * Math.min(1, dt * 5);
        a.beam(s.beamX, 0.42, 0.25 + 0.15 * Math.sin(s.t * 40));
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'fire'; s.timer = 0.55; s.hitPlayer = false; a.sfx('screech'); a.shake(0.3); }
        return;
      }
      if (s.mode === 'fire') {
        const u = s.timer / 0.55;
        a.beam(s.beamX, 0.55, 1 + u * 0.6);
        if (!s.hitPlayer && Math.abs(a.px - s.beamX) < 0.62) { s.hitPlayer = true; a.damage(34, s.beamX); }
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'idle'; s.timer = 1.3; }
        return;
      }
      s.x += (Math.sin(s.t * 0.5) * a.Lx * 0.45 - s.x) * Math.min(1, dt * 1.6);
      s.bob = Math.sin(s.t * 1.4) * 0.14;
      if (s.mode === 'crown') {
        s.timer -= dt;
        if (s.timer <= 0) { s.mode = 'idle'; s.timer = 1.0; this.top.visible = true; }
        return;
      }
      s.timer -= dt;
      if (s.timer > 0) return;
      s.atk = (s.atk + 1) % 4;
      if (s.atk === 0) { s.mode = 'aim'; s.timer = 1.0 - s.rage * 0.2; s.beamX = s.x; a.say('KNEEL.'); }
      else if (s.atk === 1) { s.mode = 'fade'; s.timer = 0.5; a.sfx('token'); }
      else if (s.atk === 2) {
        const n = 3 + (s.stage >= 2 ? 1 : 0);
        for (let i = 0; i < n; i++) a.ghost(clamp(s.x + (i - (n - 1) / 2) * 1.7, -a.Lx + 0.8, a.Lx - 0.8));
        a.say('Rise, my subjects!'); a.sfx('roar');
        s.timer = 2.6 - s.rage * 0.5;
      } else {
        this.top.visible = false;
        a.shot(5, s.x, s.y + 1.6, 9.5, -1.2, 0, 0, -11);
        a.sfx('whoosh');
        s.mode = 'crown';
        s.timer = 1.85;
      }
    },
  },
];

export class Boss {
  constructor(scene, index, tier = 0) {
    this.def = BOSSES[index % BOSSES.length];
    const d = this.def;
    this.mat = makeDecorMaterial(1);
    this.group = new THREE.Group();
    this.group.visible = false;
    const parts = d.build();
    this.top = new THREE.Mesh(mergeParts(parts.top), this.mat);
    this.body = new THREE.Mesh(mergeParts(parts.body), this.mat);
    this.group.add(this.top, this.body);
    scene.add(this.group);
    this.beam = makeBeam(scene, 0xffd23f);
    const hp = Math.round(d.hp * (1 + 0.35 * tier));
    this.s = {
      def: d, id: d.id, name: d.name, title: d.title, color: d.color, face: d.face, ghost: d.ghost || 0,
      hp, max: hp, stage: 0, carve: 0, rage: tier * 0.15, R: d.R, d: 17,
      x: 0, y: 0, yTop: 0, yOff: 0, bob: 0, t: 0, mode: 'idle', timer: 1.8, atk: -1, acc: 0, sw: 0,
      alpha: 1, flash: 0, beamX: 0, hitPlayer: false, dead: false, deadT: 0,
    };
  }

  update(dt, api) {
    const s = this.s;
    s.t += dt;
    s.flash = Math.max(0, s.flash - dt * 5);
    s.carve += (s.stage - s.carve) * Math.min(1, dt * 12);
    if (s.dead) {
      s.deadT += dt;
      const u = Math.min(1, s.deadT / 1.7);
      this.top.position.set(Math.sin(s.deadT * 3) * u * 1.4, u * u * 7, 0);
      this.top.rotation.set(u * 9, u * 5, u * 7);
      this.body.position.y = -u * u * 6;
      this.body.rotation.x = u * 2.5;
      this.mat.uniforms.uFlash.value = Math.max(0, Math.sin(s.deadT * 30)) * (1 - u);
      this.mat.uniforms.uAlpha.value = 1;
      s.alpha = 1 - smoothstep(0.75, 1, u);
      this.beam.visible = false;
      return;
    }
    s.y = s.yTop + s.yOff + s.bob;
    this.def.update.call(this, s, dt, api);
    s.y = s.yTop + s.yOff + s.bob;
    this.mat.uniforms.uFlash.value = s.flash;
    this.mat.uniforms.uAlpha.value = s.alpha;
  }

  /** Draw the props at the head's world position. */
  draw(field, api) {
    const s = this.s;
    view.toWorld(s.x, s.y, s.d, this.group.position);
    const k = s.R * view.K * s.d;
    this.group.scale.setScalar(k);
    this.group.rotation.z = Math.sin(s.t * 1.3) * 0.06 + (s.mode === 'dash' ? Math.sin(s.t * 50) * 0.05 : 0);
    this.group.visible = s.alpha > 0.02;
    // the head itself is one more pumpkin instance
    const c = api.headColor;
    field.push(this.group.position.x, this.group.position.y, this.group.position.z,
      k * s.def.sx, k * s.def.sy, k * s.def.sx, c.r, c.g, c.b, s.carve, s.flash, s.squash || 0, s.tilt || 0, 0.3, s.face, s.ghost, s.ghost ? s.alpha : 1);
    if (s.flash > 0.01) api.fx.glow(this.group.position.x, this.group.position.y, this.group.position.z, 1, 0.6, 0.3, k * 1.7, s.flash * 0.5);
  }

  dispose() {
    this.group.parent.remove(this.group);
    this.beam.parent.remove(this.beam);
  }
}
