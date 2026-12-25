// Wires everything together: renderer, input, the frame loop and automatic quality scaling.
import * as THREE from 'three';
import { view } from './view.js';
import { shared } from './glsl.js';
import { PumpkinField } from './pumpkins.js';
import { buildWorld } from './world.js';
import { FX, COL } from './fx.js';
import { Ship } from './ship.js';
import { Projectiles } from './projectiles.js';
import { AudioSys } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { DEG } from './util.js';

const _neg = new THREE.Vector3(), _m = new THREE.Matrix4(), _o = new THREE.Vector3(), _o2 = new THREE.Vector3();

export function start() {
  const canvas = document.getElementById('scene');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 1.5, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x0b0620, 1);
  renderer.autoClear = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 620);
  view.cam = camera;

  const audio = new AudioSys();
  const ui = new UI({
    start: () => game.start(),
    pause: () => game.pause(),
    resume: () => game.resume(),
    restart: () => game.restart(),
    quit: () => game.quit(),
    mute: () => game.mute(),
    screech: () => game.screech(),
  });
  const fx = new FX(scene);
  const field = new PumpkinField(scene);
  const world = buildWorld(scene, field);
  const ship = new Ship(scene, fx);
  const proj = new Projectiles(scene, fx);
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const game = new Game({ scene, fx, audio, ui, field, ship, proj, isTouch });
  window.__game = game; // handy in the console
  window.__app = { renderer, camera, scene, fx };
  ui.setSound(audio.muted);

  // ------------------------------------------------------------ size & orientation
  let cap = 2;
  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const land = w > h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.setSize(w, h, false);
    view.resize(w, h);
    // the moon sits a little lower when the phone is on its side so it stays in frame
    shared.uMoonDir.value.setFromSphericalCoords(1, (90 - (land ? 3.5 : 2.4)) * DEG, Math.PI + 6.5 * DEG).normalize();
    if (game.form) {
      game.form.yFar = view.Hu * 0.625;
      const rows = game.form.rows, dy = game.form.dy;
      game.form.yNear = view.shipY + 2.0 + 0.54 - ((rows - 1) / 2) * dy * 1.22;
    }
    game.player.tx = Math.max(-view.Lx, Math.min(view.Lx, game.player.tx));
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  // ------------------------------------------------------------ input
  const app = document.getElementById('app');
  let moveId = null, lastX = 0;
  const unlock = () => audio.unlock();
  for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: false });

  // One thumb: the first finger anywhere steers (relative) and carves. A second finger screeches.
  app.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button')) return;
    if (game.state !== 'play' || game.paused) return;
    if (moveId === null) {
      moveId = e.pointerId;
      lastX = e.clientX;
      game.setFiring(true);
    } else game.screech();
  });
  app.addEventListener('pointermove', (e) => {
    if (e.pointerId !== moveId) return;
    game.steer(e.clientX - lastX);
    lastX = e.clientX;
  });
  const release = (e) => {
    if (e.pointerId === moveId) {
      moveId = null;
      game.setFiring(false);
    }
  };
  app.addEventListener('pointerup', release);
  app.addEventListener('pointercancel', release);

  const keys = game.keys;
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
    if (k === 'p' || k === 'escape') {
      if (!e.repeat) game.togglePause();
      return;
    }
    if (k === 'm') {
      if (!e.repeat) game.mute();
      return;
    }
    if (k === 'enter') {
      if (e.repeat) return;
      if (game.state === 'title') game.start();
      else if (game.state === 'over') game.restart();
      else if (game.paused) game.resume();
      return;
    }
    if (game.state === 'title') {
      if (!e.repeat && (k === ' ' || k === 'enter')) game.start();
      return;
    }
    if (game.state === 'over') return;
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    else if (k === 'arrowright' || k === 'd') keys.right = true;
    else if (k === ' ' || k === 'w' || k === 'arrowup' || k === 'j' || k === 'k') keys.fire = true;
    else if (k === 'b' || k === 'x' || k === 'shift') {
      if (!e.repeat) game.screech();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    else if (k === 'arrowright' || k === 'd') keys.right = false;
    else if (k === ' ' || k === 'w' || k === 'arrowup' || k === 'j' || k === 'k') keys.fire = false;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.pause();
      audio.suspend();
    } else {
      last = performance.now();
      if (game.state !== 'play' || !game.paused) audio.resume();
    }
  });

  // ------------------------------------------------------------ camera
  let zoomT = 0; // 1 right after the first tap, eases to 0: a short push-in
  function placeCamera(t) {
    const P = game.player;
    const sway = game.state === 'title' ? Math.sin(t * 0.35) * 0.12 : P.x * 0.012;
    camera.position.copy(view.pos).addScaledVector(view.right, fx.shake.x + sway).addScaledVector(view.up, fx.shake.y);
    _m.makeBasis(view.right, view.up, _neg.copy(view.fwd).negate());
    camera.quaternion.setFromRotationMatrix(_m);
    camera.rotateZ(fx.shake.roll - (game.state === 'play' ? P.roll * 0.06 : 0));
    const base = (2 * Math.atan((view.Hu / 2) * view.K)) / DEG;
    let f = base;
    if (game.screechT > 0) f += Math.sin((game.screechT / 0.8) * Math.PI) * 9;
    f += zoomT * zoomT * 10; // a short push-in as the flight begins
    if (fx.slowT > 0) f -= (1 - fx.slowScale) * 9;
    if (Math.abs(camera.fov - f) > 0.02) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  }

  // If the GPU takes the context away (rare), stop quietly rather than showing garbage.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    game.pause();
  });

  // ------------------------------------------------------------ quality: step down if the phone cannot keep up
  let acc = 0, frames = 0, warm = 0, cool = 0;
  function monitor(rdt) {
    if (document.hidden) return;
    if (warm < 4) {
      warm += rdt;
      return;
    }
    if (cool > 0) {
      cool -= rdt;
      return;
    }
    acc += rdt;
    frames++;
    if (frames >= 70) {
      const fps = frames / acc;
      acc = 0;
      frames = 0;
      if (fps < 49 && fx.q < 2) {
        fx.q++;
        cap = fx.q === 1 ? 1.5 : 1;
        shared.uQuality.value = 1 - fx.q * 0.5;
        resize();
        cool = 3;
      }
    }
  }

  // ------------------------------------------------------------ warm-up: compile every shader while the loading card is up
  try {
    _o.set(0, -200, 0);
    _o2.set(0, 0, 0);
    fx.emit(fx.sparks, _o, _o2, 0.05, 0, 0, COL.ember, 0, 0, 0, 0);
    fx.emit(fx.smoke, _o, _o2, 0.05, 0, 0, COL.smoke, 0, 0, 0, 0);
    fx.emit(fx.chunks, _o, _o2, 0.05, 0, 0, COL.ember, 0, 0, 0, 0);
    fx.emit(fx.seeds, _o, _o2, 0.05, 0, 0, COL.seed, 0, 0, 0, 0);
    proj.laser.visible = true;
    ship.shield.visible = true;
    game.render(0.016);
    fx.update(0.016, 0.016);
    placeCamera(0);
    renderer.compile(scene, camera);
    renderer.render(scene, camera);
  } catch (e) {
    console.error(e);
  }

  // ------------------------------------------------------------ loop
  let last = performance.now(), t0 = last, ducked = false, ready = false, clock = 0, wasTitle = true;
  const q = new URLSearchParams(location.search);
  if (q.has('level')) game.testLevel = Math.max(1, parseInt(q.get('level'), 10) || 1);

  function frame(now) {
    requestAnimationFrame(frame);
    let rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const t = (now - t0) / 1000;
    if (game.paused) return; // the last frame stays on screen behind the pause menu
    const ts = fx.tick(rdt);
    const slow = fx.slowT > 0;
    if (slow !== ducked) {
      ducked = slow;
      audio.slow(slow);
    }
    const dt = rdt * ts;
    clock += dt;                 // one monotonic clock drives every shader and every particle
    shared.uTime.value = clock;
    if (game.state === 'play' && wasTitle) zoomT = 1; // tapped to fly
    wasTitle = game.state !== 'play';
    zoomT = Math.max(0, zoomT - rdt * 1.1);
    game.update(dt);
    fx.update(rdt, dt);
    ui.update(rdt);
    placeCamera(t);
    world.update(camera);
    game.render(rdt);
    renderer.render(scene, camera);
    monitor(rdt);
    if (!ready) {
      ready = true;
      window.__gameReady = true;
      ui.ready();
    }
  }
  requestAnimationFrame(frame);
}
