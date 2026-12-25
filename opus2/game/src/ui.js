// DOM overlay: crisp text, safe areas, buttons. The canvas never draws words.
import * as THREE from 'three';
import { cut } from './font.js';

const $ = (id) => document.getElementById(id);
const BAT = '<svg viewBox="0 0 40 22"><path d="M20 21c-2-1-3-3-3-5-3-1-5-1-7 1-1-3-4-5-9-5C4 7 8 3 13 2c1 2 2 3 4 4l0-5 2 2h2l2-2 0 5c2-1 3-2 4-4 5 1 9 5 12 10-5 0-8 2-9 5-2-2-4-2-7-1 0 2-1 4-3 5z"/></svg>';
export const POWER = {
    laser: ['MOONBEAM', '#35e0ff'], clone: ['WINGMEN', '#b06bff'], shield: ['SHIELD', '#4dff8f'], rapid: ['RAPID KNIVES', '#ffd23a'],
    pierce: ['CLEAVER', '#ff4f8b'], wild: ['WILDFIRE', '#ff7a1f'], life: ['EXTRA BAT', '#ff3b4e'],
};
// Six hours a night, each with its own boss: 8 PM, 10 PM, midnight, 2 AM, 4 AM and 5 AM, when the moon comes down.
export const HOURS = 6;
export const clock = (level) => {
    const n = (level - 1) % HOURS, h = [8, 10, 12, 2, 4, 5][n];
    return { h, n, label: `${h} ${n < 2 ? 'PM' : 'AM'}`, night: Math.floor((level - 1) / HOURS) + 1 };
};

export class UI {
    constructor(gfx) {
        this.gfx = gfx;
        this.root = $('ui');
        this.cache = {};
        this.v = new THREE.Vector3();
        this.pops = Array.from({ length: 9 }, () => { const d = document.createElement('div'); d.className = 'pop'; $('pops').appendChild(d); return d; });
        this.popI = 0;
        this.chips = {};
    }
    set(key, val, fn) { if (this.cache[key] !== val) { this.cache[key] = val; fn(val); } }
    mode(m) { this.set('mode', m, (v) => { document.body.dataset.mode = v; }); }

    hud(g) {
        this.set('score', g.score, (v) => { $('score').innerHTML = cut(v, { weight: 1.15 }); });
        this.set('mult', g.mult, (v) => { const m = $('mult'); m.innerHTML = v > 1 ? cut('x' + v, { weight: 1.2 }) : ''; m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); });
        this.set('lives', g.lives, (v) => { $('lives').innerHTML = BAT.repeat(Math.max(0, Math.min(6, v))); });
        this.set('hour', g.day.on ? 'DAY' : clock(g.level).label, (v) => { $('hour').innerHTML = cut(v, { weight: 1.1 }); });
        const ch = Math.round(g.charge / 2) * 2;
        this.set('charge', ch, (v) => { $('lantern').style.setProperty('--f', v + '%'); $('lantern').classList.toggle('full', v >= 100); });
        this.set('combo', Math.ceil((g.comboT / g.comboMax) * 20), (v) => { $('combo').style.transform = `scaleX(${Math.max(0, v / 20)})`; });
        for (const k in g.power) {
            const f = Math.ceil((g.power[k].t / g.power[k].max) * 24) / 24;
            this.set('p' + k, f, (v) => {
                let c = this.chips[k];
                if (!c) {
                    c = this.chips[k] = document.createElement('div');
                    c.className = 'chip'; c.style.setProperty('--c', POWER[k][1]);
                    c.innerHTML = `<b>${POWER[k][0]}</b><i></i>`;
                    $('chips').appendChild(c);
                }
                c.style.display = v > 0 ? '' : 'none';
                c.lastChild.style.transform = `scaleX(${v})`;
            });
        }
        const b = g.boss;
        this.set('bossOn', !!(b && b.showBar), (v) => $('boss').classList.toggle('on', v));
        if (b && b.showBar) this.set('bossHp', Math.ceil(b.hpFrac * 100), (v) => { $('bossbar').style.transform = `scaleX(${v / 100})`; });
    }
    bossName(n) { $('bossname').textContent = n; }

    banner(big, small, dur = 1.9, cls = '') {
        const b = $('banner');
        b.className = ''; void b.offsetWidth;
        b.innerHTML = cut(big, { animate: 0.028, weight: 1.15 }) + (small ? `<p>${small}</p>` : '');
        b.className = 'show ' + cls;
        clearTimeout(this.bT);
        this.bT = setTimeout(() => { b.className = 'hide'; }, dur * 1000);
    }
    noBanner() { clearTimeout(this.bT); $('banner').className = ''; $('say').className = ''; $('hint').className = ''; }
    hint(t, dur = 3) {
        const h = $('hint');
        h.textContent = t; h.className = 'show';
        clearTimeout(this.hT);
        this.hT = setTimeout(() => { h.className = ''; }, dur * 1000);
    }
    say(text, x, y, z = 0) { // boss speech bubble
        const s = $('say'), p = this.project(x, y, z);
        s.textContent = text; s.className = ''; void s.offsetWidth; s.className = 'show';
        s.style.left = Math.max(90, Math.min(window.innerWidth - 90, p.x)) + 'px'; s.style.top = Math.max($('boss').offsetTop + $('boss').offsetHeight + s.offsetHeight / 2 + 8, p.y) + 'px'; // never over the boss's name
        clearTimeout(this.sT);
        this.sT = setTimeout(() => { s.className = ''; }, 1700);
    }
    project(x, y, z) {
        this.v.set(x, y, z).project(this.gfx.camera);
        return { x: (this.v.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - this.v.y * 0.5) * window.innerHeight };
    }
    pop(text, x, y, z = 0, color = '#ffd76a', size = 1) {
        const p = this.project(x, y, z), d = this.pops[this.popI++ % this.pops.length];
        d.className = 'pop'; void d.offsetWidth;
        d.innerHTML = cut(text, { weight: 1.25 });
        const w = Math.min(window.innerWidth * 0.44, text.length * 11 * size);
        d.style.left = Math.max(w + 6, Math.min(window.innerWidth - w - 6, p.x)) + 'px'; d.style.top = p.y + 'px';
        d.style.color = color; d.style.setProperty('--h', 22 * size + 'px');
        d.className = 'pop go';
    }
}
