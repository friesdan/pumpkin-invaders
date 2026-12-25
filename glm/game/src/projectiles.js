// Everything that flies: carving knives, the laser beam, enemy shots, power-up charms and crows.
import * as THREE from 'three';
import { makeMat, makeInstanced, mergeParts, M } from './glsl.js';
import { view } from './view.js';
import { COL, BILLBOARD } from './fx.js';
import { Flapper, wingWeight } from './ship.js';

const _p = new THREE.Vector3(), _v = new THREE.Vector3();
const KD = 0.25; // knives fly this much deeper than the bat

// ------------------------------------------------------------------ knives
const KNIFE_VS = /* glsl */ `
attribute vec3 iPos; attribute vec4 iA;   // x phase, y pierce, z size, w age
varying vec3 vN; varying vec3 vW; varying float vP; varying float vAge;
void main(){
  float a = uTime * 26.0 + iA.x;
  float c = cos(a); float s = sin(a);
  vec3 p = position * iA.z; vec3 n = normal;
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  vec3 w = iPos + p;
  vW = w; vN = n; vP = iA.y; vAge = iA.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const KNIFE_FS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying float vP; varying float vAge;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 col = toonN(N, V, vec3(0.8, 0.84, 0.95), 1.1) + vec3(0.2, 0.16, 0.5) * max(dot(N, V), 0.0);
  col += vec3(0.75, 0.55, 1.0) * vP * 1.1 + vec3(1.0, 0.95, 1.0) * max(0.0, 1.0 - vAge * 10.0) * 0.9;
  gl_FragColor = vec4(finish(applyFog(col, vW, 1.0)), 1.0);
}`;

// ------------------------------------------------------------------ laser
const LASER_VS = BILLBOARD + /* glsl */ `
uniform vec3 uCentre; uniform vec2 uSize;
varying vec2 vQ;
void main(){
  vQ = position.xy;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  gl_Position = projectionMatrix * viewMatrix * vec4(uCentre + r * position.x * uSize.x + u * position.y * uSize.y, 1.0);
}`;
const LASER_FS = /* glsl */ `
uniform vec3 uCol; uniform float uOn;
varying vec2 vQ;
void main(){
  float x = abs(vQ.x) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.26 + 0.05 * sin(uTime * 60.0), x);
  float body = 1.0 - smoothstep(0.1, 1.0, x);
  float pulse = 0.8 + 0.2 * sin(vQ.y * 90.0 - uTime * 45.0);
  float edge = smoothstep(0.4, 0.7, x) * (1.0 - smoothstep(0.7, 1.0, x));
  vec3 col = vec3(1.0, 0.95, 1.0) * core * 1.7 + uCol * (body * 0.85 * pulse + edge * 1.1);
  gl_FragColor = vec4(col * uOn, 1.0);
}`;

// ------------------------------------------------------------------ enemy shots
const SHOT_VS = /* glsl */ `
attribute vec3 iPos; attribute vec4 iA;   // x spin, y emissive, z unused, w kind
attribute vec3 iScale; attribute vec3 iCol;
varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vE;
void main(){
  float kind = iA.w;
  float a = uTime * mix(9.0, 5.0, step(1.5, kind) * (1.0 - step(2.5, kind))) + iA.x;
  float c = cos(a); float s = sin(a);
  vec3 p = position * iScale; vec3 n = normalize(normal / iScale);
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  a = kind > 0.5 && kind < 1.5 ? uTime * 0.0 : 0.0;
  vec3 w = iPos + p;
  vW = w; vN = n; vCol = iCol; vE = iA.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const SHOT_FS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vE;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 col = toonN(N, V, vCol, 0.6) + vCol * vE * 2.4;
  gl_FragColor = vec4(finish(applyFog(col, vW, 1.0)), 1.0);
}`;

