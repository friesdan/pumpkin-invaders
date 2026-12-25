// Pumpkins: ribbed geometry, a distance-field atlas of faces, and the shader that
// cuts real-looking holes with thick walls and candlelight inside.
import * as THREE from 'three';
import { LIGHT_GLSL, lightUniforms, clamp } from './gfx.js';

// ---------------------------------------------------------------- faces
// Shapes live in a [-1, 1] square. Eyes are drawn for the right side and mirrored.
const C = (x, y, r, sy = 1) => ({ x, y, r, sy });
const zig = (w, y, h, n, tooth, bend = 0) => {
    // A smile made of zigzag teeth: top edge then bottom edge.
    const top = [], bot = [];
    for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1;
        const cy = y + u * u * bend;
        const taper = 1 - Math.abs(u) ** 3;
        top.push([u * w, cy + h * taper * (i % 2 ? 1 - tooth : 1)]);
        bot.push([u * w, cy - h * taper * (i % 2 ? 1 : 1 - tooth)]);
    }
    return top.concat(bot.reverse());
};
const grin = (w, y, h, bend, n = 14) => {
    const top = [], bot = [];
    for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1;
        top.push([u * w, y + u * u * bend + h * 0.35 * (1 - u * u)]);
        bot.push([u * w, y + u * u * bend * 0.75 - h * (1 - u * u)]);
    }
    return top.concat(bot.reverse());
};
const box = (x, y, w, h) => [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]];
const tri = (x, y, w, h) => [[x - w, y - h], [x + w, y - h], [x, y + h]];

