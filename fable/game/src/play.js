// The rules of the game: the bat, the knives, the waves of pumpkins, power-ups,
// candle flames, combos, the screech, level flow and scoring.
import * as THREE from 'three';
import { XMAX, GROUND_Y, R_P, SAVE_BEST } from './config.js';
import { mergeParts, xf, makeLit } from './geo.js';
import { PumpkinBatch } from './pumpkins.js';
import { Bat, makeBubble } from './bat.js';
import { Boss } from './bosses.js';
import { PALETTES } from './world.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);

const TYPES = {
  norm:    { hp: 3, scale: 1.0,  score: 100, flames: 2, col: [1.0, 0.43, 0.07],  glow: [1.0, 0.7, 0.22] },
  shooter: { hp: 3, scale: 1.0,  score: 150, flames: 2, col: [0.95, 0.2, 0.1],   glow: [1.0, 0.88, 0.38] },
  diver:   { hp: 2, scale: 0.78, score: 200, flames: 3, col: [0.42, 0.82, 0.2],  glow: [0.78, 1.0, 0.3] },
  mini:    { hp: 8, scale: 1.55, score: 600, flames: 7, col: [0.93, 0.9, 0.84],  glow: [0.4, 0.92, 1.0] },
  batkin:  { hp: 2, scale: 0.72, score: 150, flames: 2, col: [0.58, 0.33, 0.9],  glow: [1.0, 0.3, 0.55] },
  guard:   { hp: 4, scale: 0.95, score: 150, flames: 2, col: [0.62, 0.24, 0.13], glow: [0.5, 1.0, 0.32] },
};

const TOKENS = {
  laser:  { css: '#58e6ff', rgb: [0.35, 0.9, 1.0],  label: 'LASER',        pop: 'MOONBEAM LASER!' },
  clone:  { css: '#b78cff', rgb: [0.72, 0.55, 1.0], label: 'WINGMEN',      pop: 'WINGMEN!' },
  shield: { css: '#5dffb0', rgb: [0.36, 1.0, 0.7],  label: 'SHIELD',       pop: 'SHIELD +50' },
  rapid:  { css: '#ffe04a', rgb: [1.0, 0.88, 0.3],  label: 'RAPID FIRE',   pop: 'RAPID FIRE!' },
  pierce: { css: '#ff6ad5', rgb: [1.0, 0.42, 0.84], label: 'PIERCE KNIFE', pop: 'PIERCE KNIFE!' },
  heart:  { css: '#ff4d6d', rgb: [1.0, 0.3, 0.42],  label: 'LIFE',         pop: '+1 LIFE!' },
};
const TOKEN_KEYS = ['laser', 'clone', 'shield', 'rapid', 'pierce', 'heart'];

const SHOTS = {
  seed: { r: 0.27, dmg: 15, hp: 0, col: [1.0, 0.5, 0.45],  glow: [1.0, 0.06, 0.1], mesh: 0, homing: 0 },
  book: { r: 0.42, dmg: 18, hp: 1, col: [0.95, 0.25, 0.25], glow: [1.0, 0.35, 0.3], mesh: 1, homing: 0 },
  orb:  { r: 0.34, dmg: 20, hp: 1, col: [1.0, 0.6, 0.97],  glow: [0.9, 0.2, 0.95], mesh: 2, homing: 1.5 },
  fire: { r: 0.32, dmg: 22, hp: 0, col: [0.88, 1.0, 0.62], glow: [0.3, 1.0, 0.2],  mesh: 2, homing: 0 },
};

const CHEERS = ['NICE!', 'CARVE-TASTIC!', 'SMASHING!', 'GOURD-GEOUS!', 'FANG-TASTIC!', 'SPOOKTACULAR!', 'UN-BOO-LIEVABLE!', 'MONSTER COMBO!'];
const COMBO_TIME = 2.7;
const MAX_LIVES = 5;
const P_XMAX = 4.4;     // the bat stops a little short of the edge so its wings stay on screen

function levelSpec(level) {
  if (level % 3 === 0) {
    const i = level / 3 - 1;
    return { boss: i % 3, tier: Math.floor(i / 3) };
  }
  const n = level - Math.floor(level / 3); // 1, 2, 3 ... counting only ordinary waves
  const table = [
    null,
    { rows: 3, cols: 5, layout: 'grid',    speed: 0.7,  step: 0.5,  shoot: 0,    fire: [9, 9],     divers: 0, minis: 0, shotV: 5.0, hint: 'CARVE THEM ALL!' },
    { rows: 4, cols: 6, layout: 'vee',     speed: 0.85, step: 0.58, shoot: 0.16, fire: [3.2, 6.0], divers: 0, minis: 1, shotV: 5.4, hint: 'RED ONES SPIT SEEDS' },
    { rows: 5, cols: 6, layout: 'grid',    speed: 0.95, step: 0.64, shoot: 0.22, fire: [2.8, 5.4], divers: 3, minis: 1, shotV: 6.2, hint: 'GREEN GOURDS DIVE!' },
    { rows: 5, cols: 6, layout: 'arch',    speed: 1.1,  step: 0.7,  shoot: 0.28, fire: [2.4, 4.8], divers: 4, minis: 2, shotV: 6.9, spread: 2, hint: 'KEEP THE COMBO BURNING' },
    { rows: 6, cols: 6, layout: 'checker', speed: 1.25, step: 0.76, shoot: 0.36, fire: [2.0, 4.2], divers: 5, minis: 2, shotV: 7.6, spread: 2, hint: 'THE BLOOD MOON RISES' },
    { rows: 6, cols: 6, layout: 'grid',    speed: 1.4,  step: 0.82, shoot: 0.4,  fire: [1.8, 3.8], divers: 6, minis: 3, shotV: 8.2, spread: 2, hint: 'NO MERCY FOR GOURDS' },
  ];
  if (n < table.length) return table[n];
  const k = n - 6;
  return {
    rows: 6, cols: 6, layout: ['vee', 'grid', 'arch', 'checker'][n % 4],
    speed: Math.min(2.4, 1.4 + k * 0.1), step: Math.min(1.15, 0.82 + k * 0.03),
    shoot: Math.min(0.55, 0.4 + k * 0.02),
    fire: [Math.max(1.1, 1.8 - k * 0.08), Math.max(2.2, 3.8 - k * 0.15)],
    divers: Math.min(9, 6 + (k >> 1)), minis: Math.min(4, 3 + (k >> 2)),
    shotV: Math.min(11.5, 8.2 + k * 0.3), spread: 3, hint: 'ENDLESS NIGHT',
  };
}

function makeEnemy(id) {
  return {
    id, alive: false, type: 'norm', state: 'home', home: 0,
    x: 0, y: 0, z: 0, sx: 0, sz: 0, ex: 0, ey: 0, ez: 0, en: 1, enDur: 1,
    hp: 3, maxHp: 3, carve: 0, carveTo: 0, scale: 1, face: 0, col: TYPES.norm.col, glow: TYPES.norm.glow,
    flash: 0, kick: 0, pulse: 0, seed: 0, t: 0, t2: 0, charge: 0, shootT: 0, diveT: 0, canDive: false,
    vx: 0, vz: 0, roll: 0, pend: 0, grow: 1,
  };
}

// ---- power-up badge art, drawn in code ----
function iconTexture(type) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const col = TOKENS[type].css;
  g.beginPath(); g.arc(64, 64, 54, 0, 7);
  g.fillStyle = 'rgba(14,9,36,0.94)'; g.fill();
  g.lineWidth = 9; g.strokeStyle = col; g.stroke();
  g.beginPath(); g.arc(64, 64, 45, 0, 7);
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.stroke();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.lineCap = 'round';
  const poly = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
  const knife = (x, y, s, rot) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    g.fillStyle = '#f2f6ff'; poly([[0, -30], [8, -4], [0, 4], [-8, -4]]);
    g.fillStyle = col; g.fillRect(-9, 4, 18, 5);
    g.fillStyle = '#b98652'; g.fillRect(-4, 9, 8, 18);
    g.restore();
  };
  const bat = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath();
    g.moveTo(0, -6); g.lineTo(4, -14); g.lineTo(6, -6);
    g.quadraticCurveTo(22, -16, 34, -6); g.quadraticCurveTo(26, -2, 24, 8);
    g.quadraticCurveTo(18, 2, 12, 6); g.quadraticCurveTo(6, 14, 0, 16);
    g.quadraticCurveTo(-6, 14, -12, 6); g.quadraticCurveTo(-18, 2, -24, 8);
    g.quadraticCurveTo(-26, -2, -34, -6); g.quadraticCurveTo(-22, -16, -6, -6);
    g.lineTo(-4, -14); g.closePath(); g.fill();
    g.restore();
  };
  if (type === 'laser') {
    g.fillStyle = col;
    poly([[74, 22], [42, 70], [60, 70], [50, 106], [88, 56], [68, 56]]);
  } else if (type === 'clone') {
    g.fillStyle = col; bat(48, 52, 0.85);
    g.fillStyle = '#ffffff'; bat(78, 78, 0.85);
  } else if (type === 'shield') {
    g.beginPath(); g.moveTo(64, 26); g.lineTo(94, 38); g.lineTo(94, 62);
    g.quadraticCurveTo(92, 90, 64, 104); g.quadraticCurveTo(36, 90, 34, 62); g.lineTo(34, 38); g.closePath();
    g.fillStyle = col; g.fill();
    g.fillStyle = 'rgba(14,9,36,0.9)'; g.fillRect(58, 44, 12, 42); g.fillRect(44, 58, 40, 12);
  } else if (type === 'rapid') {
    knife(40, 70, 0.95, 0); knife(64, 62, 1.1, 0); knife(88, 70, 0.95, 0);
  } else if (type === 'pierce') {
    g.lineWidth = 7; g.strokeStyle = col;
    g.beginPath(); g.arc(50, 78, 17, 0, 7); g.stroke();
    knife(70, 56, 1.55, 0.72);
  } else {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(64, 100);
    g.bezierCurveTo(18, 70, 26, 28, 52, 30); g.bezierCurveTo(60, 31, 64, 38, 64, 44);
    g.bezierCurveTo(64, 38, 68, 31, 76, 30); g.bezierCurveTo(102, 28, 110, 70, 64, 100);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(48, 48, 6, 0, 7); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 2;
  return tex;
}

