// The setting: a graveyard drowned in fog under a huge moon. Nothing here is gameplay;
// it is all scenery built from primitives and shaders.
import * as THREE from 'three';
import { makeMat, makeInstanced, makeDecorMaterial, mergeParts, M } from './glsl.js';
import { view } from './view.js';
import { TAU, DEG } from './util.js';

const SIN_P = Math.sin(9 * DEG), COS_P = Math.cos(9 * DEG);
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1);
const _t = new THREE.Vector3(), _t2 = new THREE.Vector3();

// Position in the reference (upright phone) frame, whatever the real orientation is.
function W(x, y, d, out) {
  const u = view.K * d, s = y - 10.825;
  return out.set(view.pos.x + x * u, view.pos.y + s * u * COS_P - d * SIN_P, view.pos.z - s * u * SIN_P - d * COS_P);
}
// Where logical x meets the fog surface at view depth d. Second return value: world units per logical unit.
function onFog(xl, d, out) {
  const s = (d * SIN_P - view.pos.y + view.fogY) / COS_P; // down to the fog surface, then that far along the view axis
  return out.copy(view.pos).addScaledVector(view.fwd, d).addScaledVector(view.up, s).addScaledVector(view.right, xl * view.K * d);
}
const S = (d) => view.K * d;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- sky
const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position * 460.0 + cameraPosition, 1.0);
}`;
const SKY_FS = /* glsl */ `
uniform vec3 uSkyTop; uniform vec3 uSkyHorizon; uniform vec3 uMoonDisc; uniform vec3 uMoonGlow;
uniform vec3 uHillFar; uniform vec3 uHillNear; uniform vec3 uCloudLit; uniform vec3 uCloudDark;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float az = atan(d.x, -d.z);
  float h = d.y;
  // the sky rises straight out of the fog: same colour where the two meet
  vec3 col = mix(fogColour(d), uSkyTop, pow(clamp(h * 6.0, 0.0, 1.0), 0.55));
  // stars
  vec2 sc = vec2(az, h) * 70.0;
  vec2 cell = floor(sc);
  vec2 f = fract(sc) - 0.5;
  float rnd = hash12(cell);
  vec2 off = (vec2(hash12(cell + 7.1), hash12(cell + 3.7)) - 0.5) * 0.7;
  float star = smoothstep(0.11, 0.0, length(f - off)) * step(0.78, rnd);
  float tw = 0.55 + 0.45 * sin(uTime * (1.5 + rnd * 3.0) + rnd * 50.0);
  col += vec3(0.75, 0.8, 1.0) * star * tw * smoothstep(0.03, 0.2, h) * 1.6;
  // moon
  vec3 t1 = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 t2 = cross(t1, uMoonDir);
  vec2 mq = vec2(dot(d, t1), dot(d, t2)) / 0.062;
  float r = length(mq);
  float m = max(dot(d, uMoonDir), 0.0);
  col += uMoonGlow * (0.55 * pow(m, 1000.0) + 0.26 * pow(m, 340.0) + 0.12 * pow(m, 70.0)) * smoothstep(-0.02, 0.03, h);
  if (r < 1.0) {
    float n = vnoise(mq * 2.6 + 4.0) * 0.62 + vnoise(mq * 6.5 + 1.3) * 0.38;
    vec3 moon = mix(uMoonDisc, uMoonDisc * 0.7, smoothstep(0.5, 0.6, n));
    moon *= (0.86 + 0.14 * vnoise(mq * 22.0)) * (0.8 + 0.2 * sqrt(max(1.0 - r * r, 0.0))) * 1.7;
    col = mix(col, moon, 1.0 - smoothstep(0.965, 1.0, r));
  }
  // clouds
  vec2 cp = vec2(az * 2.4 + uTime * 0.008, h * 11.0);
  float cn = vnoise(cp * 1.5) * 0.62 + vnoise(cp * 3.7 + uTime * 0.004) * 0.38;
  float cov = smoothstep(0.5, 0.8, cn) * smoothstep(0.015, 0.07, h) * (1.0 - smoothstep(0.3, 0.55, h));
  cov *= 1.0 - 0.7 * (1.0 - smoothstep(0.9, 1.3, r));
  col = mix(col, mix(uCloudDark, uCloudLit, pow(m, 40.0) * 1.5 + 0.1), cov * 0.8);
  // hills
  float r1 = 0.004 + 0.026 * vnoise(vec2(az * 2.6, 1.7)) * (0.6 + 0.4 * vnoise(vec2(az * 7.0 + 2.0, 4.1)));
  float r2 = 0.002 + 0.013 * vnoise(vec2(az * 5.0 + 3.0, 5.2)) * vnoise(vec2(az * 13.0, 2.2));
  col = mix(col, mix(fogColour(d), uHillFar, 0.42), 1.0 - smoothstep(r1, r1 + 0.004, h));
  col = mix(col, mix(fogColour(d), uHillNear, 0.62), 1.0 - smoothstep(r2, r2 + 0.003, h));
  gl_FragColor = vec4(finish(col), 1.0);
}`;

// ---------------------------------------------------------------- fog sea
const PLANE_VS = /* glsl */ `
varying vec3 vW;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FOG_FS = /* glsl */ `
uniform vec3 uDeep; uniform vec3 uLight; uniform float uK;
varying vec3 vW;
void main(){
  vec3 dv = cameraPosition - vW;
  float dist = length(dv);
  vec3 V = dv / dist;
  float detail = 1.0 - smoothstep(22.0, 110.0, dist);
  float t = uTime;
  // long streaks rolling toward the player (very low frequency along depth, so nothing shimmers)
  // streaks measured in screen units, so they keep their size at every depth and roll toward the player
  float lx = vW.x / (uK * dist);
  float st = vnoise(vec2(lx * 0.85 + dist * 0.015, dist * 0.085 - t * 0.3)) * 0.5
           + vnoise(vec2(lx * 2.1 - 4.0 + dist * 0.02, dist * 0.17 - t * 0.55)) * 0.32
           + vnoise(vec2(lx * 4.6 + 3.0 - dist * 0.03, dist * 0.36 - t * 0.9)) * 0.18 * detail;
  vec2 p = vec2(vW.x * 1.1 + vW.z * 0.5, vW.z * 1.3 - vW.x * 0.3);
  float n1 = vnoise(p + vec2(t * 0.03, t * 0.017));
  float n2 = vnoise(p * 2.2 + vec2(-t * 0.02, t * 0.05) + n1);
  float mist = st * 0.75 + mix(0.5, n1 * 0.6 + n2 * 0.4, detail) * 0.25;
  vec3 col = mix(uDeep, uLight, smoothstep(0.3, 0.95, mist));
  // wisps catch the moon along the path under it
  vec2 mh = normalize(uMoonDir.xz);
  vec2 vh = normalize(-V.xz + vec2(0.0001, 0.0));
  col += vec3(0.42, 0.47, 0.9) * pow(max(dot(mh, vh), 0.0), 30.0) * smoothstep(0.6, 0.95, mist) * 0.16 * (0.6 + 0.4 * detail);
  // lanterns light the mist itself
  vec3 lp = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec3 L = uLightPos[i] - vW;
    lp += uLightCol[i].rgb * (uLightCol[i].w / (1.0 + dot(L, L) * 2.2));
  }
  col += lp * (0.12 + 0.5 * smoothstep(0.35, 0.9, mist));
  col = applyFog(col, vW, 1.0);
  gl_FragColor = vec4(finish(col), 1.0);
}`;