export const FACES = [
    { e: [[[0.14, 0.06], [0.56, 0.06], [0.34, 0.42]]], n: [tri(0, -0.03, 0.09, 0.08)], m: [zig(0.6, -0.34, 0.14, 8, 0.75, 0.16)] },
    { e: [[[0.12, 0.08], [0.5, 0.05], [0.6, 0.4], [0.3, 0.27]]], n: [tri(0, -0.03, 0.08, 0.07)], m: [zig(0.58, -0.36, 0.17, 10, 0.9, 0.18)] },
    { e: [C(0.33, 0.2, 0.17, 1.15)], n: [C(0, -0.03, 0.065)], m: [grin(0.56, -0.26, 0.2, 0.18)], ms: [box(-0.2, -0.2, 0.06, 0.09), box(0.2, -0.2, 0.06, 0.09), box(0, -0.48, 0.07, 0.09)] },
    { e: [C(0.34, 0.2, 0.19)], es: [C(0.34, 0.32, 0.17)], n: [tri(0, -0.03, 0.07, 0.06)], m: [grin(0.52, -0.27, 0.16, 0.22)], ms: [] },
    { e: [[[0.13, 0.04], [0.55, 0.12], [0.52, 0.26], [0.13, 0.2]]], n: [box(0, -0.03, 0.06, 0.055)], m: [box(0, -0.35, 0.46, 0.12)], ms: [box(-0.28, -0.26, 0.055, 0.08), box(0, -0.26, 0.055, 0.08), box(0.28, -0.26, 0.055, 0.08), box(-0.14, -0.45, 0.055, 0.08), box(0.14, -0.45, 0.055, 0.08)] },
    { e: [C(0.32, 0.2, 0.2)], es: [C(0.38, 0.24, 0.075)], n: [C(0, -0.02, 0.05)], m: [C(0, -0.36, 0.17, 1)], ms: [box(0, -0.2, 0.06, 0.08)] },
    { e: [[[0.1, 0.12], [0.34, 0.02], [0.6, 0.36], [0.36, 0.24], [0.28, 0.4]]], n: [tri(0.0, -0.05, 0.07, 0.09)], m: [grin(0.62, -0.28, 0.22, 0.24)], ms: [tri(-0.3, -0.34, 0.05, 0.12).map(([x, y]) => [x, -0.5 - y + 0.0]), tri(0.3, -0.34, 0.05, 0.12).map(([x, y]) => [x, -0.5 - y])] },
    { e: [[[0.33, 0.44], [0.4, 0.28], [0.56, 0.26], [0.44, 0.15], [0.48, 0.0], [0.33, 0.09], [0.18, 0.0], [0.22, 0.15], [0.1, 0.26], [0.26, 0.28]]], n: [C(0, -0.06, 0.055)], m: [zig(0.5, -0.36, 0.13, 6, 0.6, 0.2)] },
    // Tougher kinds
    { e: [[[0.1, 0.05], [0.58, 0.0], [0.62, 0.17], [0.12, 0.22]]], n: [tri(0, -0.05, 0.1, 0.07)], m: [zig(0.66, -0.36, 0.2, 12, 1.0, 0.1)] },
    { e: [C(0.3, 0.2, 0.15, 1.5)], n: [C(0, -0.08, 0.045, 1.4)], m: [C(0, -0.38, 0.13, 1.5)] },
    // Bosses: librarian, count, king, moon
    { e: [C(0.35, 0.19, 0.2)], es: [box(0.35, 0.37, 0.24, 0.12), C(0.31, 0.16, 0.06)], n: [tri(0, -0.03, 0.07, 0.08)], m: [C(0, -0.36, 0.14, 1.1)], ms: [] },
    { e: [[[0.1, 0.06], [0.42, 0.0], [0.62, 0.34], [0.34, 0.2]]], n: [C(-0.05, -0.05, 0.03), C(0.05, -0.05, 0.03)], m: [grin(0.56, -0.24, 0.24, 0.16)], ms: [[[-0.27, -0.15], [-0.13, -0.15], [-0.2, -0.42]], [[0.13, -0.15], [0.27, -0.15], [0.2, -0.42]]] },
    { e: [[[0.08, 0.07], [0.6, 0.02], [0.64, 0.4], [0.36, 0.3]]], es: [C(0.36, 0.15, 0.06)], n: [tri(0, -0.05, 0.12, 0.09)], m: [zig(0.72, -0.37, 0.22, 12, 1.05, 0.14)] },
    { e: [C(0.33, 0.17, 0.2, 1.1)], es: [C(0.38, 0.13, 0.085)], n: [C(0, -0.05, 0.06, 0.8)], m: [grin(0.7, -0.24, 0.28, 0.26)], ms: [box(-0.36, -0.13, 0.08, 0.1), box(-0.12, -0.17, 0.08, 0.1), box(0.12, -0.17, 0.08, 0.1), box(0.36, -0.13, 0.08, 0.1), box(-0.24, -0.5, 0.08, 0.1), box(0, -0.54, 0.08, 0.1), box(0.24, -0.5, 0.08, 0.1)] },
    // Title pumpkin
    { e: [[[0.11, 0.05], [0.58, 0.02], [0.46, 0.46]]], n: [tri(0, -0.05, 0.1, 0.1)], m: [zig(0.7, -0.33, 0.21, 10, 0.85, 0.24)] },
    // Splitter
    { e: [C(0.34, 0.18, 0.19, 0.8)], es: [box(0.34, 0.32, 0.22, 0.08)], n: [box(0, -0.05, 0.09, 0.05)], m: [zig(0.68, -0.36, 0.16, 14, 1.0, 0.05)] },
    // The boss roster, in the order of the names below
    { e: [C(0.33, 0.17, 0.18)], es: [box(0.33, 0.34, 0.24, 0.07)], n: [C(-0.05, -0.05, 0.05), C(0.05, -0.05, 0.05)], m: [grin(0.6, -0.24, 0.26, 0.2)], ms: [box(-0.3, -0.16, 0.012, 0.2), box(-0.1, -0.16, 0.012, 0.3), box(0.1, -0.16, 0.012, 0.3), box(0.3, -0.16, 0.012, 0.2), box(0, -0.31, 0.5, 0.012)] }, // leboss
    { e: [C(0.35, 0.2, 0.13, 1.2)], es: [[[0.1, 0.42], [0.66, 0.28], [0.66, 0.5], [0.1, 0.5]]], n: [C(-0.12, -0.03, 0.06, 1.3), C(0.12, -0.03, 0.06, 1.3)], m: [grin(0.62, -0.32, 0.18, 0.24)], ms: [box(0.2, -0.32, 0.07, 0.09)] }, // hog
    { e: [[[0.12, 0.1], [0.56, 0.04], [0.6, 0.24], [0.34, 0.24]]], n: [box(0, -0.05, 0.12, 0.05), C(0, -0.02, 0.07)], m: [box(0, -0.36, 0.42, 0.11)], ms: [box(-0.2, -0.3, 0.06, 0.09), box(-0.05, -0.3, 0.06, 0.09), box(0.24, -0.3, 0.06, 0.09), box(0.02, -0.44, 0.06, 0.07)] }, // pieson
    { e: [[[0.1, 0.12], [0.34, 0.02], [0.62, 0.2], [0.4, 0.34]]], es: [C(0.37, 0.18, 0.045, 3)], n: [tri(-0.08, -0.06, 0.04, 0.05), tri(0.08, -0.06, 0.04, 0.05)], m: [zig(0.78, -0.34, 0.24, 16, 1.0, 0.1)] }, // zilla
    { e: [C(0.33, 0.14, 0.19, 0.75)], es: [box(0.33, 0.25, 0.26, 0.1)], n: [C(-0.05, -0.08, 0.05), C(0.05, -0.08, 0.05), tri(0, -0.03, 0.05, 0.1)], m: [[[-0.4, -0.4], [-0.1, -0.3], [0.36, -0.28], [0.44, -0.2], [0.42, -0.34], [0.1, -0.42], [-0.3, -0.48]]] }, // don
    { e: [C(0.33, 0.2, 0.18, 0.9)], es: [C(0.24, 0.32, 0.16)], n: [[[-0.06, 0.06], [0.05, 0.06], [0.16, -0.16], [-0.04, -0.12]]], m: [grin(0.6, -0.3, 0.2, 0.3)], ms: [tri(-0.22, -0.26, 0.06, 0.09), box(0.18, -0.44, 0.07, 0.08)] }, // hazel
    { e: [C(0.34, 0.2, 0.17)], es: [C(0.4, 0.24, 0.06)], n: [C(0, -0.04, 0.04)], m: [[[-0.3, -0.36], [0.1, -0.38], [0.42, -0.2], [0.46, -0.26], [0.2, -0.46], [-0.24, -0.46]]] }, // spice
    { e: [[[0.33, 0.44], [0.4, 0.28], [0.56, 0.26], [0.44, 0.15], [0.48, 0.0], [0.33, 0.09], [0.18, 0.0], [0.22, 0.15], [0.1, 0.26], [0.26, 0.28]]], n: [tri(0, -0.05, 0.06, 0.06)], m: [grin(0.5, -0.24, 0.3, 0.1)], ms: [C(0, -0.52, 0.17, 0.8)] }, // rocker
    { e: [[[0.12, 0.38], [0.2, 0.44], [0.34, 0.28], [0.48, 0.44], [0.56, 0.38], [0.41, 0.21], [0.56, 0.05], [0.48, -0.02], [0.34, 0.14], [0.2, -0.02], [0.12, 0.05], [0.27, 0.21]]], n: [C(0, -0.06, 0.05)], m: [C(0, -0.36, 0.2, 0.9)], ms: [] }, // drummer
    { e: [[[0.1, 0.4], [0.6, 0.4], [0.6, 0.3], [0.52, 0.3], [0.52, 0.02], [0.43, 0.02], [0.43, 0.3], [0.3, 0.3], [0.25, 0.02], [0.16, 0.02], [0.21, 0.3], [0.1, 0.3]]], n: [C(0, -0.08, 0.06)], m: [grin(0.56, -0.28, 0.18, 0.2)] }, // pi
    { e: [C(0.34, 0.2, 0.17)], es: [box(0.34, 0.34, 0.22, 0.06)], n: [tri(0, -0.04, 0.09, 0.08)], m: [zig(0.62, -0.32, 0.17, 6, 0.4, 0.26)], ms: [box(0.1, -0.24, 0.05, 0.1), box(-0.24, -0.4, 0.05, 0.08)] }, // buckler
    { e: [C(0.27, 0.14, 0.14)], es: [box(0.3, 0.26, 0.3, 0.05)], n: [C(-0.12, -0.08, 0.075, 0.8), C(0.12, -0.08, 0.075, 0.8)], m: [C(0, -0.4, 0.44, 0.45)], ms: [tri(-0.26, -0.26, 0.07, -0.1), tri(0.26, -0.26, 0.07, -0.1), box(0, -0.6, 0.3, 0.05)] }, // kong
    { e: [C(0.34, 0.17, 0.16, 1.15), [[0.42, 0.3], [0.6, 0.46], [0.5, 0.27]], [[0.3, 0.33], [0.36, 0.52], [0.4, 0.32]], [[0.47, 0.22], [0.68, 0.3], [0.5, 0.16]]], n: [C(0, -0.05, 0.035)], m: [C(-0.09, -0.32, 0.11), C(0.09, -0.32, 0.11), [[-0.19, -0.35], [0.19, -0.35], [0, -0.54]]] }, // cinderella
    { e: [box(0.34, 0.2, 0.16, 0.16)], es: [box(0.42, 0.28, 0.08, 0.08)], n: [box(0, -0.04, 0.06, 0.06)], m: [box(0, -0.42, 0.42, 0.07), box(-0.42, -0.3, 0.08, 0.07), box(0.42, -0.3, 0.08, 0.07)] }, // controller
    { e: [C(0.62, 0.36, 0.09), C(0.7, 0.12, 0.06)], n: [C(0, -0.22, 0.04)], m: [zig(0.56, -0.5, 0.12, 12, 1.0, 0.12)] }, // overseer
    { e: [[[0.12, 0.08], [0.56, 0.02], [0.6, 0.26], [0.2, 0.26]]], n: [tri(0, -0.1, 0.08, 0.08)], m: [box(-0.2, -0.38, 0.035, 0.13), box(-0.1, -0.38, 0.035, 0.16), box(0, -0.38, 0.035, 0.18), box(0.1, -0.38, 0.035, 0.16), box(0.2, -0.38, 0.035, 0.13)] }, // darth
    { e: [box(0.34, 0.2, 0.2, 0.09)], n: [C(0, -0.02, 0.06)], m: [box(0, -0.26, 0.5, 0.04), box(0, -0.38, 0.44, 0.04), box(0, -0.5, 0.36, 0.04)] }, // dalek
    { e: [C(0.32, 0.2, 0.13, 1.7)], n: [C(0, -0.05, 0.05, 1.5)], m: [grin(0.74, -0.2, 0.36, 0.2)], ms: [C(-0.36, -0.3, 0.045, 1.6), C(0, -0.4, 0.045, 1.6), C(0.36, -0.3, 0.045, 1.6), C(-0.18, -0.24, 0.045, 1.6), C(0.18, -0.24, 0.045, 1.6)] }, // melon
    { e: [C(0.26, 0.24, 0.115), C(0.44, 0.24, 0.115), [[0.155, 0.2], [0.545, 0.2], [0.35, -0.02]]], n: [C(0, -0.06, 0.045)], m: [grin(0.56, -0.22, 0.3, 0.16)], ms: [box(0, -0.2, 0.44, 0.045)] }, // arella
];
export const FACE = { librarian: 10, count: 11, king: 12, moon: 13, title: 14, splitter: 15 };
['leboss', 'hog', 'pieson', 'zilla', 'don', 'hazel', 'spice', 'rocker', 'drummer', 'pi', 'buckler', 'kong', 'cinderella', 'controller', 'overseer', 'darth', 'dalek', 'melon', 'arella'].forEach((k, i) => { FACE[k] = 16 + i; });

