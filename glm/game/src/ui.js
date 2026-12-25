// DOM interface: HUD, menus, banners, toasts and floating score text.
import { view } from './view.js';
import { fmt, clamp } from './util.js';

const $ = (id) => document.getElementById(id);
const BAT = '<svg viewBox="0 0 34 28"><path d="M17 4l3 5 12-6-4 10 5 3-9 4-7 8-7-8-9-4 5-3L2 3l12 6z"/></svg>';
const POWERS = [['laser', 'LASER', '#39d0ff'], ['clone', 'CLONES', '#b08cff'], ['rapid', 'RAPID', '#ffd23f'], ['pierce', 'PIERCE', '#ff7ad9']];
const COMBO_COL = ['#ff8a2b', '#ff8a2b', '#ffb03a', '#ffd23f', '#ffe66b', '#c6ff6b', '#5bff9d', '#5be3ff', '#8f7bff'];

export class UI {
  constructor(h) {
    this.h = h;
    this.el = {};
    for (const id of ['boot', 'bootMsg', 'hud', 'score', 'best', 'waveChip', 'lives', 'shieldBar', 'powers', 'combo', 'bossBar', 'bossName',
      'screechL', 'screechR', 'floaters', 'hint', 'banner', 'toast', 'flash', 'warn', 'title', 'titleBest', 'pause', 'gameover', 'goHead', 'goBest',
      'goScore', 'goWave', 'goCombo', 'goBestVal', 'btnPause', 'btnMute', 'btnResume', 'btnRestart', 'btnSound', 'btnQuit', 'icoSoundOn', 'icoSoundOff']) {
      this.el[id] = $(id);
    }
    const e = this.el;
    this.shieldFill = e.shieldBar.querySelector('i');
    this.bossFillEl = e.bossBar.querySelector('.bar i');
    this.maxLives = 5;
    e.lives.innerHTML = BAT.repeat(this.maxLives);
    this.lifeEls = Array.from(e.lives.children);
    this.pwEls = POWERS.map(([key, label, col]) => {
      const d = document.createElement('div');
      d.className = 'pw';
      d.style.setProperty('--pc', col);
      d.innerHTML = `<i style="width:7px;height:7px;border-radius:50%;background:${col};box-shadow:0 0 8px ${col}"></i>${label}<b><i></i></b>`;
      e.powers.appendChild(d);
      return d;
    });
    this.pwBar = this.pwEls.map((d) => d.querySelector('b i'));
    this.floatPool = [];
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('div');
      s.className = 'floater';
      s.style.opacity = '0';
      e.floaters.appendChild(s);
      this.floatPool.push(s);
    }
    this.floatIdx = 0;
    this.lastScore = -1;
    this.lastBest = -1;
    this.toastTimer = 0;