// ---------------------------------------------------------------- rolling billows
const CAM_U = {
  uCamPos: { value: view.pos }, uFwd: { value: view.fwd }, uUp: { value: view.up }, uRight: { value: view.right },
  uSinP: { value: SIN_P }, uCosP: { value: COS_P }, uK: { value: view.K }, uFogY: { value: view.fogY },
};
const BILLOW_VS = /* glsl */ `
attribute float aSeed;
uniform vec3 uCamPos; uniform vec3 uFwd; uniform vec3 uUp; uniform vec3 uRight;
uniform float uSinP; uniform float uCosP; uniform float uK; uniform float uFogY;
varying vec2 vUv; varying vec3 vW; varying float vSeed; varying float vEdge;
void main(){
  float s = aSeed;
  float f1 = fract(s * 7.31); float f2 = fract(s * 3.17); float f3 = fract(s * 9.13);
  float d = mix(17.0, 62.0, f1);
  float dir = fract(s * 11.1) > 0.5 ? 1.0 : -1.0;
  float x = (fract(s * 13.7 + dir * uTime * mix(0.006, 0.016, f3)) - 0.5) * 2.8;
  float y = mix(0.25, 1.3, f3) + sin(uTime * 0.3 + s) * 0.1;
  vec3 base = uCamPos + uFwd * d + uUp * ((d * uSinP - uCamPos.y + uFogY) / uCosP) + vec3(0.0, y, 0.0) + uRight * (x * uK * d);
  float size = mix(3.4, 8.5, f2) * uK * d;
  vEdge = smoothstep(1.4, 0.9, abs(x));
  vec3 w = base + uRight * (position.x * size) + uUp * (position.y * size * 0.34);
  vUv = position.xy; vW = w; vSeed = s;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const BILLOW_FS = /* glsl */ `