function sdPoly(P, x, y) {
    let d = 1e9, s = 1;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1];
        const wx = x - P[i][0], wy = y - P[i][1];
        const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
        const bx = wx - ex * t, by = wy - ey * t;
        d = Math.min(d, bx * bx + by * by);
        const c1 = y >= P[i][1], c2 = y < P[j][1], c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
}
const sdShape = (S, x, y) => (Array.isArray(S) ? sdPoly(S, x, y) : Math.hypot(x - S.x, (y - S.y) / S.sy) - S.r);
function sdFeature(add, sub, x, y) {
    let d = 9;
    for (const s of add) d = Math.min(d, sdShape(s, x, y));
    if (sub) for (const s of sub) d = Math.max(d, -sdShape(s, x, y));
    return d;
}
function faceAtlas() {
    const S = 104, W = S * 6;
    const data = new Uint8Array(W * W * 4);
    const enc = (d) => clamp(d + 0.5, 0, 1) * 255;
    FACES.forEach((f, k) => {
        const ox = (k % 6) * S, oy = ((k / 6) | 0) * S;
        for (let j = 0; j < S; j++) {
            for (let i = 0; i < S; i++) {
                const x = ((i + 0.5) / S) * 2 - 1, y = ((j + 0.5) / S) * 2 - 1;
                const o = ((oy + j) * W + ox + i) * 4;
                data[o] = enc(sdFeature(f.e, f.es, Math.abs(x), y));
                data[o + 1] = enc(sdFeature(f.n, null, x, y));
                data[o + 2] = enc(sdFeature(f.m, f.ms, x, y));
                data[o + 3] = 255;
            }
        }
    });
    const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
}

