// The bat ship (and its clone wingmen), built from primitives and merged into one instanced draw.
import * as THREE from 'three';
import { makeMat, makeInstanced, mergeParts, M } from './glsl.js';
import { view } from './view.js';
import { COL } from './fx.js';

const BODY = 0x4a3a9c, HEAD = 0x5d4cb8, MEMB = 0x7a52e6, BONE = 0xb9a6ff, EAR = 0x4a3a9c;

function wingGeometry(side) {
  // (x, forward) in the wing's flat plane; forward is -z.
  const pts = [[0.09, 0.09], [0.3, 0.27], [0.82, 0.44], [0.6, 0.17], [0.7, 0.06], [0.42, -0.02], [0.47, -0.12], [0.07, -0.2]];
  const c = [0.34, 0.12];
  const P = pts.map(([x, f]) => new THREE.Vector3(x * side, 0, -f));
  if (side < 0) P.reverse();
  const pos = [], nor = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    pos.push(c[0] * side, 0, -c[1], a.x, a.y, a.z, b.x, b.y, b.z);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function buildBat() {
  const p = [];
  const add = (geo, color, matrix, emit = 0) => p.push({ geo, color, emit, matrix });
  add(new THREE.SphereGeometry(1, 12, 9).scale(0.15, 0.115, 0.25), BODY, M(0, 0, 0.03));
  add(new THREE.SphereGeometry(1, 10, 8).scale(0.115, 0.11, 0.12), HEAD, M(0, 0.07, -0.23));
  add(new THREE.ConeGeometry(0.06, 0.24, 4).translate(0, 0.12, 0), EAR, M(0.07, 0.15, -0.23, -0.12, 0, -0.3));
  add(new THREE.ConeGeometry(0.06, 0.24, 4).translate(0, 0.12, 0), EAR, M(-0.07, 0.15, -0.23, -0.12, 0, 0.3));
  add(new THREE.SphereGeometry(0.028, 6, 5), 0xffe066, M(0.06, 0.09, -0.4), 1);
  add(new THREE.SphereGeometry(0.028, 6, 5), 0xffe066, M(-0.06, 0.09, -0.4), 1);
  // feet
  add(new THREE.BoxGeometry(0.025, 0.09, 0.025), BONE, M(0.07, -0.16, 0.1, 0.5, 0, 0));
  add(new THREE.BoxGeometry(0.025, 0.09, 0.025), BONE, M(-0.07, -0.16, 0.1, 0.5, 0, 0));
  for (const side of [1, -1]) {
    add(wingGeometry(side), MEMB, M(0, 0, 0, 0, 0, 0), 0.22);
    // arm and finger bones, lying in the wing plane
    add(new THREE.CylinderGeometry(0.02, 0.026, 0.26, 4), BONE, M(0.2 * side, 0.008, -0.19, Math.PI / 2, side * 2.23, 0));
    add(new THREE.CylinderGeometry(0.011, 0.02, 0.57, 4), BONE, M(0.57 * side, 0.008, -0.36, Math.PI / 2, side * 1.827, 0));
    add(new THREE.CylinderGeometry(0.01, 0.017, 0.44, 4), BONE, M(0.51 * side, 0.008, -0.17, Math.PI / 2, side * 2.02, 0));
    add(new THREE.CylinderGeometry(0.008, 0.014, 0.25, 4), BONE, M(0.39 * side, 0.008, -0.075, Math.PI / 2, side * 2.6, 0));
  }
  const geo = mergeParts(p);
  geo.scale(1.2, 1.2, 1.2);
  return geo;
}

const VS = /* glsl */ `
attribute vec3 aColor; attribute float aEmit; attribute float aWing;
attribute vec3 iPos; attribute vec3 iAX; attribute vec3 iAY; attribute vec3 iAZ;
attribute vec3 iTint0;
attribute vec4 iMisc;   // x scale, y flap phase, z blink (1 = visible), w roll boost
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 iTint; varying float vE; varying float vBlink; varying vec3 vL;
void main(){
  vec3 p = position;
  float a = (sin(uTime * 10.0 + iMisc.y) * 0.42 + sin(uTime * 20.0 + iMisc.y) * 0.07 + iMisc.w * 0.3) * aWing;
  float c = cos(a); float s = sin(a);
  p.yz = mat2(c, s, -s, c) * p.yz;
  vec3 n = normal;
  n.yz = mat2(c, s, -s, c) * n.yz;
  vec3 w = iPos + iAX * p.x + iAY * p.y + iAZ * p.z; // the basis vectors already carry the scale
  vN = normalize(iAX * n.x + iAY * n.y + iAZ * n.z);
  vW = w; vC = aColor; iTint = iTint0; vE = aEmit; vBlink = iMisc.z; vL = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FS = /* glsl */ `
uniform float uHurt;
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 iTint; varying float vE; varying float vBlink; varying vec3 vL;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  // membrane thins to a brighter violet towards the finger tips
  vec3 alb = vC;
  float tip = smoothstep(0.25, 0.75, abs(vL.x)) * (1.0 - smoothstep(0.0, 0.2, abs(vL.y)));
  alb = mix(alb, iTint, tip * 0.6);
  vec3 col = toonN(N, V, alb, 0.9) + lights(vW, N, 0.5) * alb;
  col += vC * vE * 1.5 + iTint * tip * 0.22;
  col += vec3(0.6, 0.9, 1.0) * uHurt;
  if (vBlink < 0.99) {
    float chk = mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0);
    if (chk > 0.5) discard;
  }
  gl_FragColor = vec4(finish(applyFog(col, vW, 1.0)), 1.0);
}`;

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const _p = new THREE.Vector3(), _dir = new THREE.Vector3();
const SHAPE = { iPos: 3, iAX: 3, iAY: 3, iAZ: 3, iTint0: 3, iMisc: 4 };

/** Anything with wings: one instanced draw, flapping done in the vertex shader. */
export class Flapper {
  constructor(scene, geo, max, tint) {
    this.inst = makeInstanced(geo, makeMat(VS, FS, { uHurt: { value: 0 } }, { side: THREE.DoubleSide }), max, SHAPE);
    scene.add(this.inst.mesh);
    this.mat = this.inst.mesh.material;
    this.tint = new THREE.Color(tint);
    this.n = 0;
  }
  /** Place instance n at a world position with (pitch, yaw, roll) and a world-size scale. */
  set(n, p, pitch, yaw, roll, scale, phase, blink, boost) {
    const d = this.inst.data;
    _e.set(pitch, yaw, roll, 'ZYX');
    _q.setFromEuler(_e);
    _m.makeRotationFromQuaternion(_q);
    const o = n * 3;
    d.iPos.arr[o] = p.x; d.iPos.arr[o + 1] = p.y; d.iPos.arr[o + 2] = p.z;
    d.iAX.arr[o] = _m.elements[0] * scale; d.iAX.arr[o + 1] = _m.elements[1] * scale; d.iAX.arr[o + 2] = _m.elements[2] * scale;
    d.iAY.arr[o] = _m.elements[4] * scale; d.iAY.arr[o + 1] = _m.elements[5] * scale; d.iAY.arr[o + 2] = _m.elements[6] * scale;
    d.iAZ.arr[o] = _m.elements[8] * scale; d.iAZ.arr[o + 1] = _m.elements[9] * scale; d.iAZ.arr[o + 2] = _m.elements[10] * scale;
    d.iTint0.arr[o] = this.tint.r; d.iTint0.arr[o + 1] = this.tint.g; d.iTint0.arr[o + 2] = this.tint.b;
    d.iMisc.arr[n * 4] = scale; d.iMisc.arr[n * 4 + 1] = phase;
    d.iMisc.arr[n * 4 + 2] = blink ? 0 : 1; d.iMisc.arr[n * 4 + 3] = boost || 0;
    this.n = Math.max(this.n, n + 1);
  }
  upload() {
    this.inst.setCount(this.n);
    this.inst.upload();
    this.n = 0;
  }
}

export function wingWeight(geo, from, over) {
  const n = geo.attributes.position.count;
  const w = new Float32Array(n);
  const pos = geo.attributes.position;
  for (let i = 0; i < n; i++) w[i] = THREE.MathUtils.clamp((Math.abs(pos.getX(i)) - from) / over, 0, 1);
  geo.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1));
  return geo;
}

const SHIELD_FS = /* glsl */ `
uniform vec3 uCol; uniform float uA;
varying vec3 vN; varying vec3 vW; varying vec3 vL;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float fres = pow(1.0 - abs(dot(N, V)), 2.2);
  float bands = 0.5 + 0.5 * sin(vL.y * 16.0 - uTime * 3.0);
  float dots = smoothstep(0.8, 0.95, vnoise(vL.xz * 8.0 + vL.y * 5.0 + uTime * 0.05));
  float a = uA * (fres * 0.85 + 0.035 + bands * fres * 0.25 + dots * fres * 0.7);
  gl_FragColor = vec4(finish(uCol * (0.8 + bands * 0.5 + dots * 1.2)), a);
}`;
const BASIC_VS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vL;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vL = position;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export class Ship {
  constructor(scene, fx) {
    this.fx = fx;
    this.flap = new Flapper(scene, wingWeight(buildBat(), 0.14, 0.6), 3, 0x6a4dff);
    const sg = new THREE.SphereGeometry(1, 20, 14);
    this.shieldMat = makeMat(BASIC_VS, SHIELD_FS, { uCol: { value: new THREE.Color(0x5be3ff) }, uA: { value: 0.1 } }, { transparent: true, depthWrite: false });
    this.shield = new THREE.Mesh(sg, this.shieldMat);
    this.shield.renderOrder = 12;
    scene.add(this.shield);
    this.hurt = 0;
    this.trail = 0;
    this.pos = new THREE.Vector3();
    this.forward = new THREE.Vector3();
  }

  /**
   * ships: [{ x, roll, yaw, pitch, scale, phase, blink, dy, dd }] in lane units; the player is ships[0].
   * shieldA: bubble strength 0..1.
   */
  update(dt, ships, shieldA, shieldCol, shieldScale, boost) {
    const k = view.K * view.shipDepth;
    const n = Math.min(ships.length, 3);
    for (let i = 0; i < n; i++) {
      const s = ships[i];
      view.toWorld(s.x, view.shipY + (s.dy || 0), view.shipDepth + (s.dd || 0), _p);
      this.flap.set(i, _p, s.pitch || 0, s.yaw || 0, s.roll || 0, k * 1.32 * (s.scale || 1), s.phase || 0, s.blink, i === 0 ? boost : 0);
      // engine glow under the belly, and a trail of embers
      _e.set(s.pitch || 0, s.yaw || 0, s.roll || 0, 'ZYX');
      _q.setFromEuler(_e);
      _dir.set(0, 0, 1).applyQuaternion(_q);
      const ex = _p.x - _dir.x * k * 0.24, ey = _p.y - k * 0.14, ez = _p.z - _dir.z * k * 0.24;
      const f = 0.85 + Math.random() * 0.3 + (i === 0 ? (boost || 0) * 0.6 : 0);
      this.fx.glow(ex, ey, ez, 0.36 * f, 0.9 * f, 1.0 * f, k * 0.9, 0.55);
      this.fx.glow(ex, ey, ez, 0.9 * f, 0.98 * f, 1.0 * f, k * 0.28, 0.95, 2);
      this.trail -= dt;
      if (this.trail <= 0 && !s.blink) {
        this.trail = 0.05;
        const v = _dir.clone().multiplyScalar(k * (4 + (i === 0 ? (boost || 0) * 8 : 0)));
        v.x += (Math.random() - 0.5) * k * 1.2;
        v.y = -k * (1 + Math.random() * 2);
        _dir.set(ex, ey, ez);
        this.fx.emit(this.fx.sparks, _dir, v, 0.22 + Math.random() * 0.2, k * 0.15, 0, i ? COL.cyan : COL.violet, 0, 2, 0, 0);
      }
      if (i === 0) {
        this.pos.set(ex, ey, ez);
        this.forward.set(0, 0, -1).applyQuaternion(_q);
      }
    }
    this.flap.upload();

    this.hurt = Math.max(0, this.hurt - dt * 4);
    this.flap.mat.uniforms.uHurt.value = this.hurt * 0.25;
    const sm = this.shieldMat.uniforms;
    sm.uA.value = Math.min(1, shieldA + this.hurt * 0.7);
    sm.uCol.value.set(shieldCol);
    if (n > 0 && sm.uA.value > 0.01) {
      view.toWorld(ships[0].x, view.shipY + (ships[0].dy || 0), view.shipDepth + (ships[0].dd || 0), _p);
      this.shield.position.copy(_p);
      this.shield.scale.setScalar(k * shieldScale);
      this.shield.visible = true;
    } else {
      this.shield.visible = false;
    }
  }
}
