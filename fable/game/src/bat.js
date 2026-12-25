// The bat ship (and its smaller clone wingmen), plus the moonlight shield bubble.
import * as THREE from 'three';
import { mergeParts, xf, makeLit } from './geo.js';

let geoBody = null, geoWing = null, geoEyes = null;

function build() {
  const body = 0x6a58a6, dark = 0x3c2f66, ear = 0x7a66b8;
  geoBody = mergeParts([
    { geo: new THREE.SphereGeometry(1, 14, 10), matrix: xf(0, 0, 0.02, 0, 0, 0, 0.27, 0.23, 0.44), color: body },
    { geo: new THREE.SphereGeometry(0.22, 12, 9), matrix: xf(0, 0.07, -0.46), color: body },
    { geo: new THREE.ConeGeometry(0.085, 0.27, 6), matrix: xf(-0.13, 0.29, -0.47, -0.15, 0, 0.35), color: ear },
    { geo: new THREE.ConeGeometry(0.085, 0.27, 6), matrix: xf(0.13, 0.29, -0.47, -0.15, 0, -0.35), color: ear },
    { geo: new THREE.ConeGeometry(0.1, 0.36, 6), matrix: xf(0, 0, 0.58, Math.PI / 2, 0, 0), color: dark },
    { geo: new THREE.SphereGeometry(0.13, 8, 6), matrix: xf(0, 0.2, 0.05, 0, 0, 0, 1, 0.5, 1.6), color: dark },
  ]);
  geoEyes = mergeParts([
    { geo: new THREE.SphereGeometry(0.055, 8, 6), matrix: xf(-0.095, 0.13, -0.63), color: 0xffb040 },
    { geo: new THREE.SphereGeometry(0.055, 8, 6), matrix: xf(0.095, 0.13, -0.63), color: 0xffb040 },
  ]);
  // wing outline seen from above: x = span, y = forward
  const s = new THREE.Shape();
  s.moveTo(0.06, 0.30);
  s.quadraticCurveTo(0.65, 0.68, 1.22, 0.48);
  s.quadraticCurveTo(1.46, 0.36, 1.52, 0.08);
  s.quadraticCurveTo(1.20, -0.02, 1.12, -0.42);
  s.quadraticCurveTo(0.88, -0.18, 0.68, -0.52);
  s.quadraticCurveTo(0.40, -0.22, 0.06, -0.30);
  s.closePath();
  const membrane = new THREE.ShapeGeometry(s, 7);
  membrane.rotateX(-Math.PI / 2);
  const wing = mergeParts([
    { geo: membrane, color: 0xffffff },
    // finger bones
    { geo: new THREE.BoxGeometry(1.22, 0.05, 0.06), matrix: xf(0.64, 0.02, -0.39, 0, 0.16, 0), color: 0x241a40 },
    { geo: new THREE.BoxGeometry(0.06, 0.05, 0.9), matrix: xf(1.16, 0.02, -0.04, 0, -0.1, 0), color: 0x241a40 },
    { geo: new THREE.BoxGeometry(0.06, 0.05, 1.05), matrix: xf(0.95, 0.02, 0.02, 0, -0.5, 0), color: 0x241a40 },
  ]);
  // paint the membrane: violet at the shoulder, ember orange at the tips
  const pos = wing.attributes.position, col = wing.attributes.color;
  const c0 = new THREE.Color(0x8a35a8), c1 = new THREE.Color(0xff5a2a), c2 = new THREE.Color(0xffa040), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (col.getX(i) < 0.9) continue; // bones keep their colour
    const k = Math.min(1, Math.max(0, (pos.getX(i) - 0.1) / 1.3));
    const back = Math.min(1, Math.max(0, (pos.getZ(i) + 0.1) / 0.6));
    c.copy(c0).lerp(c1, k).lerp(c2, back * 0.55);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  geoWing = wing;
}

export class Bat {
  constructor(shared, scale, ghost) {
    if (!geoBody) build();
    this.scale = scale;
    const tint = ghost ? [0.45, 0.95, 1.0] : [1, 1, 1];
    const emit = ghost ? [0.03, 0.16, 0.2] : [0.035, 0.03, 0.07];
    this.bodyMat = makeLit(shared, { rim: 0.95, tint, emit });
    this.wingMat = makeLit(shared, { rim: 0.45, tint, emit: ghost ? [0.02, 0.14, 0.18] : [0.09, 0.03, 0.03], side: THREE.DoubleSide });
    this.group = new THREE.Group();
    this.body = new THREE.Mesh(geoBody, this.bodyMat);
    this.eyes = new THREE.Mesh(geoEyes, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.wingR = new THREE.Mesh(geoWing, this.wingMat);
    this.wingL = new THREE.Mesh(geoWing, this.wingMat);
    this.wingR.position.set(0.14, 0.06, 0);
    this.wingL.position.set(-0.14, 0.06, 0);
    this.wingL.scale.x = -1;
    this.group.add(this.body, this.eyes, this.wingR, this.wingL);
    this.group.scale.setScalar(0.74 * scale);
    for (const m of [this.body, this.eyes, this.wingR, this.wingL]) m.frustumCulled = false;
  }

  // flap: wing angle in radians (+ = raised)
  set(x, y, z, bank, flap, yaw, pitch) {
    this.group.position.set(x, y, z);
    this.group.rotation.set(pitch || 0, yaw || 0, bank);
    this.wingR.rotation.z = flap;
    this.wingL.rotation.z = -flap;
  }

  flash(v) {
    this.bodyMat.uniforms.uFlash.value = v;
    this.wingMat.uniforms.uFlash.value = v;
  }
}

const BUBBLE_VS = /* glsl */`
varying vec3 vN;
varying vec3 vV;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const BUBBLE_FS = /* glsl */`
uniform vec3 uColor;
uniform float uAlpha;
uniform float uHit;
varying vec3 vN;
varying vec3 vV;
void main(){
  float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.4);
  gl_FragColor = vec4(uColor * (f * uAlpha + uHit * (0.25 + f)), 1.0);
}
`;

export function makeBubble() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Vector3(0.35, 0.85, 1.0) },
      uAlpha: { value: 0.6 },
      uHit: { value: 0 },
    },
    vertexShader: BUBBLE_VS, fragmentShader: BUBBLE_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), mat);
  m.scale.set(1.45, 0.75, 1.15);
  m.renderOrder = 28;
  m.frustumCulled = false;
  return m;
}