const BEAM_VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const BEAM_FS = /* glsl */`
uniform float uTime;
uniform float uPower;
uniform vec3 uColor;
varying vec2 vUv;
void main(){
  float x = (vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 26.0);
  float halo = exp(-x * x * 3.2) * 0.5;
  float fl = 0.82 + 0.18 * sin(vUv.y * 70.0 - uTime * 46.0) * sin(vUv.y * 23.0 - uTime * 31.0);
  float fade = (1.0 - smoothstep(0.7, 1.0, vUv.y)) * smoothstep(0.0, 0.02, vUv.y);
  vec3 c = uColor * halo * fl + vec3(1.0) * core;
  gl_FragColor = vec4(c * fade * uPower, 1.0);
}
`;

export class Game {
  constructor(o) {
    this.world = o.world; this.fx = o.fx; this.hud = o.hud; this.audio = o.audio; this.input = o.input;
    const scene = this.world.scene, u = this.world.u;
    this.state = 'title';       // title | play | over
    this.phase = 'idle';        // opening | intro | fight | bossIntro | clear
    this.paused = false;
    this.t = 0; this.realT = 0;
    this.timeScale = 1; this.timeScaleTo = 1; this.slowT = 0; this.hitStop = 0; this.lastStop = -9;
    this.best = 0;
    try { this.best = parseInt(localStorage.getItem(SAVE_BEST) || '0', 10) || 0; } catch (e) { /* private mode */ }
    this.onGameOver = null;

    this.pk = new PumpkinBatch(64, u);
    scene.add(this.pk.mesh);
    this.bat = new Bat(u, 1, false);
    scene.add(this.bat.group);
    this.bubble = makeBubble();
    scene.add(this.bubble);
    this.cloneBats = [];
    for (let i = 0; i < 4; i++) {
      const b = new Bat(u, 0.62, true);
      b.group.visible = false;
      scene.add(b.group);
      this.cloneBats.push(b);
    }
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    this._buildKnives(scene);
    this._buildShots(scene);
    this._buildTokens(scene);
    this._buildBeam(scene, u);
    this._buildWitch(scene, u);

    this.enemies = [];
    for (let i = 0; i < 60; i++) this.enemies.push(makeEnemy(i + 1));
    this.bullets = [];
    for (let i = 0; i < 80; i++) this.bullets.push({ on: false, x: 0, z: 0, vx: 0, vz: 0, pierce: false, hits: [] });
    this.shots = [];
    for (let i = 0; i < 96; i++) this.shots.push({ on: false, type: 'seed', x: 0, z: 0, vx: 0, vz: 0, t: 0, col: SHOTS.seed.col, spin: 0 });
    this.flames = [];
    for (let i = 0; i < 80; i++) this.flames.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, seed: 0 });
    this.tokens = [];
    for (let i = 0; i < 5; i++) this.tokens.push({ on: false, type: 'laser', x: 0, z: 0, t: 0 });
    this.flashes = [];
    for (let i = 0; i < 14; i++) this.flashes.push({ t: 0, dur: 1, x: 0, z: 0, r: 1, c: [1, 1, 1] });
    this.clones = [];
    this.player = { x: 0, tx: 0, z: 0, alive: true, visible: true, inv: 0, fireT: 0, recoil: 0, bank: 0, deadT: 0, flap: 0, hitFlash: 0, enter: 1 };
    this.form = { ox: 0, oz: 0, ozTo: 0, dir: 1, speed: 1, step: 0.6, total: 0, left: 0 };
    this.wave = { on: false, r: 0, x: 0, z: 0, dmg: 1, hit: new Set(), bossHit: false };
    this.witch = { on: false, x: 0, z: -6, dir: 1, passes: 0, t: 0 };
    this.boss = null;
    this.resetRun();
    this.setupTitle();
  }

  // ------------------------------------------------------------ building
  _buildKnives(scene) {
    const geo = mergeParts([
      { geo: new THREE.ConeGeometry(0.13, 0.78, 4), matrix: xf(0, 0, -0.3, -Math.PI / 2, 0, 0, 1, 1, 0.3), color: 0xf2f6ff },
      { geo: new THREE.BoxGeometry(0.34, 0.06, 0.07), matrix: xf(0, 0, 0.1), color: 0xffd76a },
      { geo: new THREE.BoxGeometry(0.11, 0.08, 0.34), matrix: xf(0, 0, 0.3), color: 0x9a6a3c },
    ]);
    this.knives = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 80);
    this.knives.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.knives.frustumCulled = false;
    this.knives.count = 0;
    this.knives.setColorAt(0, this._col.setRGB(1, 1, 1));
    scene.add(this.knives);
  }

  _buildShots(scene) {
    const mat = () => new THREE.MeshBasicMaterial({ fog: false });
    const cone = new THREE.ConeGeometry(0.2, 0.56, 7);
    cone.rotateX(Math.PI / 2);
    const geos = [cone, new THREE.BoxGeometry(0.62, 0.16, 0.8), new THREE.SphereGeometry(0.3, 10, 8)];
    this.shotMeshes = geos.map((g) => {
      const m = new THREE.InstancedMesh(g, mat(), 96);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      m.setColorAt(0, this._col.setRGB(1, 1, 1));
      scene.add(m);
      return m;
    });
    this.shotCount = [0, 0, 0];
  }

  _buildTokens(scene) {
    this.tokenMats = {};
    for (const k of TOKEN_KEYS) {
      this.tokenMats[k] = new THREE.SpriteMaterial({ map: iconTexture(k), transparent: true, depthWrite: false, fog: false });
    }
    this.tokenSprites = [];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Sprite(this.tokenMats.laser);
      s.visible = false;
      s.renderOrder = 35;
      scene.add(s);
      this.tokenSprites.push(s);
    }
  }

  _buildBeam(scene, u) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -0.5);
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: u.uTime, uPower: { value: 1 }, uColor: { value: new THREE.Vector3(0.3, 0.85, 1.0) } },
      vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.beam = new THREE.Mesh(g, this.beamMat);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 22;
    this.beam.visible = false;
    scene.add(this.beam);
  }

  _buildWitch(scene, u) {
    const robe = 0x5b2a8c, hat = 0x1c1230, skin = 0x7fd46a, wood = 0x9a6a3c, straw = 0xe0b050;
    const geo = mergeParts([
      { geo: new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), matrix: xf(0, 0, 0, 0, 0, Math.PI / 2), color: wood },
      { geo: new THREE.ConeGeometry(0.3, 0.9, 8), matrix: xf(-1.45, 0, 0, 0, 0, -Math.PI / 2), color: straw },
      { geo: new THREE.ConeGeometry(0.42, 1.0, 8), matrix: xf(0.05, 0.5, 0), color: robe },
      { geo: new THREE.SphereGeometry(0.24, 10, 8), matrix: xf(0.12, 1.05, 0), color: skin },
      { geo: new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), matrix: xf(0.12, 1.24, 0, 0, 0, -0.15), color: hat },
      { geo: new THREE.ConeGeometry(0.25, 0.7, 8), matrix: xf(0.06, 1.6, 0, 0, 0, 0.2), color: hat },
      { geo: new THREE.ConeGeometry(0.07, 0.22, 5), matrix: xf(0.4, 1.02, 0, 0, 0, -Math.PI / 2), color: skin },
    ]);
    this.witchMesh = new THREE.Mesh(geo, makeLit(u, { rim: 0.7, emit: [0.05, 0.03, 0.08] }));
    this.witchMesh.visible = false;
    this.witchMesh.frustumCulled = false;
    scene.add(this.witchMesh);
  }

  // ------------------------------------------------------------ run / level flow
  resetRun() {
    this.score = 0; this.lives = 3; this.shield = 100; this.level = 0; this.dmgScale = 1;
    this.combo = 0; this.comboT = 0; this.mult = 1; this.maxMult = 1; this.carved = 0;
    this.screech = 0; this.flameChain = 0; this.flameChainT = 0;
    this.pow = { laser: 0, rapid: 0, pierce: 0 };
    this.sinceDrop = 0; this.shushT = 0; this.fireLatch = 0; this.volley = 0;
    this.lowT = 0; this.bubbleHit = 0; this.laserTick = 0;
    this.timeScale = 1; this.timeScaleTo = 1; this.slowT = 0; this.hitStop = 0;
    this.hintT = 0; this.hinted = false; this.screechHinted = false;
    for (const e of this.enemies) e.alive = false;
    for (const b of this.bullets) b.on = false;
    for (const s of this.shots) s.on = false;
    for (const f of this.flames) f.on = false;
    for (const k of this.tokens) k.on = false;
    for (const f of this.flashes) f.t = 0;
    this.clones.length = 0;
    this.wave.on = false;
    this.witch.on = false; this.witchT = 0; this.witchDone = true;
    if (this.boss) { this.boss.dispose(); this.boss = null; }
    const p = this.player;
    p.x = p.tx = 0; p.z = 0; p.alive = true; p.visible = true; p.inv = 0; p.fireT = 0; p.recoil = 0; p.deadT = 0; p.hitFlash = 0; p.enter = 1;
    this.form.total = this.form.left = 0;
    this.fx.setRays(false);
    this.audio.setLaser(false);
  }

  setupTitle() {
    this.state = 'title';
    this.phase = 'idle';
    const xs = [-3.3, -1.65, 0, 1.65, 3.3];
    xs.forEach((x, i) => {
      const e = this.spawnEnemy('norm', x, -10.5 - Math.abs(x) * 0.75);
      e.state = 'idle';
      e.seed = i * 0.19 + 0.05;
      e.face = i % 4;
    });
    this.world.setPalette(0, true);
    this.world.speedTo = 1.6;
  }

  start() {
    const hadIdle = this.enemies.some((e) => e.alive && e.state === 'idle');
    const idle = this.enemies.filter((e) => e.alive && e.state === 'idle').map((e) => ({ x: e.sx, z: e.sz, seed: e.seed, face: e.face, carve: e.carve }));
    this.resetRun();
    this.state = 'play';
    this.bestAtStart = this.best;
    parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
    this.hud.showGame(true);
    this.hud.clearBanner();
    this.fx.pops.clear();
    this.audio.setMode('game');
    this.audio.setMuffle(0);
    this.world.setPalette(0, false);
    if (hadIdle) {
      // the opening: one free screech that carves and bursts the title pumpkins
      for (const d of idle) {
        const e = this.spawnEnemy('norm', d.x, d.z);
        e.state = 'idle'; e.seed = d.seed; e.face = d.face; e.carve = d.carve; e.carveTo = d.carve; e.t = 99;
      }
      this.phase = 'opening'; this.phaseT = 0;
      this.startWave(99, false);
      this.audio.whenReady(() => { this.audio.thunder(); this.audio.screech(); }, 1200);
      this.hud.flash('#dfe8ff', 0.55, 0.6);
      this.world.shake(0.7);
    } else {
      this.beginLevel(1);
    }
    const p = this.player;
    p.enter = 0;
  }

  beginLevel(n) {
    this.level = n;
    this.phaseT = 0;
    this.dmgScale = Math.min(2.2, 1 + 0.09 * (n - 1));   // every hit stings a little more each wave
    if (this.wave.dmg > 50) this.wave.on = false;
    for (const e of this.enemies) if (e.alive && e.state === 'idle') e.alive = false;
    const spec = this.spec = levelSpec(n);
    const act = Math.floor((n - 1) / 3);
    this.world.setPalette(act % 3, false);
    this.witchDone = true;
    this.hud.setWave('WAVE ' + n, (n - 1) % 3, spec.boss !== undefined);
    if (spec.boss !== undefined) {
      this.phase = 'bossIntro';
      this.boss = new Boss(this, spec.boss, spec.tier);
      this.hud.banner(this.boss.name, this.boss.def.tag, 'boss', 2.7);
      this.hud.flash('#ff2040', 0.28, 0.9);
      this.audio.bossWarn();
      this.audio.setMode('boss');
      this.world.speedTo = 4.4;
      this.world.shake(0.5);
    } else {
      this.phase = 'intro';
      this.buildFormation(spec);
      const sub = (n % 3 === 1 && n > 1) ? 'NIGHT ' + (act + 1) + ' \u00b7 ' + PALETTES[act % 3].name : spec.hint;
      this.hud.banner('WAVE ' + n, sub, '', 1.9);
      this.audio.setMode('game');
      this.world.speedTo = 2.6 + Math.min(2, n * 0.12);
      if (n >= 2) { this.witchDone = Math.random() > 0.4; this.witchT = rand(7, 15); }
    }
  }

  buildFormation(spec) {
    const f = this.form;
    f.ox = 0; f.oz = 0; f.ozTo = 0; f.dir = Math.random() < 0.5 ? -1 : 1;
    f.speed = spec.speed; f.step = spec.step;
    const dx = 1.5, dz = 2.15, zFront = -10.2;
    const slots = [];
    const mid = (spec.cols - 1) / 2;
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const off = c - mid;
        let z = zFront - r * dz;
        if (spec.layout === 'vee') z -= Math.abs(off) * 0.62;
        else if (spec.layout === 'arch') z += Math.abs(off) * 0.5 - 1.2;
        else if (spec.layout === 'checker' && (r + c) % 2 === 1 && r % 2 === 1) continue;
        slots.push({ r, c, x: off * dx, z });
      }
    }
    // roles
    const pick = (filter) => {
      const list = slots.filter((s) => !s.type && filter(s));
      return list.length ? list[(Math.random() * list.length) | 0] : null;
    };
    for (let i = 0; i < spec.minis; i++) { const s = pick((q) => q.r === 1) || pick(() => true); if (s) s.type = 'mini'; }
    for (let i = 0; i < spec.divers; i++) { const s = pick((q) => q.r === spec.rows - 1) || pick((q) => q.r >= 2) || pick(() => true); if (s) s.type = 'diver'; }
    for (const s of slots) if (!s.type) s.type = Math.random() < spec.shoot ? 'shooter' : 'norm';
    f.total = 0;
    for (const s of slots) {
      const e = this.spawnEnemy(s.type, s.x, s.z);
      if (!e) continue;
      e.home = 0; e.state = 'enter';
      e.enDur = 1.15;
      e.en = -(s.r * 0.13 + Math.abs(s.c - mid) * 0.07) / e.enDur;
      e.ex = s.x * 0.25; e.ey = 5.5; e.ez = -40;
      e.x = e.ex; e.y = e.ey; e.z = e.ez; e.grow = 0;
      e.shootT = rand(1.4, spec.fire[1] + 0.4);
      e.canDive = s.type === 'diver';
      e.diveT = rand(2.8, 8) * Math.max(0.5, 1 - this.level * 0.03);
      f.total++;
    }
    f.left = f.total;
  }

  spawnEnemy(type, x, z) {
    let e = null;
    for (const q of this.enemies) if (!q.alive) { e = q; break; }
    if (!e) return null;
    const T = TYPES[type];
    e.alive = true; e.type = type; e.state = 'home'; e.home = 0;
    e.sx = x; e.sz = z; e.x = x; e.y = 0; e.z = z; e.en = 1; e.grow = 1;
    e.hp = e.maxHp = T.hp; e.carve = 0; e.carveTo = 0; e.scale = T.scale;
    e.col = T.col; e.glow = T.glow;
    e.face = type === 'shooter' ? 1 : type === 'diver' || type === 'batkin' ? 2 : type === 'mini' ? 3 : (Math.random() * 4) | 0;
    if (type === 'norm') {
      const v = (Math.random() * 3) | 0;
      e.col = Game.NORM_SKINS[v];
    }
    e.flash = 0; e.kick = 0; e.pulse = 0; e.seed = Math.random(); e.t = Math.random() * 10; e.t2 = 0;
    e.charge = 0; e.shootT = 3; e.diveT = 5; e.canDive = false; e.vx = 0; e.vz = 0; e.roll = 0; e.pend = 0;
    return e;
  }

  // used by bosses: a helper pumpkin that hovers at an offset from the boss
  spawnMinion(type, offX, offZ, diveDelay) {
    if (!this.boss) return null;
    const b = this.boss;
    const e = this.spawnEnemy(type, offX, offZ);
    if (!e) return null;
    e.home = 1; e.state = 'enter'; e.en = 0; e.enDur = 0.6;
    e.ex = b.x; e.ey = 0.4; e.ez = b.z + 1; e.x = e.ex; e.y = e.ey; e.z = e.ez; e.grow = 0;
    e.canDive = type === 'batkin';
    e.diveT = diveDelay || 2;
    this.fx.smoke(b.x + offX * 0.5, 0.3, b.z + offZ * 0.5, 3, 0.5, 0.25, 0.7, 2, 0.5, 1.0);
    return e;
  }

  countType(type) {
    let n = 0;
    for (const e of this.enemies) if (e.alive && e.type === type) n++;
    return n;
  }

  spawnShot(type, x, z, vx, vz, col) {
    for (const s of this.shots) {
      if (s.on) continue;
      s.on = true; s.type = type; s.x = x; s.z = z; s.vx = vx; s.vz = vz; s.t = 0;
      s.col = col || SHOTS[type].col; s.spin = Math.random() * 6;
      return s;
    }
    return null;
  }

  spawnBullet(x, z, pierce) {
    for (const b of this.bullets) {
      if (b.on) continue;
      b.on = true; b.x = x; b.z = z; b.vx = 0; b.vz = -37; b.pierce = pierce; b.hits.length = 0;
      return;
    }
  }

  spawnFlames(x, z, n) {
    for (const f of this.flames) {
      if (n <= 0) break;
      if (f.on) continue;
      const a = Math.random() * 6.283, sp = rand(2.5, 6);
      f.on = true; f.x = x; f.y = 0.2; f.z = z; f.vx = Math.cos(a) * sp; f.vz = Math.sin(a) * sp * 0.7; f.vy = rand(2, 5);
      f.t = 0; f.seed = Math.random() * 10;
      n--;
    }
  }

  dropToken(x, z, type) {
    for (let i = 0; i < this.tokens.length; i++) {
      const k = this.tokens[i];
      if (k.on) continue;
      k.on = true; k.type = type || this.pickToken(); k.x = clamp(x, -XMAX, XMAX); k.z = z; k.t = 0;
      this.tokenSprites[i].material = this.tokenMats[k.type];
      this.sinceDrop = 0;
      return;
    }
  }

  pickToken() {
    const w = { laser: 2, clone: this.clones.length >= 4 ? 0.3 : 2.2, shield: this.shield < 55 ? 4 : 1.2, rapid: 2, pierce: 2 };
    let total = 0;
    for (const k in w) total += w[k];
    let r = Math.random() * total;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'rapid';
  }

  flashAt(x, z, r, c, dur) {
    let best = this.flashes[0];
    for (const f of this.flashes) { if (f.t <= 0) { best = f; break; } if (f.t < best.t) best = f; }
    best.t = best.dur = dur || 0.4; best.x = x; best.z = z; best.r = r; best.c = c;
  }

  slow(scale, dur) { this.timeScaleTo = scale; this.timeScale = Math.min(this.timeScale, scale + 0.15); this.slowT = dur; }
  stop(dur) {
    if (this.realT - this.lastStop < 0.14) return;
    this.lastStop = this.realT;
    this.hitStop = Math.max(this.hitStop, dur);
  }

  addScore(pts, x, z, cls) {
    this.score += pts;
    if (x !== undefined) this.fx.pop('+' + pts, x, 0.7, z, cls || '');
  }

  // ------------------------------------------------------------ fighting
  fire() {
    const p = this.player;
    this.volley++;
    const pierce = this.pow.pierce > 0;
    let fired = false;
    if (this.pow.laser <= 0) {
      this.spawnBullet(p.x, -0.95, pierce);
      p.recoil = 1;
      fired = true;
    }
    for (let i = 0; i < this.clones.length; i++) {
      if ((this.volley + i) % 2 === 0) {
        const c = this.clones[i];
        this.spawnBullet(c.x, c.z - 0.6, false);
        fired = true;
      }
    }
    if (fired) this.audio.shoot(pierce);
  }

  startWave(dmg, bossToo) {
    const w = this.wave, p = this.player;
    w.on = true; w.r = 0.3; w.x = p.x; w.z = p.z; w.dmg = dmg; w.hit.clear(); w.bossHit = !bossToo;
  }

  doScreech() {
    if (this.state !== 'play' || this.paused || !this.player.alive || this.screech < 1 || this.phase === 'opening') return false;
    this.screech = 0;
    this.startWave(1, true);
    this.slow(0.3, 0.55);
    this.audio.screech();
    this.hud.flash('#bff4ff', 0.4, 0.45);
    this.world.shake(0.8);
    this.fx.pop('SCREEEECH!', this.player.x, 1.2, -1.2, 'big cyan');
    return true;
  }

  shush(dur) {
    this.shushT = dur;
    this.audio.shush();
    this.audio.setMuffle(1);
    for (const b of this.bullets) {
      if (!b.on) continue;
      b.on = false;
      this.fx.sparks(b.x, 0.1, b.z, 3, 0.8, 0.85, 1.0, 2.5, 0.3, 0.16, 0);
    }
    if (this.boss) this.flashAt(this.boss.x, this.boss.z, 16, [0.6, 0.75, 1.0], 0.7);
    if (this.player.alive) this.fx.pop('SHUSHED!', this.player.x, 1.0, -0.8, 'cyan');
  }

  hitEnemy(e, dmg, quiet) {
    if (!e.alive) return;
    e.hp -= dmg;
    if (quiet) e.flash = Math.max(e.flash, 0.4);
    else { e.flash = 1; e.kick = 0.24; this.audio.hit(e.carveTo); }
    if (e.hp <= 0.001) { this.kill(e); return; }
    const taken = e.maxHp - e.hp;
    let c;
    if (e.maxHp <= 4) c = Math.round(Math.min(2, Math.floor(taken + 0.001) * (2 / (e.maxHp - 1))) * 2) / 2;
    else c = Math.min(2, 0.5 * Math.floor(taken / (e.maxHp / 5) + 0.001));
    if (c > e.carveTo) {
      e.carveTo = c;
      e.pulse = 1;
      this.audio.carve(c);
      const g = e.glow, r = e.scale * R_P;
      this.fx.sparks(e.x, e.y + 0.1, e.z + r * 0.8, 7, g[0], g[1], g[2], 4.5, 0.4, 0.22, 1.5);
      this.flashAt(e.x, e.z, 2.6 * e.scale, g, 0.3);
    }
  }

  kill(e, silent) {
    if (!e.alive) return;
    e.alive = false;
    const T = TYPES[e.type];
    const sc = e.scale;
    this.fx.burst(e.x, e.y + 0.1, e.z, sc, e.col, e.glow);
    this.flashAt(e.x, e.z, 3.6 + sc * 2.4, e.glow, 0.45);
    this.world.shake(0.14 + sc * 0.14);
    this.audio.burst(sc, this.combo);
    if (e.home === 0 && e.state !== 'idle') this.form.left = Math.max(0, this.form.left - 1);
    if (silent) return;
    this.combo++;
    this.carved++;
    this.comboT = COMBO_TIME;
    const m = Math.min(9, 1 + Math.floor(this.combo / 4));
    if (m > this.mult) {
      this.mult = m;
      if (m > this.maxMult) this.maxMult = m;
      this.audio.comboUp(m);
      this.fx.pop(CHEERS[Math.min(CHEERS.length - 1, m - 2)] + ' x' + m, e.x, 2.2, e.z, 'big');
    }
    this.addScore(T.score * this.mult, e.x, e.z);
    this.spawnFlames(e.x, e.z, T.flames);
    this.screech = Math.min(1, this.screech + 0.006);
    this.sinceDrop++;
    if (e.type === 'mini') {
      if (Math.random() < 0.6) this.dropToken(e.x, e.z);
      this.stop(0.07);
      for (const o of this.enemies) {
        if (!o.alive || o === e) continue;
        const dx = o.x - e.x, dz = o.z - e.z;
        if (dx * dx + dz * dz < 2.7 * 2.7) o.pend = 0.07 + Math.random() * 0.1;
      }
      this.fx.pop('SPLASH!', e.x, 1.4, e.z, 'cyan');
    } else if (this.phase !== 'opening' && !this.boss) {
      const chance = Math.min(0.4, 0.015 + this.sinceDrop * 0.006);
      if (Math.random() < chance) this.dropToken(e.x, e.z);
      else this.stop(0.028);
    }
    // the last pumpkin of a wave goes out in slow motion
    if (this.phase === 'fight' && !this.boss && this.form.left === 0 && this.countAlive() === 0) this.slow(0.3, 0.5);
  }

  countAlive() {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  hurt(dmg) {
    const p = this.player;
    if (!p.alive || p.inv > 0 || this.state !== 'play' || this.phase === 'clear') return false;
    this.shield -= dmg * (this.dmgScale || 1);
    p.inv = 0.6; p.hitFlash = 1;
    this.bubbleHit = 1;
    this.world.shake(0.6);
    this.audio.shieldHit();
    this.hud.flash('#ff3050', 0.24, 0.35);
    this.fx.sparks(p.x, 0.2, p.z, 14, 0.4, 0.9, 1.0, 6, 0.4, 0.3, 1);
    if (this.shield <= 0) this.die();
    return true;
  }

  die() {
    const p = this.player;
    this.shield = 0;
    this.lives--;
    p.alive = false; p.deadT = 0;
    this.pow.laser = this.pow.rapid = this.pow.pierce = 0;
    for (const c of this.clones) this.fx.smoke(c.x, 0.2, c.z, 4, 0.3, 0.7, 0.8, 2, 0.5, 0.8);
    this.clones.length = 0;
    this.combo = 0; this.mult = 1; this.comboT = 0;
    this.audio.die();
    this.audio.setLaser(false);
    this.world.shake(1.1);
    this.slow(0.35, 0.7);
    this.fx.sparks(p.x, 0.2, p.z, 30, 0.7, 0.5, 1.0, 8, 0.8, 0.4, 2);
  }

  gameOver() {
    this.state = 'over';
    const isBest = this.score > (this.bestAtStart || 0) && this.score > 0;
    if (this.score > this.best) {
      this.best = Math.floor(this.score);
      try { localStorage.setItem(SAVE_BEST, String(this.best)); } catch (e) { /* ignore */ }
    }
    this.audio.gameOver();
    parent.postMessage({ type: 'pumpkin-over', score: this.score }, location.origin); // [site scores]
    this.audio.setMuffle(1);
    this.audio.setLaser(false);
    if (this.onGameOver) this.onGameOver({ score: this.score, best: this.best, isBest, level: this.level, carved: this.carved, maxMult: this.maxMult });
  }

  saveBest() {
    if (this.score > this.best) {
      this.best = Math.floor(this.score);
      try { localStorage.setItem(SAVE_BEST, String(this.best)); } catch (e) { /* ignore */ }
    }
  }

  collect(type, x, z) {
    const T = TOKENS[type];
    this.audio.power();
    this.fx.pop(T.pop, x, 1.0, z - 0.6, type === 'heart' ? 'big pink' : 'big cyan');
    this.fx.sparks(x, 0.3, z, 18, T.rgb[0], T.rgb[1], T.rgb[2], 6, 0.5, 0.3, 2);
    this.flashAt(x, z, 5, T.rgb, 0.4);
    if (type === 'laser') this.pow.laser = 6;
    else if (type === 'rapid') this.pow.rapid = 9;
    else if (type === 'pierce') this.pow.pierce = 9;
    else if (type === 'shield') this.shield = Math.min(100, this.shield + 50);
    else if (type === 'clone') {
      if (this.clones.length < 4) {
        const offs = [-1.3, 1.3, -2.5, 2.5];
        this.clones.push({ x, z: 0.5, off: offs[this.clones.length], t: 15 });
      }
      for (const c of this.clones) c.t = Math.max(c.t, 13);
    } else if (type === 'heart') {
      if (this.lives < MAX_LIVES) this.lives++;
      else this.addScore(2000, x, z);
      this.shield = Math.min(100, this.shield + 25);
      this.audio.heart();
    }
    this.addScore(50 * this.mult);
  }

  // ------------------------------------------------------------ boss callbacks
  onBossStage(boss, stage) {
    this.slow(0.25, 0.4);
    this.stop(0.09);
    this.world.shake(0.9);
    this.audio.bossCarve();
    this.hud.flash('#fff2cc', 0.3, 0.4);
    const g = boss.glow;
    this.fx.sparks(boss.x, boss.y, boss.z + boss.radius, 40, g[0], g[1], g[2], 10, 0.8, 0.4, 3);
    this.fx.shards(boss.x, boss.y, boss.z + boss.radius * 0.5, 10, boss.col[0], boss.col[1], boss.col[2], 8, 1.4);
    this.flashAt(boss.x, boss.z, 14, g, 0.6);
    boss.bark(boss.def.ouch[stage - 1]);
    boss.barkT = 4;
    this.addScore(500 * this.mult, boss.x, boss.z + boss.radius);
    this.spawnFlames(boss.x, boss.z + boss.radius, 5);
    if (stage !== 4) this.dropToken(boss.x, boss.z + boss.radius, (stage === 2 && this.shield < 60) ? 'shield' : undefined);
  }

  onBossDying(boss) {
    this.slow(0.22, 1.75);
    this.stop(0.12);
    this.audio.bossCarve();
    this.audio.setMuffle(1);
    this.hud.setBoss(null, 0);
    boss.bark(boss.def.bye);
    for (const s of this.shots) {
      if (!s.on) continue;
      s.on = false;
      this.fx.sparks(s.x, 0.1, s.z, 4, 1, 0.9, 0.6, 3, 0.4, 0.2, 1);
    }
    for (const e of this.enemies) if (e.alive) e.pend = 0.1 + Math.random() * 0.6;
  }

  onBossDead(boss) {
    const g = boss.glow;
    this.hud.flash('#ffffff', 0.95, 0.9);
    this.world.shake(1.6);
    this.audio.bossDie();
    this.audio.setMuffle(0);
    this.fx.burst(boss.x, boss.y, boss.z, 4, boss.col, g);
    this.fx.shards(boss.x, boss.y, boss.z, 34, boss.col[0], boss.col[1], boss.col[2], 11, 2.0);
    this.fx.sparks(boss.x, boss.y, boss.z, 140, g[0], g[1], g[2], 15, 1.4, 0.5, 4);
    this.fx.sparks(boss.x, boss.y, boss.z, 50, 1, 1, 0.85, 9, 0.8, 0.7, 3);
    this.fx.smoke(boss.x, boss.y, boss.z, 12, 0.2, 0.15, 0.35, 4, 1.4, 2.6);
    this.flashAt(boss.x, boss.z, 30, g, 1.2);
    this.spawnFlames(boss.x, boss.z, 26);
    this.combo += 5;
    this.comboT = COMBO_TIME + 2;
    this.carved++;
    const pts = (5000 + 1500 * boss.tier) * this.mult;
    this.score += pts;
    this.fx.pop('+' + pts, boss.x, 2, boss.z, 'big');
    if (this.lives < MAX_LIVES && boss.tier === 0 && boss.kind !== 'lib') this.dropToken(boss.x, boss.z, 'heart');
    else this.dropToken(boss.x, boss.z);
    for (const e of this.enemies) if (e.alive) this.kill(e, true);
    boss.dispose();
    this.boss = null;
    this.slow(0.5, 0.6);
    this.phase = 'clear'; this.phaseT = -0.8;
    this.hud.banner('BOSS CARVED!', boss.name + ' IS TOAST', '', 2.6);
    this.shield = Math.min(100, this.shield + 25);
  }

  // ------------------------------------------------------------ the frame
  frame(rdt) {
    this.realT += rdt;
    if (!this.paused) {
      let dt = 0;
      if (this.hitStop > 0) {
        this.hitStop -= rdt;
      } else {
        if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.timeScaleTo = 1; }
        this.timeScale += (this.timeScaleTo - this.timeScale) * Math.min(1, rdt * (this.timeScaleTo < this.timeScale ? 22 : 5));
        dt = rdt * this.timeScale;
      }
      this.t += dt;
      this.update(dt, rdt);
      if (this.state === 'play') window.pumpkinBeat = performance.now(); // [site scores]
      this.world.update(dt, rdt);
      this.fx.update(dt);
    } else {
      this.input.consumeDx();
    }
    this.fx.begin();
    this.world.submit(this.fx);
    this.submit();
    this.fx.end();
    this.audio.update();
    this.updateHud();
  }

  update(dt, rdt) {
    const p = this.player, inp = this.input;
    const playing = this.state === 'play';
    this.phaseT += dt;

    // ---- the bat
    const drag = inp.consumeDx();
    if (playing && p.alive) {
      p.tx = clamp(p.tx + drag * this.world.unitsPerPx * 1.3 + inp.axis() * 10.5 * rdt, -P_XMAX, P_XMAX);
    } else if (this.state === 'title') {
      p.tx = Math.sin(this.realT * 0.8) * 1.8;
    }
    const x0 = p.x;
    p.x += (p.tx - p.x) * (1 - Math.exp(-rdt * (this.state === 'title' ? 3 : 27)));
    const vx = rdt > 0 ? (p.x - x0) / rdt : 0;
    p.bank += (clamp(-vx * 0.05, -0.65, 0.65) - p.bank) * Math.min(1, rdt * 12);
    p.recoil = Math.max(0, p.recoil - rdt * 9);
    p.hitFlash = Math.max(0, p.hitFlash - rdt * 5);
    this.bubbleHit = Math.max(0, this.bubbleHit - rdt * 4);
    if (p.inv > 0) p.inv -= dt;
    if (p.enter < 1) p.enter = Math.min(1, p.enter + rdt * 1.6);
    p.z = (1 - p.enter) * (1 - p.enter) * 7;
    if (this.shushT > 0) { this.shushT -= dt; if (this.shushT <= 0 && this.state === 'play') this.audio.setMuffle(0); }

    if (!p.alive && playing) {
      p.deadT += rdt;
      if (p.deadT > 1.6) {
        if (this.lives <= 0) { this.gameOver(); }
        else {
          p.alive = true; p.visible = true; p.inv = 2.6; p.enter = 0;
          this.shield = 100;
          this.fx.pop('READY!', p.x, 1.0, -1, 'cyan');
        }
      }
    }

    // ---- shooting
    const canFire = playing && p.alive && this.shushT <= 0 && this.phase !== 'opening' && p.enter > 0.7;
    if (canFire && (inp.touching || inp.fireHeld)) this.fireLatch = 0.2;
    else this.fireLatch -= rdt;
    const firing = canFire && this.fireLatch > 0;
    p.fireT -= dt;
    if (firing && p.fireT <= 0) {
      this.fire();
      p.fireT = this.pow.rapid > 0 ? 0.095 : 0.185;
    }
    const lasering = firing && this.pow.laser > 0;
    this.lasering = lasering;
    this.audio.setLaser(lasering);
    if (playing) {
      if (this.pow.laser > 0) this.pow.laser -= dt;
      if (this.pow.rapid > 0) this.pow.rapid -= dt;
      if (this.pow.pierce > 0) this.pow.pierce -= dt;
    }

    // ---- clones follow
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      c.t -= dt;
      const target = clamp(p.x + c.off, -XMAX - 0.5, XMAX + 0.5);
      c.x += (target - c.x) * (1 - Math.exp(-rdt * 11));
      if (c.t <= 0) {
        this.fx.smoke(c.x, 0.2, c.z, 4, 0.3, 0.7, 0.8, 2, 0.5, 0.8);
        this.clones.splice(i, 1);
        this.clones.forEach((q, j) => { q.off = [-1.3, 1.3, -2.5, 2.5][j]; });
      }
    }

    this.updateEnemies(dt);
    if (this.boss) {
      this.boss.update(dt, rdt);
    }
    this.updateBullets(dt);
    if (lasering) this.updateLaser(dt);
    this.updateShots(dt);
    this.updateFlames(dt, rdt);
    this.updateTokens(dt);
    this.updateWitch(dt);
    this.updateWave(dt);

    for (const f of this.flashes) if (f.t > 0) f.t -= dt;

    // ---- combo
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) { this.combo = 0; this.mult = 1; }
    }
    if (this.flameChainT > 0) { this.flameChainT -= dt; if (this.flameChainT <= 0) this.flameChain = 0; }

    // ---- first time the screech is charged, say so
    if (playing && !this.screechHinted && this.screech >= 1 && p.alive) {
      this.screechHinted = true;
      const w = this.world;
      if (inp.usedTouch) this.fx.popAt('SCREECH READY! TAP IT', w.w - 122, w.h - 150, 'cyan');
      else this.fx.popAt('SCREECH READY! PRESS SHIFT', w.w * 0.5, w.h * 0.62, 'cyan');
      this.audio.comboUp(8);
    }

    // ---- low shield beep
    if (playing && p.alive && this.shield <= 30) {
      this.lowT -= rdt;
      if (this.lowT <= 0) { this.lowT = 1.3; this.audio.lowShield(); }
    }

    // ---- level flow
    if (playing) {
      if (this.phase === 'opening') {
        if (this.phaseT > 1.9) this.beginLevel(1);
      } else if (this.phase === 'intro') {
        if (this.phaseT > 1.7) { this.phase = 'fight'; this.phaseT = 0; }
      } else if (this.phase === 'bossIntro') {
        if (this.boss && this.boss.state !== 'enter') { this.phase = 'fight'; this.phaseT = 0; }
      } else if (this.phase === 'fight') {
        if (!this.boss && this.countAlive() === 0) this.waveClear();
      } else if (this.phase === 'clear') {
        if (this.phaseT > 2.1 && p.alive) this.beginLevel(this.level + 1);
      }
      // first-wave drag hint
      if (!this.hinted) {
        this.hintT += rdt;
        if (inp.moved > 60 || Math.abs(p.x) > 1 || this.hintT > 7 || this.level > 1) { this.hinted = true; this.hud.hint(false); }
        else if (this.hintT > 0.3) this.hud.hint(true);
      }
    }
  }

  waveClear() {
    this.phase = 'clear'; this.phaseT = 0;
    const bonus = 250 * this.level;
    this.score += bonus;
    this.shield = Math.min(100, this.shield + 10);
    this.hud.banner('WAVE CLEAR!', '+' + bonus + ' BONUS', '', 1.9);
    this.audio.levelClear();
    for (const s of this.shots) {
      if (!s.on) continue;
      s.on = false;
      this.fx.sparks(s.x, 0.1, s.z, 4, 1, 0.9, 0.6, 3, 0.4, 0.2, 1);
    }
    if (this.witch.on) { this.witch.on = false; }
  }

  updateEnemies(dt) {
    const f = this.form, p = this.player, boss = this.boss;
    const fighting = this.phase === 'fight' && this.state === 'play';
    const active = fighting && p.alive;
    if (fighting && p.alive && f.left > 0) {
      const frac = f.total > 0 ? f.left / f.total : 1;
      f.ox += f.dir * f.speed * (1 + 1.6 * Math.pow(1 - frac, 1.4)) * dt;
    }
    f.oz += (f.ozTo - f.oz) * Math.min(1, dt * 4);
    let minX = 99, maxX = -99;
    const spec = this.spec;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt * 7);
      e.kick *= Math.exp(-dt * 11);
      e.pulse = Math.max(0, e.pulse - dt * 5);
      const dc = e.carveTo - e.carve;
      if (dc !== 0) e.carve += Math.sign(dc) * Math.min(Math.abs(dc), dt * (dc > 0 ? 7 : 1.5));
      if (e.pend > 0) {
        e.pend -= dt;
        if (e.pend <= 0) { this.hitEnemy(e, boss && boss.dead ? 99 : 1, false); if (!e.alive) continue; }
      }
      let hx, hz;
      if (e.home === 0) {
        hx = e.sx + f.ox; hz = e.sz + f.oz;
        if (e.state !== 'idle') { if (hx < minX) minX = hx; if (hx > maxX) maxX = hx; }
      } else if (boss) {
        hx = clamp(boss.x + e.sx, -XMAX, XMAX); hz = boss.z + e.sz;
      } else { hx = e.x; hz = e.z; }

      if (e.state === 'enter') {
        e.en += dt / e.enDur;
        const k = clamp(e.en, 0, 1);
        const q = 1 - Math.pow(1 - k, 3);
        e.x = e.ex + (hx - e.ex) * q;
        e.z = e.ez + (hz - e.ez) * q;
        e.y = e.ey * (1 - q);
        e.grow = Math.min(1, 0.15 + q);
        if (e.en >= 1) { e.state = 'home'; e.grow = 1; }
      } else if (e.state === 'home') {
        e.x = hx; e.z = hz; e.y = 0; e.charge = 0;
        if (e.type === 'shooter' && active) {
          e.shootT -= dt;
          if (e.shootT < 0.5) e.charge = 1 - e.shootT / 0.5;
          if (e.shootT <= 0) {
            e.shootT = rand(spec.fire[0], spec.fire[1]);
            e.charge = 0;
            if (e.z < -3.5) {
              const v = spec.shotV, n = spec.spread || 1;
              const aim = clamp((p.x - e.x) / -e.z, -0.4, 0.4) * v * 0.85;
              for (let i = 0; i < n; i++) this.spawnShot('seed', e.x, e.z + 0.7, aim + (i - (n - 1) / 2) * 0.3 * v, v, null);
              this.audio.enemyShot();
              e.kick = -0.2;
            }
          }
        }
        if (e.canDive && active) {
          e.diveT -= dt;
          if (e.diveT <= 0) { e.state = 'dive'; e.t2 = 0; e.vx = 0; e.vz = 0; this.audio.dive(); }
        }
        if (e.z > -1.4 && this.state === 'play' && e.home === 0) {
          // a pumpkin made it all the way to the bat
          this.hurt(30);
          this.kill(e, true);
          continue;
        }
      } else if (e.state === 'dive') {
        e.t2 += dt;
        if (e.t2 < 0.5) {
          e.y = Math.min(0.9, e.t2 * 2.2);
          e.charge = 1;
          e.x = hx + Math.sin(e.t2 * 50) * 0.06; e.z = hz;
        } else {
          e.charge = 0.35;
          const sp = Math.min(15, 9 + this.level * 0.35);
          e.vz += (sp - e.vz) * Math.min(1, dt * 4);
          if (e.z < -2.2) e.vx += (clamp((p.x - e.x) * 2.4, -5.5, 5.5) - e.vx) * Math.min(1, dt * 3.5);
          e.x += e.vx * dt; e.z += e.vz * dt;
          e.y = Math.max(0, e.y - dt * 1.3);
          e.roll += dt * 9;
          const dx = e.x - p.x, dz = e.z - p.z;
          if (p.alive && dx * dx + dz * dz < 0.95 * 0.95) {
            if (this.hurt(22) || p.inv > 0) { this.kill(e, true); continue; }
          }
          if (e.z > 6) {
            e.state = 'return'; e.z = -38; e.x = hx; e.roll = 0; e.charge = 0;
            e.diveT = rand(3, 7) * Math.max(0.45, 1 - this.level * 0.03);
          }
        }
      } else if (e.state === 'return') {
        const dx = hx - e.x, dz = hz - e.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.35) e.state = 'home';
        else { const s = Math.min(d, 12 * dt); e.x += dx / d * s; e.z += dz / d * s; }
      } else if (e.state === 'idle') {
        e.x = e.sx; e.z = e.sz; e.y = 0;
        if (this.state === 'title') {
          const ph = (this.realT * 0.22 + e.seed) % 1;
          e.carveTo = ph < 0.25 ? 0 : ph < 0.42 ? 1 : ph < 0.93 ? 2 : 0;
        }
      }
    }
    if (fighting && f.left > 0) {
      const LIM = XMAX - 0.1;
      if (f.dir > 0 && maxX > LIM) { f.dir = -1; f.ozTo += f.step; }
      else if (f.dir < 0 && minX < -LIM) { f.dir = 1; f.ozTo += f.step; }
    }
  }

  updateBullets(dt) {
    const boss = this.boss, w = this.witch;
    for (const b of this.bullets) {
      if (!b.on) continue;
      b.z += b.vz * dt;
      b.x += b.vx * dt;
      if (b.z < -37) { b.on = false; continue; }
      // boss
      if (boss && boss.hittable) {
        const dx = b.x - boss.x, dz = b.z - boss.z, r = boss.radius + 0.15;
        if (dx * dx + dz * dz < r * r && b.hits.indexOf(-1) < 0) {
          if (boss.damage(1, false)) {
            this.fx.sparks(b.x, 0.3, b.z + 0.2, 5, boss.col[0], boss.col[1] * 0.8, boss.col[2] * 0.5, 4.5, 0.35, 0.2, 1);
            this.audio.hit(boss.stage * 0.5);
            if (b.pierce) b.hits.push(-1);
            else { b.on = false; continue; }
          }
        }
      }
      // witch
      if (w.on && !w.hit) {
        const dx = b.x - w.x, dz = b.z - w.z;
        if (dx * dx + dz * dz < 1.0) {
          this.hitWitch();
          if (!b.pierce) { b.on = false; continue; }
        }
      }
      // shootable enemy projectiles
      let gone = false;
      for (const s of this.shots) {
        if (!s.on) continue;
        const S = SHOTS[s.type];
        if (S.hp <= 0) continue;
        const dx = b.x - s.x, dz = b.z - s.z, r = S.r + 0.22;
        if (dx * dx + dz * dz < r * r) {
          s.on = false;
          this.fx.sparks(s.x, 0.1, s.z, 8, s.col[0], s.col[1], s.col[2], 5, 0.4, 0.24, 1);
          this.audio.hit(1);
          this.addScore(25 * this.mult, s.x, s.z);
          if (!b.pierce) { b.on = false; gone = true; break; }
        }
      }
      if (gone) continue;
      // pumpkins
      for (const e of this.enemies) {
        if (!e.alive || e.grow < 0.6) continue;
        const dx = b.x - e.x, dz = b.z - e.z, r = e.scale * R_P + 0.2;
        if (dx * dx + dz * dz < r * r) {
          if (b.pierce) {
            if (b.hits.indexOf(e.id) >= 0) continue;
            b.hits.push(e.id);
          }
          const c = e.col;
          this.fx.sparks(b.x, 0.15, e.z + r * 0.7, 4, c[0], c[1] * 0.9, c[2], 4, 0.32, 0.18, 1);
          this.hitEnemy(e, 1, false);
          if (!b.pierce || b.hits.length >= 3) { b.on = false; break; }
        }
      }
    }
  }

  updateLaser(dt) {
    const p = this.player;
    const dps = 8;
    this.laserTick -= dt;
    const tick = this.laserTick <= 0;
    if (tick) this.laserTick = 0.07;
    for (const e of this.enemies) {
      if (!e.alive || e.grow < 0.6 || e.z > -0.5) continue;
      const r = e.scale * R_P + 0.32;
      if (Math.abs(e.x - p.x) < r) {
        this.hitEnemy(e, dps * dt, true);
        if (tick) {
          const g = e.glow;
          this.fx.sparks(p.x, 0.2, e.z + r * 0.5, 2, g[0], g[1], g[2], 4, 0.3, 0.2, 2);
          this.audio.hit(e.carveTo);
        }
      }
    }
    const b = this.boss;
    if (b && b.hittable && Math.abs(b.x - p.x) < b.radius + 0.3) {
      b.damage(dps * 0.5 * dt, true);
      if (tick) this.fx.sparks(p.x, 0.3, b.z + b.radius * 0.8, 3, 0.5, 0.9, 1, 5, 0.3, 0.22, 2);
    }
    for (const s of this.shots) {
      if (!s.on || SHOTS[s.type].hp <= 0) continue;
      if (Math.abs(s.x - p.x) < SHOTS[s.type].r + 0.3 && s.z < -0.6) {
        s.on = false;
        this.fx.sparks(s.x, 0.1, s.z, 6, s.col[0], s.col[1], s.col[2], 5, 0.4, 0.22, 1);
        this.addScore(25 * this.mult, s.x, s.z);
      }
    }
    const w = this.witch;
    if (w.on && !w.hit && Math.abs(w.x - p.x) < 0.9) this.hitWitch();
  }

  updateShots(dt) {
    const p = this.player;
    for (const s of this.shots) {
      if (!s.on) continue;
      const S = SHOTS[s.type];
      s.t += dt;
      if (S.homing > 0 && s.z < -2.5 && p.alive) {
        s.vx += clamp((p.x - s.x) * 1.2, -S.homing * 3, S.homing * 3) * dt * S.homing;
        s.vx = clamp(s.vx, -3.2, 3.2);
      }
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (s.z > 6.5 || s.z < -40 || Math.abs(s.x) > 12) { s.on = false; continue; }
      // clones soak up one hit each
      let eaten = false;
      for (let i = this.clones.length - 1; i >= 0; i--) {
        const c = this.clones[i];
        const dx = s.x - c.x, dz = s.z - c.z, r = S.r + 0.42;
        if (dx * dx + dz * dz < r * r) {
          this.fx.smoke(c.x, 0.2, c.z, 5, 0.3, 0.7, 0.8, 2.2, 0.5, 0.9);
          this.fx.sparks(c.x, 0.2, c.z, 10, 0.4, 0.9, 1.0, 5, 0.4, 0.25, 1);
          this.audio.cloneLost();
          this.clones.splice(i, 1);
          this.clones.forEach((q, j) => { q.off = [-1.3, 1.3, -2.5, 2.5][j]; });
          s.on = false; eaten = true;
          break;
        }
      }
      if (eaten) continue;
      if (p.alive) {
        const dx = s.x - p.x, dz = s.z - p.z, r = S.r + 0.46;
        if (dx * dx + dz * dz < r * r) {
          if (p.inv <= 0) this.hurt(S.dmg);
          s.on = false;
          this.fx.sparks(s.x, 0.1, s.z, 6, S.glow[0], S.glow[1], S.glow[2], 4, 0.35, 0.22, 1);
        }
      }
    }
  }

  updateFlames(dt, rdt) {
    const p = this.player;
    const vacuum = this.phase === 'clear' || this.phase === 'opening';
    for (const f of this.flames) {
      if (!f.on) continue;
      f.t += dt;
      const drag = Math.exp(-dt * 2.6);
      f.vx *= drag; f.vz *= drag;
      f.vy -= 9 * dt;
      f.y += f.vy * dt;
      if (f.y < 0.15) { f.y = 0.15; f.vy = 0; }
      if (f.t > 0.35) f.vz += 7.5 * dt;
      const dx = p.x - f.x, dz = p.z - f.z;
      const d = Math.hypot(dx, dz);
      if (p.alive && f.t > 0.25 && (d < 3.4 || vacuum)) {
        const pull = (vacuum ? 60 : 34) * dt / Math.max(d, 0.3);
        f.vx += dx * pull; f.vz += dz * pull;
        if (vacuum) { f.vx *= Math.exp(-dt * 3); f.vz *= Math.exp(-dt * 3); }
      }
      f.x += f.vx * dt; f.z += f.vz * dt;
      if (p.alive && d < 0.85 && f.t > 0.2) {
        f.on = false;
        this.flameChain++;
        this.flameChainT = 0.9;
        this.audio.pickup(this.flameChain);
        this.score += 10 * this.mult;
        this.screech = Math.min(1, this.screech + 0.016);
        if (this.comboT > 0) this.comboT = Math.min(COMBO_TIME, this.comboT + 0.3);
        this.fx.spark1(f.x, 0.4, f.z, 0, 3, 0, 0.3, 0.5, 1, 0.8, 0.3, 0, 0);
        continue;
      }
      if (f.z > 5.5 || f.t > 9) f.on = false;
    }
  }

  updateTokens(dt) {
    const p = this.player;
    for (const k of this.tokens) {
      if (!k.on) continue;
      k.t += dt;
      k.z += 3.5 * dt;
      const dx = k.x - p.x, dz = k.z - p.z;
      if (p.alive && dx * dx + dz * dz < 1.25 * 1.25) {
        k.on = false;
        this.collect(k.type, k.x, k.z);
        continue;
      }
      if (k.z > 5) k.on = false;
    }
  }

  updateWitch(dt) {
    const w = this.witch;
    if (!w.on) {
      if (!this.witchDone && this.phase === 'fight' && this.state === 'play' && !this.boss) {
        this.witchT -= dt;
        if (this.witchT <= 0) {
          this.witchDone = true;
          w.on = true; w.hit = false; w.dir = Math.random() < 0.5 ? 1 : -1; w.x = -w.dir * 9; w.passes = 0; w.t = 0;
          this.audio.witch();
          this.fx.pop('A WITCH! SHOOT HER!', 0, 2, -6, 'pink');
        }
      }
      return;
    }
    w.t += dt;
    if (w.hit) {
      w.fall += dt;
      if (w.fall > 0.5) w.on = false;
      return;
    }
    w.x += w.dir * 4.4 * dt;
    w.z = -5.2 + Math.sin(w.t * 1.7) * 1.1;
    if (Math.random() < dt * 14) this.fx.spark1(w.x - w.dir * 1.3, 1.5, w.z, -w.dir * 1.5, rand(-0.5, 0.5), rand(-0.5, 0.5), 0.6, 0.3, 1.0, 0.5, 0.9, 0, 1);
    if (Math.abs(w.x) > 9.5 && Math.sign(w.x) === w.dir) {
      w.passes++;
      if (w.passes >= 3) w.on = false;
      else { w.dir = -w.dir; if (Math.random() < 0.6) this.audio.witch(); }
    }
  }

  hitWitch() {
    const w = this.witch;
    if (w.hit) return;
    w.hit = true; w.fall = 0;
    this.addScore(500 * this.mult, w.x, w.z);
    this.fx.smoke(w.x, 1.5, w.z, 8, 0.5, 0.25, 0.75, 3, 0.8, 1.4);
    this.fx.sparks(w.x, 1.5, w.z, 24, 1.0, 0.5, 0.9, 7, 0.7, 0.3, 2);
    this.flashAt(w.x, w.z, 7, [1.0, 0.4, 0.8], 0.5);
    this.audio.poof();
    this.audio.witch();
    this.fx.pop('EEEK!', w.x, 2.4, w.z, 'bark');
    this.dropToken(w.x, w.z, 'heart');
  }

  updateWave(dt) {
    const w = this.wave;
    if (!w.on) return;
    w.r += 30 * dt + (dt === 0 ? 0 : 0.02);
    const r2 = w.r * w.r;
    for (const e of this.enemies) {
      if (!e.alive || w.hit.has(e.id)) continue;
      const dx = e.x - w.x, dz = e.z - w.z;
      if (dx * dx + dz * dz < r2) {
        w.hit.add(e.id);
        if (w.dmg > 50) { e.carveTo = 2; e.carve = Math.max(e.carve, 1.2); e.flash = 1; e.pend = 0.2 + Math.random() * 0.25; e.hp = 0.5; }
        else this.hitEnemy(e, w.dmg, false);
      }
    }
    for (const s of this.shots) {
      if (!s.on) continue;
      const dx = s.x - w.x, dz = s.z - w.z;
      if (dx * dx + dz * dz < r2) {
        s.on = false;
        this.spawnFlames(s.x, s.z, 1);
        this.fx.sparks(s.x, 0.1, s.z, 4, 0.6, 0.95, 1, 3, 0.4, 0.2, 1);
      }
    }
    const b = this.boss;
    if (b && !w.bossHit && b.hittable) {
      const dx = b.x - w.x, dz = b.z - w.z;
      if (dx * dx + dz * dz < (w.r + b.radius) * (w.r + b.radius)) { w.bossHit = true; b.damage(8, false); }
    }
    if (w.r > 46) w.on = false;
  }

  // ------------------------------------------------------------ drawing
  submit() {
    const fx = this.fx, pk = this.pk, p = this.player, tilt = this.world.faceTilt, t = this.t;
    const d = this._dummy;

    // pumpkins
    pk.begin();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const base = e.scale * (e.type === 'mini' ? 1 + 0.22 * (1 - e.hp / e.maxHp) : 1) * R_P * e.grow;
      const sq = e.flash * 0.16 - e.pulse * 0.2 + e.charge * 0.07 * Math.sin(e.t * 34);
      const sx = base * (1 + sq), sy = base * (1 - sq);
      const y = e.y + Math.sin(e.t * 2.1 + e.seed * 6.28) * 0.13;
      const z = e.z - e.kick;
      const rz = Math.sin(e.t * 1.6 + e.seed * 9) * 0.09 + e.roll;
      const ry = Math.sin(e.t * 0.9 + e.seed * 4) * 0.16;
      pk.add(e.x, y, z, sx, sy, base, tilt, ry, rz, e.col, e.glow, e.carve, e.face, e.flash * 0.85, e.seed, e.charge);
      const lit = Math.min(1, e.carve * 0.5);
      fx.shadow(e.x, z + 0.25, base * 1.25, 0.42);
      if (lit > 0.02) {
        const g = e.glow;
        const fl = (0.82 + 0.18 * Math.sin(t * 11 + e.seed * 30)) * lit;
        fx.light(e.x, z + base * 1.0, base * 3.6, g[0] * 0.55 * fl, g[1] * 0.55 * fl, g[2] * 0.55 * fl);
        fx.glow(e.x, y, z + base * 0.4, base * 2.1, g[0] * 0.2 * fl, g[1] * 0.2 * fl, g[2] * 0.2 * fl, 0);
      }
      if (e.charge > 0.05) {
        const g = e.glow;
        fx.glow(e.x, y, z + base * 0.5, base * 2.4, g[0] * 0.4 * e.charge, g[1] * 0.25 * e.charge, g[2] * 0.2 * e.charge, 0);
      }
    }
    if (this.boss && !this.boss.gone) this.boss.draw(pk, fx, tilt);
    pk.end();

    // the bat
    const flap = Math.sin(this.realT * (this.lasering || this.fireLatch > 0 ? 17 : 10)) * 0.34 + 0.1;
    const by = 0.15 + Math.sin(this.realT * 3.1) * 0.07;
    if (p.alive) {
      const blink = p.inv > 0.6 && (Math.floor(this.realT * 14) % 2 === 0);
      this.bat.group.visible = !blink;
      this.bat.set(p.x, by, p.z + p.recoil * 0.13, p.bank, flap, -p.bank * 0.25, 0);
      this.bat.group.scale.setScalar(0.74);
    } else if (this.state === 'play' && p.deadT < 0.75) {
      const k = p.deadT / 0.75;
      this.bat.group.visible = true;
      this.bat.set(p.x, by + k * 0.8, p.z + k * 1.5, k * 9, flap, k * 14, k * 3);
      this.bat.group.scale.setScalar(0.74 * (1 - k * 0.8));
      if (!p.poofed && k > 0.95) p.poofed = true;
    } else {
      if (this.bat.group.visible && this.state === 'play') {
        this.fx.smoke(p.x, 0.5, p.z + 1.5, 7, 0.3, 0.2, 0.5, 3, 0.8, 1.2);
        this.fx.sparks(p.x, 0.5, p.z + 1.5, 26, 1.0, 0.6, 0.3, 8, 0.7, 0.35, 2);
      }
      this.bat.group.visible = false;
    }
    this.bat.flash(p.hitFlash * 0.8);
    const shieldOn = p.alive && this.state !== 'over' && this.shield > 0;
    this.bubble.visible = shieldOn;
    if (shieldOn) {
      this.bubble.position.set(p.x, by, p.z + 0.05);
      const u = this.bubble.material.uniforms;
      const sh = this.shield / 100;
      u.uAlpha.value = 0.12 + sh * 0.5 + (p.inv > 0.6 ? 0.3 : 0);
      u.uHit.value = this.bubbleHit;
      if (this.shield <= 30) u.uColor.value.set(1.0, 0.35, 0.4);
      else u.uColor.value.set(0.35, 0.85, 1.0);
    }
    if (this.bat.group.visible) {
      fx.shadow(p.x, p.z + 0.3, 1.3, 0.4);
      fx.light(p.x, p.z + 0.6, 3.4, 0.10, 0.13, 0.26);
      fx.glow(p.x - 0.07, 0.28, p.z - 0.5, 0.2, 0.9, 0.5, 0.1, 0);
      fx.glow(p.x + 0.07, 0.28, p.z - 0.5, 0.2, 0.9, 0.5, 0.1, 0);
      if (this.shushT > 0) fx.glow(p.x, 0.6, p.z, 1.4, 0.15, 0.25, 0.5, 0);
      // muzzle flash: a quick sparkle each time a knife leaves
      if (p.alive && p.recoil > 0.25 && this.pow.laser <= 0) {
        const k = p.recoil;
        fx.glow(p.x, 0.25, p.z - 1.0, 0.45 + k * 0.5, 0.65 * k, 0.75 * k, 1.0 * k, 1);
      }
    }

    // clones
    for (let i = 0; i < this.cloneBats.length; i++) {
      const cb = this.cloneBats[i], c = this.clones[i];
      if (!c || !p.alive) { cb.group.visible = false; continue; }
      const blink = c.t < 2.5 && (Math.floor(this.realT * 10) % 2 === 0);
      cb.group.visible = !blink;
      cb.set(c.x, 0.1 + Math.sin(this.realT * 3.4 + i) * 0.08, c.z, p.bank * 0.8, flap, 0, 0);
      fx.shadow(c.x, c.z + 0.3, 0.8, 0.3);
      fx.glow(c.x, 0.2, c.z, 1.0, 0.05, 0.2, 0.26, 0);
    }

    // knives
    let n = 0;
    const KM = this.knives;
    const pierceCol = this._col;
    for (const b of this.bullets) {
      if (!b.on) continue;
      const s = b.pierce ? 2.1 : 1.45;
      d.position.set(b.x, 0.1, b.z);
      d.rotation.set(0.25, 0, Math.sin(b.z * 1.3) * 0.5);
      d.scale.set(s, s, s);
      d.updateMatrix();
      KM.setMatrixAt(n, d.matrix);
      if (b.pierce) pierceCol.setRGB(1.0, 0.55, 0.95); else pierceCol.setRGB(1, 1, 1);
      KM.setColorAt(n, pierceCol);
      n++;
      if (b.pierce) {
        fx.glow(b.x, 0.1, b.z, 1.15, 0.8, 0.2, 0.65, 0);
        fx.glow(b.x, 0.1, b.z + 0.9, 0.8, 0.45, 0.1, 0.4, 0);
        fx.glow(b.x, 0.1, b.z + 1.7, 0.55, 0.25, 0.05, 0.22, 0);
      } else {
        fx.glow(b.x, 0.1, b.z - 0.2, 0.75, 0.4, 0.5, 0.8, 0);
        fx.glow(b.x, 0.1, b.z + 0.8, 0.5, 0.16, 0.22, 0.42, 0);
      }
      fx.light(b.x, b.z, 1.5, 0.07, 0.09, 0.16);
    }
    KM.count = n;
    KM.instanceMatrix.needsUpdate = true;
    if (KM.instanceColor) KM.instanceColor.needsUpdate = true;

    // enemy projectiles
    const cnt = this.shotCount;
    cnt[0] = cnt[1] = cnt[2] = 0;
    for (const s of this.shots) {
      if (!s.on) continue;
      const S = SHOTS[s.type];
      const m = this.shotMeshes[S.mesh];
      const i = cnt[S.mesh]++;
      d.position.set(s.x, 0.1, s.z);
      if (S.mesh === 0) d.rotation.set(0, Math.atan2(s.vx, s.vz), 0);
      else if (S.mesh === 1) d.rotation.set(s.t * 5 + s.spin, s.t * 3.1, 0.4);
      else d.rotation.set(0, 0, 0);
      const pulse = S.mesh === 2 ? 1.05 + Math.sin(s.t * 18 + s.spin) * 0.14 : 1;
      d.scale.set(pulse, pulse, pulse);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, this._col.setRGB(s.col[0], s.col[1], s.col[2]));
      const g = S.glow;
      const gs = S.mesh === 2 ? 1.35 : 1.1;
      fx.glow(s.x, 0.1, s.z, gs, g[0] * 0.75, g[1] * 0.75, g[2] * 0.75, 0);
      fx.light(s.x, s.z + 0.3, 2.0, g[0] * 0.3, g[1] * 0.3, g[2] * 0.3);
      fx.shadow(s.x, s.z + 0.25, 0.5, 0.35);
      if (S.mesh === 2 && Math.random() < 0.3) fx.spark1(s.x, 0.1, s.z, rand(-1, 1), rand(0, 1.5), rand(-1, 1), 0.35, 0.22, g[0], g[1], g[2], 0, 1);
    }
    for (let k = 0; k < 3; k++) {
      const m = this.shotMeshes[k];
      m.count = cnt[k];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // candle flames
    for (const f of this.flames) {
      if (!f.on) continue;
      const fl = 0.85 + 0.2 * Math.sin(t * 22 + f.seed * 7);
      const fade = f.t > 7.5 ? Math.max(0, (9 - f.t) / 1.5) : 1;
      fx.glow(f.x, f.y + 0.1, f.z, 0.5 * fl, 1.0 * fade, 0.78 * fade, 0.22 * fade, 2);
      fx.glow(f.x, f.y, f.z, 0.9, 0.24 * fade, 0.15 * fade, 0.03, 0);
    }

    // power-up badges
    for (let i = 0; i < this.tokens.length; i++) {
      const k = this.tokens[i], sp = this.tokenSprites[i];
      sp.visible = k.on;
      if (!k.on) continue;
      const T = TOKENS[k.type];
      const y = 0.35 + Math.sin(k.t * 4) * 0.14;
      const s = 1.3 + Math.sin(k.t * 7) * 0.08;
      sp.position.set(k.x, y, k.z);
      sp.scale.set(s, s, 1);
      const pu = 0.75 + 0.25 * Math.sin(k.t * 9);
      fx.glow(k.x, y, k.z, 1.9, T.rgb[0] * 0.45 * pu, T.rgb[1] * 0.45 * pu, T.rgb[2] * 0.45 * pu, 0);
      fx.glow(k.x, y, k.z, 2.3, T.rgb[0] * 0.3, T.rgb[1] * 0.3, T.rgb[2] * 0.3, 1);
      fx.light(k.x, k.z + 0.4, 3.0, T.rgb[0] * 0.35, T.rgb[1] * 0.35, T.rgb[2] * 0.35);
    }

    // laser beam
    this.beam.visible = !!this.lasering && p.alive;
    if (this.beam.visible) {
      const pw = this.pow.laser < 1.2 ? 0.5 + 0.5 * Math.sin(this.realT * 40) : 1;
      this.beam.position.set(p.x, 0.12, p.z - 0.7);
      this.beam.scale.set(1.5, 1, 34);
      this.beamMat.uniforms.uPower.value = pw;
      fx.glow(p.x, 0.3, p.z - 0.9, 1.8, 0.4, 0.8, 1.0, 1);
      for (let i = 0; i < 6; i++) fx.light(p.x, -2.5 - i * 4.6, 3.4, 0.1 * pw, 0.26 * pw, 0.34 * pw);
    }

    // witch
    const w = this.witch;
    this.witchMesh.visible = w.on;
    if (w.on) {
      const fall = w.hit ? w.fall : 0;
      this.witchMesh.position.set(w.x, 1.2 - fall * 2 + Math.sin(w.t * 5) * 0.12, w.z);
      this.witchMesh.rotation.set(-0.35, 0, w.hit ? fall * 9 : Math.sin(w.t * 2.3) * 0.1);
      const sc = w.hit ? Math.max(0, 1 - fall * 2) : 1;
      this.witchMesh.scale.set(w.dir * 0.95 * sc, 0.95 * sc, 0.95 * sc);
      fx.shadow(w.x, w.z + 0.6, 1.2, 0.3);
      fx.glow(w.x, 1.6, w.z, 2.2, 0.22, 0.08, 0.3, 0);
    }

    // screech ring
    const wv = this.wave;
    if (wv.on) {
      const a = Math.max(0, 1 - wv.r / 46);
      fx.ring(wv.x, 0.05, wv.z, wv.r, 0.55 * a, 0.95 * a, 1.0 * a, 0.08);
      fx.ring(wv.x, GROUND_Y + 0.06, wv.z, wv.r * 0.94, 0.2 * a, 0.5 * a, 0.7 * a, 0.2);
      if (wv.r > 3) fx.ring(wv.x, 0.05, wv.z, wv.r - 2.4, 0.2 * a, 0.45 * a, 0.6 * a, 0.05);
    }

    // one-shot light flashes (bursts, carvings, pick-ups)
    for (const f of this.flashes) {
      if (f.t <= 0) continue;
      const k = f.t / f.dur;
      const c = f.c;
      fx.light(f.x, f.z, f.r * (1.2 - k * 0.3), c[0] * k * 0.95, c[1] * k * 0.95, c[2] * k * 0.95);
      fx.glow(f.x, 0.2, f.z, f.r * 0.5 * (1.3 - k * 0.5), c[0] * k * 0.5, c[1] * k * 0.5, c[2] * k * 0.5, 0);
    }

    // moonlit mist (skipped when the phone is struggling)
    if (fx.quality > 0.6) {
      const h = this.world.u.uHaze.value;
      for (let i = 0; i < 5; i++) {
        const mx = Math.sin(t * 0.07 + i * 2.4) * 7.5;
        const mz = -6 - i * 5.2 + Math.sin(t * 0.05 + i) * 2;
        fx.glow(mx, -0.9, mz, 7.5, h.x * 0.13, h.y * 0.13, h.z * 0.13, 0);
      }
    }
  }

  updateHud() {
    const h = this.hud;
    h.setScore(this.score);
    h.setBest(Math.max(this.best, this.score));
    h.setShield(this.shield);
    h.setLives(this.lives);
    h.setCombo(this.mult, this.combo, this.comboT / COMBO_TIME);
    h.setScreech(this.screech);
    const b = this.boss;
    if (b && !b.dead && this.state === 'play') h.setBoss(b.name, b.hp / b.maxHp);
    else h.setBoss(null, 0);
    const pills = this._pills || (this._pills = []);
    pills.length = 0;
    if (this.pow.laser > 0) pills.push({ key: 'laser', label: TOKENS.laser.label, color: TOKENS.laser.css, frac: this.pow.laser / 6 });
    if (this.pow.rapid > 0) pills.push({ key: 'rapid', label: TOKENS.rapid.label, color: TOKENS.rapid.css, frac: this.pow.rapid / 9 });
    if (this.pow.pierce > 0) pills.push({ key: 'pierce', label: TOKENS.pierce.label, color: TOKENS.pierce.css, frac: this.pow.pierce / 9 });
    if (this.clones.length) {
      let mt = 0;
      for (const c of this.clones) mt = Math.max(mt, c.t);
      pills.push({ key: 'clone', label: TOKENS.clone.label + ' x' + this.clones.length, color: TOKENS.clone.css, frac: mt / 15 });
    }
    h.setPills(pills);
  }

  setPaused(on) {
    if (this.state !== 'play') on = false;
    this.paused = !!on;
    this.audio.setMuffle(on ? 1 : (this.shushT > 0 ? 1 : 0));
    if (on) this.audio.setLaser(false);
  }
}
Game.NORM_SKINS = [[1.0, 0.43, 0.07], [1.0, 0.5, 0.1], [0.96, 0.36, 0.05]];
