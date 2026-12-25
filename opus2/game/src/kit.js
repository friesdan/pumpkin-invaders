// A small modelling kit: every costume, prop and projectile in the game is built from these.
import * as THREE from 'three';
import { Builder, mat4, PropBatch, propMaterial } from './gfx.js';

export class Kit extends Builder {
    put(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, em = 0, sx = 1, sy = 1, sz = 1) { return this.add(geo, { color, em, tint: this.tint || 0, m: mat4(x, y, z, sx, sy, sz, rx, ry, rz) }); }
    box(w, h, d, c, x, y, z, rx, ry, rz, em) { return this.put(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz, em); }
    cyl(r0, r1, h, c, x, y, z, rx, ry, rz, em, n = 14) { return this.put(new THREE.CylinderGeometry(r0, r1, h, n), c, x, y, z, rx, ry, rz, em); }
    cone(r, h, c, x, y, z, rx, ry, rz, em, n = 10) { return this.put(new THREE.ConeGeometry(r, h, n), c, x, y, z, rx, ry, rz, em); }
    ball(r, c, x, y, z, sx = 1, sy = 1, sz = 1, em = 0, n = 14) { return this.put(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), c, x, y, z, 0, 0, 0, em, sx, sy, sz); }
    ring(R, r, c, x, y, z, rx, ry, rz, em, n = 24, arc = Math.PI * 2) { return this.put(new THREE.TorusGeometry(R, r, 7, n, arc), c, x, y, z, rx, ry, rz, em); }
    // Flat cut-out with a little thickness
    cut(pts, c, d = 0.1, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, em = 0) {
        const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
        return this.put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), c, x, y, z, rx, ry, rz, em);
    }
}
export const mesh = (fn, opts = {}) => {
    const k = new Kit(); fn(k);
    const m = new THREE.Mesh(k.build(), propMaterial({ rim: 1, ...opts }));
    m.frustumCulled = false;
    return m;
};
export const batch = (parent, fn, n, opts = {}) => { const k = new Kit(); fn(k); return new PropBatch(parent, k.build(), n, { rim: 1, ...opts }); };
export const free = (o) => { if (o.parent) o.parent.remove(o); o.traverse((q) => { if (q.geometry) q.geometry.dispose(); if (q.material) q.material.dispose(); }); };

