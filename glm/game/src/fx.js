// Feel: GPU particles, glow sprites, the shared light pool, screen shake, hit-stop and slow motion.
// Particles are simulated in the vertex shader from (start, velocity, birth), so spawning costs a
// few floats and the CPU does no per-particle work at all.
import * as THREE from 'three';
import { makeMat, makeInstanced, shared } from './glsl.js';
import { clamp, smoothstep } from './util.js';

export const BILLBOARD = /* glsl */ `
vec3 billboard(vec3 c, vec2 q, float size){
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  return c + (r * q.x + u * q.y) * size;
}`;

const PART_ATTRS = { aP0: 3, aVel: 3, aInfo: 4, aCol: 3, aExtra: 4 };

const PART_VS = BILLBOARD + /* glsl */ `
attribute vec3 aP0; attribute vec3 aVel; attribute vec4 aInfo; attribute vec3 aCol; attribute vec4 aExtra;
varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  float age = uTime - aInfo.x;
  float t = clamp(age / aInfo.y, 0.0, 1.0);
  float alive = (age >= 0.0 && age < aInfo.y) ? 1.0 : 0.0;
  float drag = aExtra.y;
  float k = drag > 0.001 ? (1.0 - exp(-drag * age)) / drag : age;
  vec3 c = aP0 + aVel * k + vec3(0.0, aExtra.x, 0.0) * age * age;
  float size = mix(aInfo.z, aInfo.w, t) * alive;
  float shape = aExtra.z;
  float fade = shape < 0.5 ? pow(1.0 - t, 1.4) : (shape < 1.5 ? (1.0 - t) * smoothstep(0.0, 0.12, t) : sin(3.14159 * t));
  float dist = length(c - cameraPosition);
  vQ = position.xy;
  vCol = vec4(aCol, fade * exp(-(0.007 * dist + 0.00022 * dist * dist)));
  vShape = shape;
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(c, position.xy, size), 1.0);
}`;

const GLOW_VS = BILLBOARD + /* glsl */ `
attribute vec3 aP; attribute vec4 aC; attribute vec4 aS;
varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  float dist = length(aP - cameraPosition);
  vQ = position.xy;
  vCol = vec4(aC.rgb, aC.a * exp(-(0.007 * dist + 0.00022 * dist * dist)));
  vShape = aS.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(aP, position.xy, aS.x), 1.0);
}`;

// shape 0: soft glow, 1: expanding ring, 2: spark with a halo
const ADD_FS = /* glsl */ `
varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  float r = length(vQ) * 2.0;
  float a;
  if (vShape < 0.5) { a = 1.0 - smoothstep(0.0, 1.0, r); a *= a; }
  else if (vShape < 1.5) { a = 1.0 - smoothstep(0.0, 0.16, abs(r - 0.78)); }
  else { a = 1.0 - smoothstep(0.0, 0.3, r); a += (1.0 - smoothstep(0.0, 1.0, r)) * 0.22; }
  gl_FragColor = vec4(vCol.rgb * a * vCol.a, 1.0);
}`;

const SMOKE_FS = /* glsl */ `
varying vec2 vQ; varying vec4 vCol; varying float vShape;
void main(){
  vec2 q = vQ * 2.0;
  float n = vnoise(q * 1.7 + vCol.rgb.xy * 40.0 + uTime * 0.25);
  float a = (1.0 - smoothstep(0.25, 1.0, length(q))) * (0.55 + 0.45 * n) * vCol.a * 0.2;
  gl_FragColor = vec4(finish(vCol.rgb * (0.6 + 0.6 * n)), a);
}`;

const CHUNK_VS = BILLBOARD + /* glsl */ `
attribute vec3 aP0; attribute vec3 aVel; attribute vec4 aInfo; attribute vec3 aCol; attribute vec4 aExtra;
varying vec3 vN; varying vec3 vW; varying vec3 vCol;
void main(){
  float age = uTime - aInfo.x;
  float t = clamp(age / aInfo.y, 0.0, 1.0);
  float alive = (age >= 0.0 && age < aInfo.y) ? 1.0 : 0.0;
  float drag = aExtra.y;
  float k = drag > 0.001 ? (1.0 - exp(-drag * age)) / drag : age;
  vec3 c = aP0 + aVel * k + vec3(0.0, aExtra.x, 0.0) * age * age;
  vec3 axis = vec3(cos(aExtra.z), sin(aExtra.z) * cos(aExtra.w), sin(aExtra.z) * sin(aExtra.w));
  float ang = aInfo.w * age;
  float ca = cos(ang); float sa = sin(ang);
  vec3 p = position * aInfo.z * alive * (1.0 - smoothstep(0.82, 1.0, t));
  vec3 n = normal;
  p = p * ca + cross(axis, p) * sa + axis * dot(axis, p) * (1.0 - ca);
  n = n * ca + cross(axis, n) * sa + axis * dot(axis, n) * (1.0 - ca);
  vW = c + p; vN = n; vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const CHUNK_FS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vCol;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  gl_FragColor = vec4(finish(applyFog(toonN(N, V, vCol, 0.4), vW, 1.0)), 1.0);
}`;

