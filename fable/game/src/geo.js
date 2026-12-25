// Small geometry + material helpers shared by everything that is drawn.
import * as THREE from 'three';

export const NOISE_GLSL = /* glsl */`
float hash21(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// Build a transform matrix: position, euler rotation, scale.
export function xf(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy, sz) {
  if (sy === undefined) sy = sx;
  if (sz === undefined) sz = sx;
  _q.setFromEuler(_e.set(rx, ry, rz));
  return new THREE.Matrix4().compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
}

// Merge simple geometries into one (non-indexed) geometry with vertex colours.
// parts: [{ geo, matrix?, color?, part? }]
export function mergeParts(parts) {
  let total = 0;
  const prepared = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    total += g.attributes.position.count;
    prepared.push({ g, color: new THREE.Color(p.color === undefined ? 0xffffff : p.color), part: p.part || 0 });
    if (g !== p.geo) p.geo.dispose();
  }
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const part = new Float32Array(total);
  let o = 0;
  for (const { g, color, part: pt } of prepared) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, n * 3), o * 3);
    nor.set(g.attributes.normal.array.subarray(0, n * 3), o * 3);
    for (let i = 0; i < n; i++) {
      col[(o + i) * 3] = color.r;
      col[(o + i) * 3 + 1] = color.g;
      col[(o + i) * 3 + 2] = color.b;
      part[o + i] = pt;
    }
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  return out;
}

const LIT_VS = /* glsl */`
varying vec3 vN;
varying vec3 vCol;
varying vec3 vW;
varying float vDepth;
void main(){
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vN = normalize(mat3(m) * normal);
  vCol = vec3(1.0);
  #ifdef USE_COLOR
    vCol *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol *= instanceColor;
  #endif
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const LIT_FS = /* glsl */`
uniform vec3 uHaze;
uniform vec2 uFog;
uniform vec3 uMoonDir;
uniform vec3 uAmb;
uniform vec3 uMoonCol;
uniform vec3 uTint;
uniform vec3 uEmit;
uniform float uRim;
uniform float uAlpha;
uniform float uFlash;
varying vec3 vN;
varying vec3 vCol;
varying vec3 vW;
varying float vDepth;
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  float d = max(dot(N, uMoonDir), 0.0);
  vec3 col = vCol * uTint * (uAmb + uMoonCol * d);
  float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
  col += uMoonCol * rim * uRim;
  col += uEmit;
  col = mix(col, vec3(1.0), uFlash);
  col = mix(col, uHaze, smoothstep(uFog.x, uFog.y, vDepth));
  gl_FragColor = vec4(col, uAlpha);
}
`;

// A tiny moonlit material: flat colour, moon diffuse, cool rim light, haze.
// Used for the bat, scenery, boss hats and pumpkin chunks so they all match.
export function makeLit(shared, opts = {}) {
  const tint = opts.tint || [1, 1, 1];
  const emit = opts.emit || [0, 0, 0];
  return new THREE.ShaderMaterial({
    uniforms: {
      uHaze: shared.uHaze,
      uFog: shared.uFog,
      uMoonDir: shared.uMoonDir,
      uAmb: shared.uAmb,
      uMoonCol: shared.uMoonCol,
      uTint: { value: new THREE.Vector3(tint[0], tint[1], tint[2]) },
      uEmit: { value: new THREE.Vector3(emit[0], emit[1], emit[2]) },
      uRim: { value: opts.rim === undefined ? 0.5 : opts.rim },
      uAlpha: { value: 1 },
      uFlash: { value: 0 },
    },
    vertexShader: LIT_VS,
    fragmentShader: LIT_FS,
    vertexColors: opts.vertexColors !== false,
    side: opts.side === undefined ? THREE.FrontSide : opts.side,
    transparent: !!opts.transparent,
  });
}
