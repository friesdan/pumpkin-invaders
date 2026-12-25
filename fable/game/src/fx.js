// Light and debris: glow billboards, pools of light on the ground, sparks,
// smoke, pumpkin chunks, boss light rays and floating score text.
// Glows and ground lights are "immediate mode": re-submitted every frame.
import * as THREE from 'three';
import { GROUND_Y } from './config.js';
import { makeLit } from './geo.js';

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];

class InstBatch {
  constructor(max, material, renderOrder) {
    this.max = max;
    this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aCol.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.aPos);
    g.setAttribute('aCol', this.aCol);
    g.instanceCount = 0;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
  }
  begin() { this.n = 0; }
  add(x, y, z, size, r, g, b, a) {
    const i = this.n;
    if (i >= this.max) return;
    const p = this.aPos.array, c = this.aCol.array, o = i * 4;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = size;
    c[o] = r; c[o + 1] = g; c[o + 2] = b; c[o + 3] = a;
    this.n = i + 1;
  }
  end() {
    this.geo.instanceCount = this.n;
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }
}

const GLOW_VS = /* glsl */`
attribute vec4 aPos;
attribute vec4 aCol;
varying vec2 vUv;
varying vec4 vCol;
void main(){
  vUv = position.xy;
  vCol = aCol;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  mv.xy += position.xy * aPos.w;
  gl_Position = projectionMatrix * mv;
}
`;
const GLOW_FS = /* glsl */`
varying vec2 vUv;
varying vec4 vCol;
void main(){
  float d = length(vUv);
  float a;
  if (vCol.a < 0.5) {
    a = exp(-d * d * 4.2) - 0.015;
  } else if (vCol.a < 1.5) {
    vec2 q = abs(vUv);
    float s = max(0.0, 1.0 - d);
    float spike = max(0.0, 1.0 - q.x * q.y * 70.0) * s;
    a = spike * spike * 0.9 + exp(-d * d * 10.0) * 0.8;
  } else {
    vec2 q = vec2(vUv.x, vUv.y + 0.2);
    float r = length(vec2(q.x * (1.35 + 1.5 * smoothstep(-0.5, 0.9, q.y)), q.y * 0.95));
    a = 1.0 - smoothstep(0.1, 0.78, r);
    a += (1.0 - smoothstep(0.0, 0.4, length(q + vec2(0.0, 0.18)))) * 0.7;
  }
  gl_FragColor = vec4(vCol.rgb * max(a, 0.0), 1.0);
}
`;

const DECAL_VS = /* glsl */`
attribute vec4 aPos;
attribute vec4 aCol;
varying vec2 vUv;
varying vec4 vCol;
varying float vDepth;
void main(){
  vUv = position.xy;
  vCol = aCol;
  vec3 w = vec3(aPos.x + position.x * aPos.w, aPos.y, aPos.z - position.y * aPos.w);
  vec4 mv = viewMatrix * vec4(w, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const LIGHT_FS = /* glsl */`