const C = (hex) => new THREE.Color(hex);
const COL = {
  ember: C(0xff7a1a), spark: C(0xffd23f), hot: C(0xfff0b0), seed: C(0xf3e3b2), pale: C(0xffe9c4),
  cyan: C(0x5be3ff), violet: C(0x8f7bff), green: C(0x8affc1), white: C(0xffffff), smoke: C(0x3e3a6a),
  ghost: C(0x9fe6ff), red: C(0xff4d6d), gold: C(0xffc23f),
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class FX {
  constructor(scene) {
    this.scene = scene;
    const quad = new THREE.PlaneGeometry(1, 1);
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.systems = [];
    const sys = (name, geo, vs, fs, max, opts) => {
      const s = makeInstanced(geo, makeMat(vs, fs, {}, opts), max, PART_ATTRS);
      s.name = name;
      for (let i = 0; i < max; i++) {
        s.data.aInfo.arr[i * 4] = -100;
        s.data.aInfo.arr[i * 4 + 1] = 1;
      }
      s.upload();
      s.dirty = false;
      s.mesh.renderOrder = 10;
      scene.add(s.mesh);
      this.systems.push(s);
      return s;
    };
    this.sparks = sys('sparks', quad, PART_VS, ADD_FS, 360, add);
    this.smoke = sys('smoke', quad, PART_VS, SMOKE_FS, 110, { transparent: true, depthWrite: false });
    this.smoke.mesh.renderOrder = 8;
    const chunkMat = makeMat(CHUNK_VS, CHUNK_FS, {}, { side: THREE.DoubleSide });
    const wedge = makeInstanced(new THREE.SphereGeometry(1, 4, 3, 0, 1.1, 0.5, 0.9), chunkMat, 150, PART_ATTRS);
    const seed = makeInstanced(new THREE.SphereGeometry(1, 5, 4).scale(0.55, 1, 0.22), chunkMat, 90, PART_ATTRS);
    this.chunks = this.adopt('chunks', wedge, 150);
    this.seeds = this.adopt('seeds', seed, 90);

    this.glows = makeInstanced(quad, makeMat(GLOW_VS, ADD_FS, {}, add), 220, { aP: 3, aC: 4, aS: 4 });
    this.glows.mesh.renderOrder = 9;
    this.glows.setCount(0);
    scene.add(this.glows.mesh);
    this.ng = 0;

    for (const s of this.systems) s.setCount(s.max); // every slot is always drawn; dead particles collapse to nothing
    this.head = { sparks: 0, smoke: 0, chunks: 0, seeds: 0 };
    this.time = 0;
    this.q = 0;                      // quality tier: 0 best
    this.trauma = 0;
    this.shakeT = 0;
    this.shake = { x: 0, y: 0, roll: 0 };
    this.stop = 0;
    this.slowT = 0; this.slowDur = 0; this.slowScale = 1;
    this.timeScale = 1;
    this.flashV = 0;
    this.flashes = [];
    for (let i = 0; i < 3; i++) this.flashes.push({ t: 0, dur: 1, x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, pow: 0 });
    this.flashIdx = 0;
    this.lp = shared.uLightPos.value;
    this.lc = shared.uLightCol.value;
  }

  adopt(name, s, max) {
    s.name = name;
    this.scene.add(s.mesh);
    for (let i = 0; i < max; i++) {
      s.data.aInfo.arr[i * 4] = -100;
      s.data.aInfo.arr[i * 4 + 1] = 1;
    }
    s.upload();
    s.dirty = false;
    this.systems.push(s);
    return s;
  }

  // ------------------------------------------------------------ lights (slots 5-7 are short flashes)
  setLight(i, x, y, z, col, power) {
    this.lp[i * 3] = x; this.lp[i * 3 + 1] = y; this.lp[i * 3 + 2] = z;
    this.lc[i * 4] = col.r; this.lc[i * 4 + 1] = col.g; this.lc[i * 4 + 2] = col.b; this.lc[i * 4 + 3] = power;
  }
  flashLight(x, y, z, col, power, dur) {
    const f = this.flashes[this.flashIdx];
    this.flashIdx = (this.flashIdx + 1) % this.flashes.length;
    f.t = dur; f.dur = dur; f.x = x; f.y = y; f.z = z; f.r = col.r; f.g = col.g; f.b = col.b; f.pow = power;
  }

  // ------------------------------------------------------------ camera feel
  addShake(a) {
    this.trauma = Math.min(1, this.trauma + a);
  }
  hitStop(d) {
    this.stop = Math.max(this.stop, d);
  }
  slowMo(scale, dur) {
    if (scale < this.slowScale || this.slowT <= 0) this.slowScale = scale;
    this.slowT = Math.max(this.slowT, dur);
    this.slowDur = Math.max(this.slowDur, dur);
  }
  tick(real) {
    this.stop = Math.max(0, this.stop - real);
    if (this.slowT > 0) {
      this.slowT -= real;
      const u = 1 - this.slowT / this.slowDur;
      this.timeScale = u > 0.65 ? this.slowScale + (1 - this.slowScale) * smoothstep(0.65, 1, u) : this.slowScale;
      if (this.slowT <= 0) { this.timeScale = 1; this.slowScale = 1; this.slowDur = 0; }
    }
    return this.stop > 0 ? 0.04 : this.timeScale;
  }

  // ------------------------------------------------------------ particles
  emit(sys, p, v, life, s0, s1, col, grav, drag, sh0, sh1) {
    const d = sys.data, i = this.head[sys.name];
    this.head[sys.name] = (i + 1) % sys.max;
    d.aP0.arr[i * 3] = p.x; d.aP0.arr[i * 3 + 1] = p.y; d.aP0.arr[i * 3 + 2] = p.z;
    d.aVel.arr[i * 3] = v.x; d.aVel.arr[i * 3 + 1] = v.y; d.aVel.arr[i * 3 + 2] = v.z;
    // birth is stamped from the one shared clock
    d.aInfo.arr[i * 4] = shared.uTime.value; d.aInfo.arr[i * 4 + 1] = life; d.aInfo.arr[i * 4 + 2] = s0; d.aInfo.arr[i * 4 + 3] = s1;
    d.aCol.arr[i * 3] = col.r; d.aCol.arr[i * 3 + 1] = col.g; d.aCol.arr[i * 3 + 2] = col.b;
    d.aExtra.arr[i * 4] = grav; d.aExtra.arr[i * 4 + 1] = drag; d.aExtra.arr[i * 4 + 2] = sh0; d.aExtra.arr[i * 4 + 3] = sh1;
    sys.dirty = true;
  }

  rndDir(out, up) {
    const z = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - z * z);
    return out.set(r * Math.cos(a), r * Math.sin(a) * (up || 1), z).normalize();
  }
  n(count) {
    return Math.max(1, Math.round(count * [1, 0.6, 0.32][this.q]));
  }

  /** A few sparks flying off a hit. dir = world direction the blow came from. */
  hit(p, dir, col, size) {
    const n = this.n(5);
    for (let i = 0; i < n; i++) {
      this.rndDir(_b);
      _b.multiplyScalar(1.5 + Math.random() * 2.5).addScaledVector(dir, 2.2);
      this.emit(this.sparks, p, _b, 0.18 + Math.random() * 0.2, size * 0.5, 0, col, -4, 3, 2, 0);
    }
    for (let i = 0; i < 2; i++) {
      this.rndDir(_b);
      _b.multiplyScalar(0.6).addScaledVector(dir, 1.2);
      this.emit(this.seeds, p, _b, 0.5 + Math.random() * 0.4, size * 0.16, size * 0.16, COL.seed, -12, 0.5, Math.random() * 6, Math.random() * 6);
    }
  }

  /** A pumpkin bursting open. `r` is its world radius, `big` scales the drama (1 normal, 2.5 mini-boss, 5 boss). */
  burst(p, r, skin, big) {
    const q = [1, 0.6, 0.32][this.q];
    const nC = Math.round((10 + big * 4) * q), nS = Math.round((6 + big * 3) * q), nK = Math.round((14 + big * 8) * q);
    for (let i = 0; i < nC; i++) {
      this.rndDir(_b, 1.2);
      _a.copy(p).addScaledVector(_b, r * 0.6);
      _b.multiplyScalar((2.2 + Math.random() * 2.6) * (0.7 + big * 0.35));
      this.emit(this.chunks, _a, _b, 0.75 + Math.random() * 0.45, r * (0.3 + Math.random() * 0.25), r * 0.3, skin, -11, 0.6, Math.random() * 6, Math.random() * 6);
    }
    for (let i = 0; i < nS; i++) {
      this.rndDir(_b, 1.1);
      _b.multiplyScalar(4 + Math.random() * 3.5);
      this.emit(this.seeds, p, _b, 0.8 + Math.random() * 0.5, r * 0.15, r * 0.15, COL.seed, -13, 0.3, Math.random() * 6, Math.random() * 6);
    }
    for (let i = 0; i < nK; i++) {
      this.rndDir(_b, 1.2);
      _b.multiplyScalar((2 + Math.random() * 5) * (1 + big * 0.25));
      this.emit(this.sparks, p, _b, 0.22 + Math.random() * 0.3, r * 0.55, 0, i % 3 ? COL.ember : COL.spark, -5, 2.5, 2, 0);
    }
    for (let i = 0; i < Math.round(4 * q) + (big > 3 ? 6 : 0); i++) {
      this.rndDir(_b, 1.4);
      _a.copy(p).addScaledVector(_b, r * 0.5);
      _b.multiplyScalar(0.9 * big ** 0.5);
      this.emit(this.smoke, _a, _b, 0.9 + Math.random() * 0.6, r * 0.7, r * 2.0 * (0.7 + big * 0.2), COL.smoke, 1.2, 1.4, 2, 0);
    }
    this.flashLight(p.x, p.y, p.z, COL.ember, 2.6 * big, 0.3 + big * 0.08);
  }

  ring(p, r, col, grow = 4, life = 0.35) {
    this.emit(this.sparks, p, _b.set(0, 0, 0), life, r, r * grow, col, 0, 0, 1, 0);
  }
  flash(p, r, col, life = 0.16) {
    this.emit(this.sparks, p, _b.set(0, 0, 0), life, r * 3, r * 0.6, col, 0, 0, 0, 0);
  }

  /** Glow sprites last one frame: call every frame for things that shine (lantern halos, engines). */
  glow(x, y, z, r, g, b, size, alpha = 1, shape = 0) {
    if (this.ng >= this.glows.max) return;
    const d = this.glows.data, i = this.ng++;
    d.aP.arr[i * 3] = x; d.aP.arr[i * 3 + 1] = y; d.aP.arr[i * 3 + 2] = z;
    d.aC.arr[i * 4] = r; d.aC.arr[i * 4 + 1] = g; d.aC.arr[i * 4 + 2] = b; d.aC.arr[i * 4 + 3] = alpha;
    d.aS.arr[i * 4] = size; d.aS.arr[i * 4 + 1] = shape;
  }

  update(real, gameDt) {
    this.time = shared.uTime.value;
    this.trauma = Math.max(0, this.trauma - real * 1.9);
    this.shakeT += real * 30;
    const s = this.trauma * this.trauma;
    this.shake.x = (Math.sin(this.shakeT * 1.31) + Math.sin(this.shakeT * 2.17) * 0.5) * 0.022 * s;
    this.shake.y = (Math.cos(this.shakeT * 1.73) + Math.sin(this.shakeT * 2.71) * 0.5) * 0.018 * s;
    this.shake.roll = Math.sin(this.shakeT * 1.11) * 0.012 * s;
    for (let i = 0; i < 3; i++) {
      const f = this.flashes[i], k = 5 + i;
      if (f.t > 0) {
        f.t -= real;
        const u = clamp(f.t / f.dur, 0, 1);
        this.setLight(k, f.x, f.y, f.z, f, f.pow * u * u);
      } else {
        this.lc[k * 4 + 3] = 0;
      }
    }
    for (const sys of this.systems) {
      if (sys.dirty) {
        sys.upload();
        sys.dirty = false;
      }
    }
    this.glows.setCount(this.ng);
    this.glows.upload();
    this.ng = 0;
  }
}
export { COL };
