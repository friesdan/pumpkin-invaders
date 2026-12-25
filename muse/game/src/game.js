// game.js — Night Flight gameplay: player bat, carve-able pumpkins, level director,
// three bosses, power-ups, particles, collisions, juice (shake, slow-mo, flashes).
import * as THREE from 'three';
import { buildPumpkin, buildBat, buildBossAvatar } from './art.js';

export const FIELD = { x: 4.2, yMin: 1.2, yMax: 7.0 };
const BEST_KEY = 'pi_nf_best';
const LEVEL_TIME_CAP = 150;

const ENEMY_DEFS = {
  floater: { hp: 3, r: 0.85, speed: 3.1, score: 100, scale: 1.0 },
  swooper: { hp: 3, r: 0.75, speed: 4.6, score: 150, scale: 0.8 },
  spitter: { hp: 4, r: 0.95, speed: 2.6, score: 200, scale: 1.05 },
  brute: { hp: 8, r: 1.45, speed: 2.1, score: 500, scale: 1.7 },
  ghost: { hp: 3, r: 0.8, speed: 5.4, score: 175, scale: 0.9 },
  mini: { hp: 3, r: 0.65, speed: 4.2, score: 75, scale: 0.7 },
  guard: { hp: 4, r: 0.9, speed: 0, score: 250, scale: 1.0 },
};
const VARIANTS = ['normal', 'normal', 'scary', 'goofy'];

const BOSSES = [
  { name: 'GOURDOROTH', title: 'THE GREAT GOURD', taunt: '"I AM THE PATCH."', hp: 95, r: 4.4 },
  { name: 'THE PUMPKING', title: 'KING OF THE RIND', taunt: '"KNEEL BEFORE THE RIND."', hp: 165, r: 4.0 },
  { name: 'MOONJACK', title: 'THE WAKING MOON', taunt: '"I HAVE WATCHED YOU FLY."', hp: 240, r: 4.6 },
];

