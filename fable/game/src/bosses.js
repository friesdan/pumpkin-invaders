// Three big bosses with their own looks, attacks and bad jokes.
// A boss's face IS its health bar: every fifth of its health carves another
// feature (left eye, right eye, nose, mouth) and then it bursts.
import * as THREE from 'three';
import { mergeParts, xf, makeLit } from './geo.js';
import { XMAX, R_P } from './config.js';

export const BOSS_DEFS = [
  {
    key: 'lib', name: 'THE PUMPKIN LIBRARIAN', tag: 'SHHH! NO CARVING IN THE LIBRARY!',
    hp: 110, face: 2, col: [1.0, 0.8, 0.2], glow: [0.5, 0.86, 1.0],
    barks: ['QUIET, PLEASE!', 'THAT BOOK IS OVERDUE!', 'NO BATS IN THE LIBRARY!', 'USE YOUR INSIDE VOICE!', 'I WILL FINE YOU!'],
    ouch: ['MY EYE!', 'OH DEAR, THE OTHER ONE!', 'NOT THE NOSE!', 'THAT IS IT. CLOSING EARLY!'],
    bye: 'CHECKED OUT!',
  },
  {
    key: 'count', name: 'COUNT GOURDULA', tag: 'I VANT TO SQUASH YOUR SCORE!',
    hp: 160, face: 1, col: [0.62, 0.34, 0.95], glow: [1.0, 0.28, 0.5],
    barks: ['BLEH! BLEH-BLEH!', 'GOOD EEEVENING!', 'I VANT YOUR CANDY!', 'ONE BAT! TWO BATS! AH-AH-AH!', 'NOW YOU SEE ME...'],
    ouch: ['MY EYE! BLEH!', 'HOW RUDE!', 'MIND THE FANGS!', 'IS IT SUNRISE ALREADY?!'],
    bye: 'BACK TO THE COFFIN!',
  },
  {
    key: 'king', name: 'THE PUMPKIN KING', tag: 'KNEEL BEFORE THE GOURD OF GOURDS!',
    hp: 215, face: 0, col: [0.66, 0.23, 0.12], glow: [0.5, 1.0, 0.32],
    barks: ['KNEEL, LITTLE BAT!', 'I AM THE GOURD OF GOURDS!', 'OFF WITH ITS WINGS!', 'THIS PATCH IS MINE!', 'BOW! BOW, I SAY!'],
    ouch: ['INSOLENCE!', 'YOU DARE?!', 'MY ROYAL NOSE!', 'MY CROWN! NOW I AM CROSS!'],
    bye: 'LONG LIVE... THE BAT?',
  },
];
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII'];
const BOOK_COLORS = [[0.95, 0.25, 0.25], [0.3, 0.55, 1.0], [0.35, 0.85, 0.45], [1.0, 0.8, 0.3], [0.8, 0.4, 0.95]];

