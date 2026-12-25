// Everything that glows, smokes, sparks or flies apart.
import * as THREE from 'three';
import { G, rand, clamp, Builder, mat4, PropBatch, lightUniforms } from './gfx.js';

export const K = { DOT: 0, STREAK: 1, SMOKE: 2, RING: 3, HALO: 4, GHOST: 5, CANDY: 6, BEAM: 7, ARC: 8, FLAME: 9, STAR: 10, AIM: 11 };
export const CANDY = ['laser', 'clone', 'shield', 'rapid', 'pierce', 'wild', 'life'];

// ---------------------------------------------------------------- candy icons
function candyTexture() {
    const S = 128, cv = document.createElement('canvas');
    cv.width = S * 4; cv.height = S * 2;
    const c = cv.getContext('2d');
    const cols = ['#35e0ff', '#b06bff', '#4dff8f', '#ffd23a', '#ff4f8b', '#ff7a1f', '#ff3b4e'];
    CANDY.forEach((name, i) => {
        c.save();
        c.translate((i % 4) * S + S / 2, ((i / 4) | 0) * S + S / 2);
        c.lineJoin = c.lineCap = 'round';
        // Twisted wrapper ends
        for (const s of [-1, 1]) {
            c.beginPath();
            c.moveTo(s * 30, 0);
            c.lineTo(s * 58, -24); c.lineTo(s * 50, -8); c.lineTo(s * 60, 0); c.lineTo(s * 50, 8); c.lineTo(s * 58, 24);
            c.closePath();
            c.fillStyle = cols[i]; c.fill();
            c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; c.stroke();
        }
        c.beginPath(); c.arc(0, 0, 38, 0, 7);
        c.fillStyle = '#1a0d2b'; c.fill();
        c.lineWidth = 7; c.strokeStyle = cols[i]; c.stroke();
        c.beginPath(); c.arc(0, 0, 30, Math.PI * 1.05, Math.PI * 1.5);
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.6)'; c.stroke();
        c.fillStyle = c.strokeStyle = '#fff';
        c.lineWidth = 6;
        c.beginPath();
        if (name === 'laser') { // crescent moon beam
            c.arc(0, 4, 17, Math.PI * 0.2, Math.PI * 1.5); c.quadraticCurveTo(-8, 8, 14, 14); c.fill();
            c.beginPath(); c.moveTo(12, -20); c.lineTo(12, 0); c.stroke();
        } else if (name === 'clone') {
            for (const s of [-1, 1]) {
                c.beginPath(); c.moveTo(s * 2, 2); c.quadraticCurveTo(s * 12, -14, s * 24, -4); c.quadraticCurveTo(s * 17, -2, s * 16, 8); c.quadraticCurveTo(s * 9, 3, s * 2, 14); c.fill();
            }
            c.beginPath(); c.arc(0, 2, 6, 0, 7); c.fill();
        } else if (name === 'shield') {
            c.moveTo(0, -21); c.lineTo(17, -13); c.quadraticCurveTo(17, 12, 0, 22); c.quadraticCurveTo(-17, 12, -17, -13); c.closePath(); c.fill();
        } else if (name === 'rapid') {
            for (const y of [-12, 2, 16]) { c.beginPath(); c.moveTo(-13, y + 6); c.lineTo(0, y - 7); c.lineTo(13, y + 6); c.stroke(); }
        } else if (name === 'pierce') {
            c.rotate(0.7);
            c.moveTo(0, -27); c.quadraticCurveTo(13, -8, 6, 8); c.lineTo(-6, 8); c.closePath(); c.fill();
            c.fillStyle = cols[i]; c.fillRect(-5, 11, 10, 14);
        } else if (name === 'wild') {
            c.moveTo(0, -24); c.quadraticCurveTo(20, 0, 12, 14); c.quadraticCurveTo(0, 28, -12, 14); c.quadraticCurveTo(-18, 2, -7, -6); c.quadraticCurveTo(-2, 0, 0, -24); c.fill();
        } else {
            c.moveTo(0, 20); c.bezierCurveTo(-34, -4, -16, -28, 0, -10); c.bezierCurveTo(16, -28, 34, -4, 0, 20); c.fill();
        }
        c.restore();
    });
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
}

