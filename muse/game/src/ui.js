// ui.js — DOM overlay: title, HUD, cards, pause, game over, popups, flashes.
// The 3D canvas never carries text; the DOM does, so everything stays crisp.
export function createUI(handlers) {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), score: $('score'), best: $('best'), levelLabel: $('levelLabel'), prog: $('prog'),
    bossBar: $('bossBar'), bossName: $('bossName'), bossHp: $('bossHp'),
    powers: $('powers'), combo: $('combo'), lives: $('lives'),
    shield: $('shield'), shieldLabel: $('shieldLabel'),
    title: $('title'), titleBest: $('titleBest'), card: $('card'),
    cardTitle: $('cardTitle'), cardSub: $('cardSub'),
    pause: $('pause'), over: $('over'), overStats: $('overStats'), newBest: $('newBest'),
    popups: $('popups'), flash: $('flash'), muteBtn: $('muteBtn'),
  };
  const last = { score: -1, best: -1, level: -1, prog: -1, shield: -1, lives: -1, combo: -1, powSig: '' };

  // Popup pool: floating score text without DOM churn.
  const pops = [];
  for (let i = 0; i < 10; i++) {
    const d = document.createElement('div');
    d.className = 'pop';
    d.style.display = 'none';
    d.addEventListener('animationend', () => { d.style.display = 'none'; });
    el.popups.appendChild(d);
    pops.push(d);
  }
  let popCursor = 0;

  // Buttons (stopPropagation keeps the steering drag out of it).
  const tap = (node, fn) => {
    node.addEventListener('pointerdown', (e) => e.stopPropagation());
    node.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  };
  tap($('muteBtn'), handlers.onMute);
  tap($('pauseBtn'), handlers.onPause);
  tap($('resumeBtn'), handlers.onResume);
  tap($('restartBtn'), handlers.onRestart);
  tap($('againBtn'), handlers.onStart);
  el.title.addEventListener('click', () => handlers.onStart());
  el.pause.addEventListener('click', (e) => { if (e.target === el.pause) handlers.onResume(); });

  return {
    title(best) {
      this.hideAll();
      el.titleBest.textContent = 'BEST ' + best;
      el.title.classList.remove('hidden');
    },
    showHUD() {
      el.title.classList.add('hidden');
      el.card.classList.add('hidden');
      el.pause.classList.add('hidden');
      el.over.classList.add('hidden');
      el.hud.classList.remove('hidden');
    },
    hideAll() {
      for (const k of ['hud', 'title', 'card', 'pause', 'over', 'bossBar']) el[k].classList.add('hidden');
    },
    card(title, sub, isBoss, dur) {
      el.cardTitle.textContent = title;
      el.cardSub.textContent = sub;
      el.card.classList.toggle('boss', !!isBoss);
      el.card.classList.remove('hidden');
      clearTimeout(this._cardT);
      this._cardT = setTimeout(() => el.card.classList.add('hidden'), Math.max(300, dur * 1000));
    },
    pause() {
      el.card.classList.add('hidden');
      clearTimeout(this._cardT);
      el.pause.classList.remove('hidden');
    },
    gameOver(score, best, level, isBest) {
      el.hud.classList.add('hidden');
      el.overStats.innerHTML = 'SCORE <b>' + score + '</b><br>BEST <b>' + best +
        '</b><br>REACHED <b>NIGHT ' + level + '</b>';
      el.newBest.classList.toggle('hidden', !isBest);
      el.over.classList.remove('hidden');
    },
    bossBar(name, frac) {
      if (name) el.bossName.textContent = '👑 ' + name;
      el.bossHp.style.width = Math.round(frac * 100) + '%';
      el.bossBar.classList.remove('hidden');
    },
    hideBoss() { el.bossBar.classList.add('hidden'); },
    setMuted(m) { el.muteBtn.textContent = m ? '✕' : '♪'; el.muteBtn.style.opacity = m ? 0.55 : 1; },
    popup(text, sx, sy, cls = '') {
      const d = pops[popCursor];
      popCursor = (popCursor + 1) % pops.length;
      d.className = 'pop ' + cls;
      d.textContent = text;
      d.style.left = Math.max(6, Math.min(94, sx)) + '%';
      d.style.top = Math.max(12, Math.min(86, sy)) + '%';
      d.style.display = 'block';
      void d.offsetWidth; // restart the rise animation
      d.style.animation = 'none';
      void d.offsetWidth;
      d.style.animation = '';
    },
    flash(color, alpha, ms) {
      const f = el.flash;
      f.style.transition = 'none';
      f.style.background = color;
      f.style.opacity = String(alpha);
      void f.offsetWidth;
      f.style.transition = 'opacity ' + ms + 'ms';
      f.style.opacity = '0';
    },
    hud(s) {
      if (s.score !== last.score) { last.score = s.score; el.score.textContent = s.score; }
      if (s.best !== last.best) {
        last.best = s.best;
        el.best.textContent = 'BEST ' + s.best;
      }
      if (s.level !== last.level) { last.level = s.level; el.levelLabel.textContent = 'NIGHT ' + s.level; }
      const prog = Math.round(s.prog * 100);
      if (prog !== last.prog) { last.prog = prog; el.prog.style.width = prog + '%'; }
      if (s.shield !== last.shield) {
        last.shield = s.shield;
        el.shield.style.width = Math.max(0, s.shield) + '%';
        el.shieldLabel.textContent = Math.max(0, s.shield);
      }
      if (s.lives !== last.lives) { last.lives = s.lives; el.lives.textContent = '🦇 × ' + s.lives; }
      if (s.combo !== last.combo) {
        last.combo = s.combo;
        if (s.combo >= 2) {
          el.combo.textContent = s.combo + 'x COMBO!';
          el.combo.classList.add('show');
        } else el.combo.classList.remove('show');
      }
      const sig = s.powers.map((p) => p.label).join('|');
      if (sig !== last.powSig) {
        last.powSig = sig;
        el.powers.innerHTML = s.powers.map((p) => '<div class="pow">' + p.label + '</div>').join('');
      }
    },
  };
}
