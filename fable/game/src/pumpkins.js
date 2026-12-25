// Every pumpkin in the game (invaders, bosses, the lanterns by the path) is one
// instance in a single draw call. The jack-o'-lantern face is not a texture:
// it is carved in the fragment shader, feature by feature, as `carve` rises
// from 0 to 2 (left eye, right eye, nose, mouth) and candlelight pours out.
import * as THREE from 'three';

let baseGeo = null;

function buildGeometry() {
  const body = new THREE.SphereGeometry(1, 30, 18);
  body.rotateY(-Math.PI / 2); // put the UV seam at the back
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(x, z);
    const rxz = Math.hypot(x, z);
    const rib = 1 + 0.075 * Math.cos(ang * 9) * Math.min(1, rxz * 1.6);
    const dimple = 1 - 0.2 * Math.exp(-rxz * rxz * 9);
    x *= rib; z *= rib;
    y = y * 0.8 * dimple;
    pos.setXYZ(i, x, y, z);
  }
  body.computeVertexNormals();
  const stem = new THREE.CylinderGeometry(0.085, 0.15, 0.44, 7);
  stem.rotateZ(0.22);
  stem.translate(0.03, 0.8, 0);

  const parts = [body, stem];
  let nv = 0, ni = 0;
  for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv);
  const I = new Uint16Array(ni);
  let vo = 0, io = 0;
  parts.forEach((g, k) => {
    const n = g.attributes.position.count;
    P.set(g.attributes.position.array.subarray(0, n * 3), vo * 3);
    N.set(g.attributes.normal.array.subarray(0, n * 3), vo * 3);
    for (let i = 0; i < n; i++) A[vo + i] = k;
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i++) I[io + i] = idx[i] + vo;
    vo += n; io += idx.length;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(A, 1));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

const VS = /* glsl */`
attribute vec3 aColor;
attribute vec3 aGlow;
attribute float aCarve;
attribute vec4 aMisc;   // x: face style, y: hit flash, z: random seed, w: charge-up glow
attribute float aPart;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
varying vec3 vColor;
varying vec3 vGlow;
varying float vCarve;
varying vec4 vMisc;
varying float vPart;
varying float vDepth;
void main(){
  vObj = position;
  vColor = aColor;
  vGlow = aGlow;
  vCarve = aCarve;
  vMisc = aMisc;
  vPart = aPart;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(m) * normal);
  vec4 mv = viewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FS = /* glsl */`
uniform vec3 uHaze;
uniform vec2 uFog;
uniform vec3 uMoonDir;
uniform vec3 uAmb;
uniform vec3 uMoonCol;
uniform float uTime;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
varying vec3 vColor;
varying vec3 vGlow;
varying float vCarve;
varying vec4 vMisc;
varying float vPart;
varying float vDepth;

float tri(float x){ return abs(fract(x) - 0.5) * 2.0; }