varying vec2 vUv; varying vec3 vW; varying float vSeed; varying float vEdge;
void main(){
  vec2 q = vUv * 2.0;
  float n = fbm(q * 1.6 + vec2(uTime * 0.03 + vSeed * 9.0, vSeed * 5.0));
  float a = smoothstep(1.0, 0.15, length(q)) * smoothstep(0.25, 0.7, n + 0.25) * vEdge * 0.34;
  vec3 col = mix(vec3(0.01, 0.01, 0.04), vec3(0.07, 0.085, 0.2), n) + lights(vW, vec3(0.0, 1.0, 0.0), 1.0) * 0.45;
  col = applyFog(col, vW, 1.0);
  gl_FragColor = vec4(finish(col), a);
}`;

// ---------------------------------------------------------------- sky bats + fireflies
function fan(points) {
  const pos = [];
  const cx = 0, cy = -0.02;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    pos.push(cx, cy, 0, a[0], a[1], 0, b[0], b[1], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const BAT_VS = /* glsl */ `
attribute float aSeed;
varying float vS;
void main(){
  float s = aSeed;
  vec3 t1 = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 t2 = cross(t1, uMoonDir);
  vec3 c = normalize(uMoonDir + t1 * (fract(s * 3.3) - 0.5) * 0.3 + t2 * (fract(s * 5.7) - 0.45) * 0.16);
  float a = uTime * mix(0.05, 0.11, fract(s * 7.7)) + s * 6.0;
  float rad = mix(0.08, 0.22, fract(s * 9.1));
  vec3 dir = normalize(c + t1 * cos(a) * rad + t2 * sin(a) * rad * 0.6);
  float size = 300.0 * mix(0.003, 0.007, fract(s * 2.9));
  float flap = 0.35 + 0.65 * abs(sin(uTime * 7.0 + s * 20.0));
  vec3 w = cameraPosition + dir * 300.0 + t1 * (position.x * size * -sign(sin(a + 1.57))) + t2 * (position.y * size * flap);
  vS = s;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const BAT_FS = /* glsl */ `
varying float vS;
void main(){ gl_FragColor = vec4(vec3(0.012, 0.007, 0.03), 1.0); }`;

const SPRITE_VS_HEAD = /* glsl */ `
// camera-facing quad: position.xy in -0.5..0.5
vec3 billboard(vec3 c, vec2 q, float size){
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  return c + (r * q.x + u * q.y) * size;
}`;
const FLY_VS = /* glsl */ `
attribute float aSeed;
uniform vec3 uCamPos; uniform vec3 uFwd; uniform vec3 uUp; uniform vec3 uRight;
uniform float uSinP; uniform float uCosP; uniform float uKv; uniform float uFogY;
varying vec2 vQ; varying float vB;
void main(){
  float s = aSeed;
  float d = mix(14.0, 56.0, fract(s * 7.31));
  float xl = (fract(s * 13.7) - 0.5) * 11.0 + sin(uTime * 0.3 + s * 9.0) * 0.5;
  vec3 base = uCamPos + uFwd * d + uUp * ((d * uSinP - uCamPos.y + uFogY) / uCosP) + uRight * (xl * uKv * d) + vec3(0.0, mix(0.4, 5.0, fract(s * 4.7)) + sin(uTime * 0.6 + s) * 0.3, 0.0);
  float size = mix(0.05, 0.1, fract(s * 6.1)) * uKv * d;
  vB = pow(0.5 + 0.5 * sin(uTime * mix(1.0, 2.6, fract(s * 8.3)) + s * 30.0), 5.0);
  vQ = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(billboard(base, position.xy, size), 1.0);
}`;
const FLY_FS = /* glsl */ `
varying vec2 vQ; varying float vB;
void main(){
  float a = smoothstep(0.5, 0.0, length(vQ)) * vB;
  gl_FragColor = vec4(vec3(1.0, 0.62, 0.2) * a * 1.6, 1.0);
}`;

// ---------------------------------------------------------------- props
function addBranch(parts, origin, dir, len, rad, depth, R, lean, bias) {
  const d = dir.clone().normalize();
  const end = origin.clone().addScaledVector(d, len);
  const geo = new THREE.CylinderGeometry(rad * 0.6, rad, len, depth > 1 ? 5 : 4, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(Y, d);
  parts.push({ geo, color: 0x150d22, matrix: new THREE.Matrix4().compose(origin.clone().add(end).multiplyScalar(0.5), q, ONE) });
  if (depth <= 0) return;
  const n = depth >= 4 ? 3 : 2;
  const a = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? X : Y).normalize();
  const b = new THREE.Vector3().crossVectors(d, a);
  for (let i = 0; i < n; i++) {
    const ang = R() * TAU;
    const spread = lean * (0.5 + R() * 0.6);
    const nd = d.clone()
      .addScaledVector(a, Math.cos(ang) * spread)
      .addScaledVector(b, Math.sin(ang) * spread)
      .addScaledVector(Y, bias)
      .normalize();
    addBranch(parts, end.clone().lerp(origin, R() * 0.35), nd, len * (0.6 + R() * 0.14), rad * 0.62, depth - 1, R, lean, bias);
  }
}

function buildProps(field) {
  const R = rng(20251031);
  const near = [], far = [];
  const wood = 0x1c1226, stone = 0x2c3060;

  // Lantern stakes: a row of little jack-o'-lanterns marking each side of the lane.
  const depths = [17.5, 22.2, 28.2, 35.8, 45.5, 57.8, 73.4, 93];
  for (const side of [-1, 1]) {
    depths.forEach((d, i) => {
      const xl = side * 4.72;
      const base = onFog(xl, d, new THREE.Vector3());
      const k = S(d);
      const h = (1.5 - i * 0.05) * k;
      const tilt = side * (0.05 + R() * 0.06);
      const top = base.clone().add(new THREE.Vector3(Math.sin(tilt) * h * 0.5, h, 0));
      const list = d > 46 ? far : near;
      list.push({ geo: new THREE.BoxGeometry(0.09 * k, h, 0.09 * k), color: wood, matrix: M(base.x + Math.sin(tilt) * h * 0.5, base.y + h / 2, base.z, 0, R() * 0.4, tilt) });
      list.push({ geo: new THREE.BoxGeometry(0.5 * k, 0.07 * k, 0.07 * k), color: wood, matrix: M(top.x, top.y - 0.12 * k, top.z, 0, R() * 0.4, tilt) });
      const r = 0.27 * k;
      field.addDecor(top.clone().add(new THREE.Vector3(0, r * 0.75 + 0.05 * k, 0)), r, [0xff7a1a, 0xffa03a, 0xe8551c][i % 3], (i + (side > 0 ? 1 : 0)) % 3);
    });
  }

  // Gravestones, nearest ones framing the bottom corners.
  const graves = [[-5.3, 18, 2.7, 2], [5.4, 19, 2.3, 0], [-4.0, 21, 1.6, 0], [4.1, 23, 1.5, 1], [5.7, 27, 1.9, 0], [-5.9, 30, 2.1, 1],
    [-3.6, 33, 1.3, 2], [3.8, 37, 1.2, 0], [-6.6, 48, 1.8, 1], [7.0, 60, 2.0, 2], [-8.0, 80, 2.4, 0], [8.6, 100, 2.6, 1]];
  for (const [xl, d, hh, kind] of graves) {
    const b = onFog(xl, d, new THREE.Vector3());
    const k = S(d), h = hh * k, w = h * 0.52, t = w * 0.26;
    const ry = R() * 0.6 - 0.3 + (xl < 0 ? 0.25 : -0.25), rz = (R() - 0.5) * 0.3;
    const list = d > 46 ? far : near;
    const m = (px, py, geo) => list.push({ geo, color: stone, matrix: M(b.x + px, b.y + py, b.z, 0, ry, rz) });
    if (kind === 0) {
      m(0, h * 0.42, new THREE.BoxGeometry(w, h * 0.84, t));
      m(0, h * 0.84, new THREE.CylinderGeometry(w / 2, w / 2, t, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2));
    } else if (kind === 1) {
      m(0, h * 0.25, new THREE.BoxGeometry(w * 1.2, h * 0.5, t * 1.1));
      m(0, h * 0.7, new THREE.BoxGeometry(w * 0.3, h * 0.6, t));
      m(0, h * 0.82, new THREE.BoxGeometry(w * 0.95, w * 0.3, t));
    } else {
      m(0, h * 0.5, new THREE.CylinderGeometry(w * 0.2, w * 0.5, h, 4, 1).rotateY(Math.PI / 4));
      m(0, h + w * 0.12, new THREE.ConeGeometry(w * 0.2, w * 0.3, 4).rotateY(Math.PI / 4));
    }
  }

  // Dead trees rising out of the fog. Mostly off-screen on a phone; their branches lean in.
  const trees = [[-5.9, 26, 8.5], [6.1, 32, 10], [-8.6, 44, 12.5], [8.9, 54, 13.5], [-12, 76, 17], [12.5, 84, 18], [-9.4, 120, 24], [10.5, 130, 26]];
  for (const [xl, d, hh] of trees) {
    const b = onFog(xl, d, new THREE.Vector3());
    b.y -= 0.4;
    const k = S(d);
    addBranch(d > 70 ? far : near, b, new THREE.Vector3((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2), hh * k * 0.3, 0.17 * k, d > 70 ? 3 : 4, R, 0.55, 0.12);
  }

  // Two thick near branches reaching in over the top corners.
  addBranch(near, W(-6.4, 23.4, 6.6, new THREE.Vector3()), new THREE.Vector3(0.8, -1, 0.05), 0.9, 0.075, 4, R, 0.4, -0.25);
  addBranch(near, W(6.6, 23.8, 6.2, new THREE.Vector3()), new THREE.Vector3(-0.85, -1, -0.05), 0.8, 0.065, 4, R, 0.4, -0.25);

  // A church tower far out in the mist.
  const tw = onFog(-4.7, 62, new THREE.Vector3()), tk = S(62);
  near.push({ geo: new THREE.BoxGeometry(2.0 * tk, 3.6 * tk, 1.8 * tk), color: 0x1a1538, matrix: M(tw.x, tw.y + 1.8 * tk, tw.z, 0, 0.3, 0) });
  near.push({ geo: new THREE.ConeGeometry(1.6 * tk, 1.9 * tk, 4), color: 0x0c0920, matrix: M(tw.x, tw.y + (3.6 + 0.85) * tk, tw.z, 0, 0.3 + Math.PI / 4, 0) });
  field.addDecor(new THREE.Vector3(tw.x + 0.25 * tk, tw.y + 2.9 * tk, tw.z + 1.12 * tk), 0.3 * tk, 0xffb347, 0);

  return { near: mergeParts(near), far: mergeParts(far) };
}

function buildHouse() {
  const wall = 0x1a1430, roof = 0x0c0919, p = [];
  const box = (w, h, d, x, y, z, color, rx = 0, ry = 0) => p.push({ geo: new THREE.BoxGeometry(w, h, d), color, matrix: M(x, y, z, rx, ry, 0) });
  box(5.2, 3.4, 3.6, -0.8, 1.7, 0, wall);
  box(5.9, 0.16, 2.35, -0.8, 4.15, 0.98, roof, 0.66);
  box(5.9, 0.16, 2.35, -0.8, 4.15, -0.98, roof, -0.66);
  box(2.4, 5.4, 2.4, 2.6, 2.7, 0, wall);
  p.push({ geo: new THREE.ConeGeometry(2.0, 2.8, 4), color: roof, matrix: M(2.6, 6.8, 0, 0, Math.PI / 4, 0) });
  box(0.6, 1.8, 0.6, -2.4, 4.9, 0.4, wall);
  box(0.95, 1.6, 0.08, 0.1, 0.8, 1.82, 0x07050f);
  const win = (x, y, z) => { box(0.52, 0.8, 0.07, x, y, z, 0xffb347); p[p.length - 1].emit = 1; };
  win(-2.1, 1.9, 1.82); win(-1.2, 1.9, 1.82); win(0.9, 2.5, 1.82); win(2.6, 3.9, 1.22); win(2.6, 1.9, 1.22); win(-0.8, 3.3, 0.9);
  const mesh = new THREE.Mesh(mergeParts(p), makeDecorMaterial(0.18));
  mesh.rotation.y = -0.28;
  mesh.renderOrder = -50;
  return mesh;
}

export function buildWorld(scene, field) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), makeMat(SKY_VS, SKY_FS, {
    uSkyTop: { value: new THREE.Color(0x040210) }, uSkyHorizon: { value: new THREE.Color(0x23225c) },
    uMoonDisc: { value: new THREE.Color(0xfff1bd) }, uMoonGlow: { value: new THREE.Color(0x8f9cf0) },
    uHillFar: { value: new THREE.Color(0x15143a) }, uHillNear: { value: new THREE.Color(0x0a0822) },
    uCloudLit: { value: new THREE.Color(0x6a68a8) }, uCloudDark: { value: new THREE.Color(0x0d0a2c) },
  }, { depthWrite: false, depthTest: false, side: THREE.BackSide }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);

  const fog = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), makeMat(PLANE_VS, FOG_FS, {
    uDeep: { value: new THREE.Color(0x05041a) }, uLight: { value: new THREE.Color(0x2a2f73) }, uK: { value: view.K },
  }));
  fog.position.set(0, view.fogY, -860);
  scene.add(fog);

  const quad = new THREE.PlaneGeometry(1, 1);
  const billows = makeInstanced(quad, makeMat(BILLOW_VS, BILLOW_FS, CAM_U, { transparent: true, depthWrite: false }), 14, { aSeed: 1 });
  for (let i = 0; i < 14; i++) billows.data.aSeed.arr[i] = i * 0.618 + 0.13;
  billows.setCount(14);
  billows.upload();
  billows.mesh.renderOrder = 5;
  scene.add(billows.mesh);

  const batShape = fan([[0, 0.08], [-0.5, 0.12], [-0.4, -0.1], [-0.22, -0.04], [-0.1, -0.18], [0, -0.06], [0.1, -0.18], [0.22, -0.04], [0.4, -0.1], [0.5, 0.12]]);
  const bats = makeInstanced(batShape, makeMat(BAT_VS, BAT_FS, {}, { depthTest: false, depthWrite: false, side: THREE.DoubleSide }), 8, { aSeed: 1 });
  for (let i = 0; i < 8; i++) bats.data.aSeed.arr[i] = i * 0.37 + 0.21;
  bats.setCount(8);
  bats.upload();
  bats.mesh.renderOrder = -90;
  scene.add(bats.mesh);

  const flies = makeInstanced(quad, makeMat(SPRITE_VS_HEAD + FLY_VS, FLY_FS, Object.assign({ uKv: { value: view.K } }, CAM_U),
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 30, { aSeed: 1 });
  for (let i = 0; i < 30; i++) flies.data.aSeed.arr[i] = i * 0.713 + 0.05;
  flies.setCount(30);
  flies.upload();
  scene.add(flies.mesh);

  const props = buildProps(field);
  scene.add(new THREE.Mesh(props.near, makeDecorMaterial(1)));
  scene.add(new THREE.Mesh(props.far, makeDecorMaterial(0.22)));

  const house = buildHouse();
  scene.add(house);
  const houseOff = new THREE.Vector3(7.9, -0.75, -69.5);

  return {
    update(cam) {
      house.position.copy(view.pos).add(houseOff);
    },
  };
}
