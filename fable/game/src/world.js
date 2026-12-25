// The night itself: camera, moonlit sky, the scrolling graveyard path,
// trees, tombstones and the little lanterns that line the way.
import * as THREE from 'three';
import { GROUND_Y } from './config.js';
import { mergeParts, xf, makeLit, NOISE_GLSL } from './geo.js';
import { PumpkinBatch } from './pumpkins.js';

// One palette per "night" (every three levels the sky changes).
export const PALETTES = [
  { name: 'MOONLIT PATCH', haze: [0.17, 0.18, 0.43], top: [0.012, 0.016, 0.075], mid: [0.07, 0.08, 0.29],
    moon: [1.0, 0.96, 0.82], soilA: [0.034, 0.032, 0.09], soilB: [0.105, 0.105, 0.26],
    amb: [0.33, 0.34, 0.60], sun: [0.74, 0.80, 1.0] },
  { name: 'WITCHING HOUR', haze: [0.09, 0.27, 0.31], top: [0.004, 0.03, 0.05], mid: [0.025, 0.14, 0.19],
    moon: [0.80, 1.0, 0.84], soilA: [0.018, 0.05, 0.06], soilB: [0.07, 0.185, 0.18],
    amb: [0.27, 0.44, 0.47], sun: [0.66, 0.95, 0.86] },
  { name: 'BLOOD MOON', haze: [0.34, 0.11, 0.25], top: [0.05, 0.008, 0.035], mid: [0.20, 0.035, 0.12],
    moon: [1.0, 0.58, 0.40], soilA: [0.065, 0.02, 0.055], soilB: [0.20, 0.07, 0.14],
    amb: [0.50, 0.29, 0.44], sun: [1.0, 0.70, 0.66] },
];
const PAL_KEYS = ['haze', 'top', 'mid', 'moon', 'soilA', 'soilB', 'amb', 'sun'];

const SKY_VS = /* glsl */`
void main(){ gl_Position = vec4(position.xy, 0.5, 1.0); }
`;

const SKY_FS = /* glsl */`
uniform vec2 uRes;
uniform float uHorizon;
uniform vec2 uMoon;
uniform float uMoonR;
uniform float uS;
uniform float uTime;
uniform vec3 uHaze;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uMoonTint;
uniform float uClouds;
${NOISE_GLSL}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  if (uv.y < uHorizon - 0.02) { gl_FragColor = vec4(uHaze, 1.0); return; }
  float aspect = uRes.x / uRes.y;
  float h = clamp((uv.y - uHorizon) / max(1.0 - uHorizon, 0.001), 0.0, 1.0);
  vec3 col = mix(uHaze * 1.06, uMid, smoothstep(0.0, 0.6, h));
  col = mix(col, uTop, smoothstep(0.4, 1.0, h));
  vec2 q = vec2(uv.x * aspect, uv.y) / uS;

  // stars
  vec2 sp = q * 64.0;
  vec2 ci = floor(sp);
  vec2 cf = fract(sp) - 0.5;
  float rnd = hash21(ci);
  vec2 off = vec2(hash21(ci + 5.3), hash21(ci + 9.1)) - 0.5;
  float st = step(0.8, rnd) * (1.0 - smoothstep(0.0, 0.17, length(cf - off * 0.6)));
  st *= 0.55 + 0.45 * sin(uTime * (1.5 + rnd * 3.0) + rnd * 50.0);
  col += st * smoothstep(0.1, 0.55, h) * vec3(0.75, 0.82, 1.0);

  // moon
  vec2 mp = vec2((uv.x - uMoon.x) * aspect, uv.y - uMoon.y);
  float md = length(mp);
  float mk = md / uMoonR;
  float disc = 1.0 - smoothstep(uMoonR - 0.0025, uMoonR, md);
  vec2 mq = mp / uMoonR;
  float mare = vnoise(mq * 2.3 + 4.0) * 0.6 + vnoise(mq * 5.0 + 1.0) * 0.4;
  vec3 mcol = uMoonTint * (0.82 + 0.24 * smoothstep(0.35, 0.75, mare));
  mcol *= 1.0 - 0.12 * mk * mk;
  float halo = exp(-mk * 1.15) * 0.6 + exp(-mk * 0.38) * 0.2;
  col += mix(uMoonTint, uMid * 3.0 + uHaze, 0.55) * halo * (1.0 - disc);
  col = mix(col, mcol, disc);

  // drifting cloud wisps
  if (uClouds > 0.5) {
    float c = vnoise(vec2(q.x * 3.0 + uTime * 0.02, q.y * 15.0)) * 0.6
            + vnoise(vec2(q.x * 7.0 - uTime * 0.03, q.y * 32.0 + 7.0)) * 0.4;
    float band = smoothstep(0.55, 0.85, c) * smoothstep(0.02, 0.3, h) * (1.0 - smoothstep(0.7, 1.0, h));
    col = mix(col, uHaze * 1.2 + uMoonTint * 0.16 * exp(-mk * 0.5), band * 0.55);
  }

  // far treeline, hill and the house on it
  float x = q.x;
  float ridge = 0.016 + 0.010 * sin(x * 4.1 + 1.0) + 0.006 * sin(x * 9.7 + 2.0);
  float tx = x * 34.0;
  float ti = floor(tx);
  float tf = fract(tx);
  float tree = (1.0 - abs(tf - 0.5) * 2.0) * (0.012 + 0.03 * hash21(vec2(ti, 3.0))) * step(0.3, hash21(vec2(ti, 8.0)));
  float hx = abs(x - 0.13);
  float house = step(hx, 0.022) * (0.036 + 0.02 * (1.0 - hx / 0.022));
  float tw = abs(x - 0.112);
  house = max(house, step(tw, 0.007) * (0.078 - tw * 2.0));
  float silH = max(ridge + tree, ridge * 0.5 + house);
  float yy = (uv.y - uHorizon) / uS;
  float m = 1.0 - smoothstep(silH - 0.0012, silH + 0.0012, yy);
  vec3 silCol = mix(uHaze, uTop * 0.7 + uHaze * 0.16, smoothstep(-0.005, 0.04, yy));
  col = mix(col, silCol, m);
  // lit windows
  vec2 wq = vec2((x - 0.13) / 0.022, (yy - ridge * 0.5) / 0.036);
  float win = step(abs(abs(wq.x) - 0.45), 0.16) * step(abs(wq.y - 0.52), 0.15);
  win = max(win, step(tw, 0.0028) * step(abs(yy - ridge * 0.5 - 0.058), 0.005));
  col = mix(col, vec3(1.0, 0.72, 0.28) * (0.85 + 0.15 * sin(uTime * 9.0 + x * 400.0)), win * m);

  gl_FragColor = vec4(col, 1.0);
}
`;