// ------------------------------------------------------------------ power-up charms
const TOKEN_VS = BILLBOARD + /* glsl */ `
attribute vec3 iPos; attribute vec4 iA;   // x kind, y size, z alpha, w unused
varying vec2 vQ; varying float vType; varying float vA;
void main(){
  vQ = position.xy; vType = iA.x; vA = iA.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(iPos, position.xy, iA.y), 1.0);
}`;
const TOKEN_FS = /* glsl */ `
uniform sampler2D uTex; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform vec3 uC4;
varying vec2 vQ; varying float vType; varying float vA;
void main(){
  float r = length(vQ) * 2.0;
  float ty = floor(vType + 0.5);
  vec2 uv = vec2((clamp(vQ.x + 0.5, 0.004, 0.996) + ty) * 0.2, vQ.y + 0.5);
  vec4 ic = texture2D(uTex, uv);
  vec3 base = ty < 0.5 ? uC0 : ty < 1.5 ? uC1 : ty < 2.5 ? uC2 : ty < 3.3 ? uC3 : uC4;
  float disc = 1.0 - smoothstep(0.84, 1.0, r);
  float rim = smoothstep(0.58, 0.74, r) * (1.0 - smoothstep(0.84, 1.0, r));
  float sweep = smoothstep(0.16, 0.0, abs(fract(vQ.x * 1.2 + vQ.y * 1.6 - uTime * 0.5) - 0.5)) * disc;
  vec3 col = base * (0.3 + rim * 1.5 + sweep * 0.7) + vec3(1.0) * ic.a * 1.5 * disc;
  float a = disc * 0.94 * vA;
  gl_FragColor = vec4(finish(col), a);
}`;

function iconCanvas() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  g.lineWidth = 10; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = (i) => { g.save(); g.translate(i * 128 + 64, 64); };
  const bat = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(0, -14); g.lineTo(9, -4); g.lineTo(44, -14); g.lineTo(33, 1); g.lineTo(46, 7); g.lineTo(14, 14); g.lineTo(0, 27);
    g.lineTo(-14, 14); g.lineTo(-46, 7); g.lineTo(-33, 1); g.lineTo(-44, -14); g.lineTo(-9, -4); g.closePath(); g.fill();
    g.restore();
  };
  at(0); // laser
  g.fillRect(-7, -4, 14, 56);
  g.beginPath(); g.moveTo(0, -58); g.lineTo(22, -16); g.lineTo(-22, -16); g.closePath(); g.fill(); g.restore();
  at(1); bat(-18, -14, 0.72); bat(22, 22, 0.5); g.restore();
  at(2); // shield
  g.beginPath(); g.moveTo(0, -48); g.lineTo(38, -31); g.lineTo(32, 14); g.quadraticCurveTo(19, 39, 0, 49);
  g.quadraticCurveTo(-19, 39, -32, 14); g.lineTo(-38, -31); g.closePath(); g.stroke(); g.restore();
  at(3); // rapid: lightning
  g.beginPath(); g.moveTo(16, -56); g.lineTo(-26, 8); g.lineTo(-3, 8); g.lineTo(-16, 56); g.lineTo(28, -12); g.lineTo(5, -12); g.closePath(); g.fill(); g.restore();
  at(4); // pierce: an arrow through a wall
  g.fillRect(-44, -6, 27, 12); g.fillRect(17, -6, 27, 12);
  g.beginPath(); g.moveTo(0, -56); g.lineTo(25, -25); g.lineTo(9, -25); g.lineTo(9, 56); g.lineTo(-9, 56); g.lineTo(-9, -25); g.lineTo(-25, -25); g.closePath(); g.fill(); g.restore();
  return c;
}

// ------------------------------------------------------------------ crow
function buildCrow() {
  const p = [], K = 0x0c0816;
  const add = (geo, color, matrix, emit = 0) => p.push({ geo, color, matrix, emit });
  add(new THREE.SphereGeometry(1, 8, 6).scale(0.17, 0.14, 0.32), K, M(0, 0, 0));
  add(new THREE.SphereGeometry(0.115, 8, 6), K, M(0, 0.09, -0.32));
  add(new THREE.ConeGeometry(0.045, 0.2, 4).rotateX(-Math.PI / 2), 0xd9a441, M(0, 0.06, -0.48));
  add(new THREE.SphereGeometry(0.024, 5, 4), 0xffb347, M(0.07, 0.12, -0.4), 1);
  add(new THREE.SphereGeometry(0.024, 5, 4), 0xffb347, M(-0.07, 0.12, -0.4), 1);
  add(new THREE.BoxGeometry(0.14, 0.02, 0.3), K, M(0, 0.01, 0.42, -0.2, 0, 0));
  const wing = (side) => {
    const pts = [[0.1, -0.16], [0.82, 0.1], [0.62, 0.06], [0.4, 0.2], [0.16, 0.26]];
    const P = pts.map(([x, f]) => new THREE.Vector3(x * side, 0, f));
    if (side < 0) P.reverse();
    const pos = [], nor = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      pos.push(0.16 * side, 0, 0.04, a.x, a.y, a.z, b.x, b.y, b.z);
      nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  };
  add(wing(1), 0x16102a, M(0, 0, 0), 0.04);
  add(wing(-1), 0x16102a, M(0, 0, 0), 0.04);
  const geo = mergeParts(p);
  geo.computeBoundingSphere();
  return wingWeight(geo, 0.12, 0.6);
}