function buildAccessories(kind, shared) {
  const g = new THREE.Group();
  if (kind === 'lib') {
    const frame = 0x160b24;
    const geo = mergeParts([
      { geo: new THREE.TorusGeometry(0.27, 0.045, 8, 22), matrix: xf(-0.37, 0.17, 1.0), color: frame },
      { geo: new THREE.TorusGeometry(0.27, 0.045, 8, 22), matrix: xf(0.37, 0.17, 1.0), color: frame },
      { geo: new THREE.BoxGeometry(0.2, 0.055, 0.055), matrix: xf(0, 0.21, 1.04), color: frame },
      { geo: new THREE.BoxGeometry(0.055, 0.055, 0.8), matrix: xf(-0.8, 0.21, 0.62, 0, 0.42, 0), color: frame },
      { geo: new THREE.BoxGeometry(0.055, 0.055, 0.8), matrix: xf(0.8, 0.21, 0.62, 0, -0.42, 0), color: frame },
      { geo: new THREE.SphereGeometry(0.33, 12, 9), matrix: xf(0, 0.8, -0.3), color: 0xa49ec4 },
      { geo: new THREE.CylinderGeometry(0.025, 0.025, 0.95, 5), matrix: xf(0, 0.88, -0.3, 0.3, 0, 1.15), color: 0xe0485a },
    ]);
    g.add(new THREE.Mesh(geo, makeLit(shared, { rim: 0.5 })));
    const lens = mergeParts([
      { geo: new THREE.CircleGeometry(0.25, 20), matrix: xf(-0.37, 0.17, 0.99), color: 0x8fd4ff },
      { geo: new THREE.CircleGeometry(0.25, 20), matrix: xf(0.37, 0.17, 0.99), color: 0x8fd4ff },
    ]);
    const lm = new THREE.Mesh(lens, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    lm.renderOrder = 5;
    g.add(lm);
  } else if (kind === 'count') {
    const ink = 0x140b20;
    const geo = mergeParts([
      { geo: new THREE.CylinderGeometry(1.45, 0.85, 1.1, 16, 1, true, Math.PI * 0.55, Math.PI * 0.9), matrix: xf(0, -0.05, -0.05), color: 0xc0143f },
      { geo: new THREE.SphereGeometry(1.05, 20, 6, 0, Math.PI * 2, 0, 0.74), matrix: xf(0, -0.07, 0, 0, 0, 0, 1.05, 0.84, 1.05), color: ink },
      { geo: new THREE.ConeGeometry(0.21, 0.46, 3), matrix: xf(0, 0.47, 0.83, Math.PI - 0.8, 0, 0, 1, 1, 0.4), color: ink },
      { geo: new THREE.ConeGeometry(0.06, 0.22, 6), matrix: xf(-0.21, -0.37, 0.96, Math.PI, 0, 0), color: 0xfff6e6 },
      { geo: new THREE.ConeGeometry(0.06, 0.22, 6), matrix: xf(0.21, -0.37, 0.96, Math.PI, 0, 0), color: 0xfff6e6 },
    ]);
    g.add(new THREE.Mesh(geo, makeLit(shared, { rim: 0.4, side: THREE.DoubleSide })));
  } else {
    const gold = 0xffc02e;
    const parts = [{ geo: new THREE.CylinderGeometry(0.58, 0.5, 0.26, 14, 1, true), matrix: xf(0, 0.13, 0), color: gold }];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const sx = Math.sin(a) * 0.55, cz = Math.cos(a) * 0.55;
      parts.push({ geo: new THREE.ConeGeometry(0.13, 0.36, 4), matrix: xf(sx, 0.42, cz), color: gold });
      parts.push({ geo: new THREE.SphereGeometry(0.06, 6, 5), matrix: xf(sx, 0.62, cz), color: i % 2 ? 0xff2a4a : 0x38d0ff });
    }
    const crown = new THREE.Mesh(mergeParts(parts), makeLit(shared, { rim: 0.6, emit: [0.26, 0.17, 0.03], side: THREE.DoubleSide }));
    crown.position.set(0, 0.6, 0);
    g.add(crown);
    g.userData.crown = crown;
    const brows = mergeParts([
      { geo: new THREE.BoxGeometry(0.44, 0.1, 0.09), matrix: xf(-0.36, 0.46, 0.87, -0.35, 0, -0.4), color: 0x1c0a0a },
      { geo: new THREE.BoxGeometry(0.44, 0.1, 0.09), matrix: xf(0.36, 0.46, 0.87, -0.35, 0, 0.4), color: 0x1c0a0a },
    ]);
    g.add(new THREE.Mesh(brows, makeLit(shared, { rim: 0.2 })));
  }
  g.traverse((o) => { o.frustumCulled = false; });
  return g;
}

