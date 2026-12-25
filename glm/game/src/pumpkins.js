// Instanced pumpkins. Every pumpkin shares one geometry; the carve stage is a per-instance
// value and the fragment shader cuts real holes (eyes, then nose + mouth) so you see the
// candle-lit inside through them.
import * as THREE from 'three';
import { makeMat, makeInstanced } from './glsl.js';

function latheBody() {
  const SU = 50, SV = 20;
  const pos = [], idx = [];
  for (let j = 0; j <= SV; j++) {
    const phi = (j / SV) * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const dimple = 0.1 * Math.sign(cp) * Math.exp(-(sp * sp) / 0.09);
    for (let i = 0; i <= SU; i++) {
      const th = (i / SU) * Math.PI * 2;
      const r = sp * (0.9 + 0.11 * sp) * (1 + 0.05 * Math.cos(th * 10) * Math.sqrt(sp));
      pos.push(Math.sin(th) * r, 0.8 * cp - dimple, Math.cos(th) * r);
    }
  }
  for (let j = 0; j < SV; j++) {
    for (let i = 0; i < SU; i++) {
      const a = j * (SU + 1) + i, b = a + SU + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function withPart(geo, value) {
  const n = geo.attributes.position.count;
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(value), 1));
  return geo;
}

// Body (for the lit inside) and body + stem (the outside skin).
export function buildPumpkinGeometry() {
  const body = withPart(latheBody(), 0);
  const inner = withPart(body.clone(), 0);
  const stem = withPart(new THREE.CylinderGeometry(0.085, 0.15, 0.5, 6, 1), 1)
    .translate(0.07, 0.88, 0).rotateZ(-0.3);
  const full = mergeTwo(body, stem);
  return { full, inner };
}

function mergeTwo(a, b) {
  const pa = a.attributes.position.array, pb = b.attributes.position.array;
  const na = a.attributes.normal.array, nb = b.attributes.normal.array;
  const ta = a.attributes.aPart.array, tb = b.attributes.aPart.array;
  const ia = a.index.array, ib = b.index.array;
  const off = a.attributes.position.count;
  const g = new THREE.BufferGeometry();
  const cat = (x, y) => {
    const o = new x.constructor(x.length + y.length);
    o.set(x); o.set(y, x.length);
    return o;
  };
  g.setAttribute('position', new THREE.BufferAttribute(cat(pa, pb), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(cat(na, nb), 3));
  g.setAttribute('aPart', new THREE.BufferAttribute(cat(ta, tb), 1));
  const index = new (ia.constructor)(ib.length);
  for (let i = 0; i < ib.length; i++) index[i] = ib[i] + off;
  g.setIndex(new THREE.BufferAttribute(cat(ia, index), 1));
  g.computeBoundingSphere();
  return g;
}

const ATTRS = { iPos: 3, iSize: 3, iCol: 3, iA: 4, iB: 4 };

const VS = /* glsl */ `
attribute float aPart;
attribute vec3 iPos;
attribute vec3 iSize;
attribute vec3 iCol;
attribute vec4 iA;   // x carve stage, y hit flash, z squash, w hit tilt
attribute vec4 iB;   // x phase, y face, z ghost, w solidity (0 = phased out)
varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec3 vCol; varying vec4 vA; varying vec4 vB; varying float vPart;
void main(){
  vec3 n = normalize(normal / iSize);
  vec3 p = position * iSize;
  float sq = iA.z;
  p.xz *= 1.0 + sq * 0.22; p.y *= 1.0 - sq * 0.28;
  float a = iA.w * 0.3 + sin(uTime * 1.6 + iB.x) * 0.035;
  float c = cos(a); float s = sin(a);
  p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
  a = iB.x + sin(uTime * 0.9 + iB.x * 2.0) * 0.08;
  c = cos(a); s = sin(a);
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  vec3 w = iPos + p;
  vW = w; vN = n; vL = position; vCol = iCol; vA = iA; vB = iB; vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const FS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec3 vCol; varying vec4 vA; varying vec4 vB; varying float vPart;

float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
  vec2 e0 = p1 - p0; vec2 e1 = p2 - p1; vec2 e2 = p0 - p2;
  vec2 v0 = p - p0; vec2 v1 = p - p1; vec2 v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float sdEll(vec2 p, vec2 r){
  float k0 = length(p / r); float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}
// A grin between two arcs, with rind teeth hanging from the top and standing up from the bottom.
float grin(vec2 p, float w, float h, float curve, float tw){
  float t = clamp(p.x / w, 0.0, 1.0);
  float arc = 1.0 - t * t;
  float yu = curve * arc + h * 0.5;
  float yl = curve * arc - h * 0.5;
  float d = max(p.x - w, max(yu - p.y, p.y - yl));
  float f = abs(fract(p.x / tw + 0.5) * 2.0 - 1.0);
  float f2 = abs(fract(p.x / tw) * 2.0 - 1.0);
  float up = max(p.y - yu, yu - 0.17 * arc * (1.0 - f) - p.y);
  float lo = max(yl - p.y, p.y - (yl + 0.14 * arc * (1.0 - f2)));
  return max(d, -min(up, lo));
}
// Face shapes in (angle around the stem, height). p.x is mirrored so only the right eye is needed.
void face(vec2 p, float id, out float dE, out float dN, out float dM){
  p.x = abs(p.x);
  if (id < 0.5) {
    dE = sdTri(p - vec2(0.46, 0.22), vec2(0.0, 0.22), vec2(-0.2, -0.13), vec2(0.2, -0.13));
    dN = sdTri(p - vec2(0.0, -0.08), vec2(0.0, 0.13), vec2(-0.13, -0.1), vec2(0.13, -0.1));
    dM = grin(p - vec2(0.0, -0.37), 0.6, 0.2, 0.1, 0.3);
  } else if (id < 1.5) {
    dE = sdTri(p - vec2(0.45, 0.24), vec2(0.2, 0.16), vec2(-0.18, -0.07), vec2(0.17, -0.13));
    dN = sdTri(p - vec2(0.0, -0.1), vec2(0.0, 0.14), vec2(-0.12, -0.09), vec2(0.12, -0.09));
    dM = grin(p - vec2(0.0, -0.38), 0.56, 0.16, -0.07, 0.28);
  } else if (id < 2.5) {
    dE = sdEll(p - vec2(0.45, 0.24), vec2(0.17, 0.2));
    dN = sdEll(p - vec2(0.0, -0.05), vec2(0.1, 0.13));
    dM = max(sdEll(p - vec2(0.0, -0.3), vec2(0.5, 0.24)), p.y + 0.3);
  } else {
    dE = sdTri(p - vec2(0.42, 0.2), vec2(0.22, 0.05), vec2(-0.16, 0.11), vec2(-0.12, -0.08));
    dN = max(abs(p.x) - 0.08, abs(p.y + 0.08) - 0.09);
    dM = max(abs(p.x) - 0.42, abs(p.y + 0.38) - 0.1);
  }
}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  vec3 albedo = vCol;
  if (vPart < 0.5) {
    float az = atan(vL.x, vL.z);
    albedo *= 0.9 + 0.1 * cos(az * 10.0) * smoothstep(0.9, 0.3, abs(vL.y));
    albedo *= 0.9 + 0.2 * vnoise(vL.xz * 7.0 + vL.y * 5.0);
  } else {
    albedo = vec3(0.09, 0.15, 0.035);
  }
  if (vPart < 0.5) {   // bend the normal along the ribs so the lobes catch the light
    float az = atan(vL.x, vL.z);
    N = normalize(N + vec3(cos(az), 0.0, -sin(az)) * (-0.13 * sin(az * 10.0) * smoothstep(1.0, 0.5, abs(vL.y))));
  }
  vec3 col = toonN(N, V, albedo, 0.45);
  // pumpkins are waxy: the moon behind them shines through the skin
  float sss = pow(clamp(dot(N, V), 0.0, 1.0), 1.4) * pow(clamp(dot(V, -uMoonDir), 0.0, 1.0), 4.0);
  col += albedo * albedo * sss * (vPart < 0.5 ? 0.8 : 0.0);
  if (vPart < 0.5 && vA.x > 0.001) {
    float dE; float dN; float dM;
    face(vec2(atan(vL.x, vL.z), vL.y) / 0.76, vB.y, dE, dN, dM);
    dE *= 0.76; dN *= 0.76; dM *= 0.76;
    float pe = clamp(vA.x, 0.0, 1.0);
    float pm = clamp(vA.x - 1.0, 0.0, 1.0);
    dE += (1.0 - pe) * 0.5;
    dN += (1.0 - pm) * 0.5;
    dM += (1.0 - pm) * 0.8;
    float d = min(dE, min(dN, dM));
    if (d < -0.016) discard;                       // the hole: the lit inside shows through
    float wall = 1.0 - smoothstep(0.0, 0.05, d);   // freshly cut, pale flesh
    col = mix(col, vec3(1.0, 0.55, 0.14) * (0.45 + 0.7 * smoothstep(0.4, -0.4, vL.y)), wall);
    col += vec3(1.0, 0.3, 0.04) * (1.0 - smoothstep(0.0, 0.22, d)) * (0.1 + 0.6 * vA.y);
  }
  col += vCol * vA.y * 1.6 + vec3(vA.y * 0.25);    // hit flash
  if (vB.z > 0.5) {                                // ghost: glowing rim, dithered while phased out
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
    float a = vB.w;
    col += vec3(0.45, 0.8, 1.0) * rim * 1.2 + albedo * 0.3;
    col *= mix(0.3, 1.0, a);
    if (a < 0.99) {
      float chk = mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0);
      if (chk > 0.5 && a < 0.6) discard;
    }
  }
  col = applyFog(col, vW, 1.0);
  gl_FragColor = vec4(finish(col), 1.0);
}`;

const INNER_FS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec3 vCol; varying vec4 vA; varying vec4 vB; varying float vPart;
void main(){
  vec3 fl = vL - vec3(0.0, -0.5, 0.15);
  float flame = 1.0 / (1.0 + 14.0 * dot(fl, fl));
  float up = clamp(vL.y * 0.8 + 0.5, 0.0, 1.0);
  float flick = 0.82 + 0.18 * sin(uTime * 11.0 + vB.x * 6.0) * sin(uTime * 7.3 + vB.x);
  // golden lantern light everywhere inside, hotter near the flame (icy blue for ghosts)
  float f = clamp(flame * 1.6, 0.0, 1.0);
  vec3 base = mix(vec3(1.5, 0.54, 0.045), vec3(0.45, 1.0, 1.4), vB.z);
  vec3 hot = mix(vec3(1.6, 0.95, 0.35), vec3(1.0, 1.3, 1.5), vB.z);
  vec3 col = mix(base, hot, f * f) * flick * (0.92 + 0.08 * (1.0 - up));
  col = applyFog(col, vW, 0.4);   // candlelight carries through the mist
  gl_FragColor = vec4(finish(col), 1.0);
}`;

export class PumpkinField {
  constructor(scene, max = 96) {
    const { full, inner } = buildPumpkinGeometry();
    this.max = max;
    this.outer = makeInstanced(full, makeMat(VS, FS), max, ATTRS);
    this.inner = makeInstanced(inner, makeMat(VS, INNER_FS, {}, { side: THREE.BackSide }), max, ATTRS);
    scene.add(this.outer.mesh, this.inner.mesh);
    this.decor = [];    // static lanterns: [iPos xyz, iSize xyz, iCol rgb, iA xyzw, iB xyzw]
    this.n = 0;
  }

  /** Add a lantern that never changes (fence posts, the title screen). */
  addDecor(pos, size, color, face, stage = 2, sy = size * 0.95) {
    const c = new THREE.Color(color);
    this.decor.push([pos.x, pos.y, pos.z, size, sy, size, c.r, c.g, c.b, stage, 0, 0, 0, Math.random() * 6, face, 0, 1]);
  }

  begin() {
    this.n = 0;
    for (const d of this.decor) this.push(d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11], d[12], d[13], d[14], d[15], d[16]);
  }

  push(x, y, z, sx, sy, sz, r, g, b, stage, flash, squash, tilt, phase, face, ghost, solid) {
    if (this.n >= this.max) return;
    const o = this.outer.data;
    let k = this.n * 3;
    o.iPos.arr[k] = x; o.iPos.arr[k + 1] = y; o.iPos.arr[k + 2] = z;
    o.iSize.arr[k] = sx; o.iSize.arr[k + 1] = sy; o.iSize.arr[k + 2] = sz;
    o.iCol.arr[k] = r; o.iCol.arr[k + 1] = g; o.iCol.arr[k + 2] = b;
    k = this.n * 4;
    o.iA.arr[k] = stage; o.iA.arr[k + 1] = flash; o.iA.arr[k + 2] = squash; o.iA.arr[k + 3] = tilt;
    o.iB.arr[k] = phase; o.iB.arr[k + 1] = face; o.iB.arr[k + 2] = ghost; o.iB.arr[k + 3] = solid;
    this.n++;
  }

  end() {
    const o = this.outer.data, inn = this.inner.data;
    // The lit inside is only drawn for pumpkins that actually have a hole.
    let m = 0;
    for (let i = 0; i < this.n; i++) {
      if (o.iA.arr[i * 4] < 0.03) continue;
      inn.iPos.arr.set(o.iPos.arr.subarray(i * 3, i * 3 + 3), m * 3);
      for (let j = 0; j < 3; j++) inn.iSize.arr[m * 3 + j] = o.iSize.arr[i * 3 + j] * 0.94;
      inn.iCol.arr.set(o.iCol.arr.subarray(i * 3, i * 3 + 3), m * 3);
      inn.iA.arr.set(o.iA.arr.subarray(i * 4, i * 4 + 4), m * 4);
      inn.iB.arr.set(o.iB.arr.subarray(i * 4, i * 4 + 4), m * 4);
      m++;
    }
    this.outer.setCount(this.n);
    this.inner.setCount(m);
    this.outer.upload();
    this.inner.upload();
  }
}
