// The night: sky, moon, haunted skyline, pumpkin patch, mist.
import * as THREE from 'three';
import { G, SP, LIGHT_GLSL, lightUniforms, Builder, mat4, PropBatch, rand, lerp, damp, clamp } from './gfx.js';

// One sky per part of the night and day. hours: 0 = dusk ... 5 = sunrise, 6 = morning, 7 = late gold, 8 = dusk again.
const PALETTES = [
    { top: '#0e0630', mid: '#43155e', hor: '#e8622f', moon: '#ffd08a', fog: '#38194f', key: '#9d7cb4' }, // 7 PM
    { top: '#070b2e', mid: '#1f2a78', hor: '#7a58c8', moon: '#fff0cc', fog: '#2f3578', key: '#8a8fc6' }, // 9 PM
    { top: '#0b0322', mid: '#350b52', hor: '#c03a78', moon: '#ffc9c0', fog: '#43195e', key: '#a07ab4' }, // midnight
    { top: '#020a1a', mid: '#083a52', hor: '#2fa9a6', moon: '#d6fff0', fog: '#134a5e', key: '#76a4b4' }, // 3 AM
    { top: '#07102e', mid: '#2c3f86', hor: '#ea8fa0', moon: '#ffe9ee', fog: '#4a4f86', key: '#9d9cc8' }, // 5 AM
    { top: '#2b4fa0', mid: '#d9708a', hor: '#ffb45a', moon: '#ffe2b0', fog: '#a8607a', key: '#d6b6a6' }, // sunrise
    { top: '#2f86d8', mid: '#7cc4ee', hor: '#ffeec2', moon: '#fff6da', fog: '#a9cfd6', key: '#fff2da' }, // morning
    { top: '#3f6cc0', mid: '#f0a070', hor: '#ffc45c', moon: '#ffd9a0', fog: '#c98f7a', key: '#ffd9a8' }, // late gold
    { top: '#0e0630', mid: '#43155e', hor: '#e8622f', moon: '#ffd08a', fog: '#38194f', key: '#9d7cb4' }, // dusk again
].map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, new THREE.Color(v)])));

function skyline() {
    const W = 2048, H = 256, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    // Red = near silhouette, green = far hills, blue = lit windows.
    c.globalCompositeOperation = 'lighter';
    const hills = (col, base, amp, f, ph) => {
        c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W; x += 6) {
            const a = (x / W) * Math.PI * 2;
            c.lineTo(x, H - base - amp * (Math.sin(a * f + ph) * 0.6 + Math.sin(a * f * 2.3 + ph * 2) * 0.4));
        }
        c.lineTo(W, H); c.fill();
    };
    hills('#0f0', 74, 30, 3, 1); hills('#f00', 40, 16, 4, 2.2);
    const tree = (x, y, len, ang, w) => {
        if (len < 5) return;
        const x2 = x + Math.cos(ang) * len, y2 = y - Math.sin(ang) * len;
        c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(ang + 0.3) * len * 0.5, y - Math.sin(ang + 0.3) * len * 0.5, x2, y2); c.stroke();
        const n = Math.random() < 0.4 ? 3 : 2;
        for (let i = 0; i < n; i++) tree(x2, y2, len * rand(0.6, 0.78), ang + rand(-0.75, 0.75), w * 0.62);
    };
    c.strokeStyle = '#f00'; c.lineCap = 'round';
    for (const x of [90, 330, 560, 770, 905, 1150, 1300, 1490, 1700, 1930]) tree(x, H - 34, rand(26, 42), Math.PI / 2 + rand(-0.15, 0.15), 7);
    // The house on the hill, left of the moon.
    const hx = 862, hy = H - 44;
    c.fillStyle = '#f00';
    const R = (x, y, w, h) => c.fillRect(hx + x, hy - y - h, w, h);
    const T = (x, y, w, h) => { c.beginPath(); c.moveTo(hx + x, hy - y); c.lineTo(hx + x + w / 2, hy - y - h); c.lineTo(hx + x + w, hy - y); c.fill(); };
    R(0, -12, 74, 66); T(-7, 52, 88, 34); R(8, 40, 22, 66); T(2, 104, 34, 44); R(54, 40, 16, 40); T(49, 78, 26, 30); R(-24, -10, 30, 40); T(-30, 28, 42, 22);
    c.fillStyle = '#00f';
    for (const [x, y, w, h] of [[14, 80, 9, 13], [14, 50, 9, 12], [36, 24, 10, 14], [54, 24, 10, 14], [58, 56, 7, 11], [-16, 10, 9, 11]]) R(x, y, w, h);
    // Church further right.
    c.fillStyle = '#f00';
    const cx = 1196;
    c.fillRect(cx, H - 96, 26, 66); c.fillRect(cx + 22, H - 74, 46, 46);
    c.beginPath(); c.moveTo(cx - 4, H - 95); c.lineTo(cx + 13, H - 150); c.lineTo(cx + 30, H - 95); c.fill();
    c.fillRect(cx + 11.5, H - 166, 3, 20); c.fillRect(cx + 7, H - 160, 12, 3);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
}