/** A vertical light beam (the player's laser; also the Hollow King's attack). Hidden until shown. */
export function makeBeam(scene, colour) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), makeMat(LASER_VS, LASER_FS, {
    uCentre: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(1, 1) },
    uCol: { value: new THREE.Color(colour) }, uOn: { value: 0 } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

export const TOKEN_KINDS = [
  { id: 'laser', col: 0x39d0ff },
  { id: 'clone', col: 0xb08cff },
  { id: 'shield', col: 0x5be3ff },
  { id: 'rapid', col: 0xffd23f },
  { id: 'pierce', col: 0xff7ad9 },
];

export class Projectiles {
  constructor(scene, fx) {
    this.fx = fx;
    const blade = new THREE.OctahedronGeometry(1, 0).scale(0.075, 0.27, 0.02);
    this.knives = makeInstanced(blade, makeMat(KNIFE_VS, KNIFE_FS), 90, { iPos: 3, iA: 4 });
    scene.add(this.knives.mesh);
    this.list = [];
    for (let i = 0; i < 90; i++) this.list.push({ on: false, x: 0, y: 0, pierce: false, age: 0, hits: [] });
    this.free = 0;

    this.laser = makeBeam(scene, 0x39d0ff);
    this.laserMat = this.laser.material;

    const drop = new THREE.SphereGeometry(1, 7, 6);
    { // pinch the top into a teardrop
      const a = drop.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const y = a.getY(i);
        if (y > 0) { a.setX(i, a.getX(i) * (1 - y * 0.72)); a.setZ(i, a.getZ(i) * (1 - y * 0.72)); }
      }
      drop.computeVertexNormals();
    }
    this.shots = makeInstanced(drop, makeMat(SHOT_VS, SHOT_FS), 90, { iPos: 3, iA: 4, iScale: 3, iCol: 3 });
    scene.add(this.shots.mesh);

    const tex = new THREE.CanvasTexture(iconCanvas());
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.tokens = makeInstanced(new THREE.PlaneGeometry(1, 1), makeMat(TOKEN_VS, TOKEN_FS, {
      uTex: { value: tex },
      uC0: { value: new THREE.Color(TOKEN_KINDS[0].col) }, uC1: { value: new THREE.Color(TOKEN_KINDS[1].col) },
      uC2: { value: new THREE.Color(TOKEN_KINDS[2].col) }, uC3: { value: new THREE.Color(TOKEN_KINDS[3].col) },
      uC4: { value: new THREE.Color(TOKEN_KINDS[4].col) },
    }, { transparent: true, depthWrite: false }), 24, { iPos: 3, iA: 4 });
    this.tokens.mesh.renderOrder = 12;
    scene.add(this.tokens.mesh);

    this.crows = new Flapper(scene, buildCrow(), 6, 0x2a2050);
  }

  fire(x, y, pierce) {
    let k = null;
    for (let i = 0; i < this.list.length; i++) {
      const j = this.list[(this.free + i) % this.list.length];
      if (!j.on) { k = j; this.free = (this.free + i + 1) % this.list.length; break; }
    }
    if (!k) return null;
    k.on = true; k.x = x; k.y = y; k.pierce = pierce; k.age = 0; k.hits.length = 0;
    return k;
  }
  clearKnives() {
    for (const k of this.list) k.on = false;
  }

  /** Draw everything; game logic (movement, hits) lives in game.js. */
  draw(time, laser, enemyShots, tokenList, crowList) {
    const k = view.K * (view.shipDepth + KD);
    let n = 0;
    const kd = this.knives.data;
    for (const b of this.list) {
      if (!b.on) continue;
      view.toWorld(b.x, b.y, view.shipDepth + KD, _p);
      kd.iPos.arr[n * 3] = _p.x; kd.iPos.arr[n * 3 + 1] = _p.y; kd.iPos.arr[n * 3 + 2] = _p.z;
      kd.iA.arr[n * 4] = n * 1.7; kd.iA.arr[n * 4 + 1] = b.pierce ? 1 : 0;
      kd.iA.arr[n * 4 + 2] = k * 0.92; kd.iA.arr[n * 4 + 3] = b.age;
      this.fx.glow(_p.x, _p.y - k * 0.2, _p.z, 0.55, 0.4, 1.0, k * 0.55, 0.5);
      n++;
    }
    this.knives.setCount(n);
    this.knives.upload();

    const lu = this.laserMat.uniforms;
    if (laser && laser.on > 0.01) {
      const d = view.shipDepth + KD, u = view.K * d;
      const y0 = view.shipY + 0.5, y1 = laser.hitY !== null ? laser.hitY : view.Hu + 1.5;
      view.toWorld(laser.x, (y0 + y1) / 2, d, lu.uCentre.value);
      lu.uSize.value.set(u * 1.0, (y1 - y0) * u);
      lu.uOn.value = laser.on * (0.88 + Math.random() * 0.12);
      this.laser.visible = true;
      _p.copy(lu.uCentre.value);
      if (laser.hitY !== null) {
        view.toWorld(laser.x, laser.hitY + 0.15, d, _v);
        this.fx.glow(_v.x, _v.y, _v.z, 0.9, 0.95, 1.0, u * 1.5 * laser.on, 0.9);
        if (Math.random() < 0.6) {
          _v2.set((Math.random() - 0.5) * u * 4, u * (1 + Math.random() * 3), (Math.random() - 0.5) * u);
          this.fx.emit(this.fx.sparks, _v, _v2, 0.25, u * 0.3, 0, COL.cyan, -u * 6, 1, 2, 0);
        }
      }
    } else {
      this.laser.visible = false;
    }

    const sd = this.shots.data;
    let m = 0;
    for (const s of enemyShots) {
      if (!s.on) continue;
      view.toWorld(s.x, s.y, s.d, _p);
      const u = view.K * s.d;
      sd.iPos.arr[m * 3] = _p.x; sd.iPos.arr[m * 3 + 1] = _p.y; sd.iPos.arr[m * 3 + 2] = _p.z;
      sd.iA.arr[m * 4] = s.spin; sd.iA.arr[m * 4 + 1] = s.glow; sd.iA.arr[m * 4 + 2] = 0; sd.iA.arr[m * 4 + 3] = s.kind;
      sd.iScale.arr[m * 3] = u * s.sx; sd.iScale.arr[m * 3 + 1] = u * s.sy; sd.iScale.arr[m * 3 + 2] = u * s.sz;
      sd.iCol.arr[m * 3] = s.r; sd.iCol.arr[m * 3 + 1] = s.g; sd.iCol.arr[m * 3 + 2] = s.b;
      this.fx.glow(_p.x, _p.y, _p.z, s.gr, s.gg, s.gb, u * s.halo, s.haloA);
      m++;
    }
    this.shots.setCount(m);
    this.shots.upload();

    const td = this.tokens.data;
    let t = 0;
    for (const c of tokenList) {
      if (!c.on || t >= this.tokens.max) continue;
      view.toWorld(c.x, c.y, view.shipDepth + KD + 0.2, _p);
      const u = view.K * (view.shipDepth + KD) * (0.72 + 0.08 * Math.sin(time * 5 + c.phase));
      td.iPos.arr[t * 3] = _p.x; td.iPos.arr[t * 3 + 1] = _p.y; td.iPos.arr[t * 3 + 2] = _p.z;
      td.iA.arr[t * 4] = c.kind; td.iA.arr[t * 4 + 1] = u; td.iA.arr[t * 4 + 2] = Math.min(1, c.t * 4); td.iA.arr[t * 4 + 3] = 0;
      const kc = TOKEN_KINDS[c.kind];
      this.fx.glow(_p.x, _p.y, _p.z, (kc.col >> 16 & 255) / 255, (kc.col >> 8 & 255) / 255, (kc.col & 255) / 255, u * 1.9, 0.5);
      t++;
    }
    this.tokens.setCount(t);
    this.tokens.upload();

    for (const c of crowList) {
      if (!c.on) continue;
      view.toWorld(c.x, c.y, c.d, _p);
      const u = view.K * c.d;
      _v.set(c.vx * u, c.vy * u, -c.vd * u).normalize();
      const yaw = Math.atan2(_v.x, -_v.z), pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
      this.crows.set(crowList.indexOf(c), _p, -pitch, yaw, c.roll || 0, u * 1.05, c.phase, false, 0);
    }
    this.crows.upload();
  }
}
const _v2 = new THREE.Vector3();
