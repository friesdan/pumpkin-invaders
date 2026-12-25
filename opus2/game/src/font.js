// Knife-cut lettering. Every glyph is a handful of straight slashes on a 4x6 grid,
// each drawn as a tapering wedge, so all the big text in the game looks carved.
const G = {
    A: '0620 2046 1434', B: '0006 0032 3203 0345 4506', C: '4110 1003 0316 1645', D: '0006 0043 4306', E: '0006 0040 0333 0646',
    F: '0006 0040 0333', G: '4110 1003 0316 1645 4543 4323', H: '0006 4046 0343', I: '0006', J: '3034 3416 1604', K: '0006 4003 0346',
    L: '0006 0646', M: '0600 0023 2340 4046', N: '0600 0046 4640', O: '2003 0326 2643 4320', P: '0006 0042 4204', Q: '2003 0326 2643 4320 2446',
    R: '0006 0042 4203 0346', S: '4002 0244 4406', T: '0040 2026', U: '0004 0426 2644 4440', V: '0026 2640', W: '0016 1623 2336 3640',
    X: '0046 4006', Y: '0023 4023 2326', Z: '0040 4006 0646',
    0: '2003 0326 2643 4320', 1: '0220 2026', 2: '0120 2042 4206 0646', 3: '0040 4013 1344 4406', 4: '3036 3004 0444', 5: '4000 0003 0344 4406',
    6: '3003 0326 2644 4403', 7: '0040 4016', 8: '2042 4204 0426 2644 4402 0220', 9: '1643 4320 2002 0243',
    '!': '1014 1516', "'": '1012', '-': '0343', ':': '1213 1415', '.': '1516', ',': '1506', 'x': '0246 4206', '+': '0343 2125', '/': '4006', '?': '0130 3023 2324 2526',
};
const NARROW = { I: 0.6, "'": 1.6, '!': 1.6, ':': 1.6, '.': 1.6, ',': 1.6, 1: 2.4, ' ': 2.2 };

function slash(x1, y1, x2, y2, w) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1;
    const ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
    const o = 0.34;
    const ax = x1 - ux * o, ay = y1 - uy * o, bx = x2 + ux * o * 1.25, by = y2 + uy * o * 1.25;
    const p = (t, k) => `${(ax + (bx - ax) * t + nx * k * w).toFixed(2)} ${(ay + (by - ay) * t + ny * k * w).toFixed(2)}`;
    return `M${p(0, 0.18)}L${p(0.2, 0.5)}L${p(0.62, 0.42)}L${p(1, 0)}L${p(0.62, -0.42)}L${p(0.16, -0.5)}Z`;
}

// Returns an <svg> string. weight = stroke thickness; animate staggers the cuts.
export function cut(text, { weight = 1.05, animate = 0, cls = '', gap = 1.5 } = {}) {
    let x = 0.6, d = '', out = '', k = 0;
    for (const ch of String(text)) {
        const g = G[ch] || G[ch.toUpperCase()];
        if (g) {
            for (const s of g.split(' ')) {
                const path = slash(x + +s[0], +s[1], x + +s[2], +s[3], weight);
                if (animate) out += `<path style="animation-delay:${(k++ * animate).toFixed(3)}s" d="${path}"/>`;
                else d += path;
            }
        }
        const wid = NARROW[ch] ?? NARROW[ch.toUpperCase()] ?? 4;
        x += (ch === "'" || ch === '!' || ch === ':' || ch === '.' ? 2 : wid) + gap;
    }
    const w = (x - gap + 0.6).toFixed(2);
    return `<svg class="cut ${cls}" style="aspect-ratio:${w}/7.4" viewBox="0 -0.7 ${w} 7.4" role="img" aria-label="${String(text).replace(/"/g, '')}" preserveAspectRatio="xMidYMid meet">${animate ? out : `<path d="${d}"/>`}</svg>`;
}