export function createGame(deps) {
  const { scene, camera, env, sound, ui, input, T, flashLight, playerLight } = deps;
  const G = {
    state: 'title', level: 0, score: 0, lives: 3, shield: 100,
    best: 0, combo: 0, comboT: 0, time: 0, timeScale: 1, slowmoT: 0,
    trauma: 0, invuln: 0, fireT: 0, levelT: 0, quota: 0, killed: 0,
    spawned: 0, spawnT: 0, forceFlee: false, cardT: 0, overT: 0,
    boss: null, eclipse: 0, quality: 2, fpsAcc: 0, fpsN: 0, fpsGood: 0,
    powers: { laser: 0, rapid: 0, pierce: 0 }, clones: [],
  };
  try { G.best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { G.best = 0; }
  const saveBest = () => { try { localStorage.setItem(BEST_KEY, String(G.best)); } catch (e) { /* private mode */ } };

  // ---------------------------------------------------------------- player --
  const bat = buildBat(T, 1);
  scene.add(bat.group);
  const player = { x: 0, y: 3.2, z: 0, alive: true, respawnT: 0, bank: 0 };
  const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.glow, color: 0xfff2c8, transparent: true, opacity: 0, depthWrite: false,
  }));
  muzzle.scale.set(1.6, 1.6, 1);
  scene.add(muzzle);

  // ----------------------------------------------------------------- pools --
  const pumpkins = [];
  for (let i = 0; i < 26; i++) {
    const api = buildPumpkin(T);
    api.group.visible = false;
    scene.add(api.group);
    pumpkins.push({ alive: false, api });
  }
  const knives = [];
  const knifeMat = new THREE.SpriteMaterial({ map: T.knife, transparent: true, depthWrite: false });
  for (let i = 0; i < 44; i++) {
    const s = new THREE.Sprite(knifeMat);
    s.scale.set(0.55, 0.85, 1); s.visible = false;
    scene.add(s);
    knives.push({ alive: false, s, x: 0, y: 0, z: 0, pz: 0, pierce: false, hitSet: null });
  }
  const shots = [];
  const seedMat = new THREE.SpriteMaterial({ map: T.seed, transparent: true, depthWrite: false });
  const orbMat = new THREE.SpriteMaterial({ map: T.orb, transparent: true, depthWrite: false });
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Sprite(seedMat);
    s.scale.set(0.8, 0.8, 1); s.visible = false;
    scene.add(s);
    shots.push({ alive: false, s, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.4, dmg: 15 });
  }
  const tokens = [];
  const tokenMats = {};
  for (const k of Object.keys(T.tokens)) {
    tokenMats[k] = new THREE.SpriteMaterial({ map: T.tokens[k], transparent: true, depthWrite: false });
  }
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(tokenMats.laser);
    s.scale.set(1.4, 1.4, 1); s.visible = false;
    scene.add(s);
    tokens.push({ alive: false, s, type: 'laser', x: 0, y: 0, z: 0, t: 0 });
  }
  const rings = [];
  for (let i = 0; i < 16; i++) { // moonbeam telegraphs burn through these fast
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    );
    m.visible = false;
    scene.add(m);
    rings.push({ alive: false, m, t: 0, dur: 0.6, r0: 1, r1: 8, dmg: 0, cx: 0, cy: 0, hit: false });
  }
  const beam = new THREE.Group();
  const beamCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.45, 75),
    new THREE.MeshBasicMaterial({ color: 0xd8ffff, transparent: true, opacity: 0.95, depthWrite: false })
  );
  const beamGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 1.3, 75),
    new THREE.MeshBasicMaterial({ color: 0x22c8e8, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  beam.add(beamCore, beamGlow);
  beam.position.z = -37.5;
  beam.visible = false;
  scene.add(beam);

  // -------------------------------------------------------------- particles -
  const PMAX = 700;
  let pCap = PMAX;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.55, map: T.glow, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  points.frustumCulled = false;
  scene.add(points);
  const parts = [];
  for (let i = 0; i < PMAX; i++) parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 1, g: 0.6, b: 0.2, grav: 0 });
  let pCursor = 0;
  function spawnP(x, y, z, vx, vy, vz, life, r, g, b, grav = 0) {
    for (let n = 0; n < PMAX; n++) {
      pCursor = (pCursor + 1) % pCap;
      const p = parts[pCursor];
      if (p.alive) continue;
      p.alive = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.max = life; p.r = r; p.g = g; p.b = b; p.grav = grav;
      return;
    }
  }
  function burst(x, y, z, n, color, speed = 6, life = 0.7, grav = 6) {
    const q = G.quality === 0 ? 0.45 : G.quality === 1 ? 0.7 : 1;
    n = Math.max(2, Math.round(n * q));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.35) * Math.PI;
      const s = speed * (0.35 + Math.random() * 0.85);
      const w = 0.75 + Math.random() * 0.45;
      spawnP(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2,
        Math.sin(a) * Math.cos(e) * s * 0.7, life * (0.6 + Math.random() * 0.7),
        Math.min(1, color[0] * w), Math.min(1, color[1] * w), Math.min(1, color[2] * w), grav);
    }
  }
  function updateParticles(dt) {
    let w = 0;
    for (let i = 0; i < pCap; i++) {
      const p = parts[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const f = p.life / p.max;
      pPos[w * 3] = p.x; pPos[w * 3 + 1] = p.y; pPos[w * 3 + 2] = p.z;
      pCol[w * 3] = p.r * f; pCol[w * 3 + 1] = p.g * f; pCol[w * 3 + 2] = p.b * f;
      w++;
    }
    pGeo.setDrawRange(0, w);
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- helpers -
  const projV = new THREE.Vector3();
  function popup(text, x, y, z, cls = '') {
    projV.set(x, y, z).project(camera);
    if (projV.z > 1) return;
    ui.popup(text, (projV.x * 0.5 + 0.5) * 100, (-projV.y * 0.5 + 0.5) * 100, cls);
  }
  function shake(amount) { G.trauma = Math.min(1, G.trauma + amount); }
  function fireRing(x, y, z, color, r1, dur = 0.6, dmg = 0) {
    const r = rings.find((k) => !k.alive) || rings[0];
    r.alive = true; r.t = 0; r.dur = dur; r.r0 = 0.5; r.r1 = r1;
    r.dmg = dmg; r.cx = x; r.cy = y; r.hit = false;
    r.m.position.set(x, y, z);
    r.m.material.color.setHex(color);
    r.m.material.opacity = 0.95;
    r.m.visible = true;
  }
  function flashScreen(color, alpha, ms) { ui.flash(color, alpha, ms); }
  function flashAt(x, y, z, color, intensity = 3) {
    flashLight.position.set(x, y, z);
    flashLight.color.setHex(color);
    flashLight.intensity = intensity;
  }

  // ---------------------------------------------------------------- enemies -
  const enemies = [];
  function spawnEnemy(type, x, y, z, opts = {}) {
    const holder = pumpkins.find((p) => !p.alive);
    if (!holder) return null; // pool spent: skip rather than break
    const def = ENEMY_DEFS[type];
    holder.alive = true;
    const lvl = G.level;
    const e = {
      alive: true, holder, type, def,
      hp: def.hp + (opts.hpBonus || 0) + (type === 'floater' && lvl >= 7 ? 1 : 0),
      x, y, z, baseX: x, baseY: y, t: Math.random() * 9, seed: Math.random() * 9,
      fireT: 1.5 + Math.random() * 2, r: def.r, score: def.score,
      flee: false, orbitA: Math.random() * Math.PI * 2, hitFlash: 0,
    };
    e.maxHp = e.hp;
    holder.api.setVariant(VARIANTS[(Math.random() * VARIANTS.length) | 0]);
    holder.api.setBody(type === 'ghost' ? 'ghost' : type === 'spitter' ? 'green' : Math.random() < 0.12 ? 'pale' : 'orange');
    holder.api.setCarve(0);
    holder.api.group.visible = true;
    holder.api.group.position.set(x, y, z);
    holder.api.group.scale.setScalar(def.scale);
    holder.api.group.rotation.y = Math.random() * Math.PI * 2;
    enemies.push(e);
    return e;
  }
  function carveStage(e) { // eyes, then full face, then burst — the soul of the game
    const lost = e.maxHp - e.hp;
    if (e.maxHp <= 3) return lost <= 0 ? 0 : lost === 1 ? 1 : 2;
    if (lost <= 0) return 0;
    return lost < e.maxHp * 0.45 ? 1 : 2;
  }
  function hurtEnemy(e, dmg) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitFlash = 0.09;
    if (e.hp <= 0) { killEnemy(e, true); return; }
    e.holder.api.setCarve(carveStage(e), e.type === 'brute' || e.type === 'guard');
    sound.carve();
    burst(e.x, e.y + 0.4, e.z + 0.5, 5, [1, 0.55, 0.1], 4, 0.4);
  }
  function killEnemy(e, scored) {
    if (!e.alive) return;
    e.alive = false;
    e.holder.alive = false;
    e.holder.api.group.visible = false;
    const big = e.type === 'brute';
    sound.burst(big);
    if (big) sound.seeds();
    burst(e.x, e.y, e.z, big ? 46 : 22, [1, 0.5, 0.08], big ? 9 : 6.5, 0.8);
    burst(e.x, e.y, e.z, 10, [1, 0.85, 0.4], 4, 0.5);
    fireRing(e.x, e.y, e.z, 0xff9a2e, big ? 5 : 2.6, 0.45);
    flashAt(e.x, e.y, e.z + 1, 0xff8a2e, big ? 4 : 2.2);
    shake(big ? 0.45 : 0.18);
    if (big) { // brute goes out with a ring of seeds + a blink of hit-stop
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        fireShot(e.x, e.y, e.z, Math.cos(a) * 4, Math.sin(a) * 2, 5, 12, false);
      }
      flashScreen('#ff7a1a', 0.25, 120);
      if (G.slowmoT < 0.12) { G.slowmoT = 0.12; G.timeScale = 0.45; }
    }
    if (scored) {
      G.combo++; G.comboT = 2.2;
      const mult = 1 + Math.min(G.combo, 24) * 0.25;
      const pts = Math.round(e.score * mult);
      G.score += pts;
      if (G.score > G.best) { G.best = G.score; }
      popup('+' + pts, e.x, e.y + 1, e.z, G.combo >= 8 ? 'big' : '');
      if (G.combo >= 2 && G.combo % 5 === 0) sound.combo(G.combo);
      maybeDrop(e);
      G.killed++;
    }
  }
  function updateEnemy(e, dt) {
    const mul = Math.min(1 + (G.level - 1) * 0.07, 2.1) * (G.boss ? 1.1 : 1);
    e.t += dt;
    const g = e.holder.api.group;
    if (e.flee) { // anti-stuck: leftovers fly home, level still ends
      e.y += 9 * dt; e.z -= 6 * dt;
      g.position.set(e.x, e.y, e.z);
      if (e.y > 15) { e.alive = false; e.holder.alive = false; e.holder.api.group.visible = false; }
      return;
    }
    if (e.hitFlash > 0) e.hitFlash -= dt;
    switch (e.type) {
      case 'floater':
      case 'mini':
        e.z += e.def.speed * mul * dt;
        e.x += Math.sign(player.x - e.x) * 0.5 * dt;
        e.y = e.baseY + Math.sin(e.t * 2) * 0.5;
        break;
      case 'swooper':
        e.z += e.def.speed * mul * dt;
        e.x = e.baseX + Math.sin(e.t * 2.2) * 3;
        e.y = e.baseY + Math.sin(e.t * 3.1) * 0.7;
        break;
      case 'spitter':
        if (e.z < -19) e.z += e.def.speed * mul * dt;
        else {
          e.x = e.baseX + Math.sin(e.t * 0.9) * 2.4;
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.fireT = Math.max(1.4, 3.1 - G.level * 0.12);
            const dx = player.x - e.x, dy = player.y - e.y, dz = player.z - e.z;
            const d = Math.hypot(dx, dy, dz) || 1, sp = 9 + G.level * 0.4;
            fireShot(e.x, e.y, e.z + 1, (dx / d) * sp, (dy / d) * sp, (dz / d) * sp, 15, true);
            burst(e.x, e.y, e.z + 1, 4, [0.5, 1, 0.4], 2, 0.3);
          }
        }
        e.y = e.baseY + Math.sin(e.t * 1.6) * 0.4;
        break;
      case 'brute':
        e.z += e.def.speed * mul * dt;
        e.x = e.baseX + Math.sin(e.t * 0.7) * 1.6;
        break;
      case 'ghost':
        e.z += e.def.speed * mul * dt;
        e.x = e.baseX + Math.sin(e.t * 3.2) * 2.6;
        e.y = e.baseY + Math.sin(e.t * 4.1) * 0.9;
        break;
      case 'guard': {
        const b = G.boss;
        if (!b || !b.alive) { killEnemy(e, false); return; }
        e.orbitA += dt * 0.9;
        e.x = b.x + Math.cos(e.orbitA) * 6.6;
        e.y = b.y + Math.sin(e.orbitA) * 2.6;
        e.z = b.z + 1.5;
        e.fireT -= dt;
        if (e.fireT <= 0) {
          e.fireT = 3.2;
          const dx = player.x - e.x, dy = player.y - e.y, dz = player.z - e.z;
          const d = Math.hypot(dx, dy, dz) || 1, sp = 10;
          fireShot(e.x, e.y, e.z, (dx / d) * sp, (dy / d) * sp, (dz / d) * sp, 15, true);
        }
        break;
      }
    }
    if (e.z > 1.5 && e.type !== 'guard') {
      // Only a real mid-air collision hurts: sidestepping is the whole game.
      if (Math.hypot(e.x - player.x, e.y - player.y) < 1.4 && player.alive) {
        burst(e.x, e.y, e.z, 14, [1, 0.5, 0.1], 5, 0.5);
        e.alive = false; e.holder.alive = false; e.holder.api.group.visible = false;
        hurtPlayer(20, e.x, e.y);
        return;
      }
    }
    if (e.z > 5 && e.type !== 'guard') {
      // Flew past the bat: circle back for another pass (quota stays reachable).
      e.z = -50 - Math.random() * 10;
      e.baseX = e.x = (Math.random() - 0.5) * 2 * FIELD.x;
      e.baseY = 2.2 + Math.random() * 4.4;
    }
    g.position.set(e.x, e.y, e.z);
    g.rotation.y += dt * (e.type === 'brute' ? 0.4 : 1.1);
    const s = e.def.scale * (e.hitFlash > 0 ? 1.12 : 1);
    g.scale.setScalar(s);
  }

  // ----------------------------------------------------------------- knives -
  function fireKnife(x, y, z, pierce) {
    const k = knives.find((kk) => !kk.alive);
    if (!k) return;
    k.alive = true; k.x = x; k.y = y; k.z = z; k.pz = z;
    k.pierce = pierce;
    k.hitSet = pierce ? new Set() : null;
    k.s.visible = true;
    k.s.position.set(x, y, z);
  }
  function fireShot(x, y, z, vx, vy, vz, dmg, orb) {
    const s = shots.find((ss) => !ss.alive);
    if (!s) return;
    s.alive = true; s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz; s.dmg = dmg; s.r = orb ? 0.45 : 0.4;
    s.s.material = orb ? orbMat : seedMat;
    s.s.visible = true;
    s.s.position.set(x, y, z);
  }

  // --------------------------------------------------------------- powerups -
  const DROP_TABLE = ['laser', 'rapid', 'shield', 'clone', 'pierce', 'laser', 'rapid', 'shield', 'clone', 'moon'];
  function maybeDrop(e) {
    const chance = e.type === 'brute' ? 0.5 : e.type === 'spitter' ? 0.16 : 0.11;
    if (Math.random() > chance) return;
    dropToken(e.x, e.y, e.z);
  }
  function dropToken(x, y, z, forceType = null) {
    const t = tokens.find((tt) => !tt.alive);
    if (!t) return;
    t.alive = true;
    t.type = forceType || DROP_TABLE[(Math.random() * DROP_TABLE.length) | 0];
    // Moonburst stays rare and special.
    if (!forceType && t.type === 'moon' && Math.random() < 0.55) t.type = 'shield';
    t.x = Math.max(-FIELD.x, Math.min(FIELD.x, x));
    t.y = Math.max(1.5, Math.min(7.5, y));
    t.z = z; t.t = 0;
    t.s.material = tokenMats[t.type];
    t.s.visible = true;
  }
  function applyPower(type, x, y) {
    sound.power();
    flashScreen('#49f6ff', 0.2, 120);
    burst(x, y, 0, 16, [0.4, 1, 1], 4, 0.5);
    switch (type) {
      case 'laser': G.powers.laser = 8; sound.laserStart(); popup('LASER!', x, y, 0, 'big'); break;
      case 'rapid': G.powers.rapid = 10; popup('RAPID CARVE!', x, y, 0, 'big'); break;
      case 'pierce': G.powers.pierce = 8; popup('PIERCE KNIVES!', x, y, 0, 'big'); break;
      case 'shield':
        G.shield = Math.min(100, G.shield + 50);
        popup('+50 SHIELD', x, y, 0, 'big');
        break;
      case 'clone':
        if (G.clones.length < 3) {
          const api = buildBat(T, 0.62);
          scene.add(api.group);
          G.clones.push({ api, t: 25, fireT: 0.3 });
          popup('CLONE BAT!', x, y, 0, 'big');
        } else {
          G.clones.forEach((c) => { c.t = 25; });
          G.score += 500;
          popup('+500 CLONES REFRESHED', x, y, 0, 'big');
        }
        break;
      case 'moon': moonburst(); break;
    }
  }
  function moonburst() {
    sound.moonburst();
    flashScreen('#fff2c8', 0.85, 450);
    flashAt(player.x, player.y, -6, 0xffe9a8, 6);
    fireRing(player.x, player.y, -4, 0xffe9a8, 26, 0.9);
    fireRing(player.x, player.y, -10, 0xff9a3c, 20, 0.7);
    G.slowmoT = Math.max(G.slowmoT, 0.5);
    G.timeScale = 0.3;
    shake(0.8);
    popup('MOONBURST!!', player.x, player.y + 2, -4, 'big');
    for (const e of [...enemies]) {
      if (!e.alive || e.flee) continue;
      e.hp -= 6; // one silent wound, not six stacked carve sounds
      if (e.hp <= 0) killEnemy(e, true);
      else {
        e.hitFlash = 0.09;
        e.holder.api.setCarve(carveStage(e), e.type === 'brute' || e.type === 'guard');
      }
    }
    if (G.boss && G.boss.alive) hurtBoss(14);
    for (const s of shots) {
      if (!s.alive) continue;
      burst(s.x, s.y, s.z, 3, [1, 0.8, 0.4], 3, 0.35);
      s.alive = false; s.s.visible = false;
    }
  }
  function updateTokens(dt) {
    for (const t of tokens) {
      if (!t.alive) continue;
      t.t += dt;
      t.z += 5.5 * dt;
      t.s.position.set(t.x, t.y + Math.sin(t.t * 4) * 0.15, t.z);
      t.s.material.rotation = Math.sin(t.t * 2) * 0.2;
      const dx = player.x - t.x, dy = player.y - t.y, dz = player.z - t.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 4 && player.alive) { // magnet: treats feel earned, never fiddly
        const pull = 14 * dt;
        t.x += (dx / (d || 1)) * pull; t.y += (dy / (d || 1)) * pull; t.z += (dz / (d || 1)) * pull;
      }
      if (d < 1.4 && player.alive) {
        t.alive = false; t.s.visible = false;
        applyPower(t.type, player.x, player.y + 1);
        continue;
      }
      if (t.z > 7) { t.alive = false; t.s.visible = false; }
    }
  }

  // ----------------------------------------------------------------- bosses -
  const isBossLevel = (n) => n % 3 === 0;
  function spawnBoss() {
    const idx = G.level / 3 - 1, kind = idx % 3, tier = Math.floor(idx / 3);
    const def = BOSSES[kind];
    const avatar = buildBossAvatar(T, kind);
    avatar.group.visible = true;
    avatar.group.position.set(0, 5.2, -70); // parked far until the entrance flight
    scene.add(avatar.group);
    const maxHp = Math.round(def.hp * (1 + tier * 0.5));
    G.boss = {
      alive: true, kind, tier, def, avatar, maxHp, hp: maxHp,
      x: 0, y: 5.2, z: -70, t: 0, angry: false,
      spreadT: 2, radialT: 3, summonT: 5, spiralA: 0, spiralT: 0,
      slamT: 8, slamCount: 0, beamT: 6, beamPhase: -1, beamX: 0, pulseT: 9,
      dieT: 0, hitFlash: 0,
    };
    ui.bossBar(def.name + ' — ' + def.title, 1);
    sound.warn();
  }
  let lastBossCarve = 0;
  function hurtBoss(dmg) {
    const b = G.boss;
    if (!b || !b.alive || G.state !== 'play') return;
    b.hp -= dmg;
    b.hitFlash = 0.08;
    ui.bossBar(null, Math.max(0, b.hp / b.maxHp));
    if (!b.angry && b.hp < b.maxHp * 0.5) { b.angry = true; b.avatar.setAngry(); }
    if (b.hp <= 0) { killBoss(); return; }
    // Throttled: the laser calls this every frame.
    const now = performance.now();
    if (now - lastBossCarve > 110) { lastBossCarve = now; sound.carve(); }
  }
  function killBoss() {
    const b = G.boss;
    if (!b || !b.alive) return;
    b.alive = false; b.dieT = 0.001;
    sound.bossDie();
    G.slowmoT = 1.5; G.timeScale = 0.22; // the money moment: slow motion
    shake(1);
    flashScreen('#ffb020', 0.5, 500);
    const pts = Math.round(5000 * (1 + b.tier * 0.5) * (1 + Math.min(G.combo, 24) * 0.25));
    G.score += pts;
    if (G.score > G.best) G.best = G.score;
    popup('+' + pts + ' ' + b.def.name + ' CARVED!', b.x, b.y + 2, b.z, 'big');
    dropToken(b.x - 1.5, 4, -14, 'laser');
    dropToken(b.x + 1.5, 4, -16, null);
    ui.hideBoss();
  }
  function updateBoss(dt) {
    const b = G.boss;
    if (!b) return;
    if (!b.alive) { // death cinematic: chained bursts, then the night ends
      b.dieT += dt / Math.max(G.timeScale, 0.05);
      const g = b.avatar.group;
      if (Math.random() < 0.5) {
        burst(b.x + (Math.random() - 0.5) * 6, b.y + (Math.random() - 0.5) * 5, b.z + 2,
          14, [1, 0.55, 0.1], 8, 0.9);
        fireRing(b.x, b.y, b.z + 2, 0xff9a2e, 7, 0.5);
      }
      g.position.y -= dt * 0.6;
      g.rotation.z += dt * 0.8;
      if (b.dieT > 2.6) {
        burst(b.x, b.y, b.z, 90, [1, 0.6, 0.15], 12, 1.2);
        fireRing(b.x, b.y, b.z, 0xffe9a8, 24, 0.8);
        flashAt(b.x, b.y, b.z, 0xffb020, 6);
        scene.remove(g);
        G.boss = null;
        G.killed = G.quota; // quirk-proof: the night is over
      }
      return;
    }
    b.t += dt;
    const enraged = b.t > 100 ? 0.65 : 1; // pressure, never a wall: knives always work
    if (b.z < -24) b.z = Math.min(-24, b.z + dt * 16); // entrance flight
    b.x = Math.sin(b.t * (0.5 + b.tier * 0.08)) * (4.6 - b.tier * 0.3);
    b.y = 5.2 + Math.sin(b.t * 0.7) * 0.9;
    b.avatar.group.position.set(b.x, b.y, b.z);
    b.avatar.update(dt, b.t);
    if (b.hitFlash > 0) {
      b.hitFlash -= dt;
      b.avatar.group.scale.setScalar(1 + b.hitFlash * 1.2);
    } else b.avatar.group.scale.setScalar(1);
    const g = b.avatar.group;

    if (b.kind === 0) { // GOURDOROTH: spreads, radials, minis
      b.spreadT -= dt;
      if (b.spreadT <= 0) {
        b.spreadT = 2.1 * enraged;
        const n = 3 + Math.min(2, b.tier);
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * 0.35;
          const dx = player.x - b.x + off * 6, dy = player.y - b.y, dz = player.z - b.z;
          const d = Math.hypot(dx, dy, dz) || 1, sp = 11;
          fireShot(b.x, b.y - 1, b.z + 3, (dx / d) * sp, (dy / d) * sp, (dz / d) * sp, 18, true);
        }
        sound.warn();
      }
      b.radialT -= dt;
      if (b.radialT <= 0) {
        b.radialT = 3.4 * enraged;
        const n = 10 + b.tier * 2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + b.t;
          fireShot(b.x, b.y, b.z + 3, Math.cos(a) * 5, Math.sin(a) * 3, 7, 15, false);
        }
        burst(b.x, b.y, b.z + 3, 12, [1, 0.6, 0.1], 5, 0.4);
      }
      b.summonT -= dt;
      if (b.summonT <= 0) {
        b.summonT = 8 * enraged;
        const minis = enemies.filter((e) => e.alive && e.type === 'mini').length;
        if (minis < 5) {
          spawnEnemy('mini', b.x - 3, 6, b.z + 6);
          spawnEnemy('mini', b.x + 3, 6, b.z + 6);
          popup('MINIONS!', b.x, b.y + 3, b.z);
        }
      }
    } else if (b.kind === 1) { // THE PUMPKING: spiral, guards, slams
      b.spiralT -= dt;
      if (b.spiralT <= 0) {
        b.spiralT = 0.16 * enraged;
        b.spiralA += 0.42;
        for (const arm of [0, Math.PI]) {
          const a = b.spiralA + arm;
          fireShot(b.x, b.y, b.z + 3, Math.cos(a) * 6, Math.sin(a) * 3.4, 6.5, 14, false);
        }
      }
      const guards = enemies.filter((e) => e.alive && e.type === 'guard').length;
      if (guards < 4 && Math.random() < dt * 0.5) {
        const e = spawnEnemy('guard', b.x + 6, b.y, b.z + 1);
        if (e) e.orbitA = Math.random() * Math.PI * 2;
      }
      b.slamT -= dt;
      if (b.slamT <= 0) {
        b.slamT = 9 * enraged;
        b.slamCount = 3;
        sound.warn();
        popup('ROYAL SLAM!', b.x, b.y + 3, b.z, 'big');
      }
      if (b.slamCount > 0) {
        b.radialT -= dt;
        if (b.radialT <= 0) {
          b.radialT = 0.7;
          b.slamCount--;
          // A hoop around the bat's current spot: move after the telegraph.
          fireRing(player.x, 4.0, b.z + 4, 0xff2e63, 2.6, 3.6, 22);
          shake(0.5);
          sound.burst(true);
          burst(player.x, 4.0, b.z + 4, 20, [1, 0.2, 0.4], 7, 0.5);
        }
      }
    } else { // MOONJACK: sweeping moonbeam, ghosts, eclipse pulse
      b.beamT -= dt;
      if (b.beamT <= 0 && b.beamPhase < 0) {
        b.beamT = 8 * enraged; b.beamPhase = 0; b.beamX = -4;
        sound.warn();
        popup('MOONBEAM!', 0, 7.5, -10, 'big');
      }
      if (b.beamPhase >= 0) {
        b.beamPhase += dt;
        b.beamX = -4 + (b.beamPhase / 2.2) * 8;
        // Telegraph, then a searing column the bat must sidestep.
        if (b.beamPhase > 0.7 && b.beamPhase < 2.2 && player.alive) {
          fireRing(b.beamX, 4, -2, 0xbfd4ff, 1.6, 0.25);
          burst(b.beamX, player.y, -2, 3, [0.75, 0.85, 1], 4, 0.3);
          if (Math.abs(player.x - b.beamX) < 0.85) hurtPlayer(32 * dt, player.x, player.y, true);
        }
        if (b.beamPhase >= 2.2) b.beamPhase = -1;
      }
      b.summonT -= dt;
      if (b.summonT <= 0) {
        b.summonT = 7 * enraged;
        spawnEnemy('ghost', -3 + Math.random() * 6, 5 + Math.random() * 2, -30);
        spawnEnemy('ghost', -3 + Math.random() * 6, 5 + Math.random() * 2, -34);
      }
      b.pulseT -= dt;
      if (b.pulseT <= 0) {
        b.pulseT = 11 * enraged;
        G.eclipse = 1; // the sky goes dark, then a dense halo
        sound.warn();
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          fireShot(b.x, b.y, b.z + 3, Math.cos(a) * 6, Math.sin(a) * 3.6, 6, 16, i % 2 === 0);
        }
      }
      g.rotation.y = Math.sin(b.t * 0.4) * 0.15;
    }
  }

  // ---------------------------------------------------------- player damage -
  // dot=true: damage-over-time (moonbeam) — no invulnerability cycling.
  function hurtPlayer(dmg, sx, sy, dot = false) {
    if (!player.alive || G.state !== 'play') return;
    if (G.invuln > 0) return;
    G.shield -= dmg;
    if (!dot) {
      G.invuln = 0.8;
      shake(0.55);
      flashScreen('#ff2e63', 0.35, 160);
      flashAt(player.x, player.y, 1, 0xff2e63, 4);
      burst(player.x, player.y, 0, 18, [1, 0.25, 0.35], 6, 0.6);
      sound.hit();
    } else if (Math.random() < 0.1) {
      burst(player.x, player.y, 0, 3, [0.75, 0.85, 1], 4, 0.3);
    }
    if (G.shield <= 0) { // beam or burst, empty shield still costs a life
      G.lives--;
      player.alive = false;
      player.respawnT = 1.6;
      G.invuln = 3;
      bat.group.visible = false;
      sound.death();
      shake(1);
      flashScreen('#ff2e63', 0.6, 400);
      burst(player.x, player.y, 0, 60, [1, 0.5, 0.1], 10, 1);
      burst(player.x, player.y, 0, 30, [0.6, 0.3, 1], 7, 0.9);
      fireRing(player.x, player.y, 0, 0xff7a1a, 10, 0.7);
      for (const s of shots) { // a lost life clears the sky: always recoverable
        if (s.alive && s.z > -20) { s.alive = false; s.s.visible = false; }
      }
      if (G.lives < 0) G.lives = 0;
    }
  }

  // -------------------------------------------------------------- collisions -
  function updateKnives(dt) {
    for (const k of knives) {
      if (!k.alive) continue;
      k.pz = k.z;
      k.z -= 46 * dt;
      if (k.z < -78) { k.alive = false; k.s.visible = false; continue; }
      k.s.position.set(k.x, k.y, k.z);
      // Knives swat enemy shots out of the sky — and fly on, so dense
      // barrages can never snuff your fire out completely.
      for (const s of shots) {
        if (!s.alive) continue;
        if (Math.abs(s.z - k.z) > 1.2) continue;
        const dx = s.x - k.x, dy = s.y - k.y;
        if (dx * dx + dy * dy < 0.55) {
          s.alive = false; s.s.visible = false;
          burst(s.x, s.y, s.z, 4, [1, 0.8, 0.4], 3, 0.3);
          G.score += 25;
        }
      }
      if (!k.alive) continue;
      for (const e of enemies) {
        if (!e.alive || e.flee) continue;
        const r = e.r + 0.35;
        const crossed = (k.pz - e.z) * (k.z - e.z) <= 0 || Math.abs(k.z - e.z) < 1.1;
        if (!crossed) continue;
        const dx = k.x - e.x, dy = k.y - e.y;
        if (dx * dx + dy * dy > r * r) continue;
        if (k.pierce) {
          if (k.hitSet.has(e)) continue;
          k.hitSet.add(e); hurtEnemy(e, 1);
        } else { k.alive = false; k.s.visible = false; hurtEnemy(e, 1); break; }
      }
      if (!k.alive) continue;
      const b = G.boss;
      if (b && b.alive && b.z > -60) {
        const r = b.def.r * 0.92;
        const crossed = (k.pz - b.z) * (k.z - b.z) <= 0 || Math.abs(k.z - b.z) < 1.4;
        if (crossed) {
          const dx = k.x - b.x, dy = (k.y - b.y) * 1.15;
          if (dx * dx + dy * dy <= r * r) {
            if (k.pierce) { if (!k.hitSet.has(b)) { k.hitSet.add(b); hurtBoss(1); } }
            else { k.alive = false; k.s.visible = false; hurtBoss(1); }
          }
        }
      }
    }
  }
  function updateShots(dt) {
    for (const s of shots) {
      if (!s.alive) continue;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.s.position.set(s.x, s.y, s.z);
      s.s.material.rotation += dt * 3;
      if (s.z > 4 || s.z < -85 || s.y < 0.2 || Math.abs(s.x) > 14) {
        if (s.y <= 0.2 && s.z > -60) burst(s.x, 0.3, s.z, 5, [0.6, 0.4, 1], 3, 0.4);
        s.alive = false; s.s.visible = false;
        continue;
      }
      if (!player.alive || G.invuln > 0) continue;
      if (Math.abs(s.z - player.z) < 0.9) {
        const dx = s.x - player.x, dy = s.y - player.y;
        if (dx * dx + dy * dy < 0.42) {
          s.alive = false; s.s.visible = false;
          hurtPlayer(s.dmg, s.x, s.y);
        }
      }
    }
  }
  function updateRings(dt) {
    for (const r of rings) {
      if (!r.alive) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 3));
      r.m.scale.setScalar(rad);
      // Threat hoops stay bright until they pass; pure-flash rings fade fast.
      r.m.material.opacity = r.dmg > 0 ? 0.95 * (1 - Math.max(0, k - 0.7) / 0.3) : 0.95 * (1 - k);
      if (r.dmg > 0) r.m.position.z += 7 * dt; // slam waves roll toward the bat
      if (r.dmg > 0 && !r.hit && player.alive && G.invuln <= 0) {
        if (Math.abs(r.m.position.z - player.z) < 1.1) {
          const d = Math.hypot(player.x - r.cx, player.y - r.cy);
          if (Math.abs(d - rad) < 0.85) { r.hit = true; hurtPlayer(r.dmg, player.x, player.y); }
        }
      }
      if (k >= 1) { r.alive = false; r.m.visible = false; }
    }
  }
  function updateLaser(dt) {
    const on = G.powers.laser > 0 && player.alive && G.state === 'play';
    beam.visible = on;
    if (!on) return;
    beam.position.x = player.x;
    beam.position.y = player.y;
    beamCore.material.opacity = 0.8 + Math.random() * 0.2;
    let meltX = player.x, meltY = player.y, meltZ = -70, melted = false;
    const melt = (x, y, z, r, fn) => {
      if (Math.abs(x - player.x) > 0.85 + r * 0.4) return;
      if (Math.abs(y - player.y) > 0.85 + r * 0.4) return;
      if (z > -1 || z < -72) return;
      fn();
      if (z > meltZ) { meltZ = z; meltX = x; meltY = y; melted = true; }
    };
    for (const e of enemies) {
      if (!e.alive || e.flee) continue;
      melt(e.x, e.y, e.z, e.r, () => {
        e.hp -= 9 * dt;
        e.hitFlash = 0.05;
        if (e.hp <= 0) killEnemy(e, true);
        else e.holder.api.setCarve(carveStage(e), e.type === 'brute');
      });
    }
    const b = G.boss;
    if (b && b.alive) melt(b.x, b.y, b.z, b.def.r, () => hurtBoss(11 * dt));
    for (const s of shots) {
      if (!s.alive) continue;
      melt(s.x, s.y, s.z, 0.3, () => {
        burst(s.x, s.y, s.z, 2, [0.5, 1, 1], 2, 0.25);
        s.alive = false; s.s.visible = false;
      });
    }
    if (melted) {
      burst(meltX, meltY, meltZ, 3, [0.5, 1, 1], 5, 0.3);
      flashAt(meltX, meltY, meltZ, 0x49f6ff, 2);
    }
    shake(0.02); // a rumble, not an earthquake
  }

  // -------------------------------------------------------- level director --
  const FLAVOR = {
    1: 'The patch stirs...',
    2: 'They swoop in the dark!',
    4: 'Spitters on the wind... brutes below!',
    5: 'The patch throws everything!',
    7: 'The dead fly fast tonight.',
    8: 'No mercy in the moonlight.',
  };
  function pickType() {
    const L = G.level, roll = Math.random();
    const spitters = enemies.filter((e) => e.alive && e.type === 'spitter').length;
    const spitCap = L >= 5 ? 3 : L >= 4 ? 2 : L >= 2 ? 1 : 0;
    if (L >= 4 && G.spawned % 7 === 6) return 'brute';
    if (spitCap > 0 && spitters < spitCap && roll < 0.24) return 'spitter';
    if (L >= 7 && roll < 0.38) return 'ghost';
    if (L >= 2 && roll < 0.55) return 'swooper';
    return 'floater';
  }
  function updateSpawner(dt) {
    if (isBossLevel(G.level)) return;
    if (G.spawned >= G.quota) return;
    const cap = Math.min(3 + ((G.level / 2) | 0), 8);
    const aliveN = enemies.filter((e) => e.alive && !e.flee).length;
    G.spawnT -= dt;
    if (G.spawnT <= 0 && aliveN < cap) {
      G.spawnT = Math.max(0.55, 1.6 - G.level * 0.1);
      const type = pickType();
      // The first ten seconds: night 1 opens close, so first blood is fast.
      const z = G.level === 1 && G.spawned < 3 ? -34 - Math.random() * 6 : -52 - Math.random() * 10;
      spawnEnemy(type, (Math.random() - 0.5) * 2 * FIELD.x, 2.2 + Math.random() * 4.4, z);
      G.spawned++;
    }
  }
  function levelCleared() {
    if (isBossLevel(G.level)) return !G.boss;
    if (G.forceFlee) return enemies.every((e) => !e.alive);
    return G.killed >= G.quota && enemies.every((e) => !e.alive || e.flee);
  }
  function nextLevel() {
    // Boss minions don't carry over: they pop, unscored, as the night turns.
    for (const e of [...enemies]) if (e.alive) killEnemy(e, false);
    G.level++;
    G.killed = 0; G.spawned = 0; G.spawnT = 0.8; G.levelT = 0; G.forceFlee = false;
    if (isBossLevel(G.level)) {
      const idx = G.level / 3 - 1, def = BOSSES[idx % 3];
      G.quota = 1;
      G.state = 'card';
      G.cardT = 2.8;
      G.lastCard = [def.name, def.title + '  ·  ' + def.taunt, true];
      ui.card(def.name, def.title + '  ·  ' + def.taunt, true, 2.8);
      ui.showHUD();
      sound.music('boss');
      spawnBoss();
    } else {
      G.quota = 9 + G.level * 2;
      G.state = 'card';
      G.cardT = 2.0;
      const flavor = FLAVOR[G.level] || (G.level > 9 ? 'The night deepens...' : 'Carve them all!');
      G.lastCard = ['NIGHT ' + G.level, flavor + '  ·  carve ' + G.quota + ' pumpkins', false];
      ui.card('NIGHT ' + G.level, flavor + '  ·  carve ' + G.quota + ' pumpkins', false, 2.0);
      ui.showHUD();
      sound.music('wave');
    }
    saveBest();
  }

  // ---------------------------------------------------------------- player --
  function updatePlayer(dt) {
    if (!player.alive) {
      player.respawnT -= dt;
      if (player.respawnT <= 0) {
        if (G.lives <= 0) { gameOver(); return; }
        player.alive = true;
        player.x = 0; player.y = 3.2;
        G.shield = 100;
        bat.group.visible = true;
        burst(0, 3.2, 0, 24, [0.6, 0.4, 1], 5, 0.6);
      } else return;
    }
    // Relative drag: the bat follows the thumb's travel, floating above it.
    const dx = input.pdx * input.wppX * 1.35, dy = input.pdy * input.wppY * 1.35;
    input.pdx = 0; input.pdy = 0;
    player.x += dx; player.y -= dy;
    // Keyboard.
    const ks = input.keys, spd = 8.5 * dt;
    if (ks.has('left')) player.x -= spd;
    if (ks.has('right')) player.x += spd;
    if (ks.has('up')) player.y += spd;
    if (ks.has('down')) player.y -= spd;
    player.x = Math.max(-FIELD.x, Math.min(FIELD.x, player.x));
    player.y = Math.max(FIELD.yMin, Math.min(FIELD.yMax, player.y));
    // Bank into the steering; blink while invulnerable.
    player.bank += ((dx * 8 + (ks.has('left') ? -0.5 : ks.has('right') ? 0.5 : 0)) - player.bank) * Math.min(1, dt * 8);
    G.recoil = Math.max(0, (G.recoil || 0) - dt * 1.4);
    bat.group.position.set(player.x, player.y + Math.sin(G.time * 3) * 0.06, player.z + G.recoil);
    bat.group.rotation.z = -player.bank * 0.5;
    bat.group.rotation.y = -player.bank * 0.3;
    bat.flap(G.time, G.powers.rapid > 0);
    if (playerLight) playerLight.position.set(player.x, player.y + 1, 2.5);
    bat.group.visible = !(G.invuln > 0 && (((G.time * 14) | 0) % 2 === 0)); // blink while protected
    bat.setShield(G.shield / 100);
    // Autofire is always on: steer, don't tap.
    G.fireT -= dt;
    const interval = G.powers.rapid > 0 ? 0.115 : 0.24;
    if (G.fireT <= 0 && G.state === 'play') {
      G.fireT = interval;
      fireKnife(player.x, player.y + 0.3, -0.6, G.powers.pierce > 0);
      G.recoil = 0.14;
      sound.shoot();
      muzzle.position.set(player.x, player.y + 0.5, -0.8);
      muzzle.material.opacity = 0.9;
      flashLight.position.set(player.x, player.y, 2);
      flashLight.color.setHex(0xff9a3c);
      flashLight.intensity = Math.max(flashLight.intensity, 1.1);
    }
    muzzle.material.opacity *= 0.8;
    // Clone bats trail and shoot alongside.
    const offsets = [[-1.7, 0.5], [1.7, 0.5], [0, 1.5]];
    for (let i = G.clones.length - 1; i >= 0; i--) {
      const c = G.clones[i];
      c.t -= dt;
      if (c.t <= 0) {
        burst(c.api.group.position.x, c.api.group.position.y, 0, 12, [0.8, 0.5, 1], 4, 0.5);
        scene.remove(c.api.group);
        G.clones.splice(i, 1);
        continue;
      }
      const [ox, oy] = offsets[i % 3];
      const gp = c.api.group.position;
      gp.x += (player.x + ox - gp.x) * Math.min(1, dt * 6);
      gp.y += (player.y + oy - gp.y) * Math.min(1, dt * 6);
      c.api.flap(G.time + i, false);
      c.api.setShield(0);
      c.fireT -= dt;
      if (c.fireT <= 0 && G.state === 'play') {
        c.fireT = 0.45;
        fireKnife(gp.x, gp.y + 0.2, -0.6, G.powers.pierce > 0);
      }
    }
  }

  // ---------------------------------------------------------------- camera --
  const camBase = new THREE.Vector3(), camLook = new THREE.Vector3();
  function updateCamera(dt) {
    G.trauma = Math.max(0, G.trauma - dt * 1.6);
    const sh = G.trauma * G.trauma;
    const t = G.time * 31;
    camera.position.set(
      camBase.x + player.x * 0.12 + Math.sin(t * 1.1) * sh * 0.5,
      camBase.y + Math.cos(t * 1.7) * sh * 0.4,
      camBase.z
    );
    camera.lookAt(camLook.x + player.x * 0.1, camLook.y, camLook.z);
    camera.rotation.z += Math.sin(t * 0.9) * sh * 0.02;
  }
  function syncCamBase() {
    camBase.copy(camera.position);
    camLook.set(player.x * 0, 3.4, -14);
  }

  // ------------------------------------------------------- quality governor -
  function govern(dtReal) {
    G.fpsAcc += dtReal; G.fpsN++;
    if (G.fpsAcc < 2) return;
    const fps = G.fpsN / G.fpsAcc;
    G.fpsAcc = 0; G.fpsN = 0;
    if (fps < 45 && G.quality > 0) {
      G.quality--; G.fpsGood = 0;
      applyQuality();
    } else if (fps > 57 && G.quality < 2) {
      if (++G.fpsGood >= 3) { G.quality++; G.fpsGood = 0; applyQuality(); }
    } else G.fpsGood = 0;
  }
  function applyQuality() {
    const q = G.quality;
    deps.setPixelRatio(q === 0 ? 1 : q === 1 ? 1.5 : 2);
    pCap = q === 0 ? 260 : q === 1 ? 450 : PMAX;
    env.setQuality(q);
  }

  // ---------------------------------------------------------------- update --
  function refreshHUD() {
    const prog = isBossLevel(G.level)
      ? (G.boss ? 1 - G.boss.hp / G.boss.maxHp : 1)
      : Math.min(1, G.killed / (G.quota || 1));
    ui.hud({
      score: G.score, best: G.best, level: G.level, prog,
      shield: Math.max(0, Math.round(G.shield)), lives: G.lives,
      combo: G.combo,
      powers: [
        G.powers.laser > 0 ? { key: 'laser', label: '⚡LASER ' + G.powers.laser.toFixed(0) + 's' } : null,
        G.powers.rapid > 0 ? { key: 'rapid', label: '🔥RAPID ' + G.powers.rapid.toFixed(0) + 's' } : null,
        G.powers.pierce > 0 ? { key: 'pierce', label: '🗡️PIERCE ' + G.powers.pierce.toFixed(0) + 's' } : null,
        G.clones.length > 0 ? { key: 'clone', label: '🦇CLONES ×' + G.clones.length } : null,
      ].filter(Boolean),
    });
  }
  function clearField() {
    for (const e of [...enemies]) {
      if (!e.alive) continue;
      e.alive = false; e.holder.alive = false; e.holder.api.group.visible = false;
    }
    enemies.length = 0;
    for (const k of knives) { k.alive = false; k.s.visible = false; }
    for (const s of shots) { s.alive = false; s.s.visible = false; }
    for (const t of tokens) { t.alive = false; t.s.visible = false; }
    for (const r of rings) { r.alive = false; r.m.visible = false; }
    for (const p of parts) p.alive = false;
    for (const c of G.clones) scene.remove(c.api.group);
    G.clones.length = 0;
    if (G.boss) { scene.remove(G.boss.avatar.group); G.boss = null; }
    beam.visible = false;
    sound.laserStop();
  }
  function start() {
    clearField();
    G.state = 'card'; G.level = 0; G.score = 0; G.lives = 3; G.shield = 100;
    G.combo = 0; G.comboT = 0; G.invuln = 1; G.timeScale = 1; G.slowmoT = 0;
    G.powers.laser = 0; G.powers.rapid = 0; G.powers.pierce = 0;
    player.x = 0; player.y = 3.2; player.alive = true;
    bat.group.visible = true;
    ui.hideAll();
    ui.hideBoss(); // a restart mid-boss must not leave the boss bar up
    parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
    nextLevel();
  }
  function gameOver() {
    G.state = 'over';
    G.overT = 0;
    sound.music('off');
    sound.laserStop();
    beam.visible = false;
    ui.hideBoss();
    const isBest = G.score >= G.best && G.score > 0;
    saveBest();
    ui.gameOver(G.score, G.best, G.level, isBest);
    parent.postMessage({ type: 'pumpkin-over', score: G.score }, location.origin); // [site scores]
  }
  function setPaused(p) {
    if (p && (G.state === 'play' || G.state === 'card')) {
      G.prePause = G.state;
      G.state = 'pause';
      sound.music('off');
      ui.pause();
    } else if (!p && G.state === 'pause') {
      G.state = G.prePause || 'play';
      sound.music(isBossLevel(G.level) ? 'boss' : 'wave');
      ui.showHUD();
      if (G.state === 'card' && G.lastCard) ui.card(G.lastCard[0], G.lastCard[1], G.lastCard[2], G.cardT);
    }
  }

  function update(dtReal) {
    govern(dtReal);
    if (G.state === 'play') window.pumpkinBeat = performance.now(); // [site scores]
    if (G.state === 'pause') return;
    // Slow motion eases back to full speed on a real-time clock.
    if (G.slowmoT > 0) {
      G.slowmoT -= dtReal;
      if (G.slowmoT <= 0) G.timeScale = 1;
    }
    const dt = Math.min(dtReal, 0.05) * G.timeScale;
    G.time += dt;
    if (G.invuln > 0) G.invuln -= dt;
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    for (const k of Object.keys(G.powers)) {
      if (G.powers[k] > 0) {
        G.powers[k] -= dt;
        if (G.powers[k] <= 0) { G.powers[k] = 0; if (k === 'laser') sound.laserStop(); }
      }
    }
    flashLight.intensity *= 0.86;
    if (G.eclipse > 0) {
      G.eclipse = Math.max(0, G.eclipse - dtReal * 0.3);
      env.setEclipse(G.eclipse);
    }

    if (G.state === 'title') {
      // Idle scene behind the title: the bat hovers, the night breathes.
      player.x = Math.sin(G.time * 0.5) * 1.2;
      player.y = 3.2 + Math.sin(G.time * 1.1) * 0.3;
      bat.group.position.set(player.x, player.y, 0);
      bat.flap(G.time);
      bat.setShield(0);
      bat.group.visible = true;
      env.update(dt, G.time, null);
      updateParticles(dt);
      updateCamera(dt);
      return;
    }
    if (G.state === 'over') {
      G.overT += dtReal;
      updateParticles(dt);
      updateRings(dt);
      env.update(dt, G.time, null);
      updateCamera(dt);
      return;
    }
    if (G.state === 'card') {
      G.cardT -= dtReal;
      updatePlayer(dt);
      updateParticles(dt);
      updateRings(dt);
      env.update(dt, G.time, () => sound.cackle());
      updateCamera(dt);
      refreshHUD(); // no stale numbers behind the intro card
      if (G.cardT <= 0) { G.state = 'play'; ui.showHUD(); }
      return;
    }
    // play
    G.levelT += dt;
    updatePlayer(dt);
    if (G.state !== 'play') return; // gameOver() may fire from respawn
    updateSpawner(dt);
    if (!isBossLevel(G.level) && G.levelT > LEVEL_TIME_CAP && !G.forceFlee) {
      G.forceFlee = true; // never stuck: herd the leftovers home
      for (const e of enemies) if (e.alive) e.flee = true;
      popup('THE NIGHT MOVES ON...', 0, 5, -10, 'big');
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) { enemies.splice(i, 1); continue; }
      updateEnemy(e, dt);
    }
    updateBoss(dt);
    updateKnives(dt);
    updateShots(dt);
    updateRings(dt);
    updateLaser(dt);
    updateTokens(dt);
    updateParticles(dt);
    env.update(dt, G.time, () => sound.cackle());
    updateCamera(dt);
    refreshHUD();
    if (levelCleared()) {
      if (isBossLevel(G.level)) {
        sound.levelClear();
        saveBest();
        nextLevel();
      } else {
        G.score += 250 + G.level * 50;
        sound.levelClear();
        popup('NIGHT CLEAR! +' + (250 + G.level * 50), 0, 5, -10, 'big');
        saveBest();
        nextLevel();
      }
    }
  }

  applyQuality();
  syncCamBase();
  return {
    get state() { return G.state; },
    get level() { return G.level; },
    get best() { return G.best; },
    start, update, setPaused, syncCamBase,
    showTitle() {
      G.state = 'title';
      ui.title(G.best);
      sound.music('title');
    },
  };
}