export class Boss {
  constructor(game, idx, tier) {
    this.g = game;
    this.def = BOSS_DEFS[idx];
    this.kind = this.def.key;
    this.tier = tier;
    this.name = this.def.name + (ROMAN[Math.min(tier, ROMAN.length - 1)] || '');
    this.maxHp = Math.round(this.def.hp * (1 + 0.6 * tier));
    this.hp = this.maxHp;
    this.rage = 1 + tier * 0.14;
    this.x = 0; this.y = 0.8; this.z = -46;
    this.homeZ = -15;
    this.tx = 0; this.tz = this.homeZ;
    this.scale = 3.9;
    this.vis = 1;
    this.carve = 0; this.carveTo = 0; this.stage = 0;
    this.flash = 0; this.kick = 0; this.charge = 0;
    this.t = 0; this.state = 'enter'; this.st = 0;
    this.atk = 1.4; this.pat = 0; this.barkT = 2.2; this.follow = 0;
    this.seed = Math.random();
    this.col = this.def.col.slice();
    this.glow = this.def.glow;
    this.dead = false; this.gone = false;
    this.crackT = 0; this.rayRot = 0;
    this.sub = { tele: 3.6, orb: 1.6, minion: 2.4, mode: 'rest', modeT: 1.2, next: 0, emit: 0, spT: 0, ring2: 0 };
    this.group = buildAccessories(this.kind, game.world.u);
    this.crown = this.group.userData.crown || null;
    this.crownV = null;
    game.world.scene.add(this.group);
  }

  get radius() { return this.scale * R_P * 0.93; }
  get hittable() { return !this.dead && this.vis > 0.6; }
  get phase2() { return this.stage >= 3; }

  bark(text) { this.g.fx.pop(text, this.x, this.y + this.radius * 0.9, this.z - this.radius * 1.25, 'bark'); }