uniform vec2 uFog;
varying vec2 vUv;
varying vec4 vCol;
varying float vDepth;
void main(){
  float d = length(vUv);
  float a;
  if (vCol.a < 0.5) {
    a = max(0.0, 1.0 - d);
    a = a * a;
  } else {
    float w = vCol.a - 1.0;
    a = 1.0 - smoothstep(0.0, w, abs(d - (1.0 - w)));
  }
  float fog = 1.0 - smoothstep(uFog.x, uFog.y, vDepth);
  gl_FragColor = vec4(vCol.rgb * a * fog, 1.0);
}
`;
const SHADOW_FS = /* glsl */`
uniform vec2 uFog;
varying vec2 vUv;
varying vec4 vCol;
varying float vDepth;
void main(){
  float d = length(vUv);
  float a = 1.0 - smoothstep(0.25, 1.0, d);
  float fog = 1.0 - smoothstep(uFog.x, uFog.y, vDepth);
  gl_FragColor = vec4(0.0, 0.0, 0.03, a * vCol.r * fog);
}
`;

const PT_VS = /* glsl */`
uniform float uPx;
attribute vec4 aCol;
attribute float aSize;
varying vec4 vCol;
void main(){
  vCol = aCol;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uPx / max(-mv.z, 0.5), 1.0, 300.0);
  gl_Position = projectionMatrix * mv;
}
`;
const PT_ADD_FS = /* glsl */`
varying vec4 vCol;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = max(0.0, 1.0 - d);
  gl_FragColor = vec4(vCol.rgb * a * a * vCol.a * 1.6, 1.0);
}
`;
const PT_SMOKE_FS = /* glsl */`
varying vec4 vCol;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.2, 1.0, d);
  gl_FragColor = vec4(vCol.rgb, a * vCol.a);
}
`;

const STRIDE = 14;
class Particles {
  constructor(max, additive, shared) {
    this.max = max;
    this.n = 0;
    this.additive = additive;
    this.d = new Float32Array(max * STRIDE);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(max), 1);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.col.setUsage(THREE.DynamicDrawUsage);
    this.size.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aCol', this.col);
    g.setAttribute('aSize', this.size);
    g.setDrawRange(0, 0);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPx: shared.uPx },
      vertexShader: PT_VS,
      fragmentShader: additive ? PT_ADD_FS : PT_SMOKE_FS,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 20 : 15;
  }
  spawn(x, y, z, vx, vy, vz, life, size, r, g, b, grav, drag) {
    if (this.n >= this.max) return;
    const d = this.d, o = this.n * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = life; d[o + 7] = life; d[o + 8] = size;
    d[o + 9] = r; d[o + 10] = g; d[o + 11] = b;
    d[o + 12] = grav; d[o + 13] = drag;
    this.n++;
  }
  update(dt) {
    const d = this.d, P = this.pos.array, C = this.col.array, S = this.size.array;
    let i = 0;
    while (i < this.n) {
      const o = i * STRIDE;
      d[o + 6] -= dt;
      if (d[o + 6] <= 0) {
        this.n--;
        if (i !== this.n) d.copyWithin(o, this.n * STRIDE, this.n * STRIDE + STRIDE);
        continue;
      }
      const drag = Math.max(0, 1 - d[o + 13] * dt);
      d[o + 3] *= drag; d[o + 4] *= drag; d[o + 5] *= drag;
      d[o + 4] -= d[o + 12] * dt;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (d[o + 12] > 0 && d[o + 1] < GROUND_Y + 0.05) {
        d[o + 1] = GROUND_Y + 0.05;
        d[o + 4] = -d[o + 4] * 0.35;
        d[o + 3] *= 0.6; d[o + 5] *= 0.6;
      }
      const k = d[o + 6] / d[o + 7];
      P[i * 3] = d[o]; P[i * 3 + 1] = d[o + 1]; P[i * 3 + 2] = d[o + 2];
      C[i * 4] = d[o + 9]; C[i * 4 + 1] = d[o + 10]; C[i * 4 + 2] = d[o + 11];
      if (this.additive) {
        C[i * 4 + 3] = Math.min(1, k * 2.2);
        S[i] = d[o + 8] * (0.45 + 0.55 * k);
      } else {
        C[i * 4 + 3] = Math.min(1, k * 1.6) * 0.55;
        S[i] = d[o + 8] * (1 + (1 - k) * 1.6);
      }
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
    this.size.needsUpdate = true;
  }
}

class Shards {
  constructor(max, shared) {
    this.max = max;
    this.list = [];
    for (let i = 0; i < max; i++) {
      this.list.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, wx: 0, wy: 0, wz: 0, s: 1 });
    }
    this.next = 0;
    this.live = 0;
    const geo = new THREE.BoxGeometry(0.36, 0.25, 0.11);
    this.mesh = new THREE.InstancedMesh(geo, makeLit(shared, { vertexColors: false, rim: 0.35 }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this._c = new THREE.Color();
    this._d = new THREE.Object3D();
    this._d.scale.set(0, 0, 0);
    this._d.updateMatrix();
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, this._d.matrix);
      this.mesh.setColorAt(i, this._c.setRGB(1, 0.5, 0.1));
    }
  }
  spawn(x, y, z, n, r, g, b, speed, scale) {
    for (let k = 0; k < n; k++) {
      const s = this.list[this.next];
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      const a = Math.random() * 6.283, up = 0.4 + Math.random() * 0.9;
      const sp = speed * (0.5 + Math.random() * 0.8);
      s.life = 0.9 + Math.random() * 0.5;
      s.x = x + Math.cos(a) * 0.2 * scale; s.y = y + 0.1; s.z = z + Math.sin(a) * 0.2 * scale;
      s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = up * speed * 0.9;
      s.ax = Math.random() * 6; s.ay = Math.random() * 6; s.az = Math.random() * 6;
      s.wx = (Math.random() - 0.5) * 16; s.wy = (Math.random() - 0.5) * 16; s.wz = (Math.random() - 0.5) * 16;
      s.s = scale * (0.7 + Math.random() * 0.8);
      const sh = 0.75 + Math.random() * 0.45;
      this.mesh.setColorAt(i, this._c.setRGB(r * sh, g * sh, b * sh));
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.live = 1.6;
  }
  update(dt) {
    if (this.live <= 0) return;
    this.live -= dt;
    const d = this._d;
    for (let i = 0; i < this.max; i++) {
      const s = this.list[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vy -= 17 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < GROUND_Y + 0.08) {
        s.y = GROUND_Y + 0.08;
        s.vy = -s.vy * 0.38;
        s.vx *= 0.6; s.vz *= 0.6;
        s.wx *= 0.5; s.wy *= 0.5; s.wz *= 0.5;
      }
      s.ax += s.wx * dt; s.ay += s.wy * dt; s.az += s.wz * dt;
      const k = s.life <= 0 ? 0 : Math.min(1, s.life * 3.5) * s.s;
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(s.ax, s.ay, s.az);
      d.scale.set(k, k, k);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

class Pops {
  constructor(world) {
    this.world = world;
    this.host = document.getElementById('pops');
    this.pool = [];
    this.i = 0;
    for (let k = 0; k < 16; k++) {
      const el = document.createElement('span');
      el.className = 'pop';
      this.host.appendChild(el);
      this.pool.push(el);
    }
  }
  world3(text, x, y, z, cls) {
    const p = this.world.project(x, y, z);
    this.at(text, p.x, p.y, cls);
  }
  at(text, sx, sy, cls) {
    const el = this.pool[this.i];
    this.i = (this.i + 1) % this.pool.length;
    const w = this.world.w;
    sx = Math.max(54, Math.min(w - 54, sx));
    el.className = 'pop';
    el.textContent = text;
    el.style.left = sx.toFixed(0) + 'px';
    el.style.top = sy.toFixed(0) + 'px';
    void el.offsetWidth;
    el.className = 'pop go ' + (cls || '');
  }
  clear() { for (const el of this.pool) el.className = 'pop'; }
}

export class Fx {
  constructor(world) {
    this.world = world;
    const scene = world.scene, u = world.u;
    this.quality = 1;
    this.glows = new InstBatch(360, new THREE.ShaderMaterial({
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }), 30);
    this.lights = new InstBatch(160, new THREE.ShaderMaterial({
      uniforms: { uFog: u.uFog },
      vertexShader: DECAL_VS, fragmentShader: LIGHT_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }), -30);
    this.shadows = new InstBatch(90, new THREE.ShaderMaterial({
      uniforms: { uFog: u.uFog },
      vertexShader: DECAL_VS, fragmentShader: SHADOW_FS,
      transparent: true, depthWrite: false,
    }), -40);
    this.sparksP = new Particles(720, true, u);
    this.smokeP = new Particles(140, false, u);
    this.shardsP = new Shards(110, u);
    scene.add(this.shadows.mesh, this.lights.mesh, this.glows.mesh,
      this.sparksP.points, this.smokeP.points, this.shardsP.mesh);
    this.pops = new Pops(world);
    this._buildRays(scene);
  }

  _buildRays(scene) {
    const N = 16;
    const pos = [], col = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const w = 0.05 + Math.random() * 0.07;
      const L = 0.6 + Math.random() * 0.4;
      pos.push(0, 0, 0, Math.cos(a - w) * L, Math.sin(a - w) * L, 0, Math.cos(a + w) * L, Math.sin(a + w) * L, 0);
      col.push(1, 1, 1, 0, 0, 0, 0, 0, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.raysMat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    this.rays = new THREE.Mesh(g, this.raysMat);
    this.rays.frustumCulled = false;
    this.rays.renderOrder = 25;
    this.rays.visible = false;
    scene.add(this.rays);
  }

  setRays(on, x, y, z, scale, rot, r, g, b) {
    this.rays.visible = !!on;
    if (!on) return;
    this.rays.position.set(x, y, z);
    this.rays.quaternion.copy(this.world.camera.quaternion);
    this.rays.rotateZ(rot);
    this.rays.scale.set(scale, scale, scale);
    this.raysMat.color.setRGB(r, g, b);
  }

  begin() { this.glows.begin(); this.lights.begin(); this.shadows.begin(); }
  end() { this.glows.end(); this.lights.end(); this.shadows.end(); }

  // kind: 0 soft blob, 1 four-point sparkle, 2 candle flame
  glow(x, y, z, size, r, g, b, kind) { this.glows.add(x, y, z, size, r, g, b, kind || 0); }
  light(x, z, radius, r, g, b) { this.lights.add(x, GROUND_Y + 0.04, z, radius, r, g, b, 0); }
  ring(x, y, z, radius, r, g, b, thick) { this.lights.add(x, y, z, radius, r, g, b, 1 + (thick || 0.15)); }
  shadow(x, z, radius, alpha) { this.shadows.add(x, GROUND_Y + 0.03, z, radius, alpha, 0, 0, 0); }

  sparks(x, y, z, n, r, g, b, speed, life, size, up) {
    n = Math.max(1, Math.round(n * this.quality));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 1.6;
      const sp = speed * (0.35 + Math.random() * 0.85);
      const c = Math.cos(e);
      const sh = 0.7 + Math.random() * 0.5;
      this.sparksP.spawn(x, y, z, Math.cos(a) * c * sp, Math.sin(e) * sp + (up || 0), Math.sin(a) * c * sp,
        life * (0.5 + Math.random() * 0.8), size * (0.6 + Math.random() * 0.8), r * sh, g * sh, b * sh, 9, 1.4);
    }
  }
  spark1(x, y, z, vx, vy, vz, life, size, r, g, b, grav, drag) {
    this.sparksP.spawn(x, y, z, vx, vy, vz, life, size, r, g, b, grav || 0, drag || 0);
  }
  smoke(x, y, z, n, r, g, b, speed, life, size) {
    n = Math.max(1, Math.round(n * this.quality));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const sp = speed * (0.3 + Math.random() * 0.8);
      this.smokeP.spawn(x + Math.cos(a) * 0.2, y + Math.random() * 0.3, z + Math.sin(a) * 0.2,
        Math.cos(a) * sp, 0.4 + Math.random() * speed * 0.5, Math.sin(a) * sp,
        life * (0.6 + Math.random() * 0.7), size * (0.7 + Math.random() * 0.7), r, g, b, -0.3, 1.8);
    }
  }
  shards(x, y, z, n, r, g, b, speed, scale) {
    this.shardsP.spawn(x, y, z, Math.max(2, Math.round(n * (0.5 + 0.5 * this.quality))), r, g, b, speed, scale);
  }
  pop(text, x, y, z, cls) { this.pops.world3(text, x, y, z, cls); }
  popAt(text, sx, sy, cls) { this.pops.at(text, sx, sy, cls); }

  // The signature moment: a pumpkin bursts into chunks, embers and light.
  burst(x, y, z, scale, skin, glow) {
    this.shards(x, y, z, 7 + scale * 3, skin[0] * 1.25, skin[1] * 1.25, skin[2] * 1.25, 5.5 + scale, 0.8 + scale * 0.35);
    this.shards(x, y, z, 3, 1.5, 1.25, 0.6, 4.5, 0.6 + scale * 0.2);
    this.sparks(x, y, z, 22 + scale * 8, glow[0], glow[1] * 0.85, glow[2] * 0.6, 7 + scale * 1.5, 0.75, 0.3 + scale * 0.05, 2.5);
    this.sparks(x, y, z, 8, 1, 1, 0.8, 3.5, 0.35, 0.5 + scale * 0.1, 1);
    this.smoke(x, y, z, 3 + scale, 0.16, 0.13, 0.3, 1.6, 0.9, 0.9 + scale * 0.35);
  }

  update(dt) {
    this.sparksP.update(dt);
    this.smokeP.update(dt);
    this.shardsP.update(dt);
  }
}