// ---------------------------------------------------------------- sprites
const VERT = /* glsl */ `
attribute vec3 iPos, iAxis;
attribute vec4 iShape; // width, height, rotation, kind
attribute vec4 iTint;  // rgb (premultiplied), cover
attribute vec2 iArg;
varying vec2 vQ; varying vec4 vT; varying vec3 vK;
void main(){
    vec2 q = position.xy;
    vQ = q; vT = iTint; vK = vec3(iShape.w, iArg);
    vec4 mv;
    if (dot(iAxis, iAxis) > 1e-6) {
        vec3 w = iPos + iAxis * q.y;
        vec3 side = normalize(cross(iAxis, cameraPosition - w));
        mv = viewMatrix * vec4(w + side * q.x * iShape.x, 1.);
    } else if (iShape.z > 90.) { // lies flat on the ground
        mv = viewMatrix * vec4(iPos + vec3(q.x * iShape.x, 0., q.y * iShape.y), 1.);
    } else {
        float c = cos(iShape.z), s = sin(iShape.z);
        vec2 r = q * iShape.xy;
        mv = viewMatrix * vec4(iPos, 1.);
        mv.xy += vec2(r.x * c - r.y * s, r.x * s + r.y * c);
    }
    gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vQ; varying vec4 vT; varying vec3 vK;
uniform sampler2D uNoise, tCandy; uniform float uTime;
void main(){
    float k = floor(vK.x + .5);
    float r = length(vQ);
    float a = 0.;
    vec3 c = vT.rgb;
    float cover = vT.a;
    if (k < .5) { a = max(0., 1. - r); a *= a * (1. + 1.6 * a); }
    else if (k < 1.5) { // streak: bright head at +y
        float h = vQ.y * .5 + .5;
        a = max(0., 1. - abs(vQ.x) / (.15 + .85 * h)) * h * h * smoothstep(1., .9, h);
        a *= 1.6;
    } else if (k < 2.5) {
        float n = texture2D(uNoise, vQ * .22 + vK.yz).r;
        a = smoothstep(1., .1, r + (n - .5) * 1.1) * (.55 + .6 * n);
    } else if (k < 3.5) { float w = vK.y; a = smoothstep(w, 0., abs(r - (1. - w))) ; }
    else if (k < 4.5) { // candle halo with drifting rays
        float an = atan(vQ.y, vQ.x) * .15915;
        float n = texture2D(uNoise, vec2(an * 2. + vK.y, uTime * .03 + vK.y)).r;
        float g = max(0., 1. - r);
        a = g * g * (.35 + .65 * smoothstep(.42, .75, n)) + pow(g, 4.) * .7;
    } else if (k < 5.5) { // ghost fire
        vec2 q = vQ;
        float n = texture2D(uNoise, vec2(q.x * .3 + vK.y, q.y * .25 - uTime * .9)).r - .5;
        q.x += n * .5 * smoothstep(-.3, 1., q.y);
        float body = length(vec2(q.x * (1.25 + .8 * max(0., q.y)), q.y > -.25 ? (q.y + .25) * .72 : (q.y + .25) * 1.35));
        float f = smoothstep(.62, .3, body);
        float core = smoothstep(.36, .16, length(q + vec2(0., .28)));
        float g = max(0., 1. - r);
        c = c * (f * 1.25 + g * g * .5) + vec3(1.) * core * 1.1;
        a = vT.a;
        cover = clamp(f, 0., 1.) * .85;
    } else if (k < 6.5) {
        vec2 cell = vec2(mod(vK.y, 4.), 1. - floor(vK.y / 4. + .01));
        vec4 t = texture2D(tCandy, (cell + clamp(vQ * .5 + .5, .01, .99)) * vec2(.25, .5));
        gl_FragColor = vec4(t.rgb * t.a * 1.15 * vT.r, t.a * vT.r);
        return;
    } else if (k < 7.5) { // beam
        float x = abs(vQ.x);
        float n = texture2D(uNoise, vec2(vQ.x * .1 + .3, vQ.y * 1.4 - uTime * vK.y)).r;
        float core = smoothstep(.34, .12, x + (n - .5) * .12);
        a = 1.;
        c = c * (pow(1. - x, 2.) * (.7 + .8 * n)) + vec3(1.) * core * vK.z;
        c *= smoothstep(1., .93, vQ.y);
    } else if (k < 8.5) { // shield arc, starts at the top, both ways
        float an = abs(atan(vQ.x, vQ.y)) / 3.14159;
        a = smoothstep(.055, .0, abs(r - .92)) * step(an, vK.y);
        a += smoothstep(.16, 0., abs(r - .9)) * .25 * step(an, vK.y);
        a += vK.z * smoothstep(1., .75, r) * smoothstep(.35, .95, r) * .5;
    } else if (k < 9.5) { // candle flame
        vec2 q = vQ;
        float n = texture2D(uNoise, vec2(vK.y, uTime * .8 - q.y * .2)).r - .5;
        q.x += n * .55 * (q.y * .5 + .5);
        float wdt = .5 * sqrt(max(0., 1. - q.y)) * smoothstep(-1., -.35, q.y);
        float f = smoothstep(wdt + .08, wdt - .28, abs(q.x));
        c = mix(vec3(1., .25, .02), vec3(1., .8, .3), f) * f * vT.r;
        c += vec3(1., .95, .7) * smoothstep(.0, -.3, abs(q.x) * 2.2 + abs(q.y + .35) - .5) * vT.r;
        a = 1.;
    } else if (k > 10.5) { // reticle: four curved ticks and a dot; p1 closes them into a ring
        float an = atan(vQ.y, vQ.x), w = vK.z;
        float t = abs(fract(an / 1.5708 + .5) - .5) * 2.; // 0 on the axes, 1 on the diagonals
        a = smoothstep(w, w * .35, abs(r - .86)) * smoothstep(.0, .12, t - (1. - vK.y) * .55);
        a += smoothstep(.075, .03, r) * (1. - vK.y);
        a += smoothstep(w * 5., 0., abs(r - .86)) * .16;
        a *= smoothstep(1., .97, r);
    } else { // four-point glint
        float s = max(0., 1. - abs(vQ.x)) * max(0., 1. - abs(vQ.y));
        a = pow(s, 2.) * .25 + smoothstep(.10, 0., abs(vQ.x) * (.3 + abs(vQ.y))) * smoothstep(1., 0., abs(vQ.y)) + smoothstep(.10, 0., abs(vQ.y) * (.3 + abs(vQ.x))) * smoothstep(1., 0., abs(vQ.x));
    }
    gl_FragColor = vec4(c * a, cover * a);
}`;

