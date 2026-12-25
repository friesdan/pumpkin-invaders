// Renderer, camera, shared lighting uniforms and the post-processing chain.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false; // All colours are authored directly in display space.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------------------------------------------------------------- the deep field
// World space: x right, y up, -z into the night. The bat lives on z = 0 inside a window
// (x: -fw..fw, y: lo..hi). Everything it can hit sits on a "ray": straight ahead of a point
// in that window, fanned out with depth, so whatever you see on screen you can line up with.
export const SP = { ax: 0.055, ay: 0.062, y0: 2.0, fw: 4.2, lo: 1.7, hi: 8.6 };
export function ray(out, u, v, d) {
    return out.set(u * (1 + SP.ax * d), SP.y0 + (v - SP.y0) * (1 + SP.ay * d), -d);
}
export const unU = (x, d) => x / (1 + SP.ax * d);
export const unV = (y, d) => SP.y0 + (y - SP.y0) / (1 + SP.ay * d);
export const CAM_D = 13;

// ---------------------------------------------------------------- noise
function makeNoise() {
    const N = 256;
    const data = new Uint8Array(N * N * 4);
    const lattice = [];
    for (let l = 0; l < 3; l++) {
        const g = new Float32Array(64 * 64);
        for (let i = 0; i < g.length; i++) g[i] = Math.random();
        lattice.push(g);
    }
    const vn = (g, x, y, p) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        let fx = x - xi, fy = y - yi;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const x0 = xi % p, x1 = (xi + 1) % p, y0 = (yi % p) * 64, y1 = ((yi + 1) % p) * 64;
        const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
            const u = x / N, v = y / N;
            let a = 0, b = 0, amp = 0.5;
            for (let o = 0, p = 4; o < 5; o++, p *= 2) {
                a += amp * vn(lattice[0], u * p, v * p, p);
                b += amp * Math.abs(vn(lattice[1], u * p, v * p, p) * 2 - 1);
                amp *= 0.5;
            }
            const i = (y * N + x) * 4;
            data[i] = clamp((a - 0.5) * 1.7 + 0.5, 0, 1) * 255;
            data[i + 1] = clamp(b * 1.1, 0, 1) * 255;
            data[i + 2] = Math.random() * 255;
            data[i + 3] = 255;
        }
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
}

// ---------------------------------------------------------------- shared uniforms
export const NL = 4;
export const G = {
    uTime: { value: 0 },
    uNoise: { value: makeNoise() },
    uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 0)) },
    uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3(1, 0.6, 0.2)) },
    uTop: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uMoonCol: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() },
    uKey: { value: new THREE.Color() },
    uBat: { value: new THREE.Vector4(0, 5, 0, 0.6) }, // xyz + lantern brightness
    uScroll: { value: 0 },
    uPulse: { value: 0 },
};

export const LIGHT_GLSL = /* glsl */ `
uniform vec4 uLP[${NL}];
uniform vec3 uLC[${NL}];
uniform vec4 uBat;
uniform vec3 uMoonCol, uFogCol, uKey;
uniform float uTime;
vec3 dynLight(vec3 p, vec3 n) {
    vec3 s = vec3(0.);
    for (int i = 0; i < ${NL}; i++) {
        vec3 d = uLP[i].xyz - p;
        float q = dot(d, d);
        s += uLC[i] * (uLP[i].w / (1. + q * .035)) * (.35 + .65 * max(0., dot(n, d) / sqrt(q + .01)));
    }
    vec3 b = uBat.xyz - p;
    float bq = dot(b, b);
    s += vec3(1., .58, .2) * uBat.w / (1. + bq * .35) * (.4 + .6 * max(0., dot(n, b) / sqrt(bq + .01)));
    return s;
}`;
export const lightUniforms = () => ({
    uLP: G.uLP, uLC: G.uLC, uBat: G.uBat, uMoonCol: G.uMoonCol,
    uFogCol: G.uFogCol, uKey: G.uKey, uTime: G.uTime, uNoise: G.uNoise,
});