// ---------------------------------------------------------------- costumes (around a pumpkin of radius 1)
const GOLD = 0xffc53a, INK = 0x17101f;
export const W = {
    bun: (k) => { k.ball(0.34, 0x8a8494, 0, 0.92, -0.12, 1, 0.9, 1); k.ball(0.98, 0x8a8494, 0, 0.1, -0.12, 1.04, 0.84, 1); k.cyl(0.03, 0.03, 0.95, GOLD, 0, 0.96, -0.1, 0, 0, 1.25, 0.2, 6); k.cone(0.05, 0.12, 0xff8a9a, 0.5, 1.12, -0.1, 0, 0, -1.9, 0.3, 6); },
    fedora: (k, c = 0x2a2230, band = 0x8a1a2a) => { k.cyl(1.05, 1.08, 0.06, c, 0, 0.62, 0.02, 0.08, 0, 0, 0, 26); k.cyl(0.5, 0.64, 0.5, c, 0, 0.88, 0, 0.08, 0, 0, 0, 20); k.cyl(0.65, 0.66, 0.14, band, 0, 0.69, 0, 0.08, 0, 0, 0.1, 20); k.ball(0.5, c, 0, 1.1, 0, 1, 0.3, 1); },
    tophat: (k) => { k.cyl(0.86, 0.86, 0.07, INK, 0, 0.64, 0, 0, 0, 0, 0, 26); k.cyl(0.56, 0.5, 0.85, INK, 0, 1.05, 0, 0, 0, 0, 0, 22); k.cyl(0.525, 0.515, 0.16, 0xa01838, 0, 0.75, 0, 0, 0, 0, 0.15, 22); },
    witchhat: (k) => { k.cyl(1.15, 1.2, 0.06, 0x241336, 0, 0.6, 0, 0.1, 0, 0, 0, 28); k.cyl(0.4, 0.66, 0.6, 0x241336, 0, 0.9, 0, 0.05, 0, 0.05, 0, 18); k.cyl(0.18, 0.4, 0.55, 0x241336, 0.06, 1.4, 0, 0, 0, -0.18, 0, 14); k.cone(0.18, 0.5, 0x241336, 0.25, 1.82, 0, 0, 0, -0.7, 0, 10); k.cyl(0.64, 0.67, 0.14, 0xff8a2a, 0, 0.68, 0, 0.08, 0, 0, 0.5, 18); k.box(0.24, 0.2, 0.06, GOLD, 0, 0.7, 0.67, 0, 0, 0, 0.4); },
    pirate: (k) => { k.cut([[-1.05, 0], [-0.6, 0.62], [0, 0.78], [0.6, 0.62], [1.05, 0], [0.5, 0.14], [0, 0.18], [-0.5, 0.14]], INK, 0.12, 0, 0.55, 0.42, -0.25); k.cut([[-1.05, 0], [-0.6, 0.62], [0, 0.78], [0.6, 0.62], [1.05, 0], [0, 0.1]], INK, 0.12, 0, 0.55, -0.5, 0.25); k.ball(0.75, INK, 0, 0.62, 0, 1, 0.5, 0.7); k.ball(0.14, 0xf4ead2, 0, 0.98, 0.42, 1, 1, 0.6, 0.4); k.box(0.42, 0.06, 0.05, 0xf4ead2, 0, 0.8, 0.52, 0, 0, 0.5, 0.4); k.box(0.42, 0.06, 0.05, 0xf4ead2, 0, 0.8, 0.52, 0, 0, -0.5, 0.4); k.cyl(0.24, 0.24, 0.06, INK, -0.36, 0.2, 0.94, Math.PI / 2, 0, 0.3); k.ring(1.0, 0.03, INK, 0, 0.32, 0, 1.35, 0.25, 0); },
    headband: (k) => { k.cyl(0.99, 1.02, 0.17, 0xff4a30, 0, 0.42, 0, 0.05, 0, 0, 0.25, 30); k.cyl(0.995, 1.025, 0.05, 0xffffff, 0, 0.42, 0, 0.05, 0, 0, 0.35, 30); for (let j = 0; j < 3; j++) for (let i = 0; i < 17; i++) { const a = -1.12 + i * 0.14, r = 0.9 - j * 0.1; k.ball(0.095, j % 2 ? 0x2a1610 : 0x1c0f0a, Math.sin(a) * r, -0.5 - j * 0.1 - 0.09 * Math.cos(a * 1.4), Math.cos(a) * r * 0.97, 1, 1.35, 0.7, 0.02, 7); } },
    hog: (k) => { k.cyl(0.36, 0.4, 0.34, 0xff9ab0, 0, -0.03, 1.05, Math.PI / 2, 0, 0, 0.1, 18); for (const s of [-1, 1]) { k.ball(0.09, 0x7a2036, s * 0.14, -0.03, 1.2, 0.8, 1.3, 0.4); k.cone(0.3, 0.5, 0xff8aa4, s * 0.62, 0.72, 0.1, 0.2, 0, -s * 0.55, 0.05, 4); k.cone(0.17, 0.34, 0xc83a62, s * 0.61, 0.69, 0.2, 0.2, 0, -s * 0.55, 0.1, 4); } k.ring(0.27, 0.04, GOLD, 0.36, 0.2, 1.0, 0, 0.2, 0, 0.4); k.cyl(0.012, 0.012, 0.9, GOLD, 0.62, -0.28, 0.9, 0, 0, 0.1, 0.4, 4); for (let i = 0; i < 10; i++) k.ball(0.07, 0xff8aa4, 0.1 * Math.sin(i * 1.3), 0.05 + 0.1 * Math.cos(i * 1.3), -1.0 - i * 0.06, 1, 1, 1, 0, 6); },
    belt: (k) => { k.cyl(1.0, 0.93, 0.26, 0x5a1420, 0, -0.58, 0, 0, 0, 0, 0, 28); k.cyl(0.36, 0.36, 0.1, GOLD, 0, -0.6, 0.97, Math.PI / 2, 0, 0, 0.35, 18); k.cone(0.2, 0.09, 0xd84a20, 0, -0.6, 1.06, Math.PI / 2, 0, 0, 0.4, 3); for (const s of [-1, 1]) k.box(0.3, 0.2, 0.08, GOLD, s * 0.55, -0.59, 0.83, 0, s * 0.6, 0, 0.3); },
    zilla: (k) => {
        for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.42, s = 0.62 - Math.abs(i - 2.2) * 0.09; k.cut([[-0.32, 0], [-0.42, 0.5], [-0.16, 0.42], [0, 0.95], [0.16, 0.42], [0.42, 0.5], [0.32, 0]].map(([x, y]) => [x * s * 1.4, y * s * 1.4]), 0x7ad8c8, 0.09, 0, Math.cos(a) * 0.72, -Math.sin(a) * 0.95 - 0.1, -a, 0, 0, 0.25); }
        for (const s of [-1, 1]) { k.ball(0.24, 0x4a7a3a, s * 0.98, -0.18, 0.45, 0.8, 0.8, 1.4); for (let j = -1; j <= 1; j++) k.cone(0.05, 0.18, 0xf4ead2, s * 0.98 + j * 0.1, -0.2, 0.82, Math.PI / 2, 0, 0, 0.2, 5); k.ball(0.42, 0x4a7a3a, s * 0.55, -0.92, 0.2, 1, 0.7, 1.3); }
    },
    rose: (k) => { for (const s of [-1, 1]) k.cone(0.2, 0.36, INK, s * 0.19, -0.8, 0.72, 0, 0, s * Math.PI / 2, 0, 4); k.ball(0.07, INK, 0, -0.8, 0.76); k.ball(0.12, 0xd81e3a, 0.55, -0.62, 0.72, 1, 1, 1, 0.35); k.cone(0.05, 0.2, 0x3a8a3a, 0.55, -0.78, 0.7, Math.PI, 0, 0, 0.1); k.cyl(0.035, 0.05, 0.62, 0xd8a45a, 0.36, -0.36, 1.12, 1.35, 0.4, 0, 0.1, 6); for (const s of [-1, 1]) k.ball(0.2, 0x8a4a1a, s * 0.7, -0.28, 0.66, 1, 1.1, 0.7); },
    cup: (k) => { k.cyl(1.02, 0.72, 1.5, 0xf6f0e6, 0, -1.15, 0, 0, 0, 0, 0.12, 30); k.cyl(1.0, 0.88, 0.62, 0x8a5a34, 0, -1.05, 0, 0, 0, 0, 0.05, 30); k.cyl(1.09, 1.06, 0.12, 0xffffff, 0, -0.4, 0, 0, 0, 0, 0.2, 30); k.cyl(0.34, 0.34, 0.05, 0x2f7a4a, 0, -1.05, 0.96, Math.PI / 2, 0, 0, 0.3, 20); },
    cream: (k) => { for (let i = 0; i < 26; i++) { const u = i / 26, a = i * 0.72, r = 0.68 * (1 - u); k.ball(0.27 * (1 - u * 0.45), 0xfff6e6, Math.cos(a) * r, 0.62 + u * 0.75, Math.sin(a) * r, 1, 0.8, 1, 0.3, 8); } for (let i = 0; i < 16; i++) k.ball(0.035, 0xa0521e, Math.cos(i * 2.4) * 0.62 * (1 - i / 20), 0.86 + i * 0.035, Math.sin(i * 2.4) * 0.62 * (1 - i / 20) + 0.1, 1, 1, 1, 0.1, 5); k.cyl(0.08, 0.08, 1.7, 0x3a9a5a, 0.5, 1.2, -0.1, 0, 0, -0.32, 0.3, 10); for (const s of [-1, 1]) k.box(0.44, 0.26, 0.05, INK, s * 0.34, 0.2, 1.02, 0, s * 0.25, 0); k.box(0.3, 0.05, 0.05, INK, 0, 0.28, 1.05); },
    crust: (k) => { k.cyl(1.25, 0.95, 0.5, 0xb8bcc8, 0, -0.72, 0, 0, 0, 0, 0.05, 32); for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; k.ball(0.17, 0xd8a050, Math.cos(a) * 1.18, -0.46, Math.sin(a) * 1.18, 1, 0.8, 1, 0.05, 7); } },
    kong: (k) => { k.ball(0.95, 0x4a2a1a, 0, 0.28, -0.24, 1.12, 0.92, 1); for (const s of [-1, 1]) k.ball(0.2, 0xa06a4a, s * 1.03, 0.12, 0.1, 0.5, 1, 0.8); k.box(1.15, 0.16, 0.2, 0x3a1f12, 0, 0.46, 0.88, 0.2); k.cut([[-0.24, -0.2], [0.24, -0.2], [0.12, 0], [0.26, 0.22], [-0.26, 0.22], [-0.12, 0]], 0xd8202a, 0.1, 0, -0.84, 0.82, -0.3, 0, 1.57, 0.3); },
    carriage: (k) => {
        for (const x of [-0.95, 0.95]) for (const z of [-0.62, 0.66]) { k.ring(0.46, 0.06, GOLD, x, -0.82, z, 0, Math.PI / 2, 0, 0.25, 22); for (let i = 0; i < 4; i++) k.box(0.05, 0.86, 0.05, GOLD, x, -0.82, z, (i * Math.PI) / 4, 0, 0, 0.2); }
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.ring(0.24, 0.035, GOLD, Math.cos(a) * 0.72, 0.62, Math.sin(a) * 0.72, 0, -a, 0, 0.35, 12); }
        k.ball(0.16, 0xffe9f4, 0, 1.02, 0, 1, 1, 1, 0.5); k.cone(0.12, 0.3, GOLD, 0, 1.22, 0, 0, 0, 0, 0.4);
        for (const s of [-1, 1]) { k.box(0.06, 0.06, 1.5, GOLD, s * 0.3, -0.75, 1.5, 0, 0, 0, 0.2); for (const z of [1.65, 2.15]) { k.ball(0.17, 0xb8b0c4, s * 0.3, -0.72, z, 0.9, 0.9, 1.4); for (const e of [-1, 1]) k.ball(0.09, 0xffb0c4, s * 0.3 + e * 0.12, -0.55, z + 0.1, 1, 1, 0.4, 0.1, 8); } }
    },
    pad: (k) => {
        k.ball(1, 0x6a6478, 0, -0.1, 0, 1.36, 0.72, 0.8); for (const s of [-1, 1]) k.ball(0.52, 0x5a5468, s * 1.12, -0.5, 0.1, 0.9, 1.35, 0.9);
    },
    padface: (k) => { k.box(0.42, 0.14, 0.1, INK, -1.02, 0.02, 0.74, 0, -0.6, 0); k.box(0.14, 0.42, 0.1, INK, -1.02, 0.02, 0.74, 0, -0.6, 0); [[0, 0.16, 0x4dff8f], [0.16, 0, 0xff4f5a], [-0.16, 0, 0x4f9aff], [0, -0.16, 0xffd23a]].forEach(([x, y, c]) => k.ball(0.09, c, 1.02 + x * 0.85, 0.03 + y, 0.74 - x * 0.6, 1, 1, 0.7, 0.9, 10)); for (const s of [-1, 1]) { k.cyl(0.11, 0.14, 0.14, INK, s * 0.5, -0.62, 0.74, 1.2); k.ball(0.16, 0x3a3448, s * 0.5, -0.6, 0.86, 1, 1, 0.6); } k.cyl(0.03, 0.03, 0.7, INK, 0.2, 1.0, 0, 0, 0, 0, 0, 6); k.ball(0.09, 0xff4f5a, 0.2, 1.38, 0, 1, 1, 1, 1, 8); },
    vader: (k) => {
        k.ball(1.07, 0x14121c, 0, 0.17, -0.06, 1, 0.92, 1); k.cyl(1.08, 1.42, 0.5, 0x14121c, 0, -0.2, -0.16, 0, 0, 0, 0, 26);
        k.box(1.5, 0.09, 0.2, 0x24222e, 0, 0.44, 0.92, 0.3); for (const s of [-1, 1]) k.ball(0.2, 0x4a1420, s * 0.35, 0.18, 0.98, 1.25, 0.9, 0.5, 0.35);
        k.cut([[-0.32, -0.2], [0.32, -0.2], [0, 0.32]], 0x2e2c3a, 0.16, 0, -0.35, 1.0); for (let i = -2; i <= 2; i++) k.box(0.05, 0.26 - Math.abs(i) * 0.05, 0.06, 0x8a8a9a, i * 0.09, -0.42, 1.18, 0, 0, 0, 0.2);
        for (const s of [-1, 1]) k.cut([[0, 0], [s * 0.9, -0.15], [s * 1.5, -1.5], [s * 0.2, -1.5]], 0x100e18, 0.05, s * 0.3, -0.4, -0.7);
    },
    dalek: (k) => {
        k.cyl(0.98, 1.4, 1.9, 0xb07a2a, 0, -1.5, 0, 0, 0, 0, 0.03, 12); for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26, R = 1.04 + r * 0.1; k.ball(0.12, 0xffd98a, Math.cos(a) * R, -0.9 - r * 0.4, Math.sin(a) * R, 1, 1, 1, 0.25, 8); }
        k.cyl(1.42, 1.5, 0.2, INK, 0, -2.5, 0, 0, 0, 0, 0, 12); for (let i = 0; i < 3; i++) k.ring(1.0, 0.05, 0xd8d0c0, 0, -0.5 + i * 0.1, 0, Math.PI / 2, 0, 0, 0.1, 26);
        k.cyl(0.05, 0.05, 1.1, 0xc8c8d8, -0.45, -0.75, 1.4, Math.PI / 2, 0, 0, 0.1, 8); k.cyl(0.26, 0.06, 0.24, 0x7a2018, -0.45, -0.75, 2.0, Math.PI / 2, 0, 0, 0.05, 14); k.cyl(0.07, 0.07, 0.9, 0xc8c8d8, 0.45, -0.75, 1.35, Math.PI / 2, 0, 0, 0.1, 8);
        for (const s of [-1, 1]) k.cyl(0.09, 0.09, 0.28, 0xffe9a8, s * 0.62, 0.78, 0, 0, 0, -s * 0.5, 0.9, 8);
    },
    stalk: (k) => { k.cyl(0.05, 0.05, 0.8, 0xc8c8d8, 0, 0.55, 1.2, Math.PI / 2 - 0.2, 0, 0, 0.1, 8); for (let i = 0; i < 3; i++) k.cyl(0.16 - i * 0.03, 0.16 - i * 0.03, 0.04, 0x5cf0ff, 0, 0.55 + i * 0.02, 1.15 + i * 0.12, Math.PI / 2 - 0.2, 0, 0, 0.4); k.ball(0.17, 0x5cf0ff, 0, 0.64, 1.62, 1, 1, 0.8, 1); },
    tiara: (k) => { k.ring(0.6, 0.05, 0xffe0f4, 0, 0.66, 0.05, 1.35, 0, 0, 0.5, 26); for (let i = -2; i <= 2; i++) { const h = 0.46 - Math.abs(i) * 0.1; k.cone(0.12, h, 0xffe0f4, i * 0.22, 0.72 + h / 2, 0.56 - Math.abs(i) * 0.06, 0, 0, -i * 0.12, 0.5, 4); k.ball(0.07, i % 2 ? 0x5cf0ff : 0xff3b9a, i * 0.23, 0.74 + h, 0.58 - Math.abs(i) * 0.06, 1, 1, 1, 0.9, 8); } for (const s of [-1, 1]) { k.cone(0.24, 0.42, 0xff3b9a, s * 0.28, -0.86, 0.62, 0, 0, s * Math.PI / 2, 0.45, 4); for (let j = 0; j < 3; j++) k.box(0.03, 0.17, 0.03, INK, s * (0.24 + j * 0.13), 0.43 + (j === 1 ? 0.03 : 0), 0.96 - j * 0.05, 0.4, 0, -s * (j - 0.6) * 0.45); } },
    lord: (k) => { for (let i = 0; i < 5; i++) k.cone(0.16, 0.4, 0xd8f0a0, -0.44 + i * 0.22, 0.82 - Math.abs(i - 2) * 0.06, 0.2, 0, 0, (2 - i) * 0.12, 0.25, 4); k.cyl(0.56, 0.56, 0.13, 0xd8f0a0, 0, 0.64, 0.1, 0, 0, 0, 0.2, 20); for (const s of [-1, 1]) k.cut([[0, 0], [s * 0.5, 0.12], [s * 0.62, -0.02], [s * 0.4, -0.06]], INK, 0.05, s * 0.04, -0.17, 1.03); },
    guitar: (k) => { k.ball(0.42, 0xd81e6a, 0.15, -0.62, 0.98, 1, 0.86, 0.25, 0.25); k.ball(0.32, 0xd81e6a, 0.5, -0.45, 0.98, 1, 0.86, 0.25, 0.25); k.box(1.3, 0.1, 0.08, 0xf0d0a0, 1.05, -0.2, 1.0, 0, 0, 0.42, 0.1); k.box(0.3, 0.2, 0.08, INK, 1.7, 0.1, 1.0, 0, 0, 0.42); k.ball(0.12, INK, 0.2, -0.6, 1.1, 1, 1, 0.3); for (let i = 0; i < 9; i++) k.cone(0.15, 0.62, 0x7a2ad8, -0.5 + i * 0.125, 0.85 + Math.sin(i * 0.4) * 0.12, 0.1, 0, 0, (4 - i) * 0.16, 0.25, 5); },
    bass: (k) => { k.ball(0.4, 0x2a6ad8, -0.15, -0.62, 0.98, 1, 0.86, 0.25, 0.25); k.box(1.6, 0.1, 0.08, 0x6a3a2a, -1.05, -0.2, 1.0, 0, 0, -0.42, 0.1); for (const s of [-1, 1]) k.ball(0.23, INK, s * 0.34, 0.2, 0.92, 1, 0.85, 0.4); k.box(0.4, 0.05, 0.05, INK, 0, 0.25, 1.02); k.ball(0.98, 0x3a2018, 0, 0.35, -0.2, 1.05, 0.72, 0.95); },
    drums: (k) => { for (const [x, y, r, c] of [[0, -1.0, 0.62, 0xd8202a], [-0.95, -0.72, 0.36, 0xd8202a], [0.95, -0.72, 0.36, 0xd8202a]]) { k.cyl(r, r, 0.42, c, x, y, 0.95, x ? 0.4 : Math.PI / 2, 0, 0, 0.15, 20); k.cyl(r * 0.94, r * 0.94, 0.44, 0xfff4e0, x, y, 0.95, x ? 0.4 : Math.PI / 2, 0, 0, 0.25, 20); } for (const s of [-1, 1]) k.cyl(0.46, 0.46, 0.03, GOLD, s * 1.35, -0.1, 0.7, 0.25, 0, s * 0.2, 0.35, 20); k.cyl(0.99, 1.0, 0.14, 0x2ad88a, 0, 0.44, 0, 0, 0, 0, 0.3, 26); for (let i = 0; i < 7; i++) k.ball(0.26, 0xff8a1f, -0.6 + i * 0.2, 0.76, -0.05, 1, 1, 1, 0.1, 7); },
};
export const DARK = INK, GOLDEN = GOLD;