  fan(n, spread, speed, type) {
    const g = this.g;
    const ox = this.x, oz = this.z + this.radius * 0.8;
    const base = Math.atan2(g.player.x - ox, -oz);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread;
      g.spawnShot(type, ox, oz, Math.sin(a) * speed, Math.cos(a) * speed, type === 'book' ? BOOK_COLORS[(Math.random() * BOOK_COLORS.length) | 0] : null);
    }
    g.audio.enemyShot();
  }

  wall() {
    const g = this.g;
    const gap = Math.max(-3.5, Math.min(3.5, g.player.x + (Math.random() - 0.5) * 5));
    const z = this.z + this.radius + 0.6;
    let i = 0;
    for (let bx = -XMAX; bx <= XMAX + 0.01; bx += 0.94) {
      if (Math.abs(bx - gap) < 1.3) continue;
      g.spawnShot('book', bx, z - Math.abs(bx - this.x) * 0.12, 0, 5.0 + this.tier * 0.5, BOOK_COLORS[i++ % BOOK_COLORS.length]);
    }
    this.bark('OVERDUE!');
    g.audio.enemyShot();
  }

  update(dt, rdt) {
    const g = this.g;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.kick *= Math.exp(-dt * 10);
    const dc = this.carveTo - this.carve;
    this.carve += Math.sign(dc) * Math.min(Math.abs(dc), dt * 1.6);
    this.scale = 3.9 + 0.75 * (1 - this.hp / this.maxHp);

    if (this.state === 'enter') {
      this.st += dt;
      const k = Math.min(1, this.st / 2.3);
      const e = 1 - Math.pow(1 - k, 3);
      this.z = -46 + (this.homeZ + 46) * e;
      this.x = Math.sin(this.st * 2.2) * (1 - k) * 2.2;
      if (k >= 1) { this.state = 'fight'; this.st = 0; this.tx = this.x; this.tz = this.z; }
    } else if (this.state === 'fight') {
      this.move(dt);
      if (g.player.alive) this.attack(dt);
      this.barkT -= dt;
      if (this.barkT <= 0) {
        this.barkT = 5.5 + Math.random() * 3.5;
        this.bark(this.def.barks[(Math.random() * this.def.barks.length) | 0]);
      }
    } else if (this.state === 'teleOut') {
      this.st += dt;
      this.vis = Math.max(0, 1 - this.st / 0.28);
      if (this.st >= 0.28) {
        let nx = this.x;
        for (let i = 0; i < 8 && Math.abs(nx - this.x) < 2.4; i++) nx = (Math.random() * 2 - 1) * 3.3;
        this.x = this.tx = nx;
        this.z = this.tz = this.homeZ + (Math.random() * 5 - 2);
        this.state = 'teleIn'; this.st = 0;
        g.fx.smoke(this.x, this.y, this.z, 10, 0.5, 0.2, 0.7, 4, 0.8, 2.2);
        g.audio.poof();
      }
    } else if (this.state === 'teleIn') {
      this.st += dt;
      this.vis = Math.min(1, this.st / 0.28);
      if (this.st >= 0.28) {
        this.state = 'fight'; this.vis = 1;
        this.fan(this.phase2 ? 7 : 5, 0.23, 5.6 + this.tier * 0.6, 'orb');
        if (Math.random() < 0.5) this.bark('BLEH!');
      }
    } else if (this.state === 'dying') {
      this.st += rdt;
      this.rayRot += rdt * 0.9;
      this.crackT -= rdt;
      if (this.crackT <= 0) {
        this.crackT = 0.16 - Math.min(0.1, this.st * 0.05);
        const a = Math.random() * 6.283, r = this.radius * (0.3 + Math.random() * 0.7);
        const cx = this.x + Math.cos(a) * r, cy = this.y + Math.sin(a) * r * 0.7;
        g.fx.sparks(cx, cy, this.z + 1, 16, this.glow[0], this.glow[1], this.glow[2], 8, 0.6, 0.4, 2);
        g.fx.shards(cx, cy, this.z + 0.5, 3, this.col[0], this.col[1], this.col[2], 6, 1.2);
        g.audio.bossCrack();
        g.world.shake(0.35 + this.st * 0.25);
        this.flash = 0.6;
      }
      if (this.st >= 1.75) { this.gone = true; g.onBossDead(this); }
    }

    if (this.crownV) {
      const c = this.crown, v = this.crownV;
      v.vy -= 9 * dt;
      c.position.x += v.vx * dt; c.position.y += v.vy * dt;
      c.rotation.z += 7 * dt; c.rotation.x += 3 * dt;
      if (c.position.y < -4) { c.visible = false; this.crownV = null; }
    }
  }

  move(dt) {
    const t = this.t;
    if (this.kind === 'lib') {
      this.x = Math.sin(t * 0.55) * 3.0;
      this.z = this.homeZ + Math.sin(t * 0.4) * 1.3;
    } else if (this.kind === 'count') {
      this.x += (this.tx + Math.sin(t * 1.1) * 0.8 - this.x) * Math.min(1, dt * 1.5);
      this.z += (this.tz + Math.sin(t * 0.8) * 0.6 - this.z) * Math.min(1, dt * 1.5);
    } else {
      const sp = this.phase2 ? 0.62 : 0.4;
      this.x = Math.sin(t * sp) * 2.7;
      this.z = this.homeZ + 0.5 + Math.sin(t * 0.31) * 1.1;
    }
  }

  attack(dt) {
    const g = this.g, s = this.sub, p2 = this.phase2;
    if (this.kind === 'lib') {
      if (this.follow > 0) {
        this.follow -= dt;
        if (this.follow <= 0) this.fan(p2 ? 5 : 3, 0.21, 6.4 + this.tier, 'book');
      }
      this.atk -= dt;
      this.charge = this.atk < 0.45 ? 1 - this.atk / 0.45 : 0;
      if (this.atk <= 0) {
        this.charge = 0;
        const k = this.pat++ % (p2 ? 3 : 4);
        if (k === 2) {
          this.bark('SHHH!');
          g.shush(1.25);
          this.follow = 0.5;
          this.atk = 2.7 / this.rage;
        } else if (k === 3 || (p2 && k === 1)) {
          this.wall();
          this.atk = 2.9 / this.rage;
        } else {
          this.fan(p2 ? 5 : 3, 0.21, 6.2 + this.tier, 'book');
          this.atk = (p2 ? 1.45 : 2.0) / this.rage;
        }
      }
    } else if (this.kind === 'count') {
      s.tele -= dt; s.orb -= dt; s.minion -= dt;
      this.charge = s.tele < 0.4 ? 1 - s.tele / 0.4 : 0;
      if (s.tele <= 0) {
        s.tele = (p2 ? 3.3 : 4.6) / this.rage;
        this.state = 'teleOut'; this.st = 0; this.charge = 0;
        g.fx.smoke(this.x, this.y, this.z, 10, 0.5, 0.2, 0.7, 4, 0.8, 2.2);
        g.audio.poof();
        return;
      }
      if (s.orb <= 0) {
        s.orb = (p2 ? 1.5 : 2.2) / this.rage;
        this.fan(2, 0.4, 5.0 + this.tier * 0.5, 'orb');
      }
      if (s.minion <= 0) {
        s.minion = 6.5 / this.rage;
        const want = p2 ? 3 : 2;
        let have = g.countType('batkin');
        for (let i = 0; have < want && i < 2; i++, have++) {
          const off = (i === 0 ? -1 : 1) * (2.6 + Math.random());
          g.spawnMinion('batkin', off, 2.2 + Math.random() * 1.5, 1.5 + i * 1.6 + Math.random());
        }
        this.bark('FLY, MY BAT-KINS!');
      }
    } else {
      s.modeT -= dt;
      if (s.mode === 'spiral') {
        s.spT += dt;
        s.emit -= dt;
        while (s.emit <= 0) {
          s.emit += p2 ? 0.14 : 0.18;
          const a = Math.sin(s.spT * 1.55) * 1.05;
          const ox = this.x, oz = this.z + this.radius * 0.8, sp = 5.2 + this.tier * 0.5;
          g.spawnShot('fire', ox, oz, Math.sin(a) * sp, Math.cos(a) * sp, null);
          if (p2 || this.tier > 0) g.spawnShot('fire', ox, oz, Math.sin(-a * 0.8 + 0.3) * sp, Math.cos(-a * 0.8 + 0.3) * sp, null);
        }
      }
      if (s.ring2 > 0) {
        s.ring2 -= dt;
        if (s.ring2 <= 0) this.ring(p2 ? 10 : 8, 0.5);
      }
      this.charge = (s.mode === 'rest' && s.modeT < 0.5) ? 1 - s.modeT / 0.5 : 0;
      if (s.modeT <= 0) {
        if (s.mode !== 'rest') {
          s.mode = 'rest';
          s.modeT = (p2 ? 1.1 : 1.7) / this.rage;
        } else {
          const k = s.next++ % 3;
          if (k === 0) { s.mode = 'spiral'; s.modeT = p2 ? 3.6 : 3.0; s.spT = Math.random() * 4; s.emit = 0; g.audio.enemyShot(); }
          else if (k === 1) { s.mode = 'ring'; s.modeT = 1.2; this.ring(p2 ? 11 : 9, 0); s.ring2 = 0.6; }
          else {
            s.mode = 'guards'; s.modeT = 0.8;
            if (g.countType('guard') === 0) {
              const xs = [-2.8, -0.95, 0.95, 2.8];
              for (let i = 0; i < 4; i++) g.spawnMinion('guard', xs[i], 3.9 - Math.abs(xs[i]) * 0.25, 0);
              this.bark('GUARDS! GUARDS!');
            } else {
              this.ring(7, 0.25);
            }
          }
        }
      }
    }
  }

  ring(n, phase) {
    const g = this.g;
    const ox = this.x, oz = this.z + this.radius * 0.8, sp = 4.5 + this.tier * 0.5;
    for (let i = 0; i < n; i++) {
      const a = -1.15 + ((i + phase) / (n - 1)) * 2.3;
      g.spawnShot('fire', ox, oz, Math.sin(a) * sp, Math.cos(a) * sp, null);
    }
    g.audio.enemyShot();
  }

  // returns true if the hit was absorbed (the knife should stop)
  damage(d, quiet) {
    if (this.dead) return false;
    if (this.state === 'enter') { this.flash = Math.max(this.flash, 0.3); return true; }
    this.hp -= d;
    if (quiet) this.flash = Math.max(this.flash, 0.45);
    else { this.flash = 1; this.kick = 0.32; }
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.state = 'dying';
      this.st = 0;
      this.vis = 1;
      this.carveTo = 2;
      this.charge = 0;
      this.g.onBossDying(this);
      return true;
    }
    const stage = Math.min(4, Math.floor((1 - this.hp / this.maxHp) * 5 + 1e-6));
    if (stage > this.stage) {
      this.stage = stage;
      this.carveTo = stage * 0.5;
      if (stage >= 3 && this.crown && !this.crownV && this.crown.visible) {
        this.crownV = { vx: (Math.random() < 0.5 ? -1 : 1) * 1.3, vy: 3.2 };
      }
      if (stage >= 3 && this.kind === 'king') this.col = [0.95, 0.2, 0.1];
      this.g.onBossStage(this, stage);
    }
    return true;
  }

  // draw into the pumpkin batch and place the hat / glasses / crown
  draw(pk, fx, tilt) {
    const dying = this.state === 'dying';
    const s = this.scale * R_P * this.vis;
    const jig = dying ? Math.min(1, this.st) * 0.16 : 0;
    const x = this.x + (Math.random() - 0.5) * jig;
    const y = this.y + Math.sin(this.t * 1.7) * 0.16 + (Math.random() - 0.5) * jig;
    const z = this.z - this.kick;
    const ry = Math.sin(this.t * 0.6) * 0.13;
    const rz = Math.sin(this.t * 1.3) * 0.055;
    const sq = this.flash * 0.035 + this.charge * 0.04 * Math.sin(this.t * 30);
    if (s > 0.02) {
      pk.add(x, y, z, s * (1 + sq), s * (1 - sq), s, tilt, ry, rz, this.col, this.glow,
        this.carve, this.def.face, this.flash * 0.7, this.seed, this.charge * 0.6 + (dying ? 0.5 + 0.5 * Math.sin(this.st * 40) : 0));
    }
    this.group.visible = s > 0.05;
    this.group.position.set(x, y, z);
    this.group.rotation.set(tilt, ry, rz);
    this.group.scale.set(s * (1 + sq), s * (1 - sq), s);
    const lit = this.carve * 0.5;
    const gl = this.glow;
    fx.shadow(x, z + 0.4, s * 1.25, 0.5 * this.vis);
    if (lit > 0.01) {
      const fl = 0.85 + 0.15 * Math.sin(this.t * 11);
      fx.light(x, z + s * 0.9, s * 3.4, gl[0] * 0.5 * lit * fl, gl[1] * 0.5 * lit * fl, gl[2] * 0.5 * lit * fl);
      fx.glow(x, y, z + s * 0.5, s * 2.1, gl[0] * 0.2 * lit, gl[1] * 0.2 * lit, gl[2] * 0.2 * lit, 0);
    }
    if (dying) {
      const k = Math.min(1, this.st / 1.75);
      fx.setRays(true, x, y, z + s * 0.6, s * (1.5 + k * 5.5), this.rayRot, gl[0] * (0.25 + k * 0.6) + k * 0.25, gl[1] * (0.25 + k * 0.6) + k * 0.25, gl[2] * (0.25 + k * 0.6) + k * 0.2);
      fx.glow(x, y, z + s * 0.5, s * (2 + k * 3), 0.5 * k + gl[0] * 0.3, 0.45 * k + gl[1] * 0.3, 0.3 * k + gl[2] * 0.3, 0);
    }
  }

  dispose() {
    this.g.world.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.g.fx.setRays(false);
  }
}