// Short-lived lights thrown by bursts. The weakest slot is recycled.
const lightDecay = new Float32Array(NL);
export function addLight(p, r, g, b, power, decay = 4) {
    let k = 0;
    for (let i = 1; i < NL; i++) if (G.uLP.value[i].w < G.uLP.value[k].w) k = i;
    if (G.uLP.value[k].w > power * 1.5) return;
    G.uLP.value[k].set(p.x, p.y, p.z, power);
    G.uLC.value[k].set(r, g, b);
    lightDecay[k] = decay;
}
export function updateLights(dt) {
    for (let i = 0; i < NL; i++) {
        const l = G.uLP.value[i];
        l.w *= Math.exp(-lightDecay[i] * dt);
        if (l.w < 0.01) l.w = 0;
    }
}

// ---------------------------------------------------------------- post shaders
const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThresh;
void main(){
    vec3 c = texture2D(tSrc, vUv).rgb * 4.;
    c += texture2D(tSrc, vUv + uPx * vec2(1., 1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(-1., 1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(1., -1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(-1., -1.)).rgb;
    c = min(c * .125, vec3(6.));
    float l = max(c.r, max(c.g, c.b));
    c *= smoothstep(uThresh, uThresh + .55, l + step(uThresh, 0.) * 9.);
    gl_FragColor = vec4(c, 1.);
}`;
const UP = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uGain;
void main(){
    vec3 c = texture2D(tSrc, vUv + uPx * vec2(-1., 0.)).rgb * 2.;
    c += texture2D(tSrc, vUv + uPx * vec2(1., 0.)).rgb * 2.;
    c += texture2D(tSrc, vUv + uPx * vec2(0., 1.)).rgb * 2.;
    c += texture2D(tSrc, vUv + uPx * vec2(0., -1.)).rgb * 2.;
    c += texture2D(tSrc, vUv + uPx * vec2(1., 1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(-1., 1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(1., -1.)).rgb;
    c += texture2D(tSrc, vUv + uPx * vec2(-1., -1.)).rgb;
    gl_FragColor = vec4(c / 12. * uGain, 1.);
}`;
const COMP = `varying vec2 vUv; uniform sampler2D tSrc, tBloom; uniform float uBloom, uAb, uWhite, uHurt, uTime, uGray;
uniform vec3 uFlashCol; uniform vec3 uTint;
void main(){
    vec2 q = vUv - .5;
    vec3 c;
    if (uAb > .002) {
        vec2 o = q * uAb * .035;
        c = vec3(texture2D(tSrc, vUv - o).r, texture2D(tSrc, vUv).g, texture2D(tSrc, vUv + o).b);
    } else c = texture2D(tSrc, vUv).rgb;
    vec3 bl = texture2D(tBloom, vUv).rgb * uBloom; // big moments glow in colour, they do not white out
    c += bl / (1. + max(0., max(bl.r, max(bl.g, bl.b)) - .35) * 1.);
    float pk = max(c.r, max(c.g, c.b));
    if (pk > 1.) c *= (1. + (pk - 1.) / (1. + (pk - 1.) * .75)) / pk;
    float r2 = dot(q * vec2(1., .82), q * vec2(1., .82));
    c *= 1. - r2 * 1.15;
    c = mix(c, c * uTint, .5);
    c += vec3(.55, .02, .12) * uHurt * smoothstep(.05, .42, r2);
    c = mix(c, uFlashCol, uWhite);
    c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.75, .72, 1.05), uGray);
    vec3 hi = .72 + .28 * (1. - exp(-(c - .72) / .28));
    c = mix(c, hi, step(.72, c));
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + fract(uTime) * 40.) * 43758.5453) - .5) * .022;
    gl_FragColor = vec4(c, 1.);
}`;

// Quality tiers: pixel ratio, MSAA samples, bloom levels, particle budget.
export const TIERS = [
    { dpr: 1, msaa: 0, levels: 3, fx: 0.4 },
    { dpr: 1.3, msaa: 0, levels: 4, fx: 0.65 },
    { dpr: 1.7, msaa: 2, levels: 5, fx: 0.85 },
    { dpr: 2, msaa: 4, levels: 5, fx: 1 },
];

export class Gfx {
    constructor(canvas) {
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
        const r = this.renderer;
        r.outputColorSpace = THREE.LinearSRGBColorSpace;
        r.toneMapping = THREE.NoToneMapping;
        r.autoClear = true;
        r.info.autoReset = true;
        const ext = r.extensions;
        this.hdr = !!(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
        this.scene = new THREE.Scene();
        this.play = new THREE.Group();
        this.scene.add(this.play);
        this.camera = new THREE.PerspectiveCamera(58, 0.5, 0.5, 400);
        this.fieldW = 5.2;
        this.tier = 3;
        this.fx = 1;
        // Camera feel
        this.trauma = 0;
        this.kick = 0; this.kickV = 0;
        this.zoom = 0; this.zoomTarget = 0;
        this.camX = 0; this.roll = 0;
        this.dolly = 0; this.dollyTarget = 0;
        this.white = 0; this.whiteDecay = 3;
        this.ab = 0; this.hurt = 0; this.gray = 0; this.grayTarget = 0;

        this.fsScene = new THREE.Scene();
        this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
        this.fsQuad.frustumCulled = false;
        this.fsScene.add(this.fsQuad);
        const mk = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({
            vertexShader: FS_VERT, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra,
        });
        this.mDown = mk(DOWN, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uThresh: { value: 0 } });
        this.mUp = mk(UP, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uGain: { value: 1 } },
            { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
        this.mComp = mk(COMP, {
            tSrc: { value: null }, tBloom: { value: null }, uBloom: { value: 0.5 }, uAb: { value: 0 }, uWhite: { value: 0 },
            uHurt: { value: 0 }, uTime: G.uTime, uGray: { value: 0 },
            uFlashCol: { value: new THREE.Color(1, 0.93, 0.75) }, uTint: { value: new THREE.Color(1.06, 0.98, 1.08) },
        });
        this.mips = [];
        this.resize();
    }

    setTier(t) {
        this.tier = clamp(t, 0, TIERS.length - 1);
        this.resize();
    }

    resize() {
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        const T = TIERS[this.tier];
        this.fx = T.fx;
        const dpr = Math.min(window.devicePixelRatio || 1, T.dpr, 2);
        this.renderer.setPixelRatio(dpr);
        this.renderer.setSize(w, h, false);
        const pw = Math.max(2, Math.floor(w * dpr)), ph = Math.max(2, Math.floor(h * dpr));
        if (this.rt) this.rt.dispose();
        this.mips.forEach((m) => m.dispose());
        const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
        const opt = { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace };
        this.rt = new THREE.WebGLRenderTarget(pw, ph, { ...opt, samples: T.msaa, depthBuffer: true });
        this.mips = [];
        let mw = Math.ceil(pw / 2), mh = Math.ceil(ph / 2);
        for (let i = 0; i < T.levels; i++) {
            mw = Math.max(2, Math.ceil(mw / 2));
            mh = Math.max(2, Math.ceil(mh / 2));
            this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...opt, depthBuffer: false }));
        }
        // Portrait phones get a tall window to fly in, everything else a wide one.
        const aspect = w / h;
        const vtan = clamp(0.345 / aspect, 0.47, 0.8);
        this.baseTan = vtan;
        const hw = vtan * aspect * CAM_D; // half the view at the bat
        SP.fw = clamp(hw * 0.86, 3.4, 8);
        SP.lo = 1.6;
        SP.hi = clamp(1.6 + vtan * CAM_D * 0.86, 6.6, 9.2);
        this.fieldW = SP.fw;
        this.pitch = aspect < 1 ? 0.045 : 0.085;
        this.camera.aspect = aspect;
        this.w = w; this.h = h;
    }

    shake(a) { this.trauma = Math.min(1.2, Math.max(this.trauma, a)); }
    addShake(a) { this.trauma = Math.min(1, this.trauma + a); }
    punch(v) { this.kickV += v; }
    flash(a, decay = 3, col) {
        this.white = Math.max(this.white, a);
        this.whiteDecay = decay;
        if (col) this.mComp.uniforms.uFlashCol.value.set(col); else this.mComp.uniforms.uFlashCol.value.setRGB(1, 0.93, 0.75);
    }

    updateCamera(dt, batX, batY, bank = 0) {
        this.trauma = Math.max(0, this.trauma - dt * 1.7);
        this.kickV += (-this.kick * 190 - this.kickV * 17) * dt;
        this.kick += this.kickV * dt;
        this.zoom = damp(this.zoom, this.zoomTarget, 5, dt);
        this.dolly = damp(this.dolly, this.dollyTarget, 2.2, dt);
        // The camera trails the bat about halfway: near things slide past far ones, and that is what reads as depth.
        const mid = (SP.lo + SP.hi) / 2;
        this.camX = damp(this.camX, batX * 0.52, 7, dt);
        this.camY = damp(this.camY ?? mid, mid + (batY - mid) * 0.5, 7, dt);
        this.bank = damp(this.bank || 0, bank, 5, dt);
        this.white *= Math.exp(-this.whiteDecay * dt);
        this.ab *= Math.exp(-5 * dt);
        this.hurt *= Math.exp(-3.2 * dt);
        this.gray = damp(this.gray, this.grayTarget, 4, dt);
        const t = G.uTime.value;
        const s = this.trauma * this.trauma;
        const sx = (Math.sin(t * 71) + Math.sin(t * 113 + 2)) * 0.5 * s;
        const sy = (Math.sin(t * 83 + 1) + Math.sin(t * 127 + 4)) * 0.5 * s;
        const c = this.camera, L = this.look;
        this.lookK = damp(this.lookK || 0, L ? 1 : 0, L ? L.k || 2.2 : 3, dt);
        const pitch = this.pitch + sy * 0.012 + Math.sin(t * 0.4) * 0.003;
        c.position.set(this.camX + sx * 0.4, this.camY + 2.1 + sy * 0.35, CAM_D - this.kick - this.dolly);
        c.rotation.set(-pitch, 0, sx * 0.022 - this.bank * 0.05, 'YXZ');
        c.fov = (Math.atan(this.baseTan * (1 - this.zoom)) * 360) / Math.PI;
        if (L) this.lookV = L;
        if (this.lookK > 0.002 && this.lookV) { // scripted shots: blend towards a pose { x, y, z, pitch, yaw }
            const V = this.lookV, k = this.lookK * this.lookK * (3 - 2 * this.lookK);
            c.position.lerp(_look.set(V.x, V.y, V.z), k);
            c.rotation.x = lerp(c.rotation.x, V.pitch || 0, k); c.rotation.y = lerp(c.rotation.y, V.yaw || 0, k); c.rotation.z *= 1 - k;
        }
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
    }

    pass(mat, target) {
        this.fsQuad.material = mat;
        this.renderer.setRenderTarget(target);
        this.renderer.render(this.fsScene, this.fsCam);
    }

    render() {
        const r = this.renderer;
        r.autoClear = true;
        r.setRenderTarget(this.rt);
        r.render(this.scene, this.camera);
        const m = this.mips;
        r.autoClear = false;
        let src = this.rt;
        for (let i = 0; i < m.length; i++) {
            const u = this.mDown.uniforms;
            u.tSrc.value = src.texture;
            u.uPx.value.set(1 / src.width, 1 / src.height).multiplyScalar(i === 0 ? 1.5 : 1);
            u.uThresh.value = i === 0 ? 0.62 + (this.day || 0) * 0.5 : 0;
            this.pass(this.mDown, m[i]);
            src = m[i];
        }
        for (let i = m.length - 1; i > 0; i--) {
            const u = this.mUp.uniforms;
            u.tSrc.value = m[i].texture;
            u.uPx.value.set(1 / m[i].width, 1 / m[i].height);
            u.uGain.value = 0.85;
            this.pass(this.mUp, m[i - 1]);
        }
        const c = this.mComp.uniforms;
        c.tSrc.value = this.rt.texture;
        c.tBloom.value = m[0].texture;
        c.uAb.value = this.ab;
        c.uWhite.value = Math.min(1, this.white);
        c.uHurt.value = this.hurt;
        c.uGray.value = this.gray;
        this.pass(this.mComp, null);
    }
}

// ---------------------------------------------------------------- mesh builder
// Merges simple primitives into one geometry with baked colours.
const _c = new THREE.Color(), _look = new THREE.Vector3();
export class Builder {
    constructor() { this.p = []; this.n = []; this.c = []; this.x = []; }
    add(geo, { color = 0xffffff, em = 0, tint = 0, flap = 0, m, colorFn } = {}) {
        const g = geo.index ? geo.toNonIndexed() : geo;
        if (m) g.applyMatrix4(m);
        const P = g.attributes.position, N = g.attributes.normal;
        _c.set(color);
        for (let i = 0; i < P.count; i++) {
            this.p.push(P.getX(i), P.getY(i), P.getZ(i));
            this.n.push(N.getX(i), N.getY(i), N.getZ(i));
            if (colorFn) colorFn(_c, P.getX(i), P.getY(i), P.getZ(i));
            this.c.push(_c.r, _c.g, _c.b);
            this.x.push(em, tint, typeof flap === 'function' ? flap(P.getX(i)) : flap);
        }
        return this;
    }
    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
        g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 3));
        g.setAttribute('aX', new THREE.Float32BufferAttribute(this.x, 3)); // emissive, tint, flap
        return g;
    }
}
export function mat4(px = 0, py = 0, pz = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    return new THREE.Matrix4().compose(
        new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

// One material for every solid object that is not a pumpkin.
export function propMaterial(opts = {}) {
    return new THREE.ShaderMaterial({
        uniforms: { ...lightUniforms(), uRim: { value: opts.rim ?? 1 }, uFade: { value: opts.fade ?? 0 } },
        side: opts.side ?? THREE.DoubleSide,
        vertexShader: /* glsl */ `
attribute vec3 aCol, aX;
attribute vec4 iCol; // tint rgb, ghost
attribute vec2 iF;   // flap angle, glow
varying vec3 vN, vW, vC; varying vec2 vE; varying float vGhost;
void main(){
    vec3 p = position;
    vec3 n = normal;
#ifdef USE_INSTANCING
    float fl = aX.z;
    p.z += sin(iF.x) * pow(fl, 1.35) * .85;
    p.x *= 1. - fl * .16 * abs(sin(iF.x));
    p.y -= sin(iF.x - .8) * fl * .12;
    mat4 M = modelMatrix * instanceMatrix;
    vC = mix(aCol, aCol * iCol.rgb, aX.y);
    vGhost = iCol.a;
    vE = vec2(aX.x, iF.y);
#else
    mat4 M = modelMatrix;
    vC = aCol; vGhost = 0.; vE = vec2(aX.x, 0.);
#endif
    vec4 w = M * vec4(p, 1.);
    vW = w.xyz;
    vN = mat3(M) * n;
    gl_Position = projectionMatrix * viewMatrix * w;
}`,
        fragmentShader: /* glsl */ `
varying vec3 vN, vW, vC; varying vec2 vE; varying float vGhost;
uniform float uRim, uFade;
${LIGHT_GLSL}
void main(){
    if (vW.y < -.02) discard; // the ground hides what is under it
    if (vGhost > .01) {
        float d = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
        if (d < vGhost) discard;
    }
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(cameraPosition - vW);
    float key = .5 + .5 * dot(n, normalize(vec3(-.45, .7, .55)));
    vec3 L = uKey * (.25 + .95 * key * key) + dynLight(vW, n);
    vec3 c = vC * L / (1. + max(0., max(L.r, L.g) - .8) * .75); // bright flashes warm things up without bleaching them
    float rim = pow(1. - max(0., dot(n, v)), 2.6) * smoothstep(-.35, .6, n.y - n.z * .4);
    c += uMoonCol * rim * .75 * uRim;
    c = mix(c, vC * (1.5 + vE.y), vE.x);
    c += vC * vE.y * .35;
    if (uFade > 0.) c = mix(c, uFogCol, clamp((-vW.z - 14.) * uFade, 0., 1.));
    gl_FragColor = vec4(c, 1.);
}`,
    });
}

// Fixed-capacity instanced mesh with an immediate-mode API.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export class PropBatch {
    constructor(parent, geo, max, opts) {
        const g = geo;
        this.max = max;
        this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
        this.iF = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('iCol', this.iCol);
        g.setAttribute('iF', this.iF);
        this.mesh = new THREE.InstancedMesh(g, propMaterial(opts), max);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
        this.n = 0;
        parent.add(this.mesh);
    }
    begin() { this.n = 0; }
    add(x, y, z, sx, sy, sz, rx, ry, rz, r = 1, g = 1, b = 1, ghost = 0, flap = 0, glow = 0) {
        if (this.n >= this.max) return;
        const i = this.n++;
        _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
        _m.toArray(this.mesh.instanceMatrix.array, i * 16);
        const c = this.iCol.array;
        c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = ghost;
        this.iF.array[i * 2] = flap; this.iF.array[i * 2 + 1] = glow;
    }
    end() {
        this.mesh.count = this.n;
        this.mesh.visible = this.n > 0;
        if (!this.n) return;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.iCol.needsUpdate = true;
        this.iF.needsUpdate = true;
    }
}