float sdTri(vec2 p, float r){
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

// face styles: 0 classic, 1 angry + fangs, 2 goofy, 3 happy
float eyeSd(vec2 q, float face, float side){
  float d;
  if (face < 0.5) {
    d = sdTri(q, 0.2);
  } else if (face < 1.5) {
    d = max(sdTri(q * vec2(0.8, 1.0) + vec2(0.0, 0.03), 0.235), dot(q, normalize(vec2(-side * 0.55, 1.0))) - 0.085);
  } else if (face < 2.5) {
    d = length(q) - (side < 0.0 ? 0.21 : 0.16);
  } else {
    d = max(abs(length(q + vec2(0.0, 0.08)) - 0.15) - 0.062, -(q.y + 0.05));
  }
  return d;
}

float mouthSd(vec2 p, float face){
  float ax = abs(p.x);
  float x2 = p.x * p.x;
  float d;
  if (face < 0.5) {
    float yu = -0.27 + 0.30 * x2 - 0.085 * tri(p.x * 4.2 + 0.25);
    float yl = -0.56 + 0.78 * x2 + 0.065 * tri(p.x * 4.2 + 0.75);
    d = max(max(p.y - yu, yl - p.y), ax - 0.62);
  } else if (face < 1.5) {
    float t = tri(p.x * 2.4 + 0.5);
    float yu = -0.27 + 0.25 * x2 - 0.15 * t * sqrt(t);
    float yl = -0.55 + 0.72 * x2 + 0.07 * tri(p.x * 4.8);
    d = max(max(p.y - yu, yl - p.y), ax - 0.64);
  } else if (face < 2.5) {
    d = length((p - vec2(0.0, -0.40)) / vec2(1.0, 0.72)) - 0.27;
    d = max(d, -max(abs(p.x - 0.05) - 0.07, abs(p.y + 0.27) - 0.09));
  } else {
    float yu = -0.27 + 0.20 * x2;
    float yl = -0.55 + 0.80 * x2;
    d = max(p.y - yu, yl - p.y);
    d = max(d, -max(abs(ax - 0.13) - 0.075, abs(p.y + 0.27) - 0.085));
  }
  return d;
}

void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(N, uMoonDir), 0.0);
  float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.6);
  float isStem = step(0.5, vPart);

  // skin
  float ang = atan(vObj.x, vObj.z);
  float groove = smoothstep(-1.0, -0.2, cos(ang * 9.0));
  float polar = smoothstep(0.0, 0.5, length(vObj.xz));
  vec3 alb = vColor * mix(1.0, 0.6 + 0.4 * groove, polar);
  alb *= 0.8 + 0.2 * smoothstep(-0.8, 0.5, vObj.y);
  alb = mix(alb, vec3(0.30, 0.42, 0.16), isStem);
  vec3 col = alb * (uAmb + uMoonCol * diff * 0.95);
  col += uMoonCol * rim * mix(0.6, 0.3, isStem);

  // the carving
  vec2 p = vObj.xy;
  float face = vMisc.x;
  float c2 = vCarve * 2.0;
  float gL = clamp(c2, 0.0, 1.0);
  float gR = clamp(c2 - 1.0, 0.0, 1.0);
  float gN = clamp(c2 - 2.0, 0.0, 1.0);
  float gM = clamp(c2 - 3.0, 0.0, 1.0);
  float d = 1.0;
  if (vObj.z > 0.08 && isStem < 0.5) {
    if (gL > 0.01) d = min(d, eyeSd((p - vec2(-0.38, 0.19)) / gL, face, -1.0) * gL);
    if (gR > 0.01) d = min(d, eyeSd((p - vec2(0.38, 0.19)) / gR, face, 1.0) * gR);
    if (gN > 0.01) {
      vec2 q = (p - vec2(0.0, -0.09)) / gN;
      float dn = (face > 1.5 && face < 2.5) ? length(q) - 0.085 : sdTri(q, 0.09);
      d = min(d, dn * gN);
    }
    if (gM > 0.01) d = min(d, max(mouthSd(p, face), abs(p.x) - 0.68 * gM));
  }
  float aa = clamp(fwidth(d), 0.004, 0.06);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  float lit = clamp(vCarve, 0.0, 2.0) * 0.5;
  float flick = 0.86 + 0.14 * sin(uTime * 13.0 + vMisc.z * 40.0) * sin(uTime * 7.7 + vMisc.z * 23.0);
  float frontish = smoothstep(-0.2, 0.5, vObj.z) * (1.0 - isStem);
  // a scorched rim right at the cut, then candlelight bleeding through the flesh
  float cut = step(0.01, c2) * frontish;
  col *= 1.0 - 0.5 * cut * (1.0 - smoothstep(0.0, 0.055, d));
  col += vGlow * (exp(-max(d - 0.03, 0.0) * 8.0) * 0.36 * step(0.01, c2) + 0.08 * lit) * flick * frontish;
  float depthIn = clamp(-d / 0.075, 0.0, 1.0);
  vec3 flesh = mix(vColor, vec3(1.0, 0.86, 0.46), 0.6) * (0.7 + 0.3 * vGlow);
  vec3 core = vGlow * 1.15 + vec3(0.45, 0.4, 0.22);
  vec3 hole = mix(flesh, core, depthIn) * flick;
  col = mix(col, hole, inside);
  col += vGlow * vMisc.w * 0.6 * (1.0 - isStem);

  col = mix(col, vec3(1.0, 0.97, 0.86), vMisc.y);
  col = mix(col, uHaze, smoothstep(uFog.x, uFog.y, vDepth));
  gl_FragColor = vec4(col, 1.0);
}
`;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export class PumpkinBatch {
  constructor(max, shared) {
    if (!baseGeo) baseGeo = buildGeometry();
    this.max = max;
    this.n = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', baseGeo.attributes.position);
    geo.setAttribute('normal', baseGeo.attributes.normal);
    geo.setAttribute('aPart', baseGeo.attributes.aPart);
    geo.setIndex(baseGeo.index);
    const dyn = (size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.aColor = dyn(3);
    this.aGlow = dyn(3);
    this.aCarve = dyn(1);
    this.aMisc = dyn(4);
    geo.setAttribute('aColor', this.aColor);
    geo.setAttribute('aGlow', this.aGlow);
    geo.setAttribute('aCarve', this.aCarve);
    geo.setAttribute('aMisc', this.aMisc);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uHaze: shared.uHaze,
        uFog: shared.uFog,
        uMoonDir: shared.uMoonDir,
        uAmb: shared.uAmb,
        uMoonCol: shared.uMoonCol,
        uTime: shared.uTime,
      },
      vertexShader: VS,
      fragmentShader: FS,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin() { this.n = 0; }

  add(x, y, z, sx, sy, sz, rx, ry, rz, col, glow, carve, face, flash, seed, charge) {
    const i = this.n;
    if (i >= this.max) return;
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.toArray(this.mesh.instanceMatrix.array, i * 16);
    const c = this.aColor.array, g = this.aGlow.array, m = this.aMisc.array;
    c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2];
    g[i * 3] = glow[0]; g[i * 3 + 1] = glow[1]; g[i * 3 + 2] = glow[2];
    this.aCarve.array[i] = carve;
    m[i * 4] = face; m[i * 4 + 1] = flash; m[i * 4 + 2] = seed; m[i * 4 + 3] = charge || 0;
    this.n = i + 1;
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aColor.needsUpdate = true;
    this.aGlow.needsUpdate = true;
    this.aCarve.needsUpdate = true;
    this.aMisc.needsUpdate = true;
  }
}
