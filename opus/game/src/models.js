// Bat ship, knives, books, crown, glasses, cape and the witch, all built from code.
import * as THREE from 'three';
import { Builder, mat4, PropBatch, propMaterial } from './gfx.js';

export function batGeometry() {
    const b = new Builder();
    const fur = 0x54409a, dark = 0x3b2c74;
    b.add(new THREE.SphereGeometry(0.34, 12, 9), { color: fur, tint: 1, m: mat4(0, -0.16, 0.02, 0.95, 1.25, 0.85) });
    b.add(new THREE.SphereGeometry(0.2, 10, 8), { color: 0x9a86d8, tint: 1, m: mat4(0, -0.2, 0.22, 0.95, 1.3, 0.6) });
    b.add(new THREE.SphereGeometry(0.36, 14, 10), { color: 0x6450b0, tint: 1, m: mat4(0, 0.34, 0.1, 1.08, 0.95, 0.9) });
    for (const s of [-1, 1]) {
        b.add(new THREE.ConeGeometry(0.15, 0.46, 5), { color: fur, tint: 1, m: mat4(s * 0.24, 0.76, 0.05, 1, 1, 0.6, 0, 0, -s * 0.26) });
        b.add(new THREE.ConeGeometry(0.085, 0.32, 5), { color: 0xff8fb0, em: 0.45, m: mat4(s * 0.235, 0.72, 0.12, 1, 1, 0.5, 0, 0, -s * 0.26) });
        b.add(new THREE.SphereGeometry(0.115, 10, 8), { color: 0xffe14a, em: 1, m: mat4(s * 0.145, 0.38, 0.37, 1, 1.15, 0.6) });
        b.add(new THREE.SphereGeometry(0.05, 8, 6), { color: 0x120a20, m: mat4(s * 0.125, 0.38, 0.435, 0.8, 1.5, 0.6) });
        b.add(new THREE.ConeGeometry(0.035, 0.1, 4), { color: 0xffffff, em: 0.5, m: mat4(s * 0.07, 0.165, 0.38, 1, 1, 1, Math.PI) });
        b.add(new THREE.SphereGeometry(0.07, 6, 5), { color: dark, tint: 1, m: mat4(s * 0.13, -0.58, 0.06, 1, 1.4, 1) });
        // Wing membrane with scalloped trailing edge and finger bones.
        const N = 24, M = 4, pos = [], idx = [];
        for (let i = 0; i <= N; i++) {
            const u = i / N;
            const x = 0.2 + u * 1.5;
            const lead = 0.14 + 0.5 * Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.5) - 0.62 * Math.max(0, u - 0.55) * u * 1.6;
            const scal = Math.abs(Math.sin(u * Math.PI * 3));
            const trail = lead - (0.62 + 0.18 * Math.sin(u * 2.4)) * (1 - u * u * 0.86) + scal * 0.17 * (1 - u * 0.4);
            for (let j = 0; j <= M; j++) {
                const v = j / M;
                pos.push(s * x, lead + (trail - lead) * v, -0.04 - Math.sin(v * Math.PI) * 0.1 * (1 - u) - scal * 0.04);
            }
        }
        for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
            const a = i * (M + 1) + j, c = a + M + 1;
            if (s > 0) idx.push(a, a + 1, c, c, a + 1, c + 1); else idx.push(a, c, a + 1, c, c + 1, a + 1);
        }
        const w = new THREE.BufferGeometry();
        w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        w.setIndex(idx);
        w.computeVertexNormals();
        b.add(w, {
            tint: 1, flap: (x) => Math.min(1, Math.max(0, (Math.abs(x) - 0.2) / 1.5)),
            colorFn: (c, x, y) => {
                const u = (Math.abs(x) - 0.2) / 1.5;
                const bone = Math.pow(1 - Math.abs(Math.sin(u * Math.PI * 3)), 5);
                c.setRGB(0.38 + 0.2 * u, 0.3 + 0.14 * u, 0.98).lerp(new THREE.Color(0.78, 0.7, 1), bone * 0.75).multiplyScalar(0.8 + y * 0.35);
            },
        });
    }
    return b.build();
}

