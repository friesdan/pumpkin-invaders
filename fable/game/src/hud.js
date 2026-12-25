// DOM heads-up display. Every setter is cheap to call each frame: it only
// touches the page when the value actually changed.
const $ = (id) => document.getElementById(id);
const BAT_SVG = '<svg viewBox="0 0 64 36"><path d="M32 9c2-5 3-6 4-8 1 3 1 5 1 8 6-5 15-7 26-5-6 3-8 7-8 12-4-3-8-3-11 0-1 5-5 9-12 13-7-4-11-8-12-13-3-3-7-3-11 0 0-5-2-9-8-12C12 2 21 4 27 9c0-3 0-5 1-8 1 2 2 3 4 8z"/></svg>';

export const fmt = (n) => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export class Hud {
  constructor() {
    this.el = {
      hud: $('hud'), score: $('score'), best: $('best'), shield: $('shield'), shieldFill: $('shieldFill'),
      lives: $('lives'), combo: $('combo'), comboX: $('comboX'), comboN: $('comboN'), comboBar: $('comboBar').firstElementChild,
      wave: $('wave'), pips: $('pips'), bossBar: $('bossBar'), bossName: $('bossName'), bossFill: $('bossFill'),
      botL: $('botL'), screech: $('btnScreech'), arc: $('screechArc'),
      banner: $('banner'), bannerBig: $('bannerBig'), bannerSub: $('bannerSub'), flash: $('flash'), hint: $('hint'),
      title: $('title'), pause: $('pause'), over: $('over'), btnPause: $('btnPause'), btnMute: $('btnMute'),
      titleBest: $('titleBest'), pauseSub: $('pauseSub'), overScore: $('overScore'), overNew: $('overNew'),
      overStats: $('overStats'), overTap: $('overTap'), overTitle: $('overTitle'), overSub: $('overSub'),
    };
    this.c = { score: -1, best: -1, shield: -1, lives: -1, mult: -1, combo: -1, comboBar: -1, wave: '', pips: '', boss: null, bossFrac: -1, screech: -1, ready: null, pills: '', low: null };
    this.pillEls = {};
  }

  showGame(on) {
    this.el.hud.classList.toggle('hidden', !on);
    this.el.btnPause.classList.toggle('hidden', !on);
  }

  setScore(n) {
    n = Math.floor(n);
    if (n === this.c.score) return;
    this.c.score = n;
    this.el.score.textContent = fmt(n);
  }
  setBest(n) {
    n = Math.floor(n);
    if (n === this.c.best) return;
    this.c.best = n;
    this.el.best.textContent = 'BEST ' + fmt(n);
    this.el.titleBest.textContent = n > 0 ? 'BEST ' + fmt(n) : 'NO BEST SCORE YET';
  }
  setShield(v) {
    v = Math.max(0, Math.min(100, Math.round(v)));
    if (v !== this.c.shield) {
      this.c.shield = v;
      this.el.shieldFill.style.transform = 'scaleX(' + (v / 100).toFixed(3) + ')';
    }
    const low = v <= 30;
    if (low !== this.c.low) { this.c.low = low; this.el.shield.classList.toggle('low', low); }
  }
  setLives(n) {
    if (n === this.c.lives) return;
    this.c.lives = n;
    let s = '';
    for (let i = 0; i < Math.max(0, n); i++) s += BAT_SVG;
    this.el.lives.innerHTML = s;
  }
  setCombo(mult, combo, frac) {
    if (mult !== this.c.mult) {
      const up = mult > this.c.mult;
      this.c.mult = mult;
      this.el.comboX.textContent = 'x' + mult;
      this.el.combo.classList.toggle('on', mult > 1);
      if (up && mult > 1) {
        this.el.comboX.classList.remove('bump');
        void this.el.comboX.offsetWidth;
        this.el.comboX.classList.add('bump');
      }
    }
    if (combo !== this.c.combo) {
      this.c.combo = combo;
      this.el.comboN.textContent = combo + ' CARVED';
    }
    const f = Math.round(Math.max(0, Math.min(1, frac)) * 50);
    if (f !== this.c.comboBar) {
      this.c.comboBar = f;
      this.el.comboBar.style.transform = 'scaleX(' + (f / 50) + ')';
    }
  }
  setWave(label, pipIndex, isBossNow) {
    if (label !== this.c.wave) { this.c.wave = label; this.el.wave.textContent = label; }
    const key = pipIndex + ':' + isBossNow;
    if (key !== this.c.pips) {
      this.c.pips = key;
      let s = '';
      for (let i = 0; i < 3; i++) {
        const cls = (i < pipIndex ? 'done' : i === pipIndex ? 'now' : '') + (i === 2 ? ' bossPip' : '');
        s += '<i class="' + cls + '"></i>';
      }
      this.el.pips.innerHTML = s;
    }
  }
  setBoss(name, frac) {
    if (name !== this.c.boss) {
      this.c.boss = name;
      this.el.bossBar.classList.toggle('on', !!name);
      if (name) this.el.bossName.textContent = name;
    }
    if (name) {
      const f = Math.round(Math.max(0, Math.min(1, frac)) * 200);
      if (f !== this.c.bossFrac) {
        this.c.bossFrac = f;
        this.el.bossFill.style.transform = 'scaleX(' + (f / 200) + ')';
      }
    }
  }
  setScreech(frac, hintKey) {
    const f = Math.round(Math.max(0, Math.min(1, frac)) * 100);
    if (f !== this.c.screech) {
      this.c.screech = f;
      this.el.arc.style.strokeDashoffset = (207.3 * (1 - f / 100)).toFixed(1);
    }
    const ready = f >= 100;
    if (ready !== this.c.ready) {
      this.c.ready = ready;
      this.el.screech.classList.toggle('ready', ready);
    }
  }
  // pills: [{ key, label, color, frac }]
  setPills(list) {
    let key = '';
    for (const p of list) key += p.key + '|' + p.label + ';';
    if (key !== this.c.pills) {
      this.c.pills = key;
      this.el.botL.innerHTML = '';
      this.pillEls = {};
      for (const p of list) {
        const d = document.createElement('div');
        d.className = 'pill';
        d.style.setProperty('--c', p.color);
        d.textContent = p.label;
        const b = document.createElement('b');
        d.appendChild(b);
        this.el.botL.appendChild(d);
        this.pillEls[p.key] = b;
      }
    }
    for (const p of list) {
      const b = this.pillEls[p.key];
      if (b) b.style.transform = 'scaleX(' + Math.max(0, Math.min(1, p.frac)).toFixed(2) + ')';
    }
  }

  banner(big, sub, cls, dur) {
    const b = this.el.banner;
    b.className = '';
    this.el.bannerBig.textContent = big;
    this.el.bannerSub.textContent = sub || '';
    void b.offsetWidth;
    b.style.setProperty('--dur', (dur || 1.8) + 's');
    b.className = 'show ' + (cls || '');
  }
  clearBanner() { this.el.banner.className = ''; }

  flash(color, amount, dur) {
    const f = this.el.flash;
    f.className = '';
    f.style.background = color || '#fff';
    f.style.setProperty('--amt', amount === undefined ? 0.8 : amount);
    f.style.setProperty('--dur', (dur || 0.5) + 's');
    void f.offsetWidth;
    f.className = 'go';
  }

  hint(on) { this.el.hint.classList.toggle('show', !!on); }
  setMuted(m) { this.el.btnMute.classList.toggle('muted', !!m); }

  showTitle(on) { this.el.title.classList.toggle('hidden', !on); }
  showPause(on, sub) {
    this.el.pause.classList.toggle('hidden', !on);
    if (sub) this.el.pauseSub.textContent = sub;
  }
  showOver(on, info) {
    this.el.over.classList.toggle('hidden', !on);
    this.el.overTap.classList.remove('on');
    if (on && info) {
      this.el.overScore.textContent = fmt(info.score);
      this.el.overNew.classList.toggle('hidden', !info.isBest);
      this.el.overStats.innerHTML = 'REACHED WAVE ' + info.level + '<br>' + fmt(info.carved) + ' PUMPKINS CARVED &middot; BEST COMBO x' + info.maxMult + '<br>BEST ' + fmt(info.best);
      this.el.overSub.textContent = info.sub;
    }
  }
  overReady() { this.el.overTap.classList.add('on'); }
}