const GROUND_VS = /* glsl */`
varying vec3 vW;
varying float vDepth;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const GROUND_FS = /* glsl */`
uniform float uScroll;
uniform vec3 uHaze;
uniform vec2 uFog;
uniform vec2 uFade;
uniform vec3 uSoilA;
uniform vec3 uSoilB;
varying vec3 vW;
varying float vDepth;
${NOISE_GLSL}
void main(){
  vec2 p = vec2(vW.x, vW.z - uScroll);
  float n1 = vnoise(p * 0.5);
  float n2 = vnoise(p * 2.3 + 17.0);
  // ploughed soil of the pumpkin patch
  float fur = 0.5 + 0.5 * cos((p.y * 1.5 + (n1 - 0.5) * 1.4) * 3.14159);
  vec3 soil = mix(uSoilA, uSoilB * 0.8, fur * (0.25 + 0.5 * n2));
  // the flagstone path down the middle
  vec2 tp = p / 1.9;
  tp.x += 0.5 * mod(floor(tp.y), 2.0);
  vec2 ti = floor(tp);
  vec2 tf = fract(tp);
  float edge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
  float gap = smoothstep(0.0, 0.075, edge);
  float tv = hash21(ti);
  vec3 stone = mix(uSoilA * 1.5, uSoilB * 0.92, 0.25 + 0.75 * tv) * (0.4 + 0.6 * gap) * (0.8 + 0.4 * n2);
  float lane = 1.0 - smoothstep(5.3, 6.5, abs(vW.x) + (n1 - 0.5) * 1.8);
  vec3 col = mix(soil, stone, lane);
  col = mix(col, uHaze, smoothstep(uFog.x, uFog.y, vDepth));
  gl_FragColor = vec4(col, 1.0 - smoothstep(uFade.x, uFade.y, vDepth));
}
`;

const Z_NEAR_WRAP = 14;
const Z_SPAN = 52;

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, 1, 2, 170);
    this.u = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uHaze: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Vector2(30, 44) },
      uFade: { value: new THREE.Vector2(40, 46) },
      uMoonDir: { value: new THREE.Vector3(-0.45, 0.75, 0.48).normalize() },
      uAmb: { value: new THREE.Vector3() },
      uMoonCol: { value: new THREE.Vector3() },
      uPx: { value: 500 },
    };
    this.skyU = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uHorizon: { value: 0.8 },
      uMoon: { value: new THREE.Vector2(0.7, 0.9) },
      uMoonR: { value: 0.07 },
      uS: { value: 1 },
      uTime: this.u.uTime,
      uHaze: this.u.uHaze,
      uTop: { value: new THREE.Vector3() },
      uMid: { value: new THREE.Vector3() },
      uMoonTint: { value: new THREE.Vector3() },
      uClouds: { value: 1 },
    };
    this.groundU = {
      uScroll: this.u.uScroll,
      uHaze: this.u.uHaze,
      uFog: this.u.uFog,
      uFade: this.u.uFade,
      uSoilA: { value: new THREE.Vector3() },
      uSoilB: { value: new THREE.Vector3() },
    };
    this.pal = {};
    this.palTo = 0;
    for (const k of PAL_KEYS) this.pal[k] = PALETTES[0][k].slice();
    this.w = 1; this.h = 1;
    this.base = new THREE.Vector3();
    this.shakeAmt = 0;
    this.speed = 2.6;
    this.speedTo = 2.6;
    this.faceTilt = -0.6;
    this.viewW = 11.6;
    this.unitsPerPx = 0.03;
    this.t = 0;
    this._v = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._out = { x: 0, y: 0 };
    this._buildSky();
    this._buildGround();
    this._buildScenery();
    this._applyPalette();
  }

  _buildSky() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.ShaderMaterial({
      uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS,
      depthTest: false, depthWrite: false,
    });
    this.sky = new THREE.Mesh(g, m);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
  }

  _buildGround() {
    const g = new THREE.PlaneGeometry(150, 76);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      uniforms: this.groundU, vertexShader: GROUND_VS, fragmentShader: GROUND_FS,
      transparent: true, depthWrite: true,
    });
    this.ground = new THREE.Mesh(g, m);
    this.ground.position.set(0, GROUND_Y, -12);
    this.ground.renderOrder = -50;
    this.ground.frustumCulled = false;
    this.scene.add(this.ground);
  }

  _buildScenery() {
    const lit = makeLit(this.u, { rim: 0.5 });
    const bark = 0x2a2450;
    const treeGeo = mergeParts([
      { geo: new THREE.CylinderGeometry(0.09, 0.25, 3.0, 6), matrix: xf(0, 1.5, 0), color: bark },
      { geo: new THREE.CylinderGeometry(0.04, 0.10, 1.5, 5), matrix: xf(0.5, 2.1, 0, 0, 0, -0.95), color: bark },
      { geo: new THREE.CylinderGeometry(0.04, 0.09, 1.3, 5), matrix: xf(-0.45, 2.5, 0, 0, 0, 0.85), color: bark },
      { geo: new THREE.CylinderGeometry(0.03, 0.07, 1.0, 5), matrix: xf(0.1, 1.5, 0.35, 0.9, 0, 0), color: bark },
      { geo: new THREE.CylinderGeometry(0.02, 0.05, 0.8, 4), matrix: xf(1.12, 2.85, 0, 0, 0, -0.25), color: bark },
      { geo: new THREE.CylinderGeometry(0.02, 0.05, 0.7, 4), matrix: xf(-0.98, 3.15, 0, 0, 0, 0.3), color: bark },
    ]);
    const ts = new THREE.Shape();
    ts.moveTo(-0.4, 0); ts.lineTo(0.4, 0); ts.lineTo(0.4, 0.7);
    ts.absarc(0, 0.7, 0.4, 0, Math.PI, false);
    ts.lineTo(-0.4, 0);
    const tombGeo = mergeParts([
      { geo: new THREE.ExtrudeGeometry(ts, { depth: 0.22, bevelEnabled: false, curveSegments: 6 }), matrix: xf(0, 0, -0.11), color: 0x3a3f68 },
      { geo: new THREE.BoxGeometry(1.0, 0.14, 0.4), matrix: xf(0, 0.05, 0), color: 0x2c3054 },
    ]);
    const crossGeo = mergeParts([
      { geo: new THREE.BoxGeometry(0.16, 1.3, 0.14), matrix: xf(0, 0.65, 0), color: 0x363a62 },
      { geo: new THREE.BoxGeometry(0.7, 0.16, 0.14), matrix: xf(0, 0.9, 0), color: 0x363a62 },
    ]);
    const mk = (geo, n) => {
      const im = new THREE.InstancedMesh(geo, lit, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      this.scene.add(im);
      return im;
    };
    this.trees = mk(treeGeo, 10);
    this.tombs = mk(tombGeo, 14);
    this.crosses = mk(crossGeo, 6);
    this.deco = new PumpkinBatch(16, this.u);
    this.scene.add(this.deco.mesh);
    this.items = [];
    const add = (kind, mesh, n) => {
      for (let i = 0; i < n; i++) {
        const it = { kind, mesh, i, x: 0, z: 0, s: 1, ry: 0, tz: 0, lit: 0, face: 0, seed: Math.random() };
        this._place(it, Z_NEAR_WRAP - Math.random() * Z_SPAN);
        this.items.push(it);
      }
    };
    add('tree', this.trees, 10);
    add('tomb', this.tombs, 14);
    add('cross', this.crosses, 6);
    add('pk', null, 16);
    this._dummy = new THREE.Object3D();
  }

  _place(it, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    it.z = z;
    it.seed = Math.random();
    if (it.kind === 'tree') {
      it.x = side * (7.2 + Math.random() * 8);
      it.s = 0.85 + Math.random() * 0.6;
      it.ry = Math.random() * 6.28;
      it.tz = (Math.random() - 0.5) * 0.16;
    } else if (it.kind === 'pk') {
      it.x = side * (6.7 + Math.random() * 6.5);
      it.s = 0.27 + Math.random() * 0.18;
      it.ry = (Math.random() - 0.5) * 0.8;
      it.lit = Math.random() < 0.6 ? 2 : 0;
      it.face = Math.floor(Math.random() * 4);
    } else {
      it.x = side * (6.0 + Math.random() * 7.5);
      it.s = 0.8 + Math.random() * 0.5;
      it.ry = (Math.random() - 0.5) * 0.5;
      it.tz = (Math.random() - 0.5) * 0.3;
    }
  }

  setPalette(i, instant) {
    this.palTo = ((i % PALETTES.length) + PALETTES.length) % PALETTES.length;
    if (instant) {
      for (const k of PAL_KEYS) this.pal[k] = PALETTES[this.palTo][k].slice();
      this._applyPalette();
    }
  }

  _applyPalette() {
    const p = this.pal;
    this.u.uHaze.value.fromArray(p.haze);
    this.u.uAmb.value.fromArray(p.amb);
    this.u.uMoonCol.value.fromArray(p.sun);
    this.skyU.uTop.value.fromArray(p.top);
    this.skyU.uMid.value.fromArray(p.mid);
    this.skyU.uMoonTint.value.fromArray(p.moon);
    this.groundU.uSoilA.value.fromArray(p.soilA);
    this.groundU.uSoilB.value.fromArray(p.soilB);
  }

  // Place the camera so that, whatever the screen shape, the bat sits a
  // thumb's height above the bottom edge and the far rows sit under the sky.
  resize(w, h, bufW, bufH) {
    this.w = w; this.h = h;
    const aspect = w / h;
    const wide = aspect > 1.15;
    const Y1 = wide ? 0.64 : 0.52, Y2 = wide ? 0.5 : 0.43, DEPTH = 24, WANT = 11.4;
    const D2R = Math.PI / 180;
    const calc = (p, t) => {
      const a1 = Math.atan(Y1 * t), a2 = Math.atan(Y2 * t);
      const hh = DEPTH / (1 / Math.tan(p - a2) - 1 / Math.tan(p + a1));
      const dist = hh / Math.sin(p + a1);
      return { hh, a1, width: 2 * dist * Math.cos(a1) * t * aspect };
    };
    let t = Math.tan(28 * D2R);
    let p;
    const PMIN = 34 * D2R, PMAX = 60 * D2R;
    if (calc(PMAX, t).width < WANT) {
      p = PMAX;
      for (let i = 0; i < 40 && calc(p, t).width < WANT && t < 1.0; i++) t += 0.012;
    } else if (calc(PMIN, t).width > WANT) {
      p = PMIN;
    } else {
      let lo = PMIN, hi = PMAX;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (calc(mid, t).width < WANT) lo = mid; else hi = mid;
      }
      p = (lo + hi) / 2;
    }
    const c = calc(p, t);
    const cam = this.camera;
    cam.fov = 2 * Math.atan(t) / D2R;
    cam.aspect = aspect;
    const cz = c.hh / Math.tan(p + c.a1);
    cam.position.set(0, c.hh, cz);
    cam.lookAt(0, 0, cz - c.hh / Math.tan(p));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    this.base.copy(cam.position);
    this.viewW = c.width;
    this.unitsPerPx = c.width / w;
    this.faceTilt = -(Math.PI / 2 - p) * 0.72;
    cam.getWorldDirection(this._fwd);
    const depthAt = (y, z) => (0 - cam.position.x) * this._fwd.x + (y - cam.position.y) * this._fwd.y + (z - cam.position.z) * this._fwd.z;
    this.u.uFog.value.set(depthAt(0, -8), depthAt(0, -30));
    this.u.uFade.value.set(depthAt(GROUND_Y, -27), depthAt(GROUND_Y, -35));
    this.u.uPx.value = bufH / (2 * t);
    const hv = this._v.set(0, GROUND_Y, -35.5).project(cam);
    const horizon = Math.min(0.93, 0.5 + 0.5 * hv.y);
    const moonPx = 0.15 * Math.min(w, h * 0.62);
    const moonR = moonPx / h;
    this.skyU.uRes.value.set(bufW, bufH);
    this.skyU.uHorizon.value = horizon;
    this.skyU.uMoonR.value = moonR;
    this.skyU.uS.value = moonR / 0.069;
    this.skyU.uMoon.value.set(aspect < 1 ? 0.70 : 0.76, Math.min(1 - moonR * 0.55, horizon + moonR * 1.22));
  }

  shake(a) { if (a > this.shakeAmt) this.shakeAmt = Math.min(1.6, a); }

  project(x, y, z) {
    const v = this._v.set(x, y, z).project(this.camera);
    this._out.x = (v.x * 0.5 + 0.5) * this.w;
    this._out.y = (-v.y * 0.5 + 0.5) * this.h;
    return this._out;
  }

  update(dt, realDt) {
    this.t += dt;
    this.u.uTime.value = this.t;
    this.speed += (this.speedTo - this.speed) * Math.min(1, dt * 1.5);
    const move = this.speed * dt;
    this.u.uScroll.value += move;
    // palette drift between nights
    const target = PALETTES[this.palTo];
    const k = Math.min(1, realDt * 1.2);
    let changed = false;
    for (const key of PAL_KEYS) {
      const a = this.pal[key], b = target[key];
      for (let i = 0; i < 3; i++) {
        const d = b[i] - a[i];
        if (Math.abs(d) > 0.0005) { a[i] += d * k; changed = true; }
      }
    }
    if (changed) this._applyPalette();
    for (const it of this.items) {
      it.z += move;
      if (it.z > Z_NEAR_WRAP) this._place(it, it.z - Z_SPAN);
    }
    // camera shake
    this.shakeAmt *= Math.exp(-realDt * 7.5);
    if (this.shakeAmt < 0.003) this.shakeAmt = 0;
    const s = this.shakeAmt * 0.42;
    const rt = performance.now() * 0.001;
    this.camera.position.set(
      this.base.x + Math.sin(rt * 71.0) * s,
      this.base.y + Math.sin(rt * 57.0 + 1.3) * s * 0.7,
      this.base.z + Math.sin(rt * 63.0 + 2.1) * s * 0.5);
  }

  // Called once per frame (even while paused) between fx.begin() and fx.end().
  submit(fx) {
    const d = this._dummy;
    for (const it of this.items) {
      const grow = Math.max(0, Math.min(1, (it.z + 37) / 9));
      if (it.kind === 'pk') continue;
      d.position.set(it.x, GROUND_Y, it.z);
      d.rotation.set(it.kind === 'tree' ? 0 : -0.38, it.ry, it.tz);
      const s = it.s * grow;
      d.scale.set(s, s, s);
      d.updateMatrix();
      it.mesh.setMatrixAt(it.i, d.matrix);
    }
    this.trees.instanceMatrix.needsUpdate = true;
    this.tombs.instanceMatrix.needsUpdate = true;
    this.crosses.instanceMatrix.needsUpdate = true;
    const WARM = World.WARM, SKIN = World.SKIN;
    this.deco.begin();
    for (const it of this.items) {
      if (it.kind !== 'pk') continue;
      const grow = Math.max(0, Math.min(1, (it.z + 37) / 9));
      const s = it.s * grow;
      this.deco.add(it.x, GROUND_Y + s * 0.74, it.z, s, s, s, this.faceTilt * 0.8, it.ry, 0,
        SKIN, WARM, it.lit, it.face, 0, it.seed, 0);
      if (it.lit > 0 && grow > 0.99) {
        const fl = 0.8 + 0.2 * Math.sin(this.t * 9 + it.seed * 30);
        fx.light(it.x, it.z + s * 1.1, s * 3.6, 0.42 * fl, 0.24 * fl, 0.07 * fl);
      }
    }
    this.deco.end();
  }
}
World.WARM = [1.0, 0.68, 0.22];
World.SKIN = [0.92, 0.4, 0.07];