export function knifeGeometry(cleaver = false) {
    const b = new Builder();
    const s = new THREE.Shape();
    if (cleaver) { s.moveTo(-0.17, 0); s.lineTo(-0.2, 0.75); s.quadraticCurveTo(-0.1, 1.05, 0.14, 1.12); s.lineTo(0.17, 0); } else { s.moveTo(-0.1, 0); s.lineTo(-0.115, 0.5); s.quadraticCurveTo(-0.07, 0.85, 0.09, 1.02); s.lineTo(0.09, 0); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 4 });
    b.add(g, { color: cleaver ? 0xffb8dc : 0xe6f2ff, em: cleaver ? 0.75 : 0.5, m: mat4(0, -0.25, 0) });
    b.add(new THREE.BoxGeometry(0.25, 0.07, 0.12), { color: 0xd8a548, em: 0.3, m: mat4(0, -0.28, 0.015) });
    b.add(new THREE.BoxGeometry(0.13, 0.4, 0.1), { color: 0x6b3a2a, em: 0.15, m: mat4(0, -0.5, 0.015) });
    return b.build();
}

export function bookGeometry() {
    const b = new Builder();
    b.add(new THREE.BoxGeometry(0.95, 1.2, 0.09), { color: 0xffffff, tint: 1, em: 0.25, m: mat4(0, 0, 0.17) });
    b.add(new THREE.BoxGeometry(0.95, 1.2, 0.09), { color: 0xffffff, tint: 1, em: 0.25, m: mat4(0, 0, -0.17) });
    b.add(new THREE.BoxGeometry(0.1, 1.2, 0.43), { color: 0xdddddd, tint: 1, m: mat4(-0.46) });
    b.add(new THREE.BoxGeometry(0.82, 1.08, 0.26), { color: 0xf6ead0, em: 0.35, m: mat4(0.02) });
    b.add(new THREE.BoxGeometry(0.5, 0.12, 0.02), { color: 0xffd76a, em: 0.7, m: mat4(0.02, 0.25, 0.23) });
    b.add(new THREE.BoxGeometry(0.34, 0.08, 0.02), { color: 0xffd76a, em: 0.7, m: mat4(0.02, 0.05, 0.23) });
    return b.build();
}

const solo = (b, opts) => { const m = new THREE.Mesh(b.build(), propMaterial(opts)); m.frustumCulled = false; return m; };

// Accessories are modelled around a pumpkin of radius 1.
export function glasses() {
    const g = new THREE.Group();
    const b = new Builder();
    for (const s of [-1, 1]) {
        b.add(new THREE.TorusGeometry(0.285, 0.05, 8, 28), { color: 0x1a1420, m: mat4(s * 0.35, 0.19, 1.0) });
        b.add(new THREE.BoxGeometry(0.07, 0.06, 0.75), { color: 0x1a1420, m: mat4(s * 0.68, 0.22, 0.7, 1, 1, 1, 0, s * 0.28, 0) });
    }
    b.add(new THREE.BoxGeometry(0.17, 0.06, 0.06), { color: 0x1a1420, m: mat4(0, 0.23, 1.02) });
    g.add(solo(b, { rim: 1.4 }));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.265, 24), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vUv; void main(){ float s = smoothstep(.05, .0, abs(vUv.x + vUv.y * .7 - .72) - .05) + smoothstep(.03, .0, abs(vUv.x + vUv.y * .7 - .95) - .015); gl_FragColor = vec4(vec3(.5, .82, 1.) + s * .6, .30 + s * .4); }',
    }));
    lens.position.set(0.35, 0.19, 1.0);
    const l2 = lens.clone(); l2.position.x = -0.35;
    g.add(lens, l2);
    return g;
}
export function crown() {
    const b = new Builder(), gold = 0xffc53a;
    b.add(new THREE.CylinderGeometry(0.62, 0.56, 0.26, 20, 1, true), { color: gold, em: 0.06 });
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 0.63, z = Math.sin(a) * 0.63;
        b.add(new THREE.ConeGeometry(0.17, 0.46, 4), { color: gold, em: 0.06, m: mat4(x, 0.32, z, 1, 1, 0.45, 0, -a + Math.PI / 2, 0) });
        b.add(new THREE.SphereGeometry(0.075, 8, 6), { color: i % 2 ? 0x5cf0ff : 0xff3b6a, em: 0.4, m: mat4(x * 1.02, 0.58, z * 1.02) });
        b.add(new THREE.SphereGeometry(0.07, 8, 6), { color: i % 2 ? 0xff3b6a : 0x5cf0ff, em: 0.4, m: mat4(x * 0.96, 0, z * 0.96) });
    }
    const m = solo(b, { rim: 0.6 });
    m.position.set(0.02, 0.76, 0.05);
    const g = new THREE.Group(); g.add(m);
    return g;
}
export function cape() {
    const b = new Builder();
    // High collar
    for (const s of [-1, 1]) {
        const sh = new THREE.Shape();
        sh.moveTo(s * 0.25, -0.72); sh.lineTo(s * 0.95, -0.5); sh.quadraticCurveTo(s * 1.55, 0.2, s * 1.62, 0.98); sh.quadraticCurveTo(s * 1.1, 0.5, s * 0.8, 0.25);
        b.add(new THREE.ShapeGeometry(sh, 8), { color: 0x7a0f3a, em: 0.35, m: mat4(0, 0, -0.32) });
        b.add(new THREE.ShapeGeometry(sh, 8), { color: 0x160a22, m: mat4(0, 0.03, -0.38, 1.05, 1.05, 1) });
    }
    // Slicked hair with a widow's peak
    const hair = new THREE.SphereGeometry(1.03, 28, 10, 0, Math.PI * 2, 0, 1.02);
    const P = hair.attributes.position;
    for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        P.setY(i, y * 0.93 - 0.02 + (z > 0.3 && y < 0.72 ? 0.14 * Math.abs(Math.cos(Math.atan2(x, z) * 2.6)) * -1 + 0.12 : 0));
        P.setX(i, x * 1.06); P.setZ(i, z * 1.06);
    }
    hair.computeVertexNormals();
    b.add(hair, { color: 0x1c1228 });
    // Bow tie
    for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.17, 0.32, 4), { color: 0xd81e4a, em: 0.4, m: mat4(s * 0.17, -0.82, 0.62, 1, 1, 0.5, 0, 0, s * Math.PI / 2) });
    const g = new THREE.Group(); g.add(solo(b, { rim: 1.5 }));
    return g;
}