    const press = (el, fn) => {
      if (!el) return;
      el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      el.addEventListener('pointerup', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.button === 2 || ev.button === 1) return;
        fn(ev);
        if (el.blur) el.blur(); // never let SPACE re-press the last button
      });
    };
    press(e.btnPause, () => h.pause());
    press(e.btnMute, () => h.mute());
    press(e.btnResume, () => h.resume());
    press(e.btnRestart, () => h.restart());
    press(e.btnSound, () => h.mute());
    press(e.btnQuit, () => h.quit());
    press(e.screechL, (ev) => h.screech(ev));
    press(e.screechR, (ev) => h.screech(ev));
    // Whole-screen taps: title and game over. Buttons inside them stop propagation.
    for (const [el, fn] of [[e.title, () => h.start()], [e.gameover, () => h.restart()]]) {
      el.addEventListener('pointerdown', (ev) => ev.preventDefault());
      el.addEventListener('pointerup', (ev) => {
        ev.preventDefault();
        if (ev.target.closest('button')) return;
        if (ev.button === 2 || ev.button === 1) return;
        fn(ev);
      });
    }
  }

  ready() {
    this.el.boot.hidden = true;
  }
  fail(html) {
    const b = this.el.boot;
    b.hidden = false;
    b.className = 'error';
    this.el.bootMsg.innerHTML = html;
  }
  setSound(muted) {
    this.el.icoSoundOn.style.display = muted ? 'none' : '';
    this.el.icoSoundOff.style.display = muted ? '' : 'none';
    this.el.btnSound.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }
  hud(show) {
    this.el.hud.hidden = !show;
    if (!show) {
      this.comboOff();
      this.el.hint.classList.remove('on');
      this.el.bossBar.classList.remove('on');
    }
  }
  screen(name) {
    this.el.title.hidden = name !== 'title';
    this.el.pause.hidden = name !== 'pause';
    this.el.gameover.hidden = name !== 'gameover';
  }
  best(n) {
    if (n === this.lastBest) return;
    this.lastBest = n;
    this.el.best.textContent = 'BEST ' + fmt(n);
    this.el.titleBest.textContent = fmt(n);
  }
  score(n, bump) {
    if (n === this.lastScore) return;
    this.lastScore = n;
    this.el.score.textContent = fmt(n);
    if (bump) {
      this.el.score.classList.remove('bump');
      void this.el.score.offsetWidth;
      this.el.score.classList.add('bump');
    }
  }
  wave(n) {
    this.el.waveChip.textContent = n === 0 ? '' : 'WAVE ' + n;
  }
  lives(n) {
    for (let i = 0; i < this.maxLives; i++) this.lifeEls[i].classList.toggle('gone', i >= n);
  }
  shield(f, low) {
    this.shieldFill.style.transform = `scaleX(${clamp(f, 0, 1).toFixed(3)})`;
    this.shieldFill.style.filter = low ? 'hue-rotate(120deg) saturate(1.4)' : '';
  }
  /** powers: { laser: 0..1 or 0, ... } remaining fraction. */
  powers(p) {
    POWERS.forEach(([key], i) => {
      const v = p[key] || 0;
      this.pwEls[i].classList.toggle('on', v > 0);
      if (v > 0) this.pwBar[i].style.transform = `scaleX(${v.toFixed(3)})`;
    });
  }
  combo(n) {
    const el = this.el.combo;
    el.querySelector('.n').textContent = '×' + n;
    const col = COMBO_COL[clamp(n - 2, 0, COMBO_COL.length - 1)];
    el.style.setProperty('--cc', col);
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }
  comboOff() {
    this.el.combo.classList.remove('on');
  }
  boss(name, f) {
    this.el.bossBar.hidden = false;
    this.el.bossName.textContent = name;
    this.bossFillEl.style.transform = `scaleX(${clamp(f, 0, 1).toFixed(3)})`;
    this.el.bossBar.classList.add('on');
  }
  bossOff() {
    this.el.bossBar.classList.remove('on');
    setTimeout(() => {
      if (!this.el.bossBar.classList.contains('on')) this.el.bossBar.hidden = true;
    }, 450);
  }
  banner(big, small) {
    const b = this.el.banner;
    b.querySelector('.big').textContent = big;
    b.querySelector('.small').textContent = small || '';
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  }
  say(who, text, dur = 2.6) {
    const t = this.el.toast;
    t.innerHTML = `<b>${who}:</b> ${text}`;
    t.classList.add('on');
    this.toastTimer = dur;
  }
  hint(text) {
    const h = this.el.hint;
    if (!text) {
      h.classList.remove('on');
      return;
    }
    h.textContent = text;
    h.classList.add('on');
  }
  screech(n) {
    for (const el of [this.el.screechL, this.el.screechR]) {
      el.classList.toggle('empty', n <= 0);
      el.querySelector('span').textContent = n > 0 ? '×' + n + ' SCREECH' : 'EMPTY';
    }
  }
  /** Floating "+120" at a lane position. */
  floater(x, y, text, colour, big) {
    const el = this.floatPool[this.floatIdx];
    this.floatIdx = (this.floatIdx + 1) % this.floatPool.length;
    el.textContent = text;
    el.style.color = colour || '#fff4d6';
    el.style.fontSize = big ? '25px' : '17px';
    const w = window.innerWidth, hgt = window.innerHeight;
    const px = w / 2 + (x / (view.Wu / 2)) * (w / 2), py = hgt - (y / view.Hu) * hgt;
    el.style.transform = `translate(${(px - 30).toFixed(1)}px, ${py.toFixed(1)}px)`;
    el.style.transition = 'none';
    el.style.opacity = '1';
    void el.offsetWidth;
    el.style.transition = 'transform 0.9s cubic-bezier(.2,.7,.3,1), opacity 0.9s linear';
    el.style.transform = `translate(${(px - 30).toFixed(1)}px, ${(py - (big ? 110 : 76)).toFixed(1)}px)`;
    el.style.opacity = '0';
  }
  flash(a, colour) {
    const f = this.el.flash;
    f.style.background = colour || '#fff';
    f.style.transition = 'none';
    f.style.opacity = String(clamp(a, 0, 1));
    void f.offsetWidth;
    f.style.transition = 'opacity 0.45s ease-out';
    f.style.opacity = '0';
  }
  warn(a) {
    this.el.warn.style.opacity = String(clamp(a, 0, 1));
  }
  gameover(stats) {
    this.el.goScore.textContent = fmt(stats.score);
    this.el.goWave.textContent = stats.wave;
    this.el.goCombo.textContent = '×' + stats.combo;
    this.el.goBestVal.textContent = fmt(stats.best);
    this.el.goBest.hidden = !stats.newBest;
    this.el.goScore.classList.toggle('hot', stats.newBest);
    this.el.goHead.textContent = stats.won ? 'THE NIGHT IS SAVED' : 'THE BATS ARE DOWN';
  }
  update(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('on');
    }
  }
}