// ---------------------------------------------------------------- geometry
export function pumpkinGeometry(seg, rings, lobes = 10, stem = true) {
    const pos = [], part = [], rib = [], idx = [];
    for (let i = 0; i <= rings; i++) {
        const ph = (i / rings) * Math.PI;
        const sp = Math.sin(ph), cp = Math.cos(ph);
        for (let j = 0; j <= seg; j++) {
            const th = (j / seg) * Math.PI * 2;
            const lob = Math.pow(Math.abs(Math.sin((lobes * th) / 2)), 0.65);
            const r = Math.pow(sp, 0.86) * (1 - 0.13 * (1 - lob) * (0.35 + 0.65 * sp));
            const dim = Math.exp(-(sp * sp) / 0.09) * (cp > 0 ? 0.24 : 0.12);
            pos.push(Math.cos(th) * r, cp * 0.82 - Math.sign(cp) * dim, Math.sin(th) * r);
            part.push(0);
            rib.push(lob);
        }
    }
    const W = seg + 1;
    for (let i = 0; i < rings; i++) {
        for (let j = 0; j < seg; j++) {
            const a = i * W + j;
            idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
        }
    }
    if (stem) {
        const base = pos.length / 3, sides = 6, steps = 4;
        for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const rad = i === 0 ? 0.2 : 0.13 - 0.03 * u + (i === steps ? 0.02 : 0);
            for (let j = 0; j <= sides; j++) {
                const a = (j / sides) * Math.PI * 2;
                pos.push(Math.cos(a) * rad + 0.2 * u * u, 0.52 + u * 0.5, Math.sin(a) * rad + 0.05 * u);
                part.push(1); rib.push(j % 2 ? 0.55 : 1);
            }
        }
        for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) {
            const a = base + i * (sides + 1) + j, b = a + sides + 1;
            idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
        const tip = pos.length / 3, last = base + steps * (sides + 1);
        pos.push(0.2, 1.03, 0.05); part.push(1); rib.push(1.5);
        for (let j = 0; j < sides; j++) idx.push(last + j, tip, last + j + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    g.setAttribute('aRib', new THREE.Float32BufferAttribute(rib, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Weld the seam.
    const N = g.attributes.normal;
    for (let i = 0; i <= rings; i++) {
        const a = i * W, b = a + seg;
        const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b);
        const l = Math.hypot(x, y, z) || 1;
        N.setXYZ(a, x / l, y / l, z / l);
        N.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
}

// ---------------------------------------------------------------- shader
const VERT = /* glsl */ `
attribute float aPart, aRib;
attribute vec4 iCarve, iA; // carve: eyeL eyeR nose mouth | iA: face, flash, glow, seed
attribute vec4 iSkin;      // rgb, iron
attribute vec2 iB;         // ghost, crack
varying vec3 vN, vW, vO, vV;
varying vec4 vCarve, vA, vSkin; varying vec2 vB; varying vec2 vP;
void main(){
    mat4 M = modelMatrix * instanceMatrix;
    mat3 R = mat3(M);
    vec4 w = M * vec4(position, 1.);
    vW = w.xyz; vO = position;
    vN = R * normal;
    vec3 V = cameraPosition - w.xyz;
    vV = V * R;
    vCarve = iCarve; vA = iA; vSkin = iSkin; vB = iB; vP = vec2(aPart, aRib);
    gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
varying vec3 vN, vW, vO, vV;
varying vec4 vCarve, vA, vSkin; varying vec2 vB; varying vec2 vP;
uniform sampler2D tFace, uNoise; uniform float uInk;
${LIGHT_GLSL}
// Returns signed distances: eyes, nose, mouth, already wiped by the carving progress.
vec3 holes(vec2 p, out float hot) {
    float fi = floor(vA.x + .5);
    vec2 c = vec2(mod(fi, 6.), floor(fi / 6. + .01));
    vec3 d = texture2D(tFace, (c + clamp(p * .5 + .5, .01, .99)) / 6.).rgb - .5;
    float cl = p.x < 0. ? vCarve.x : vCarve.y;
    vec3 k = vec3(cl, vCarve.z, vCarve.w);
    vec3 s = vec3((p.x - sign(p.x) * .35) / .32 + (p.y - .2) * .8, -(p.y + .04) / .2, -p.x / .76 + p.y * .25);
    vec3 w = s - mix(vec3(-1.4), vec3(1.4), k);
    vec3 live = step(vec3(.001), k) * step(k, vec3(.995));
    vec3 near = exp(-abs(w) * vec3(7., 6., 14.)) * live * smoothstep(.06, -.01, d);
    hot = max(near.x, max(near.y, near.z));
    return max(d, w * vec3(.3, .2, .6));
}
void main(){
    if (vW.y < -.02) discard;
    float ghost = vB.x;
    if (ghost > .01) {
        float dth = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
        if (dth < ghost) discard;
    }
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vW);
    vec3 vo = normalize(vV);
    float kd = dot(n, normalize(vec3(-.45, .7, .55)));
    vec3 light = uKey * (.2 + 1.0 * pow(.5 + .5 * kd, 2.)) + dynLight(vW, n);
    // Your lantern picks them out of the dark as they come.
    float close = smoothstep(-24., -3., vW.z);
    light += vec3(1., .62, .26) * close * close * (.3 + uBat.w * .35) * (.25 + .75 * max(0., dot(n, normalize(uBat.xyz + vec3(0., 0., 5.) - vW))));
    float lum = max(max(vCarve.x, vCarve.y), max(vCarve.z, vCarve.w));
    float all = dot(vCarve, vec4(.25));
    float fl = .88 + .12 * sin(uTime * 11. + vA.w * 40.) * sin(uTime * 7.3 + vA.w * 17.);
    vec3 col;
    float rimK = pow(1. - max(0., dot(n, v)), 2.1) * smoothstep(-.4, .7, n.y - n.z * .35);
    if (vP.x > .5) {
        col = mix(vec3(.2, .3, .1), vec3(.55, .52, .25), clamp(vP.y - .5, 0., 1.)) * light * 1.2 + uMoonCol * rimK * .7;
    } else {
        float rib = vP.y;
        float nz = texture2D(uNoise, vec2(atan(vO.x, vO.z) * .3, vO.y * .25) + vA.w).g;
        vec3 skin = vSkin.rgb * mix(.42, 1.06, smoothstep(0., .95, rib)) * (.86 + .3 * nz);
        // Iron bands
        float iron = vSkin.a;
        float band = 0.;
        if (iron > .01) {
            band = step(abs(abs(vO.y) - .33), .11) * step(.02, iron);
            float rivet = smoothstep(.05, .03, length(vec2(fract(atan(vO.x, vO.z) * 1.6) - .5, (abs(vO.y) - .33) * 3.2)) );
            vec3 steel = mix(vec3(.28, .3, .38), vec3(.62, .66, .78), pow(max(0., dot(reflect(-v, n), normalize(vec3(-.3, .8, .4)))), 6.));
            skin = mix(skin * .75, steel + rivet * .25, band);
        }
        col = skin * min(light, vec3(1.02));
        col += uMoonCol * rimK * (.5 + .5 * rib) * (.85 + band);
        // Light bleeding through the flesh of a lit pumpkin
        float back = all * fl * (.35 + vA.z);
        col += vSkin.rgb * vec3(1., .62, .34) * back * (.03 + .17 * smoothstep(.1, .9, rib)) * (1. - band);
        if (uInk > .01 && vO.z > .12) { // a boss wears its face before you cut it: hollows with a faint warm edge
            float fi = floor(vA.x + .5);
            vec3 d = texture2D(tFace, (vec2(mod(fi, 6.), floor(fi / 6. + .01)) + clamp(vO.xy * .5 + .5, .01, .99)) / 6.).rgb - .5;
            float q = min(d.x, min(d.y, d.z)), live = uInk * (1. - ghost);
            col = mix(col, col * .2, smoothstep(.012, -.012, q) * live * .9);
            col += vec3(1., .58, .22) * smoothstep(.028, .0, abs(q)) * live * .42;
        }
        if (vO.z > .12 && lum > .001) {
            float hot;
            vec2 p = vO.xy;
            vec3 h = holes(p, hot);
            float d = min(h.x, min(h.y, h.z));
            float edge = smoothstep(.05, .0, d);
            col = mix(col, vec3(1., .6, .24) * (.3 + .6 * all) * vSkin.rgb * 1.2, edge * .75);
            if (d < 0.) {
                float hot2;
                vec2 q = p - vo.xy / max(vo.z, .35) * .17;
                vec3 h2 = holes(q, hot2);
                float d2 = min(h2.x, min(h2.y, h2.z));
                float r = length((q - vec2(0., -.22)) * vec2(.8, 1.));
                float wob = texture2D(uNoise, q * .35 + vec2(vA.w, -uTime * .35)).r;
                float core = clamp(1.25 - r * 1.05 + (wob - .5) * .7, 0., 1.4) * fl;
                vec3 fire = mix(vec3(1., .2, .015), vec3(1., .72, .16), smoothstep(.15, .85, core));
                fire = mix(fire, vec3(1., .95, .7), smoothstep(.85, 1.3, core)) * (1.05 + vA.z * 1.1);
                vec3 wall = mix(vec3(1., .74, .36), vec3(.95, .42, .1), clamp(d2 * 7., 0., 1.)) * (.75 + .35 * fl);
                col = mix(fire, wall, smoothstep(-.012, .012, d2));
            }
            col += vec3(1., .85, .5) * hot * 3.2;
        }
        // Death cracks for bosses
        if (vB.y > .001) {
            float cr = texture2D(uNoise, vec2(atan(vO.x, vO.z) * .22, vO.y * .3) + vA.w).g;
            float line = smoothstep(.05 + vB.y * .13, .0, cr - .02);
            col = mix(col, vec3(1., .82, .45) * 3., line * smoothstep(0., .25, vB.y));
        }
    }
    col = mix(col, uFogCol, clamp((-vW.z - 12.) * .021, 0., .76)); // far ones are shapes in the mist
    col += vec3(1., .82, .6) * vA.y;
    if (ghost > .01 && vB.y > -.5) col += vec3(.35, .55, .75) * ghost * .6; // phantoms glow; things merely fading past you do not
    gl_FragColor = vec4(col, 1.);
}`;

let atlas = null;
export class PumpkinBatch {
    constructor(parent, geo, max) {
        atlas = atlas || faceAtlas();
        const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
        this.max = max;
        this.carve = mk(4); this.a = mk(4); this.skin = mk(4); this.b = mk(2);
        geo.setAttribute('iCarve', this.carve);
        geo.setAttribute('iA', this.a);
        geo.setAttribute('iSkin', this.skin);
        geo.setAttribute('iB', this.b);
        this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
            uniforms: { ...lightUniforms(), tFace: { value: atlas }, uInk: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG,
        }), max);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.n = 0;
        this.o = new THREE.Object3D();
        parent.add(this.mesh);
    }
    ink(v) { this.mesh.material.uniforms.uInk.value = v; }
    begin() { this.n = 0; }
    add(x, y, z, sx, sy, sz, rx, ry, rz, carve, face, flash, glow, seed, col, iron = 0, ghost = 0, crack = 0) {
        if (this.n >= this.max) return;
        const i = this.n++, o = this.o;
        o.position.set(x, y, z);
        o.rotation.set(rx, ry, rz);
        o.scale.set(sx, sy, sz);
        o.updateMatrix();
        o.matrix.toArray(this.mesh.instanceMatrix.array, i * 16);
        const c = this.carve.array, a = this.a.array, s = this.skin.array, k = i * 4;
        c[k] = carve[0]; c[k + 1] = carve[1]; c[k + 2] = carve[2]; c[k + 3] = carve[3];
        a[k] = face; a[k + 1] = flash; a[k + 2] = glow; a[k + 3] = seed;
        s[k] = col[0]; s[k + 1] = col[1]; s[k + 2] = col[2]; s[k + 3] = iron;
        this.b.array[i * 2] = ghost; this.b.array[i * 2 + 1] = crack;
    }
    end() {
        this.mesh.count = this.n;
        this.mesh.visible = this.n > 0;
        if (!this.n) return;
        this.mesh.instanceMatrix.needsUpdate = true;
        this.carve.needsUpdate = this.a.needsUpdate = this.skin.needsUpdate = this.b.needsUpdate = true;
    }
}
