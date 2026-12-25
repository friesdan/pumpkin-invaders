// Game rules and flow. The renderer modules only draw; everything that decides what happens is here.
import * as THREE from 'three';
import { view } from './view.js';
import { Boss } from './bosses.js';
import { TOKEN_KINDS } from './projectiles.js';
import { COL } from './fx.js';
import { clamp, lerp, rand, pick, load, save, smoothstep, easeOutCubic, easeOutBack, damp } from './util.js';

const SAVE_KEY = 'pi_moonlight_v1';
const _w = new THREE.Vector3(), _w2 = new THREE.Vector3();
const _c = new THREE.Color();

// pumpkin kinds
const JACK = 0, MINI = 1, GHOST = 2, GOURD = 3;
const HITS = [10, 50, 20, 15];
const HP = [3, 8, 3, 4];
const COLORS = [
  [0xff7a1a, 0xff9028, 0xf0601c, 0xffa640, 0xe8551e],
  [0xff5212, 0xff7018, 0xe63c0a],
  [0xcfe4ff],
  [0x74b03a, 0x8bbf4c, 0x5f9e36],
];
const SKIN = [0xff7a1a, 0xff5212, 0xbfe0ff, 0x74b03a];
const R0 = 0.54; // logical radius of a regular pumpkin

// enemy shot kinds
const KIND = [
  { id: 'seed', s: [0.13, 0.19, 0.13], col: 0x4a2c14, e: 0.9, gc: [1, 0.45, 0.1], halo: 0.8, ha: 0.5, dmg: 0, hit: 1 },
  { id: 'wisp', s: [0.01, 0.01, 0.01], col: 0x9fffd8, e: 3, gc: [0.55, 1, 0.75], halo: 1.05, ha: 0.75, dmg: 16, hit: 0 },
  { id: 'mace', s: [0.27, 0.3, 0.27], col: 0x7c84a6, e: 0.1, gc: [0.5, 0.55, 0.9], halo: 0.95, ha: 0.2, dmg: 24, hit: 1 },
  { id: 'pie', s: [0.31, 0.08, 0.31], col: 0xe0a24a, e: 0.3, gc: [1, 0.7, 0.3], halo: 1.0, ha: 0.28, dmg: 14, hit: 1 },
  { id: 'needle', s: [0.05, 0.27, 0.05], col: 0xe8c766, e: 0.5, gc: [1, 0.85, 0.4], halo: 0.65, ha: 0.4, dmg: 9, hit: 1 },
  { id: 'crown', s: [0.34, 0.2, 0.34], col: 0xffcf4d, e: 1.2, gc: [1, 0.8, 0.2], halo: 1.7, ha: 0.45, dmg: 26, hit: 0 },
];
for (const k of KIND) {
  _c.set(k.col);
  k.r = _c.r; k.g = _c.g; k.b = _c.b;
}
const POWER_NAME = ['LASER!', 'CLONE BATS!', 'SHIELD +50', 'RAPID KNIVES!', 'PIERCE KNIVES!'];
const WAVE_TAGS = ['CARVE THEM ALL', 'THE PATCH STIRS', 'FINISH WHAT YOU CARVE', 'LIGHT THEM UP', 'HOLD THE LANE', 'NO REST FOR THE BAT'];

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // scene, fx, audio, ui, field, ship, proj, isTouch
    const sv = load(SAVE_KEY, { best: 0 });
    this.best = Math.max(0, sv.best | 0);
    this.ui.best(this.best);
    this.pumpkins = [];
    for (let i = 0; i < 80; i++) {
      this.pumpkins.push({ id: i, on: false, kind: 0, x: 0, y: 0, fx: 0, fy: 0, dOff: 0, hp: 3, maxHp: 3, r: 0.58, stage: 0, carve: 0, flash: 0, squash: 0,
        tilt: 0, hitDx: 0, face: 0, cr: 1, cg: 0.2, cb: 0.01, spitter: false, lit: false, litT: 0, shootT: 0, phase: 0, ghost: 0, solid: 1,
        grow: 1, born: 1, sx: 1, sy: 0.95, sz: 1, ox: 0, dodgeT: 0, dodgeTo: 0, dodging: false, free: false, vx: 0, life: 0, ghostT: 0,
        wx: 0, wy: 0, wz: 0, wd: 20 });
    }
    this.shots = [];
    for (let i = 0; i < 90; i++) this.shots.push({ on: false, kind: 0, x: 0, y: 0, d: 17, vx: 0, vy: 0, g: 0, ax: 0, home: 0, t: 0, life: 0, y0: 0, d0: 17, spin: 0 });
    this.tokens = [];
    for (let i = 0; i < 20; i++) this.tokens.push({ on: false, x: 0, y: 0, kind: 0, t: 0, phase: 0 });
    this.crows = [];
    for (let i = 0; i < 8; i++) this.crows.push({ on: false, x: 0, y: 0, d: 17, vx: 0, vy: 0, vd: 0, t: 0, T: 2.2, phase: 0, roll: 0, x0: 0, y0: 0, side: 1, delay: 0, d0: 17 });
    this.keys = { left: false, right: false, fire: false };
    this.laserHit = { x: 0, on: 0, hitY: null };
    this.bossApi = {
      fx: this.fx, headColor: new THREE.Color(),
      shot: (kind, x, y, vx, vy, g = 0, life = 0, ax = 0) => this.spawnShot(kind, x, y, this.boss ? this.boss.s.d : 17, vx, vy, g, life, ax),
      crow: (x, y, side, delay) => this.spawnCrow(x, y, side, delay, this.boss ? this.boss.s.d : 17),
      ghost: (x) => this.spawnGhostMinion(x),
      say: (t) => this.ui.say(this.boss.s.name, t),
      sfx: (n, a) => this.audio[n](a),
      shake: (a) => this.fx.addShake(a),
      glow: (x, y, r, g, b, size, a) => this.glowAt(x, y, this.boss.s.d, r, g, b, size, a),
      beam: (x, hw, level) => this.setBeam(x, hw, level),
      damage: (d) => this.damage(d),
    };
    this.reset();
    this.enterTitle();
  }

  // ------------------------------------------------------------ lifecycle
  reset() {
    this.level = 1;
    this.score = 0;
    this.lives = 3;
    this.shield = 100;
    this.combo = 0;
    this.comboT = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.time = 0;
    this.seedAcc = 0;
    this.crowT = 7;
    this.charges = 2;
    this.screechT = 0;
    this.warnV = -1;
    this.power = { laser: 0, rapid: 0, pierce: 0 };
    this.clones = [];
    this.player = { x: 0, vx: 0, tx: 0, fireT: 0, inv: 0, dying: 0, recoil: 0, roll: 0 };
    this.keys.left = this.keys.right = this.keys.fire = false;
    this.touchFire = false;
    this.shotN = 0;
    this.hints = { carve: false, screech: false };
    this.lastStop = -1;
    this.taught = 0;
    if (this.boss) {
      this.boss.dispose();
      this.boss = null;
    }
    this.clearEntities();
    this.audio.laserHum(false);
    this.overShown = false;
    this.bossBanner = false;
    this.hintT = 0;
    this.warnV = -1;
  }
  clearEntities() {
    for (const p of this.pumpkins) p.on = false;
    for (const s of this.shots) s.on = false;
    for (const t of this.tokens) t.on = false;
    for (const c of this.crows) c.on = false;
    this.proj.clearKnives();
    this.laserHit.on = 0;
    if (this.boss) this.boss.beam.visible = false;
    this.audio.laserHum(false);
  }

  enterTitle() {
    this.reset();
    this.state = 'title';
    this.paused = false;
    this.phase = 'title';
    this.buildWave(1);
    this.form.eo = 0;
    for (const p of this.pumpkins) if (p.on) p.born = 1;
    // a few lanterns are already lit on the title screen
    for (const [i, st, face] of [[1, 2, 0], [7, 1, 0], [8, 2, 2], [13, 2, 1], [17, 1, 0]]) {
      const p = this.pumpkins[i];
      if (p && p.on) {
        p.stage = p.carve = st;
        p.face = face;
      }
    }
    this.ui.hud(false);
    this.ui.screen('title');
    this.ui.best(this.best);
    this.audio.play('waltz', 0);
  }

  start() {
    this.reset();
    if (this.testLevel) {
      this.level = this.testLevel; // ?level=N lets you jump ahead
      this.testLevel = 0;
    }
    this.state = 'play';
    this.paused = false;
    this.audio.unlock();
    this.audio.resume(); // starting from the pause menu must bring the music back
    parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
    this.ui.screen('');
    this.ui.hud(true);
    this.ui.score(-1, false);
    this.ui.score(0, false);
    this.ui.lives(this.lives);
    this.ui.screech(this.charges);
    this.ui.powers({});
    this.startLevel();
  }
  restart() {
    if (this.state === 'over' && performance.now() - this.overAt < 1800) return; // no accidental restarts
    this.audio.ui();
    this.start();
  }
  pause() {
    if (this.state !== 'play' || this.paused || this.phase === 'over') return;
    this.paused = true;
    this.touchFire = false;
    this.keys.left = this.keys.right = this.keys.fire = false;
    this.audio.suspend();
    this.ui.hud(false);
    this.ui.screen('pause');
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.screen('');
    this.ui.hud(true);
    this.audio.unlock();
    this.audio.resume();
    if (this.power.laser > 0) this.audio.laserHum(true);
  }
  togglePause() {
    if (this.state === 'title') return;
    if (this.paused) this.resume();
    else this.pause();
  }
  quit() {
    this.audio.resume();
    this.enterTitle();
  }
  mute() {
    const m = this.audio.toggleMute();
    this.ui.setSound(m);
  }

  startLevel() {
    this.clearEntities();
    if (this.level % 3 === 0) this.startBoss();
    else this.startWave();
  }

  startWave() {
    this.buildWave(this.level);
    this.phase = 'enter';
    this.phaseT = 1.0;
    this.form.eo = 7;
    this.ui.wave(this.level);
    this.ui.banner('WAVE ' + this.level, WAVE_TAGS[(this.level - 1) % WAVE_TAGS.length]);
    this.audio.play('waltz', 1);
    this.audio.whoosh();
    if (this.level === 1) {
      this.ui.hint(this.isTouch ? 'Slide anywhere to steer. You carve while you touch.' : 'Arrows or A/D to steer. Hold SPACE to carve.');
      this.hintT = 6;
    } else if (this.level === 2 && this.isTouch) {
      this.ui.hint('A second finger lets out a SCREECH. It carves every pumpkin on screen!');
      this.hintT = 4;
      this.hints.screech = true;
    }
  }

  buildWave(level) {
    let rows = 4, cols = 5, minis = 0, gourdFrac = 0, ghosts = 0;
    if (level >= 2) { cols = 6; minis = 1; }
    if (level >= 4) { rows = 5; minis = 2; gourdFrac = 0.15; }
    if (level >= 5) ghosts = 3;
    if (level >= 7) { minis = 3; gourdFrac = 0.2; ghosts = 4; }
    if (level >= 8) { gourdFrac = 0.25; ghosts = 5; }
    if (level >= 10) { minis = 4; gourdFrac = 0.3; ghosts = 6; }
    if (view.Wu > 14) cols = Math.min(10, cols + (level >= 7 ? 3 : 2)); // wide screens get a wider patch
    const dx = Math.min(1.42, (view.Lx * 2 * 0.9) / cols), dy = 1.3;
    this.form = {
      rows, cols, dx, dy, total: rows * cols, cx: 0, dir: 1, adv: 0, advT: 0, eo: 0, g: 1, cy: 0, d: 27, drift: 1, bobT: 0,
      yFar: view.Hu * 0.625, yNear: view.shipY + 2.0 + R0 - ((rows - 1) / 2) * dy * 1.22,
      base: Math.min(1.7, 0.72 + 0.085 * (level - 1)), step: clamp(0.05 + 0.001 * (level - 1), 0.05, 0.058),
      halfW: ((cols - 1) / 2) * dx + R0,
      spitFrac: clamp(0.22 + 0.06 * level, 0, 0.7),
    };
    const miniCols = [];
    while (miniCols.length < Math.min(minis, cols)) {
      const c = Math.floor(Math.random() * cols);
      if (!miniCols.includes(c)) miniCols.push(c);
    }
    let gi = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const isMini = r === 1 && miniCols.includes(c);
        let kind = JACK;
        if (!isMini) {
          if (gi < ghosts && r >= 2 && Math.random() < 0.5) { kind = GHOST; gi++; }
          else if (Math.random() < gourdFrac) kind = GOURD;
        }
        const p = this.spawnPumpkin(kind, level);
        p.fx = (c - (cols - 1) / 2) * dx;
        p.fy = ((rows - 1) / 2 - r) * dy;
        p.dOff = r * 0.3;
      }
    }
    this.seedAcc = 0;
    this.crowT = Math.max(4, 10 - level * 0.3);
    this.updateFormation(0);
  }

  spawnPumpkin(kind, level, x = 0, y = 0, free = false) {
    let p = null;
    for (const q of this.pumpkins) if (!q.on) { p = q; break; }
    if (!p) return null;
    const col = pick(COLORS[kind]);
    _c.set(col);
    p.on = true;
    p.kind = kind;
    p.free = free;
    p.x = x; p.y = y;
    p.hp = p.maxHp = kind === MINI ? 6 + Math.floor(level * 0.8) : HP[kind];
    p.stage = p.carve = kind === GHOST ? 2 : 0;
    p.flash = 0; p.squash = 0; p.tilt = 0; p.grow = 1; p.born = 0;
    p.cr = _c.r; p.cg = _c.g; p.cb = _c.b;
    p.face = kind === GHOST ? 1 : kind === GOURD ? 3 : kind === MINI ? 1 : (Math.random() < 0.7 ? 0 : 2);
    p.ghost = kind === GHOST ? 1 : 0;
    p.solid = 1;
    p.lit = kind === GHOST;
    p.litT = 0;
    p.shootT = rand(1.5, 3.5);
    p.phase = rand(0, 6.28);
    p.ghostT = rand(0, 1.2);
    p.spitter = kind === MINI || kind === GHOST || (kind !== GHOST && Math.random() < this.form.spitFrac);
    p.ox = 0; p.dodgeT = 0; p.dodging = false; p.vx = 0;
    p.life = free ? 10 : 0;
    if (kind === MINI) { p.sx = p.sz = 1.5; p.sy = 1.42; p.r = 0.86; }
    else if (kind === GOURD) { p.sx = p.sz = 0.82; p.sy = 1.2; p.r = 0.56; }
    else { p.sx = p.sz = 1; p.sy = kind === GHOST ? 1 : 0.95; p.r = R0; }
    return p;
  }

  // ------------------------------------------------------------ bosses
  startBoss() {
    const idx = Math.floor(this.level / 3) - 1;
    this.boss = new Boss(this.scene, idx, Math.floor(idx / 4));
    const s = this.boss.s;
    s.yTop = view.Hu * 0.62;
    s.yOff = view.Hu * 0.75;
    s.y = s.yTop + s.yOff;
    this.bossApi.headColor.set(s.color);
    this.phase = 'bossIn';
    this.ui.hint(null);
    this.phaseT = 2.3;
    this.bossStep = 0;
    this.ui.wave(this.level);
    this.ui.banner(s.name, s.title + '  ·  WAVE ' + this.level);
    this.audio.play('boss', 1);
  }
  startBossDeath() {
    const b = this.boss, s = b.s;
    s.dead = true;
    s.hp = 0;
    this.phase = 'bossDead';
    this.phaseT = 0;
    this.burstN = 7;
    this.nextBurst = 0.1;
    this.bossStep = 0;
    this.fx.slowMo(0.18, 1.7);
    this.fx.addShake(1);
    this.fx.hitStop(0.12);
    this.audio.bossDie();
    this.audio.intensity = 0;
    this.ui.bossOff();
    this.charges = Math.min(3, this.charges + 1);
    this.ui.screech(this.charges);
    const pts = 600 + 300 * (Math.floor(this.level / 3) - 1);
    this.addScore(pts, s.x, s.y + 2.6, '#ffd23f', true);
    this.ui.say(s.name, s.def.death);
    for (const sh of this.shots) if (sh.on) this.popShot(sh);
    for (const c of this.crows) c.on = false;
    for (const p of this.pumpkins) if (p.on && p.free) this.killPumpkin(p, false);
  }
  hitBoss(dmg, hx, isLaser) {
    const b = this.boss, s = b.s;
    if (!b || s.dead || this.phase !== 'boss') return;
    s.hp -= dmg;
    s.flash = Math.max(s.flash, isLaser ? 0.12 : 0.3); // keep the face readable under constant fire
    s.squash = isLaser ? Math.max(s.squash, 0.2) : 0.45;
    s.tilt = clamp((hx - s.x) / s.R, -1, 1);
    s.hitDx = s.tilt;
    const lost = s.max - s.hp;
    const st = lost > s.max * 0.68 ? 2 : lost > s.max * 0.34 ? 1 : 0;
    if (st > s.stage) {
      s.stage = st;
      s.rage += 0.22;
      this.audio.carve(st);
      this.audio.roar();
      this.fx.addShake(0.6);
      this.fx.slowMo(0.45, 0.35);
      this.ui.say(s.name, s.def.taunts[Math.min(st - 1, s.def.taunts.length - 1)]);
      this.audio.intensity = 2;
      view.toWorld(s.x, s.y, s.d, _w);
      this.fx.flash(_w, s.R * view.K * s.d * 1.2, COL.ember, 0.3);
    }
    if (s.hp <= 0) this.startBossDeath();
  }
  setBeam(x, halfW, level) {
    const b = this.boss;
    if (!b) return;
    const s = b.s, d = s.d, u = view.K * d;
    view.toWorld(s.x, s.y, s.d, _w);
    view.toWorld(x, (view.shipY - 0.4 + s.y) / 2, d, _w2);
    const un = b.beam.material.uniforms;
    un.uCentre.value.copy(_w2);
    un.uSize.value.set(u * halfW * 4.5, (s.y - view.shipY + 0.4) * u);
    un.uOn.value = level;
    b.beam.visible = level > 0.01;
  }

  // ------------------------------------------------------------ input
  steer(dxPx) {
    if (this.state !== 'play' || this.paused) return;
    this.player.tx = clamp(this.player.tx + dxPx * (view.Wu / window.innerWidth) * 1.12, -view.Lx, view.Lx);
  }
  setFiring(on) {
    this.touchFire = on;
  }
  screech() {
    if (this.state !== 'play' || this.paused || this.charges <= 0 || this.player.dying > 0 || this.screechT > 0) return;
    if (this.phase === 'bossDead' || this.phase === 'bossIn' || this.phase === 'clear' || this.phase === 'enter') return;
    this.charges -= 1;
    this.screechT = 0.8;
    this.ui.screech(this.charges);
    this.hints.screech = true;
    this.ui.hint(null);
    this.audio.screech();
    this.fx.slowMo(0.3, 0.5);
    this.fx.addShake(0.55);
    this.ui.flash(0.24, '#cfd8ff');
    const k = view.K * view.shipDepth, sp = this.ship.pos;
    this.fx.ring(sp, k * 0.5, COL.white, 16, 0.75);
    this.fx.ring(sp, k * 0.5, COL.cyan, 26, 1.0);
    this.fx.flashLight(sp.x, sp.y, sp.z, COL.cyan, 12, 0.6);
    for (const sh of this.shots) if (sh.on) this.popShot(sh, true);
    for (const c of this.crows) if (c.on) this.killCrow(c);
    for (const p of this.pumpkins) {
      if (!p.on) continue;
      if (p.ghost) p.solid = 1;
      this.hitPumpkin(p, 1, 0);
    }
    if (this.boss && !this.boss.s.dead) {
      this.boss.s.hp -= 9;
      if (this.boss.s.hp <= 0) this.startBossDeath();
      else this.boss.s.flash = 1;
    }
  }

  // ------------------------------------------------------------ scoring & feedback
  addScore(n, x, y, colour, big) {
    this.score += n;
    this.ui.score(this.score, true);
    if (x !== undefined) this.ui.floater(x, y, '+' + n, colour, !!big);
  }
  glowAt(x, y, d, r, g, b, size, a) {
    view.toWorld(x, y, d, _w);
    this.fx.glow(_w.x, _w.y, _w.z, r, g, b, size, a);
  }

  hitPumpkin(p, dmg, dx, isLaser) {
    if (!p.on) return;
    p.hp -= dmg;
    if (p.hp <= 0.0001) {
      this.killPumpkin(p, true);
      return;
    }
    const lost = p.maxHp - p.hp;
    const st = p.ghost ? 2 : Math.min(2, Math.floor(lost + 0.0001));
    if (st > p.stage) {
      p.stage = st;
      p.squash = 1;
      p.tilt = 1;
      p.hitDx = clamp(dx * 2, -1, 1) || (Math.random() < 0.5 ? -1 : 1);
      this.audio.carve(st);
      const k = view.K * p.wd;
      _w2.set(0, -0.5, 1);
      this.fx.hit(_w.set(p.wx, p.wy, p.wz), _w2, p.ghost ? COL.ghost : COL.ember, k * p.r * 0.6);
      if (st === 2 && !p.ghost) {
        p.lit = true;
        p.litT = 1.0 + rand(0, 0.5);
        this.fx.flash(_w, k * p.r * 1.5, COL.ember, 0.28);
        if (!this.hints.carve && this.level <= 2) {
          this.hints.carve = true;
          this.ui.hint('A fully carved pumpkin LIGHTS UP… and spits seeds!');
          this.hintT = 3.2;
        }
      }
      if (p.kind === MINI) {
        p.grow = 1 + 0.06 * lost;
        p.sx = p.sz = 1.5 * p.grow;
        p.sy = 1.42 * p.grow;
        p.r = 0.86 * p.grow;
      }
    } else if (!isLaser) {
      p.squash = Math.max(p.squash, 0.5);
      this.audio.carve(1);
      this.fx.hit(_w.set(p.wx, p.wy, p.wz), _w2.set(0, -0.5, 1), COL.ember, view.K * p.wd * p.r * 0.5);
    }
    p.flash = Math.max(p.flash, isLaser ? 0.3 : 1);
  }

  killPumpkin(p, score) {
    p.on = false;
    const k = view.K * p.wd;
    const wr = k * p.r * p.sx;
    const big = p.kind === MINI ? 2.6 : 1;
    this.fx.burst(_w.set(p.wx, p.wy, p.wz), wr, _c2.set(p.cr, p.cg, p.cb), big);
    if (!score) return;
    this.kills++;
    this.combo++;
    this.comboT = 1.5;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = Math.max(1, this.combo);
    const hot = this.combo >= 5;
    this.addScore(HITS[p.kind] * mult, p.x, p.y + 0.4, hot ? '#ffd23f' : p.ghost ? '#bfe9ff' : '#fff4d6', p.kind === MINI || hot);
    if (this.combo >= 2) this.ui.combo(this.combo);
    this.audio.burst(Math.min(this.combo, 10));
    this.fx.addShake(p.kind === MINI ? 0.45 : 0.2);
    if (this.time - this.lastStop > 0.16 || p.kind === MINI) { // a beat of freeze on a kill, but not a stream of them
      this.lastStop = this.time;
      this.fx.hitStop(p.kind === MINI ? 0.07 : 0.03);
    }
    if (this.level === 1) {
      this.taught++;
      if (this.taught === 3) this.spawnToken(p.x, p.y, 0);
      else if (this.taught === 8) this.spawnToken(p.x, p.y, 1);
      else if (this.taught === 1) this.ui.hint(null);
    }
    // mini-bosses burst so hard they carve their neighbours
    if (p.kind === MINI && p.grow > 0) {
      this.fx.ring(_w, wr * 1.3, COL.pale, 5, 0.4);
      for (const q of this.pumpkins) {
        if (!q.on || q === p || q.free !== p.free) continue;
        if (Math.abs(q.x - p.x) < 2.0 && Math.abs(q.y - p.y) < 1.7) this.hitPumpkin(q, 1, q.x - p.x);
      }
    }
    const chance = [0.1, 0.7, 0.25, 0.15][p.kind];
    if (this.level > 1 && Math.random() < chance) this.spawnToken(p.x, p.y, -1);
  }
  killCrow(c) {
    c.on = false;
    view.toWorld(c.x, c.y, c.d, _w);
    this.fx.burst(_w, view.K * c.d * 0.3, _c2.set(0.05, 0.03, 0.1), 0.8);
    this.audio.burst(this.combo);
    this.combo++;
    this.comboT = 1.5;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.addScore(15 * Math.max(1, this.combo), c.x, c.y, '#fff4d6');
    if (this.combo >= 2) this.ui.combo(this.combo);
  }

  damage(d, fromX) {
    const P = this.player;
    if (P.inv > 0 || P.dying > 0 || this.state !== 'play' || this.phase === 'over') return;
    this.shield -= d;
    P.inv = 0.85;
    this.ship.hurt = 1;
    this.fx.addShake(0.45);
    this.audio.hurt();
    this.ui.flash(0.16, '#ff3050');
    _w.copy(this.ship.pos);
    _w2.set(0, 0, 1);
    this.fx.hit(_w, _w2, COL.cyan, view.K * view.shipDepth * 0.7);
    if (this.shield <= 0) this.killPlayer();
  }
  killPlayer() {
    const P = this.player;
    P.dying = 1.7;
    P.inv = 0;
    this.lives -= 1;
    this.ui.lives(Math.max(0, this.lives));
    this.fx.slowMo(0.3, 0.7);
    this.fx.addShake(1);
    const k = view.K * view.shipDepth;
    this.fx.burst(this.ship.pos, k * 0.45, COL.violet, 3);
    this.fx.flash(this.ship.pos, k * 1.4, COL.white, 0.3);
    this.audio.gameOver();
    this.power.laser = this.power.rapid = this.power.pierce = 0;
    this.clones.length = 0;
    this.combo = 0;
    this.ui.comboOff();
    for (const sh of this.shots) if (sh.on) this.popShot(sh);
    this.audio.laserHum(false);
  }
  gameOver() {
    if (this.state === 'over') return;
    this.state = 'over';
    this.phase = 'over';
    this.overT = 0;
    this.overAt = performance.now();
    this.touchFire = false;
    this.fx.slowMo(0.25, 1.5);
    this.audio.stopMusic();
    this.audio.laserHum(false); // the sad notes already played when the last bat went down
    this.audio.intensity = 1;
    this.ui.hint(null);
    this.ui.comboOff();
    this.ui.bossOff();
    if (this.boss) this.boss.beam.visible = false;
    const newBest = this.score > this.best;
    if (newBest) {
      this.best = this.score;
      save(SAVE_KEY, { best: this.best });
    }
    this.ui.best(this.best);
    this.ui.gameover({ score: this.score, wave: this.level, combo: this.maxCombo, best: this.best, newBest });
    parent.postMessage({ type: 'pumpkin-over', score: this.score }, location.origin); // [site scores]
  }

  // ------------------------------------------------------------ spawners
  spawnShot(kind, x, y, d, vx, vy, g = 0, life = 0, ax = 0, home = 0) {
    let s = null;
    for (const q of this.shots) if (!q.on) { s = q; break; }
    if (!s) return null;
    s.on = true;
    s.kind = kind;
    s.x = x; s.y = y; s.y0 = y;
    s.d = s.d0 = d;
    s.vx = vx; s.vy = vy; s.g = g; s.ax = ax; s.home = home;
    s.t = 0;
    s.life = life || 9;
    s.spin = rand(0, 6.28);
    if (kind === 1 && !home) home = 1.7;   // wisps always drift towards the bat
    return s;
  }
  popShot(s, quiet) {
    s.on = false;
    view.toWorld(s.x, s.y, s.d, _w);
    const K = KIND[s.kind];
    this.fx.hit(_w, _w2.set(0, 0, 1), _c2.set(K.gc[0], K.gc[1], K.gc[2]), view.K * s.d * 0.3);
    if (!quiet) {
      this.addScore(5, null);
      this.audio.pop();
    }
  }
  spawnToken(x, y, kind) {
    let t = null;
    for (const q of this.tokens) if (!q.on) { t = q; break; }
    if (!t) return;
    if (kind < 0) {
      const w = [1, 1, this.shield < 55 ? 3 : 0.6, 1, 1];
      if (this.clones.length >= 2) w[1] = 0.4;
      let sum = 0;
      for (const v of w) sum += v;
      let r = Math.random() * sum;
      kind = 0;
      for (let i = 0; i < w.length; i++) {
        r -= w[i];
        if (r <= 0) { kind = i; break; }
      }
    }
    t.on = true;
    t.x = clamp(x, -view.Lx + 0.5, view.Lx - 0.5);
    t.y = y;
    t.kind = kind;
    t.t = 0;
    t.phase = rand(0, 6.28);
  }
  spawnCrow(x, y, side, delay, d) {
    let c = null;
    for (const q of this.crows) if (!q.on) { c = q; break; }
    if (!c) return;
    c.on = true;
    c.x = c.x0 = x;
    c.y = c.y0 = y;
    c.d = c.d0 = d;
    c.side = side;
    c.delay = delay;
    c.t = -delay;
    c.T = rand(2.0, 2.5);
    c.phase = rand(0, 6.28);
    c.roll = 0;
  }
  spawnGhostMinion(x) {
    const p = this.spawnPumpkin(GHOST, this.level, x, view.Hu * 0.6, true);
    if (p) {
      p.born = 0;
      p.spitter = true;
      p.shootT = rand(1.4, 2.6);
    }
  }

  // ------------------------------------------------------------ update
  update(dt) {
    this.time += dt;
    if (this.state === 'title') {
      this.form.bobT += dt;
      this.updateFormation(dt);
      this.layout();
      return;
    }
    if (this.paused) return;
    this.step(dt);
    if (this.state === 'play') window.pumpkinBeat = performance.now(); // [site scores]
  }

  step(dt) {
    const P = this.player;
    const playing = this.state === 'play';
    // ---- player
    if (playing) {
      if (this.keys.left) P.tx = clamp(P.tx - 15 * dt, -view.Lx, view.Lx);
      if (this.keys.right) P.tx = clamp(P.tx + 15 * dt, -view.Lx, view.Lx);
      const nx = damp(P.x, P.tx, 22, dt);
      P.vx = (nx - P.x) / Math.max(dt, 0.0001);
      P.x = nx;
      P.roll = damp(P.roll, clamp(-P.vx * 0.055, -0.75, 0.75), 12, dt);
      P.recoil = Math.max(0, P.recoil - dt * 9);
      P.inv = Math.max(0, P.inv - dt);
      if (P.dying > 0) {
        P.dying -= dt;
        if (P.dying <= 0.75 && P.dying + dt > 0.75) {
          this.shield = 100;
          P.inv = 2.4;
        }
        if (P.dying <= 0) {
          P.dying = 0;
          if (this.lives < 0) {
            this.gameOver();
            return;
          }
        }
      }
      this.clones = this.clones.filter((c) => (c.t -= dt) > 0);
      for (let i = 0; i < this.clones.length; i++) {
        const c = this.clones[i];
        const tgt = P.x + (i === 0 ? -1 : 1) * (this.clones.length === 1 ? 1.0 : 1.08);
        c.x += (tgt - c.x) * Math.min(1, dt * 7);
        c.vx = (tgt - c.x) * 7;
      }
      if (this.screechT > 0) this.screechT -= dt;
      if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.ui.hint(null);
    }

    // ---- phase machine
    this.phaseStep(dt, playing);

    // ---- pumpkins
    const canAct = playing && this.state === 'play';
    this.updateFormation(dt);
    this.seedRate = Math.min(3.0, 0.7 + 0.22 * this.level);
    let litCount = 0;
    for (const p of this.pumpkins) {
      if (!p.on) continue;
      p.born = Math.min(1, p.born + dt * 3.5);
      p.carve += (p.stage - p.carve) * Math.min(1, dt * 14);
      p.flash = Math.max(0, p.flash - dt * 6);
      p.squash = Math.max(0, p.squash - dt * 5);
      p.tilt = damp(p.tilt, 0, 8, dt);
      if (p.ghost) {
        p.ghostT += dt;
        const c = p.ghostT % 2.6;
        p.solid = p.free && p.life < 0.7 ? Math.max(0, p.life / 0.7) : c < 1.3 ? 1 : c < 1.6 ? 1 - (c - 1.3) / 0.3 : c < 2.3 ? 0 : (c - 2.3) / 0.3;
      }
      if (p.kind === GOURD && !p.free) this.updateGourd(p, dt);
      if (p.free) {
        p.life -= dt;
        p.vx = clamp(p.vx + Math.sign(P.x - p.x) * 0.9 * dt, -1.2, 1.2);
        p.x = clamp(p.x + p.vx * dt, -view.Lx + 0.6, view.Lx - 0.6);
        p.y += Math.sin(this.time * 1.6 + p.phase) * 0.25 * dt;
        if (p.life <= 0) p.on = false;
      }
      if (p.lit) {
        litCount++;
        if (p.litT > 0) p.litT -= dt;
      }
    }
    this.layout();

    // ---- enemy fire
    if (canAct && (this.phase === 'fight' || this.phase === 'boss') && P.dying <= 0) {
      this.seedAcc += this.seedRate * Math.min(1, litCount / 3) * dt;
      while (this.seedAcc >= 1) {
        this.seedAcc -= 1;
        this.fireFromFormation();
      }
      for (const p of this.pumpkins) {
        if (!p.on || !p.lit || p.litT > 0 || !p.spitter || p.solid < 0.6) continue;
        if (p.kind === JACK || (p.kind === GOURD && !p.free)) continue; // these go through the shared queue
        p.shootT -= dt;
        if (p.shootT <= 0) {
          const lvl = this.level, sp = 4.6 + 0.28 * lvl;
          if (p.kind === GHOST) {
            p.shootT = rand(2.4, 3.4);
            if (lvl >= 5) this.spawnShot(1, p.x, p.y - p.r, p.wd, rand(-0.6, 0.6), -3.6, 0, 6, 0, 2.4);
          } else {
            p.shootT = rand(2.0, 3.0);
            for (let i = -1; i <= 1; i++) {
              const a = Math.atan2(P.x - p.x, p.y - view.shipY) + i * 0.3;
              this.spawnShot(0, p.x, p.y - p.r, p.wd, Math.sin(a) * sp, -Math.cos(a) * sp);
            }
            this.audio.pop();
          }
        }
      }
      if (this.level >= 7 && this.phase === 'fight') {
        this.crowT -= dt;
        if (this.crowT <= 0) {
          this.crowT = Math.max(4.5, 10 - this.level * 0.3);
          const side = Math.random() < 0.5 ? 1 : -1;
          this.spawnCrow(-side * view.Lx * 1.15, view.Hu * 0.7, side, 0, 17);
          if (this.level >= 10) this.spawnCrow(side * view.Lx * 1.15, view.Hu * 0.75, -side, 0.4, 17);
          this.audio.chirp();
        }
      }
    }

    // ---- boss
    if (this.boss) {
      const b = this.boss, s = b.s;
      s.yTop = view.Hu * 0.62;
      this.bossApi.px = P.x;
      this.bossApi.shipY = view.shipY;
      this.bossApi.Hu = view.Hu;
      this.bossApi.Lx = Math.max(1, view.Lx - s.R - 0.2);
      this.bossApi.lvl = this.level;
      if (this.phase === 'bossIn') {
        s.y = s.yTop + s.yOff;
        s.bob = 0;
        s.t += dt;
        s.carve += (s.stage - s.carve) * Math.min(1, dt * 12);
        this.bossStep += dt;
        if (this.bossStep > 0.2 && this.bossStep - dt <= 0.2) this.audio.roar();
        if (this.bossStep > 1.3 && this.bossStep - dt <= 1.3) this.ui.say(s.name, s.def.intro, 3);
      } else if (this.phase !== 'over') {
        if (!s.dead) s.x = clamp(s.x, -this.bossApi.Lx, this.bossApi.Lx);
        b.update(dt, this.bossApi);
        if (s.mode === 'dash' && !s.hitPlayer && P.dying <= 0 && Math.abs(s.x - P.x) < s.R * 1.0 && s.y - s.R * 0.9 < view.shipY + 0.7) {
          s.hitPlayer = true;
          this.damage(30);
        }
        if (s.dead && s.deadT > 2.4 && !this.bossBanner) {
          this.bossBanner = true;
          this.ui.banner('BOSS CARVED!', s.name + ' IS DONE');
          this.spawnToken(s.x - 0.9, s.y, this.shield < 50 ? 2 : -1);
          this.spawnToken(s.x + 0.9, s.y + 0.4, -1);
          this.audio.clear();
        }
        if (s.dead) {
          this.burstN -= dt * 4;
          if (this.burstN > 0 && this.time > this.nextBurst) {
            this.nextBurst = this.time + 0.2;
            view.toWorld(s.x + rand(-1.2, 1.2) * s.R * 0.6, s.y + rand(-0.9, 0.9) * s.R * 0.6, s.d, _w);
            this.fx.burst(_w, s.R * view.K * s.d * 0.55, COL.ember, 3.5);
            this.fx.addShake(0.3);
          }
        }
      }
      if (s.mode !== 'aim' && s.mode !== 'fire') b.beam.visible = false;
      if (this.phase === 'boss' || this.phase === 'bossDead') {
        const inten = s.dead ? 0 : s.stage >= 1 ? 2 : 1;
        if (this.audio.intensity !== inten) this.audio.intensity = inten;
      }
    }

    // ---- knives
    const laserOn = this.power.laser > 0 && canAct && P.dying <= 0;
    const L = this.laserHit;
    L.x = P.x;
    L.hitY = null;
    L.on = 0;
    if (laserOn) {
      let hy = view.Hu + 1.5;
      for (const p of this.pumpkins) {
        if (!p.on || p.y < view.shipY + 0.6 || p.ghost && p.solid < 0.6) continue;
        if (Math.abs(p.x - P.x) < p.r * p.sx + 0.2) hy = Math.min(hy, p.y - p.r * 0.75);
      }
      if (this.boss && this.phase === 'boss' && Math.abs(this.boss.s.x - P.x) < this.boss.s.R * 1.02) hy = Math.min(hy, this.boss.s.y - this.boss.s.R * 0.72);
      L.hitY = hy < view.Hu + 1 ? hy : null;
      L.on = 1;
      for (const p of this.pumpkins) {
        if (!p.on || p.y < view.shipY + 0.6 || p.ghost && p.solid < 0.6) continue;
        if (Math.abs(p.x - P.x) < p.r * p.sx + 0.2 && p.y - p.r * 0.8 <= hy + 0.25) this.hitPumpkin(p, 2.7 * dt, 0, true);
      }
      if (this.boss && this.phase === 'boss' && Math.abs(this.boss.s.x - P.x) < this.boss.s.R * 1.02) this.hitBoss(1.7 * dt, P.x, true);
      for (const s of this.shots) if (s.on && s.y > view.shipY && Math.abs(s.x - P.x) < 0.38) this.popShot(s);
      this.power.laser -= dt;
      if (this.power.laser <= 0) this.audio.laserHum(false);
    }
    const firing = (this.keys.fire || this.touchFire) && canAct && P.dying <= 0 && this.phase !== 'over';
    P.fireT -= dt;
    if (firing && !laserOn && P.fireT <= 0) {
      P.fireT = this.power.rapid > 0 ? 0.085 : 0.15;
      P.recoil = 1;
      this.shotN++;
      this.proj.fire(P.x, view.shipY + 0.5, this.power.pierce > 0);
      this.audio.shot();
      this.fx.addShake(0.035);
      for (let i = 0; i < this.clones.length; i++) if ((this.shotN + i) % 2 === 0) this.proj.fire(this.clones[i].x, view.shipY + 0.35, false);
    }
    this.updateKnives(dt, P, canAct);

    // ---- enemy shots
    for (const s of this.shots) {
      if (!s.on) continue;
      s.t += dt;
      s.vy -= s.g * dt;
      s.vx += s.ax * dt;
      if (s.home) s.vx = clamp(s.vx + clamp(P.x - s.x, -1, 1) * s.home * dt, -3.2, 3.2);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.d = lerp(s.d0, view.shipDepth + 0.1, clamp((s.y0 - s.y) / Math.max(1, s.y0 - view.shipY), 0, 1.3));
      if (s.t > s.life || s.y < -1.5 || (s.t > 1.2 && s.y > view.Hu + 3) || Math.abs(s.x) > view.Lx + 5) {
        s.on = false;
        continue;
      }
      if (canAct && P.dying <= 0 && Math.abs(s.x - P.x) < 0.62 && Math.abs(s.y - view.shipY) < 0.5) {
        s.on = false;
        this.damage(KIND[s.kind].dmg || Math.round(10 + Math.min(12, this.level * 0.6)), s.x);
      }
    }

    // ---- crows
    for (const c of this.crows) {
      if (!c.on) continue;
      c.t += dt;
      if (c.t < 0) continue;
      const u = c.t / c.T;
      if (u >= 1) {
        c.on = false;
        continue;
      }
      const dip = Math.sin(Math.PI * u);
      const nx = c.x0 + c.side * view.Lx * 2.3 * u;
      const ny = c.y0 - (c.y0 - view.shipY - 0.8) * dip;
      c.vx = (nx - c.x) / Math.max(dt, 0.0001);
      c.vy = (ny - c.y) / Math.max(dt, 0.0001);
      c.vd = view.shipDepth + 0.7 - c.d0;
      c.x = nx;
      c.y = ny;
      c.d = lerp(c.d0, view.shipDepth + 0.7, dip);
      c.roll = clamp(-c.vx * 0.12, -0.9, 0.9);
      if (canAct && P.dying <= 0 && Math.abs(c.x - P.x) < 0.62 && Math.abs(c.y - view.shipY) < 0.55) {
        this.damage(18);
        c.on = false;
      }
    }

    // ---- tokens
    if (canAct && P.dying <= 0) {
      for (const t of this.tokens) {
        if (!t.on) continue;
        t.t += dt;
        const dx = P.x - t.x, dy = view.shipY - t.y, d2 = dx * dx + dy * dy;
        if (d2 < 6.5) {
          const d = Math.sqrt(d2) || 1;
          t.x += (dx / d) * 10 * dt;
          t.y += (dy / d) * 10 * dt;
        } else {
          t.y -= 3.4 * dt;
        }
        if (d2 < 0.8) {
          t.on = false;
          this.collect(t.kind);
        } else if (t.y < -1) t.on = false;
      }
    }

    // ---- game over: let the slow-motion death play out, then offer a restart
    if (this.state === 'over') {
      this.overT += dt;
      if (this.overT > 1.1 && !this.overShown) {
        this.overShown = true;
        this.ui.hud(false);
        this.ui.screen('gameover');
      }
      return;
    }
    // ---- powers, combo, hud
    if (playing && (this.phase === 'fight' || this.phase === 'enter' || this.phase === 'clear')) {
      this.audio.intensity = this.combo >= 4 || (this.form && this.form.adv > 0.5) ? 2 : 1;
    }
    if (playing) {
      if (this.power.rapid > 0) this.power.rapid -= dt;
      if (this.power.pierce > 0) this.power.pierce -= dt;
      if (this.comboT > 0 && (this.comboT -= dt) <= 0) {
        this.combo = 0;
        this.ui.comboOff();
      }
      const w = this.shield < 35 && P.dying <= 0 ? Math.round((0.35 + 0.25 * Math.sin(this.time * 8)) * 20) / 20 : 0;
      if (w !== this.warnV) {
        this.warnV = w;
        this.ui.warn(w);
      }
    }
  }

  phaseStep(dt, playing) {
    switch (this.phase) {
      case 'enter':
        this.phaseT -= dt;
        this.form.eo = 7 * (1 - easeOutCubic(clamp(1 - this.phaseT / 1.0, 0, 1)));
        if (this.phaseT <= 0) {
          this.form.eo = 0;
          this.phase = 'fight';
        }
        break;
      case 'fight': {
        let alive = 0;
        for (const p of this.pumpkins) if (p.on) {
          alive++;
          if (!p.free && p.y - p.r < view.loseLine && playing) {
            this.gameOver();
            return;
          }
        }
        if (alive === 0 && playing) {
          this.phase = 'clear';
          this.phaseT = 0;
          const bonus = 100 + 25 * this.level;
          this.charges = Math.min(3, this.charges + 1);
          this.ui.screech(this.charges);
          this.fx.slowMo(0.4, 0.5);
          this.ui.banner('PATCH CLEARED', '+' + bonus + ' BONUS');
          this.addScore(bonus, 0, view.Hu * 0.5, '#ffd23f', true);
          this.audio.clear();
          this.ui.wave(0);
          for (const s of this.shots) if (s.on) this.popShot(s);
          for (const c of this.crows) c.on = false;
        }
        break;
      }
      case 'clear':
        this.phaseT += dt;
        if (this.phaseT > 2.4) {
          this.level++;
          this.startLevel();
        }
        break;
      case 'bossIn':
        this.phaseT -= dt;
        if (this.boss) {
          const u = clamp(this.phaseT / 2.3, 0, 1);
          this.boss.s.yOff = view.Hu * 0.75 * u * u;
        }
        if (this.phaseT <= 0 && this.boss) {
          this.boss.s.yOff = 0;
          this.phase = 'boss';
          this.boss.s.mode = 'idle';
          this.boss.s.timer = 1.3;
          this.bossBanner = false;
          this.ui.boss(this.boss.s.name, 1);
          this.fx.addShake(0.5);
        }
        break;
      case 'boss':
        if (this.boss) this.ui.boss(this.boss.s.name, Math.max(0, this.boss.s.hp) / this.boss.s.max);
        break;
      case 'bossDead':
        this.phaseT += dt;
        if (this.phaseT > 3.9 && this.boss) {
          this.boss.dispose();
          this.boss = null;
          this.level++;
          this.startLevel();
        }
        break;
      default:
        break;
    }
  }

  updateFormation(dt) {
    const f = this.form;
    if (!f) return;
    let alive = 0;
    for (const p of this.pumpkins) if (p.on && !p.free) alive++;
    f.g = 1 + 0.22 * f.adv;
    f.cy = lerp(f.yFar, f.yNear, f.adv) + f.eo;
    f.d = lerp(27, 15, f.adv);
    // the patch roams from screen edge to screen edge, like the original invaders
    f.drift = clamp(view.Wu / 2 + 0.35 - f.halfW * f.g, 0, 2.4);
    if (this.phase === 'fight' && alive > 0) {
      const sp = Math.min(2.6, f.base * (1 + 0.45 * (1 - alive / f.total)) * (1 + 0.35 * f.adv));
      f.cx += f.dir * sp * dt;
      if (f.cx > f.drift) {
        f.cx = f.drift;
        f.dir = -1;
        this.drop();
      } else if (f.cx < -f.drift) {
        f.cx = -f.drift;
        f.dir = 1;
        this.drop();
      }
    }
    f.adv += (f.advT - f.adv) * Math.min(1, dt * 7);
    f.bobT += dt;
    for (const p of this.pumpkins) {
      if (!p.on || p.free) continue;
      p.x = f.cx + p.fx * f.g + p.ox;
      p.y = f.cy + p.fy * f.g + Math.sin(f.bobT * 2 + p.phase) * 0.04;
    }
  }
  drop() {
    const f = this.form;
    f.advT = Math.min(1, f.advT + f.step);
    this.audio.tom(this.audio.now(), 0.3);
    this.fx.addShake(0.08);
  }

  updateGourd(p, dt) {
    p.dodgeT -= dt;
    if (p.dodging) {
      p.ox += (p.dodgeTo - p.ox) * Math.min(1, dt * 16);
      if (p.dodgeT < 0.3) p.dodging = false;
      return;
    }
    p.ox = damp(p.ox, 0, 2.5, dt);
    if (p.dodgeT > 0) return;
    for (const k of this.proj.list) {
      if (k.on && Math.abs(k.x - p.x) < 0.55 && k.y < p.y && p.y - k.y < 3.4) {
        if (Math.random() < 0.42) {
          p.dodgeTo = (p.x > 0 ? -1 : 1) * rand(0.75, 1.1);
          p.dodging = true;
          this.audio.token();
        }
        p.dodgeT = 1.0;
        break;
      }
    }
  }

  fireFromFormation() {
    const P = this.player, cols = new Map();
    for (const p of this.pumpkins) {
      if (!p.on || p.free || !p.lit || p.litT > 0 || !p.spitter || p.solid < 0.6) continue;
      if (p.kind !== JACK && p.kind !== GOURD) continue;
      const key = Math.round(p.fx * 10);
      const q = cols.get(key);
      if (!q || p.fy < q.fy) cols.set(key, p); // the lowest pumpkin in each column is the one that spits
    }
    const list = Array.from(cols.values());
    if (!list.length) {
      this.seedAcc = Math.min(this.seedAcc, 1);
      return;
    }
    const p = pick(list);
    const sp = Math.min(9, 4.6 + 0.28 * this.level);
    const a = Math.atan2(P.x + rand(-0.7, 0.7) - p.x, p.y - view.shipY);
    this.spawnShot(0, p.x, p.y - p.r, p.wd, Math.sin(a) * sp, -Math.cos(a) * sp);
  }

  updateKnives(dt, P, canAct) {
    const boss = this.boss && this.phase === 'boss' && !this.boss.s.dead ? this.boss.s : null;
    for (const k of this.proj.list) {
      if (!k.on) continue;
      k.age += dt;
      k.y += 36 * dt;
      if (k.y > view.Hu + 0.8) {
        k.on = false;
        continue;
      }
      if (!canAct) continue;
      let done = false;
      for (const s of this.shots) {
        if (s.on && KIND[s.kind].hit && Math.abs(k.x - s.x) < 0.36 && Math.abs(k.y - s.y) < 0.4) {
          this.popShot(s);
          if (!k.pierce) {
            k.on = false;
            done = true;
          }
          break;
        }
      }
      if (done) continue;
      for (const c of this.crows) {
        if (c.on && c.t >= 0 && Math.abs(k.x - c.x) < 0.55 && Math.abs(k.y - c.y) < 0.45) {
          this.killCrow(c);
          if (!k.pierce) {
            k.on = false;
            done = true;
          }
          break;
        }
      }
      if (done) continue;
      let best = null;
      for (const p of this.pumpkins) {
        if (!p.on || (p.ghost && p.solid < 0.6) || k.hits.includes(p.id)) continue;
        if (Math.abs(k.x - p.x) < p.r * p.sx * 0.95 + 0.12 && Math.abs(k.y - p.y) < p.r * p.sy + 0.28) {
          if (!best || p.y < best.y) best = p;
        }
      }
      if (best) {
        this.hitPumpkin(best, 1, k.x - best.x);
        if (k.pierce) {
          k.hits.push(best.id);
          if (k.hits.length > 6) k.on = false;
        } else k.on = false;
        continue;
      }
      if (boss && Math.abs(k.x - boss.x) < boss.R * 1.02 && Math.abs(k.y - boss.y) < boss.R * 0.95) {
        this.hitBoss(1, k.x, false);
        view.toWorld(k.x, k.y, boss.d, _w);
        this.fx.hit(_w, _w2.set(0, 0, 1), COL.ember, boss.R * view.K * boss.d * 0.35);
        this.fx.addShake(0.05);
        k.on = false; // even a piercing knife stops in a boss
      }
    }
  }

  collect(kind) {
    const P = this.player;
    const kc = TOKEN_KINDS[kind];
    this.ui.floater(P.x, view.shipY + 1.1, POWER_NAME[kind], '#' + kc.col.toString(16).padStart(6, '0'), true);
    this.fx.ring(this.ship.pos, view.K * view.shipDepth * 0.5, COL.white, 5, 0.4);
    this.audio.power();
    if (kind === 0) {
      this.power.laser = 7;
      this.audio.laserHum(true);
    } else if (kind === 1) {
      if (this.clones.length < 2) this.clones.push({ x: P.x, t: 14 });
      else for (const c of this.clones) c.t = 14;
      this.audio.chirp();
    } else if (kind === 2) {
      this.shield = Math.min(100, this.shield + 50);
      this.fx.ring(this.ship.pos, view.K * view.shipDepth * 0.6, COL.cyan, 4, 0.5);
    } else if (kind === 3) this.power.rapid = 9;
    else this.power.pierce = 8;
  }

  /** Cache world positions for everything (used by drawing and by effects spawned this frame). */
  layout() {
    const f = this.form;
    for (const p of this.pumpkins) {
      if (!p.on) continue;
      p.wd = p.free ? 19 : (f ? f.d : 20) + p.dOff;
      view.toWorld(p.x, p.y, p.wd, _w);
      p.wx = _w.x; p.wy = _w.y; p.wz = _w.z;
    }
  }

  // ------------------------------------------------------------ draw
  render(dt) {
    const P = this.player, fx = this.fx, field = this.field;
    const playing = this.state === 'play';
    const lit = [];
    field.begin();
    for (const p of this.pumpkins) {
      if (!p.on) continue;
      const k = view.K * p.wd * p.r;
      const born = p.born < 1 ? Math.max(0.01, easeOutBack(p.born)) : 1;
      field.push(p.wx, p.wy, p.wz, k * p.sx * born, k * p.sy * born, k * p.sz * born, p.cr, p.cg, p.cb, p.carve, p.flash, p.squash, p.tilt * p.hitDx, p.phase, p.face, p.ghost, p.solid);
      if (p.carve > 0.05) lit.push(p);
    }
    if (this.boss) this.boss.draw(field, this.bossApi);
    field.end();

    // lantern halos, and the light they throw on the fog
    for (const p of lit) {
      const k = view.K * p.wd * p.r;
      const fl = 0.8 + 0.2 * Math.sin(this.time * 11 + p.phase * 6) * Math.sin(this.time * 7.3 + p.phase);
      const a = 0.13 * fl * Math.min(1, p.carve) * (p.ghost ? p.solid : 1);
      if (p.ghost) fx.glow(p.wx, p.wy, p.wz, 0.5 * a, 0.8 * a, 1.0 * a, k * 5.0);
      else {
        fx.glow(p.wx, p.wy, p.wz, 1.0 * a, 0.42 * a, 0.06 * a, k * 7.0);
        fx.glow(p.wx, p.wy, p.wz, 1.0 * a * 1.5, 0.55 * a * 1.5, 0.08 * a * 1.5, k * 2.6);
      }
    }
    lit.sort((a, b) => a.y - b.y);
    for (let i = 0; i < 4; i++) {
      const p = lit[i];
      if (!p || p.ghost) {
        fx.lc[(1 + i) * 4 + 3] = 0;
        continue;
      }
      const fl = 0.82 + 0.18 * Math.sin(this.time * 11 + p.phase * 6);
      fx.setLight(1 + i, p.wx, p.wy - view.K * p.wd * p.r * 0.4, p.wz, COL.ember, 0.5 * p.wd * fl * Math.min(1, p.carve));
    }
    const sp = this.ship.pos;
    fx.setLight(0, sp.x, sp.y - 0.1, sp.z, COL.cyan, 16);

    // ships
    const ships = [];
    if ((playing || this.state === 'title') && P.dying <= 0.75) {
      const bob = Math.sin(this.time * 3.1) * 0.03;
      const inv = P.inv > 0 && P.inv > 0.4 ? Math.floor(this.time * 14) % 2 === 1 : false;
      // on the title screen the bat patrols lazily in front of the tips
      const tx0 = this.state === 'title' ? Math.sin(this.time * 0.55) * 1.15 : P.x;
      const tRoll = this.state === 'title' ? -Math.cos(this.time * 0.55) * 0.42 : P.roll;
      ships.push({ x: tx0, dy: bob, roll: tRoll, yaw: -tRoll * 0.5, pitch: P.recoil * 0.16, phase: 0, blink: inv || P.dying > 0 });
      for (let i = 0; i < this.clones.length; i++) {
        const c = this.clones[i];
        ships.push({ x: c.x, dy: bob * 0.8 - 0.12, dd: 0.22, scale: 0.82, roll: clamp(-c.vx * 0.05, -0.7, 0.7), phase: i * 2.1 + 1, blink: false });
      }
    }
    this.ship.update(dt, ships, this.shield > 0 && (this.shield < 99.5 || this.ship.hurt > 0.05) ? 0.14 + (35 - Math.min(35, this.shield)) * 0.012 : 0.0,
      this.shield < 35 ? 0xff5a7a : 0x5be3ff, 1.0, P.recoil);

    this.proj.draw(this.time, this.laserHit, this.shots.filter((s) => s.on).map((s) => this.decorateShot(s)), this.tokens, this.crows);

    // HUD values that change every frame
    this.ui.shield(Math.max(0, this.shield) / 100, this.shield < 35);
    if (playing) {
      const pw = this.power;
      this.ui.powers({ laser: Math.max(0, pw.laser) / 7, rapid: Math.max(0, pw.rapid) / 9, pierce: Math.max(0, pw.pierce) / 8,
        clone: this.clones.length ? Math.min(...this.clones.map((c) => c.t)) / 14 : 0 });
    }
  }
  decorateShot(s) {
    const K = KIND[s.kind];
    s.r = K.r; s.g = K.g; s.b = K.b;
    s.sx = K.s[0]; s.sy = K.s[1]; s.sz = K.s[2];
    s.gr = K.gc[0]; s.gg = K.gc[1]; s.gb = K.gc[2];
    s.halo = K.halo; s.haloA = K.ha * (0.8 + 0.2 * Math.sin(this.time * 20 + s.spin)); s.glow = K.e;
    return s;
  }
}
const _c2 = new THREE.Color();