const FLOATS = 16;
const _w = new THREE.Vector3();
export class Sprites {
    constructor(scene, max = 1500) {
        this.max = max;
        this.n = 0;
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        this.data = new Float32Array(max * FLOATS);
        this.buf = new THREE.InstancedInterleavedBuffer(this.data, FLOATS, 1).setUsage(THREE.DynamicDrawUsage);
        const at = (name, size, off) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, size, off));
        at('iPos', 3, 0); at('iAxis', 3, 3); at('iShape', 4, 6); at('iTint', 4, 10); at('iArg', 2, 14);
        this.geo = g;
        const m = new THREE.ShaderMaterial({
            uniforms: { ...lightUniforms(), tCandy: { value: candyTexture() } },
            vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.mesh = new THREE.Mesh(g, m);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 20;
        scene.add(this.mesh);
    }
    begin() { this.n = 0; }
    // World-space sprite.
    put(kind, x, y, z, w, h, rot, r, g, b, cover = 0, p1 = 0, p2 = 0, ax = 0, ay = 0, az = 0) {
        if (this.n >= this.max) return;
        const d = this.data;
        let o = this.n++ * FLOATS;
        d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = ax; d[o++] = ay; d[o++] = az;
        d[o++] = w; d[o++] = h; d[o++] = rot; d[o++] = kind;
        d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = cover; d[o++] = p1; d[o] = p2;
    }
    at(kind, x, y, z, w, h, rot, r, g, b, cover = 0, p1 = 0, p2 = 0) { this.put(kind, x, y, z, w, h, rot, r, g, b, cover, p1, p2); }
    // A strip through space from one point to another; it always turns its face to the camera.
    line(kind, x0, y0, z0, x1, y1, z1, w, r, g, b, cover = 0, p1 = 0, p2 = 0) {
        this.put(kind, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w, 1, 0, r, g, b, cover, p1, p2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
    }
    // A pool of light (or shadow, with cover) lying on the ground: tells you how far away its owner is.
    pool(x, z, w, r, g, b, cover = 0) { this.put(K.DOT, x, 0.15, z, w, w * 1.3, 99, r, g, b, cover); }
    end() {
        this.geo.instanceCount = this.n;
        this.mesh.visible = this.n > 0;
        if (!this.n) return;
        this.buf.clearUpdateRanges();
        this.buf.addUpdateRange(0, this.n * FLOATS);
        this.buf.needsUpdate = true;
    }
}

// ---------------------------------------------------------------- particles
export class Fx {
    constructor(gfx) {
        this.gfx = gfx;
        this.sprites = new Sprites(gfx.scene);
        this.p = [];
        this.free = [];
        this.maxP = 620;
        // Shell shards: a bent slab, orange outside and pale inside.
        const shard = new Builder();
        const sg = new THREE.SphereGeometry(1, 5, 3, 0, 0.75, 1.1, 0.8);
        sg.translate(-0.8, 0, -0.45);
        shard.add(sg.clone(), { color: 0xffffff, tint: 1 });
        const inner = sg.clone(); inner.scale(0.9, 0.9, 0.9); inner.translate(-0.02, 0, -0.03);
        shard.add(inner, { color: 0xffc873, em: 0.25 });
        const seed = new Builder();
        const se = new THREE.SphereGeometry(1, 6, 5); se.scale(0.5, 1, 0.22);
        seed.add(se, { color: 0xfff0c0, em: 0.35 });
        this.shards = new PropBatch(gfx.scene, shard.build(), 170, { rim: 0.6 });
        this.seeds = new PropBatch(gfx.scene, seed.build(), 130, { rim: 0.5 });
        this.bits = [];
    }

    // Generic particle, world space.
    spawn(o) {
        if (this.p.length >= this.maxP * this.gfx.fx && !o.keep) return null;
        const q = this.free.pop() || {};
        q.k = o.k ?? K.DOT; q.x = o.x; q.y = o.y; q.z = o.z;
        q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0;
        q.g = o.g || 0; q.drag = o.drag || 0;
        q.life = q.max = o.life || 0.5;
        q.s0 = o.s0 ?? 0.2; q.s1 = o.s1 ?? 0;
        q.r = o.r ?? 1; q.gg = o.gg ?? 0.6; q.b = o.b ?? 0.2; q.a = o.a ?? 1; q.cover = o.cover || 0;
        q.rot = o.rot || 0; q.vr = o.vr || 0; q.p1 = o.p1 ?? rand(); q.p2 = o.p2 ?? rand();
        q.stretch = o.stretch || 0;
        this.p.push(q);
        return q;
    }

    ring(x, y, z, size, life, r, g, b, w = 0.12) {
        this.spawn({ k: K.RING, x, y, z, s0: size * 0.15, s1: size, life, r, gg: g, b, p1: w, keep: true });
    }

    // Sparks where a knife bites.
    chip(x, y, z, col, n = 6, power = 1) {
        _w.set(x, y, z);
        n = Math.ceil(n * this.gfx.fx);
        for (let i = 0; i < n; i++) {
            const a = rand(-2.7, -0.4), s = rand(3, 9) * power;
            this.spawn({ k: K.STREAK, x: _w.x, y: _w.y, z: _w.z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 + 2, vz: rand(1, 6), g: -16, life: rand(0.18, 0.4), s0: 0.055, s1: 0.01, stretch: 0.045, r: 1.6, gg: 1.0, b: 0.4 });
        }
        for (let i = 0; i < 2; i++) this.bit(true, _w.x, _w.y, _w.z, rand(-3, 3), rand(1, 5), rand(2, 6), 0.09, col);
        this.spawn({ k: K.STAR, x: _w.x, y: _w.y, z: _w.z + 0.1, s0: 0.9, s1: 0.2, life: 0.11, r: 1.4, gg: 1.2, b: 0.9, rot: rand(3) });
    }

    // The payoff: shell, seeds, smoke, embers, shockwave.
    burst(x, y, z, size, col, hot = 1) {
        _w.set(x, y, z);
        const wx = _w.x, wy = _w.y, wz = _w.z, q = this.gfx.fx;
        const nShard = Math.ceil((size > 1.5 ? 40 : 9) * (0.5 + q * 0.5));
        for (let i = 0; i < nShard; i++) {
            const a = rand(Math.PI * 2), e = rand(-0.5, 1), s = rand(4, 10) * (0.7 + size * 0.35);
            this.bit(false, wx + Math.cos(a) * size * 0.6, wy + e * size * 0.5, wz + rand(size * 0.5), Math.cos(a) * s, e * s * 0.8 + 3.5, rand(-1, 1) * s * 0.7 + 3, size * rand(0.4, 0.75), col);
        }
        for (let i = 0; i < Math.ceil(7 * q * Math.min(size, 3)); i++) this.bit(true, wx, wy, wz, rand(-8, 8), rand(0, 10), rand(-2, 9), 0.11, col);
        this.spawn({ k: K.DOT, x: wx, y: wy, z: wz + 0.4, s0: size * 2.6, s1: size * 0.8, life: 0.15, r: 1.35 * hot, gg: 0.8 * hot, b: 0.32 * hot, keep: true });
        this.spawn({ k: K.HALO, x: wx, y: wy, z: wz + 0.3, s0: size * 2.4, s1: size * 4.4, life: 0.5, r: 0.85 * hot, gg: 0.37 * hot, b: 0.08 * hot, vr: 0.5, keep: true });
        this.ring(x, y, z + 0.2, size * 3.1, 0.38, 0.95, 0.42, 0.12, 0.1);
        for (let i = 0; i < Math.ceil(16 * q); i++) {
            const a = rand(Math.PI * 2), s = rand(5, 16) * (0.6 + size * 0.4), e = rand(-0.7, 1);
            this.spawn({ k: K.STREAK, x: wx, y: wy, z: wz, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 + e * 2, vz: rand(-4, 6), g: -9, drag: 1.6, life: rand(0.3, 0.7), s0: 0.09 * size, s1: 0.01, stretch: 0.05, r: 1.9, gg: rand(0.5, 1.2), b: 0.2 });
        }
        for (let i = 0; i < Math.ceil(5 * q); i++) {
            this.spawn({ k: K.SMOKE, x: wx + rand(-0.5, 0.5) * size, y: wy + rand(-0.4, 0.4) * size, z: wz - 0.3, vx: rand(-1.6, 1.6), vy: rand(0.6, 2.2), vz: rand(-1, 1), drag: 1, life: rand(0.7, 1.3), s0: size * 0.7, s1: size * 1.9, r: 0.2, gg: 0.11, b: 0.16, a: 0.55, cover: 0.42, rot: rand(6), vr: rand(-0.6, 0.6) });
        }
        for (let i = 0; i < Math.ceil(6 * q); i++) {
            this.spawn({ k: K.DOT, x: wx + rand(-1, 1) * size, y: wy, z: wz, vx: rand(-1.5, 1.5), vy: rand(1, 4), vz: rand(-1, 2), drag: 0.8, life: rand(0.8, 1.7), s0: 0.13, s1: 0.02, r: 1.7, gg: 0.75, b: 0.16 });
        }
    }

    bit(isSeed, x, y, z, vx, vy, vz, s, col) {
        const max = (isSeed ? 125 : 165) * this.gfx.fx;
        let n = 0;
        for (const b of this.bits) if (b.seed === isSeed) n++;
        if (n >= max) return;
        this.bits.push({ seed: isSeed, x, y, z, vx, vy, vz, s, r: col[0], g: col[1], b: col[2], rx: rand(6), ry: rand(6), rz: rand(6), wx: rand(-9, 9), wy: rand(-9, 9), t: 0 });
    }

    clear() {
        this.bits.length = 0;
        while (this.p.length) this.free.push(this.p.pop());
    }

    update(dt) {
        const S = this.sprites, P = this.p;
        for (let i = P.length - 1; i >= 0; i--) {
            const q = P[i];
            q.life -= dt;
            if (q.life <= 0) { this.free.push(q); P[i] = P[P.length - 1]; P.pop(); continue; }
            const dr = q.drag ? Math.exp(-q.drag * dt) : 1;
            q.vx *= dr; q.vy = q.vy * dr + q.g * dt; q.vz *= dr;
            q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.vr * dt;
            const u = 1 - q.life / q.max;
            const grow = q.k === K.RING || q.k === K.HALO || q.k === K.SMOKE ? 1 - (1 - u) * (1 - u) : u;
            const s = q.s0 + (q.s1 - q.s0) * grow;
            const f = q.a * (q.k === K.SMOKE ? Math.min(1, u * 8) * (1 - u) : 1 - u * u) * (this.gfx.look ? 1 : clamp((6.5 - q.z) / 5, 0, 1)); // nothing soft and huge right in front of the lens
            if (q.stretch) S.put(q.k, q.x, q.y, q.z, s, 1, 0, q.r * f, q.gg * f, q.b * f, 0, 0, 0, q.vx * q.stretch, q.vy * q.stretch, q.vz * q.stretch);
            else S.put(q.k, q.x, q.y, q.z, s, s, q.rot, q.r * f, q.gg * f, q.b * f, q.cover * f, q.p1, q.p2);
        }
        this.shards.begin(); this.seeds.begin();
        const B = this.bits;
        for (let i = B.length - 1; i >= 0; i--) {
            const b = B[i];
            b.t += dt;
            b.vy -= 19 * dt;
            b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
            b.rx += b.wx * dt; b.ry += b.wy * dt;
            if (b.y < 0.2 || b.t > 4) { B[i] = B[B.length - 1]; B.pop(); continue; }
            const s = b.s * clamp((8 - b.z) / 7, 0.15, 1); // chunks flying past the camera shrink instead of covering the view
            (b.seed ? this.seeds : this.shards).add(b.x, b.y, b.z, s, s, s, b.rx, b.ry, b.rz, b.r, b.g, b.b, 0, 0, b.seed ? 0 : clamp(0.9 - b.t * 1.4, 0, 1));
        }
        this.shards.end(); this.seeds.end();
    }
}
export { G, mat4 };