export function witch() {
    const g = new THREE.Group();
    const b = new Builder(), blk = 0x1d1030;
    const shape = (pts, col, z = 0, em = 0) => { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); b.add(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }), { color: col, em, m: mat4(0, 0, z) }); };
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), { color: 0x8a5a34, em: 0.2, m: mat4(0, -0.42, 0.07, 1, 1, 1, 0, 0, Math.PI / 2 - 0.12) });
    shape([[-1.5, -0.6], [-2.7, -0.2], [-2.55, -0.62], [-2.75, -0.9], [-2.5, -1.05]], 0xd89a4a, 0, 0.25);
    shape([[-0.75, -0.55], [0.55, -0.5], [0.42, 0.45], [0.1, 0.72], [-0.25, 0.5], [-1.5, 0.05], [-1.15, -0.2], [-1.7, -0.45]], 0x4a1f78); // robe
    shape([[0.1, 0.35], [0.95, -0.2], [0.98, -0.38], [0.2, 0.05]], 0x5a2a90, 0.05); // arm
    b.add(new THREE.SphereGeometry(0.27, 10, 8), { color: 0x7fd06a, em: 0.2, m: mat4(0.3, 0.82, 0.07) });
    b.add(new THREE.ConeGeometry(0.06, 0.3, 5), { color: 0x7fd06a, em: 0.2, m: mat4(0.6, 0.78, 0.07, 1, 1, 1, 0, 0, -1.75) });
    b.add(new THREE.SphereGeometry(0.045, 6, 5), { color: 0xffe14a, em: 1, m: mat4(0.42, 0.88, 0.3) });
    shape([[-0.35, 0.98], [0.95, 0.9], [0.98, 1.0], [0.55, 1.06], [0.15, 1.95], [-0.35, 1.75], [-0.08, 1.7], [-0.02, 1.1], [-0.36, 1.08]], blk, 0);
    shape([[-0.05, 1.08], [0.55, 1.05], [0.5, 1.17], [-0.03, 1.2]], 0xff8a2a, 0.02, 0.8);
    shape([[0.6, -0.55], [0.85, -0.95], [1.15, -0.9], [0.75, -0.5]], blk);
    g.add(solo(b, { rim: 2 }));
    g.visible = false;
    return g;
}

export const makeBats = (parent, n) => new PropBatch(parent, batGeometry(), n, { rim: 1.5 });
export const makeKnives = (parent, n, cleaver) => new PropBatch(parent, knifeGeometry(cleaver), n, { rim: 0.8 });
export const makeBooks = (parent, n) => new PropBatch(parent, bookGeometry(), n, { rim: 1 });
