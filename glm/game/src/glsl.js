// Shared GLSL, shared uniforms, and small factories for materials and instanced meshes.
// Every shader is written in WebGL1 style; three.js translates it for WebGL2.
import * as THREE from 'three';

export const MAX_LIGHTS = 8;

export const shared = {
  uTime: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(-0.0855, 0.1822, -0.9796).normalize() }, // towards the moon
  uMoonCol: { value: new THREE.Color(0xc9d2ff) },
  uKeyDir: { value: new THREE.Vector3(-0.32, 0.72, 0.62).normalize() }, // moonlight bounced over the player's shoulder
  uFogCol: { value: new THREE.Color(0x07051c) },
  uFogHaze: { value: new THREE.Color(0x2e3280) },
  uLightPos: { value: new Float32Array(MAX_LIGHTS * 3) },
  uLightCol: { value: new Float32Array(MAX_LIGHTS * 4) },
  uQuality: { value: 1 },
};

// Uniforms that vertex shaders need too (COMMON is only prepended to fragment shaders).
const VCOMMON = 'uniform float uTime;\nuniform vec3 uMoonDir;\nuniform vec3 uMoonCol;\nuniform vec3 uKeyDir;\n';

export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform vec3 uKeyDir;
uniform vec3 uFogCol;
uniform vec3 uFogHaze;
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec4 uLightCol[${MAX_LIGHTS}];
uniform float uQuality;

float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i); float b = hash12(i + vec2(1.0, 0.0)); float c = hash12(i + vec2(0.0, 1.0)); float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.07 + vec2(13.7, 7.1); a *= 0.5; }
  return v;
}
// Stylised night light: soft bands from a key light over the player's shoulder, plus a cool rim
// where the real moon (low, behind the enemies) catches the edge.
vec3 toonN(vec3 N, vec3 V, vec3 albedo, float rimK){
  float ndl = dot(N, uKeyDir);
  float d = clamp((ndl + 0.3) / 1.3, 0.0, 1.0);
  float band = smoothstep(0.08, 0.16, d) * 0.45 + smoothstep(0.42, 0.5, d) * 0.55;
  vec3 amb = mix(vec3(0.012, 0.009, 0.04), vec3(0.04, 0.045, 0.11), N.y * 0.5 + 0.5);
  vec3 col = albedo * (amb + uMoonCol * band * 1.25);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
  col += uMoonCol * fres * rimK * (0.2 + 0.8 * clamp(dot(N, uMoonDir) * 0.5 + 0.5, 0.0, 1.0));
  return col;
}
// Pumpkin-lantern and explosion lights (colour * power).
vec3 lights(vec3 P, vec3 N, float wrap){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec3 L = uLightPos[i] - P;
    float d2 = dot(L, L);
    vec3 Ln = L * inversesqrt(d2 + 0.0001);
    float ndl = max(dot(N, Ln) + wrap, 0.0) / (1.0 + wrap);
    sum += uLightCol[i].rgb * (uLightCol[i].w * ndl / (1.0 + (d2 + 0.06) * 1.2));
  }
  return sum;
}
vec3 fogColour(vec3 V){
  float m = pow(max(dot(V, uMoonDir), 0.0), 6.0);
  float hz = 0.1 + m * 0.4 + 0.5 * pow(1.0 - abs(V.y), 14.0);
  return mix(uFogCol, uFogHaze, clamp(hz, 0.0, 1.0));
}
vec3 applyFog(vec3 col, vec3 P, float k){
  vec3 dv = P - cameraPosition;
  float dist = length(dv);
  vec3 V = dv / max(dist, 0.0001);
  float f = k * (0.007 * dist + 0.00022 * dist * dist);
  f = clamp(1.0 - exp(-f), 0.0, 1.0);
  return mix(col, fogColour(V), f);
}
vec3 finish(vec3 col){
  col = max(col, vec3(0.0));
  col = 1.0 - exp(-col * 1.35);
  return pow(col, vec3(0.4545));
}
`;

/** Build a ShaderMaterial that shares the global uniforms. */
export function makeMat(vertex, fragment, extra = {}, opts = {}) {
  const uniforms = Object.assign({}, shared, extra);
  return new THREE.ShaderMaterial(
    Object.assign({ uniforms, vertexShader: VCOMMON + vertex, fragmentShader: COMMON + fragment }, opts)
  );
}

/**
 * Instanced mesh with custom per-instance attributes.
 * attrs: { name: componentCount }. Call upload() after writing into data[name].arr.
 */
export function makeInstanced(baseGeo, material, maxCount, attrs = {}) {
  const g = new THREE.InstancedBufferGeometry();
  for (const n of Object.keys(baseGeo.attributes)) g.setAttribute(n, baseGeo.attributes[n]);
  if (baseGeo.index) g.setIndex(baseGeo.index);
  const data = {};
  for (const name of Object.keys(attrs)) {
    const size = attrs[name];
    const arr = new Float32Array(maxCount * size);
    const attr = new THREE.InstancedBufferAttribute(arr, size);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, attr);
    data[name] = { attr, arr, size };
  }
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    data,
    max: maxCount,
    setCount(n) {
      g.instanceCount = n < 0 ? 0 : n > maxCount ? maxCount : n;
    },
    upload(names) {
      if (!names) for (const k of Object.keys(data)) data[k].attr.needsUpdate = true;
      else for (const k of names) data[k].attr.needsUpdate = true;
    },
  };
}

/**
 * Merge simple geometries into one buffer with per-vertex colour and emissive strength.
 * parts: [{ geo, color, emit, matrix }]
 */
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();
const _c = new THREE.Color();
export function mergeParts(parts) {
  const pos = [], nor = [], col = [], emit = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    _nm.getNormalMatrix(p.matrix);
    _c.set(p.color);
    const e = p.emit || 0;
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(p.matrix);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      pos.push(_v.x, _v.y, _v.z);
      nor.push(_n.x, _n.y, _n.z);
      col.push(_c.r, _c.g, _c.b);
      emit.push(e);
    }
    if (g !== p.geo) g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aEmit', new THREE.Float32BufferAttribute(emit, 1));
  geo.computeBoundingSphere();
  return geo;
}

const DECOR_VS = /* glsl */ `
attribute vec3 aColor;
attribute float aEmit;
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vE;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = aColor; vE = aEmit;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const DECOR_FS = /* glsl */ `
uniform float uFogK;
uniform float uFlash;
uniform float uAlpha;
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying float vE;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 col = toonN(N, V, vC, 0.5) + lights(vW, N, 0.4) * vC;
  float fl = 0.86 + 0.14 * sin(uTime * 9.0 + vW.x * 3.0 + vW.y * 5.0) * sin(uTime * 13.7 + vW.z * 7.0);
  col += vC * vE * 2.4 * fl + vC * uFlash;
  if (uAlpha < 0.99) {
    col *= mix(0.4, 1.0, uAlpha);
    float chk = mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0);
    if (chk > 0.5 && uAlpha < 0.6) discard;
  }
  col = applyFog(col, vW, uFogK);
  gl_FragColor = vec4(finish(col), 1.0);
}`;

/** Lit material for merged vertex-coloured geometry (props, boss parts). */
export function makeDecorMaterial(fogK = 1, extra = {}) {
  return makeMat(DECOR_VS, DECOR_FS, Object.assign({ uFogK: { value: fogK }, uFlash: { value: 0 }, uAlpha: { value: 1 } }, extra));
}

/** Convenience for mergeParts(): matrix from position / euler / scale. */
export function M(px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
}