export class World {
    constructor(gfx) {
        this.gfx = gfx;
        this.hour = 0; this.hourTarget = 0;
        this.speed = 7; this.speedTarget = 7;
        this.moonOn = 1; this.moonOnTarget = 1;
        this.moonRib = 0;
        const scene = gfx.scene;

        // --- sky
        this.uSky = {
            uTop: G.uTop, uMid: G.uMid, uHor: G.uHor, uMoonCol: G.uMoonCol, uFogCol: G.uFogCol, uNoise: G.uNoise, uTime: G.uTime,
            tLine: { value: skyline() }, uTan: { value: new THREE.Vector2() }, uMoon: { value: new THREE.Vector4(0.035, 0.17, 0.125, 1) },
            uRib: { value: 0 }, uFlash: { value: 0 }, uSun: { value: 0 }, uSunPos: { value: new THREE.Vector2(0, 0.035) }, uSc: { value: 1 }, uDay: { value: 0 },
        };
        const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
            uniforms: this.uSky, depthTest: false, depthWrite: false,
            vertexShader: `uniform vec2 uTan; varying vec3 vD;
void main(){ vD = transpose(mat3(viewMatrix)) * vec3(position.xy * uTan, -1.); gl_Position = vec4(position.xy, 1., 1.); }`,
            fragmentShader: /* glsl */ `
varying vec3 vD; uniform vec3 uTop, uMid, uHor, uMoonCol, uFogCol; uniform sampler2D uNoise, tLine; uniform float uTime, uRib, uFlash, uSun, uSc, uDay; uniform vec4 uMoon; uniform vec2 uSunPos;
void main(){
    vec2 d = vD.xy / max(.05, -vD.z) * uSc;
    float e = d.y;
    vec3 c = mix(uHor, uMid, smoothstep(-.02, .16, e));
    c = mix(c, uTop, smoothstep(.1, .52, e));
    vec3 D = normalize(vec3(vD.xy * uSc, vD.z)), M = normalize(vec3(uMoon.xy, -1.));
    vec3 R = normalize(vec3(-M.z, 0., M.x)), U = cross(R, M);
    vec2 m = vec2(dot(D, R), dot(D, U)) / (max(.05, dot(D, M)) * uMoon.z);
    float r = length(m);
    // Stars
    vec2 sg = d * 46.; vec2 id = floor(sg); vec2 f = fract(sg) - .5;
    vec3 h = fract(sin(vec3(dot(id, vec2(12.7, 311.7)), dot(id, vec2(269.5, 83.3)), dot(id, vec2(43.3, 97.1)))) * 43758.545);
    float st = step(.82, h.x) * smoothstep(.09, .0, length(f - (h.yz - .5) * .7)) * (.5 + .5 * sin(uTime * (1. + h.y * 3.) + h.z * 40.));
    c += st * smoothstep(.06, .3, e) * vec3(.9, .9, 1.) * (1. - uSun);
    // Glow and disc
    float glow = exp(-max(0., r - .95) * 1.5);
    c += uMoonCol * glow * .3 * uMoon.w + uMoonCol * exp(-r * .55) * .1 * uMoon.w;
    if (r < 1.03 && uMoon.w > .01) {
        float z = sqrt(max(0., 1. - r * r));
        vec2 s = m / (.6 + .4 * z);
        float n = texture2D(uNoise, s * .16 + .33).r, n2 = texture2D(uNoise, s * .34 + .1).g;
        float mare = smoothstep(.42, .66, n);
        vec3 mc = uMoonCol * (1.03 - mare * .36 - n2 * .2) * (.7 + .3 * z) * .82;
        float lon = asin(clamp(m.x / max(.05, sqrt(max(.0, 1. - m.y * m.y))), -1., 1.));
        mc += uHor * .22 * (1. - z) * smoothstep(.3, -.8, m.y);
        float rib = pow(1. - abs(sin(lon * 5. + 1.5708)), 5.);
        mc *= 1. - rib * uRib * .42 * z;
        c = mix(c, mc, smoothstep(1.015, .985, r) * uMoon.w);
    }
    // Clouds, lit from behind near the moon
    float c1 = texture2D(uNoise, vec2(d.x * .5 + uTime * .006, d.y * 1.7)).r;
    float c2 = texture2D(uNoise, vec2(d.x * 1.1 + uTime * .011, d.y * 3.4 + .4)).r;
    float cl = smoothstep(.5, .82, c1 * .62 + c2 * .42);
    float silver = exp(-r * .8) * uMoon.w;
    vec3 cc = mix(mix(uMid, uTop, .45), uMoonCol, silver * .75) + uHor * uSun * .22;
    cc = mix(cc, vec3(1., .97, .92), uDay * .7);
    c = mix(c, cc, cl * .72 * smoothstep(.0, .12, e));
    c += uMoonCol * uFlash * (.25 + .75 * cl);
    // Sunrise
    c += vec3(1., .82, .45) * uSun * (exp(-length(d - uSunPos) * 7.) * mix(.6, .38, uDay) + smoothstep(.075, .068, length(d - uSunPos)) * .8);
    // Skyline
    if (e < .14) {
        vec3 L = texture2D(tLine, vec2(d.x * .82 + .5, clamp((e + .018) / .165, 0., 1.))).rgb;
        vec3 far = mix(uHor, uMid, .55) * .62, near = mix(uTop, uMid, .3) * .34;
        far = mix(far, vec3(.42, .62, .42), uDay * .75); near = mix(near, vec3(.2, .36, .22), uDay * .85);
        c = mix(c, far, smoothstep(.4, .6, L.g) * .85);
        c = mix(c, near, smoothstep(.35, .65, L.r));
        c = mix(c, mix(vec3(1.7, .8, .2) * (.8 + .2 * sin(uTime * 6. + floor(d.x * 90.) * 2.)), vec3(.35, .4, .5), uDay), smoothstep(.5, .8, L.b));
        c = mix(c, mix(uFogCol, uHor, .3), smoothstep(.03, -.02, e));
    }
    gl_FragColor = vec4(c, 1.);
}`,
        }));
        sky.frustumCulled = false; sky.renderOrder = -100;
        scene.add(sky);

        // --- ground
        this.uGround = { ...lightUniforms(), uHor: G.uHor, uScroll: G.uScroll, uDay: this.uSky.uDay };
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({
            uniforms: this.uGround,
            vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
            fragmentShader: /* glsl */ `
varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHor; uniform float uScroll, uDay;
${LIGHT_GLSL}
void main(){
    vec2 g = vec2(vW.x, vW.z - uScroll);
    float n = texture2D(uNoise, g * .045).r, n2 = texture2D(uNoise, g * .17).g;
    float far = clamp(-vW.z / 230., 0., 1.);
    float keep = 1. - smoothstep(.12, .42, far);
    float fur = sin(g.x * 2.6 + (n - .5) * 2.4) * keep;
    float hgt = fur * .5 + n2 * .8;
    vec3 nn = normalize(vec3(-cos(g.x * 2.6 + (n - .5) * 2.4) * .8 * keep, 1., (n2 - .4) * .9));
    vec3 soil = mix(vec3(.07, .05, .10), vec3(.23, .18, .25), clamp(hgt * .5 + .3, 0., 1.));
    soil = mix(soil, mix(vec3(.30, .17, .10), vec3(.66, .42, .25), clamp(hgt * .55 + .35, 0., 1.)), uDay);
    // Creeping vines
    float vine = smoothstep(.06, .0, abs(texture2D(uNoise, g * .06 + .4).r - .5)) * smoothstep(.3, .6, n2 + .2);
    soil = mix(soil, mix(vec3(.10, .24, .12), vec3(.36, .60, .20), uDay), vine * (.8 + .1 * uDay));
    float meadow = smoothstep(9., 13., abs(vW.x) + (n - .5) * 5.) * uDay;
    soil = mix(soil, mix(vec3(.24, .44, .16), vec3(.52, .70, .26), n2 + .2), meadow);
    vec3 c = soil * (uKey * .75 + dynLight(vec3(vW.x, .4, vW.z), nn) * 1.7);
    vec3 v = normalize(cameraPosition - vW);
    vec3 h = normalize(v + normalize(vec3(.05, .32, -1.)));
    c += uMoonCol * pow(max(0., dot(nn, h)), 18.) * .2 * n2 * 1.6;
    c = mix(c, mix(uFogCol, uHor, .3 * far), smoothstep(.04, .8, far) * (1. - .45 * uDay));
    gl_FragColor = vec4(c, 1.);
}`,
        }));
        ground.material.depthWrite = false; ground.renderOrder = -50; // glows near the ground must not be cut off
        ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -425);
        scene.add(ground);

        // --- mist sheets
        this.mist = [];
        for (let i = 0; i < 3; i++) {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 110), new THREE.ShaderMaterial({
                uniforms: { ...lightUniforms(), uHor: G.uHor, uScroll: G.uScroll, uDay: this.uSky.uDay, uLayer: { value: i } },
                transparent: true, depthWrite: false,
                blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
                vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
                fragmentShader: /* glsl */ `
varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHor; uniform float uScroll, uLayer, uDay;
${LIGHT_GLSL}
void main(){
    vec2 g = vec2(vW.x, vW.z - uScroll * (1. + uLayer * .16));
    float a = texture2D(uNoise, g * .021 + vec2(uTime * .004, uLayer * .37)).r;
    float b = texture2D(uNoise, g * .058 - vec2(uTime * .011, uLayer * .21)).r;
    float f = smoothstep(.42, .95, a * .72 + b * .5);
    vec2 w = (vW.xz - uBat.xz) * vec2(.55, .28);
    w.y = max(w.y, 0.) * .5 + min(w.y, 0.) * 2.;
    f *= 1. - .75 * exp(-dot(w, w));
    float far = clamp(-vW.z / 60., 0., 1.);
    f *= smoothstep(12., 2., vW.z) * (.5 + far * .6) * smoothstep(1., .75, far * .8);
    vec3 c = mix(uFogCol, uHor, far * .4) * 1.05 + uMoonCol * .07 + dynLight(vW, vec3(0., 1., 0.)) * .55;
    f *= 1. - .8 * uDay;
    gl_FragColor = vec4(c * f, 1.) * vec4(1., 1., 1., f) * .72;
}`,
            }));
            m.rotation.x = -Math.PI / 2; m.position.set(0, 0.7 + i * 0.85, -40); m.renderOrder = 4 + i;
            scene.add(m);
            this.mist.push(m);
        }

        this.buildProps(scene);
        this.applyPalette();
    }

    buildProps(scene) {
        const grave = new Builder();
        grave.add(new THREE.BoxGeometry(1, 1.1, 0.25), { color: 0x7d7a96, m: mat4(0, 0.55) });
        grave.add(new THREE.CylinderGeometry(0.5, 0.5, 0.25, 10, 1, false, 0, Math.PI), { color: 0x7d7a96, m: mat4(0, 1.1, 0, 1, 1, 1, Math.PI / 2, -Math.PI / 2, 0) });
        grave.add(new THREE.BoxGeometry(1.4, 0.2, 0.55), { color: 0x5e5a78, m: mat4(0, 0.1) });
        const cross = new Builder();
        cross.add(new THREE.BoxGeometry(0.28, 2, 0.25), { color: 0x7d7a96, m: mat4(0, 1) });
        cross.add(new THREE.BoxGeometry(1.1, 0.28, 0.25), { color: 0x7d7a96, m: mat4(0, 1.4) });
        const corn = new Builder();
        for (let i = 0; i < 9; i++) {
            const a = i * 2.4, h = 0.6 + (i / 9) * 2.1;
            const leaf = new THREE.PlaneGeometry(0.16, 1.3, 1, 3);
            const P = leaf.attributes.position;
            for (let k = 0; k < P.count; k++) { const u = P.getY(k) / 1.3 + 0.5; P.setX(k, P.getX(k) * (1.1 - u)); P.setZ(k, u * u * 0.75); P.setY(k, u * 1.05 - u * u * 0.35); }
            leaf.computeVertexNormals();
            corn.add(leaf, { color: 0x6b7a3a, m: mat4(0, h, 0, 1, 1, 1, 0, a, 0) });
        }
        corn.add(new THREE.CylinderGeometry(0.05, 0.09, 3.2, 5), { color: 0x7f7a3e, m: mat4(0, 1.6) });
        corn.add(new THREE.ConeGeometry(0.16, 0.6, 5), { color: 0xc99a4a, m: mat4(0, 3.3) });
        const gourd = new Builder();
        gourd.add(new THREE.IcosahedronGeometry(0.5, 1), { color: 0xa84a14, m: mat4(0, 0.34, 0, 1.1, 0.8, 1.1) });
        gourd.add(new THREE.CylinderGeometry(0.05, 0.09, 0.3, 5), { color: 0x46502a, m: mat4(0, 0.82, 0, 1, 1, 1, 0, 0, 0.3) });
        const post = new Builder();
        post.add(new THREE.BoxGeometry(0.2, 1.7, 0.2), { color: 0x5b4660, m: mat4(0, 0.85, 0, 1, 1, 1, 0, 0, 0.06) });
        post.add(new THREE.BoxGeometry(0.12, 0.18, 4.4), { color: 0x5b4660, m: mat4(0, 1.25, -2.2, 1, 1, 1, 0.02) });
        post.add(new THREE.BoxGeometry(0.12, 0.18, 4.4), { color: 0x5b4660, m: mat4(0, 0.7, -2.2, 1, 1, 1, -0.03) });
        // Dead trees tall enough to pass at eye level: the strongest hint of speed and distance there is.
        const mkTree = (seed) => {
            const b = new Builder(); let q = seed; const rnd = (a, c) => { q = (q * 16807) % 2147483647; return a + (q / 2147483647) * (c - a); };
            const up = new THREE.Vector3(0, 1, 0);
            const limb = (p, dir, len, r, n) => {
                const e = p.clone().addScaledVector(dir, len), m = new THREE.Matrix4().compose(p.clone().add(e).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, 1, 1));
                b.add(new THREE.CylinderGeometry(r * 0.62, r, len * 1.06, n > 2 ? 6 : 4, 1, true), { color: 0x4a3a5c, m });
                if (n <= 0) return;
                const kids = n > 2 ? 3 : 2;
                for (let i = 0; i < kids; i++) limb(e, dir.clone().add(new THREE.Vector3(rnd(-0.95, 0.95), rnd(-0.1, 0.5), rnd(-0.7, 0.7))).normalize(), len * rnd(0.55, 0.78), r * 0.6, n - 1);
            };
            limb(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(rnd(-0.12, 0.12), 1, 0).normalize(), 4.2, 0.42, 4);
            return b;
        };
        const lamp = new Builder();
        lamp.add(new THREE.CylinderGeometry(0.07, 0.12, 4.4, 6), { color: 0x2a2038, m: mat4(0, 2.2) });
        lamp.add(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 4), { color: 0x2a2038, m: mat4(-0.45, 4.35, 0, 1, 1, 1, 0, 0, 1.35) });
        lamp.add(new THREE.CylinderGeometry(0.2, 0.26, 0.55, 6), { color: 0xffb04a, em: 1, m: mat4(-0.92, 3.95) });
        lamp.add(new THREE.ConeGeometry(0.34, 0.26, 6), { color: 0x2a2038, m: mat4(-0.92, 4.35) });
        const L = 150;
        const mk = (b, n, place) => {
            const batch = new PropBatch(scene, b.build(), n, { fade: 0.0095, rim: 0.9 });
            const items = [];
            for (let i = 0; i < n; i++) items.push(place(i, n));
            return { batch, items };
        };
        const side = (a, b) => (Math.random() < 0.5 ? -1 : 1) * rand(a, b);
        this.L = L;
        this.props = [
            mk(grave, 34, (i, n) => ({ x: side(2.5, 26), z: (i / n) * L, s: rand(1, 1.6), ry: rand(-0.35, 0.35), rz: rand(-0.16, 0.16) })),
            mk(cross, 18, (i, n) => ({ x: side(3, 26), z: (i / n) * L + 2, s: rand(0.7, 1.1), ry: rand(-0.35, 0.35), rz: rand(-0.2, 0.2) })),
            mk(corn, 120, () => ({ x: side(4.5, 26), out: true, z: rand(L), s: rand(1, 1.6), ry: rand(6), rz: rand(-0.12, 0.12) })),
            mk(gourd, 60, () => ({ x: rand(-22, 22), z: rand(L), s: rand(0.5, 1.2), ry: rand(6), rz: rand(-0.2, 0.2) })),
            mk(post, 68, (i, n) => ({ x: (i % 2 ? 1 : -1) * 3.6, out: true, z: ((i >> 1) / (n / 2)) * L, s: 1.15, ry: 0, rz: 0 })),
            mk(mkTree(77), 11, (i, n) => ({ x: side(6, 26), out: true, z: ((i + rand(0.6)) / n) * L, s: rand(0.8, 1.25), ry: rand(6), rz: rand(-0.06, 0.06) })),
            mk(mkTree(4242), 11, (i, n) => ({ x: side(6, 26), out: true, z: ((i + rand(0.6)) / n) * L, s: rand(0.8, 1.3), ry: rand(6), rz: rand(-0.06, 0.06) })),
            mk(lamp, 10, (i) => ({ x: (i % 2 ? 1 : -1) * 2.6, out: true, z: (i / 10) * L, s: 1.15, ry: i % 2 ? 0 : Math.PI, rz: 0 })),
        ];
        this.lamps = this.props[7].items;
        this.trees = [this.props[5], this.props[6]];
    }

    // Candle glow of the lamps beside the lane; drawn with the game's own sprites.
    glow(S, K) {
        const L = this.L, sc = G.uScroll.value, day = this.uSky.uDay.value;
        if (day > 0.6) return;
        for (const p of this.lamps) {
            const z = ((p.z + sc) % L) - (L - 14), x = Math.sign(p.x) * (Math.abs(p.x) + SP.fw) - Math.sign(p.x) * 1.06, k = clamp((z + 120) / 60, 0, 1) * clamp((10 - z) / 6, 0, 1) * (1 - day);
            if (k <= 0) continue;
            S.at(K.HALO, x, 4.55, z, 2.6, 2.6, p.z, 0.8 * k, 0.36 * k, 0.08 * k, 0, p.z * 0.1);
            S.pool(x, z, 3.6, 0.2 * k, 0.09 * k, 0.02 * k);
        }
    }

    setHour(h, now = false) { this.hourTarget = h; if (now) { this.hour = h; this.applyPalette(); } }

    applyPalette() {
        const i = Math.min(PALETTES.length - 2, Math.floor(this.hour));
        const f = this.hour - i, a = PALETTES[i], b = PALETTES[i + 1];
        const L = (u, k) => u.value.copy(a[k]).lerp(b[k], f);
        L(G.uTop, 'top'); L(G.uMid, 'mid'); L(G.uHor, 'hor'); L(G.uMoonCol, 'moon'); L(G.uFogCol, 'fog'); L(G.uKey, 'key');
        const h = this.hour, sm = (a, b) => { const t = clamp((h - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
        this.uSky.uSun.value = clamp(h - 4, 0, 1) * (1 - sm(7.2, 7.95));
        this.uSky.uDay.value = sm(4.7, 6) * (1 - sm(6.9, 7.9));
        this.gfx.day = Math.max(this.uSky.uDay.value, this.uSky.uSun.value * 0.9); // by day only true highlights glow
        const u = clamp((h - 4.3) / 3.5, 0, 1); // the sun's path: up behind the hills, over, and down again
        this.uSky.uSunPos.value.set(lerp(-0.12, 0.2, u), -0.09 + Math.sin(u * Math.PI) * 0.46);
    }

    update(dt) {
        if (!this.manual && Math.abs(this.hour - this.hourTarget) > 0.001) { this.hour = damp(this.hour, this.hourTarget, 0.9, dt); this.applyPalette(); }
        this.speed = damp(this.speed, this.speedTarget, 2, dt);
        this.moonOn = damp(this.moonOn, this.moonOnTarget, 3, dt);
        G.uScroll.value = (G.uScroll.value + this.speed * dt) % 100000;
        const s = this.uSky;
        s.uSc.value = 0.566 / this.gfx.baseTan;
        s.uMoon.value.w = this.moonOn * (1 - Math.min(1, s.uSun.value));
        s.uMoon.value.z = 0.125 + G.uPulse.value * 0.0012;
        s.uRib.value = this.moonRib;
        s.uFlash.value *= Math.exp(-4 * dt);
        s.uTan.value.set(this.gfx.camera.aspect, 1).multiplyScalar(Math.tan((this.gfx.camera.fov * Math.PI) / 360));
        const L = this.L, sc = G.uScroll.value;
        for (const { batch, items } of this.props) {
            batch.begin();
            for (const p of items) batch.add(p.out ? Math.sign(p.x) * (Math.abs(p.x) + SP.fw) : p.x, 0, ((p.z + sc) % L) - (L - 14), p.s, p.s, p.s, 0, p.ry, p.rz);
            batch.end();
        }
    }
}
