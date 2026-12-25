// Boot, the frame loop, screen/quality management and menu wiring.
import * as THREE from 'three';
import { World } from './world.js';
import { Fx } from './fx.js';
import { Sound } from './audio.js';
import { Input, lockPage } from './input.js';
import { Hud } from './hud.js';
import { Game } from './play.js';

// Effects are lowered one step at a time if the frame rate cannot hold.
const TIERS = [
  { pr: 2.0, fx: 1.0, clouds: 1 },
  { pr: 1.5, fx: 0.75, clouds: 1 },
  { pr: 1.15, fx: 0.5, clouds: 0 },
  { pr: 0.85, fx: 0.35, clouds: 0 },
];

export function boot() {
  const canvas = document.getElementById('gl');
  const test = document.createElement('canvas');
  const gl2 = test.getContext('webgl2');
  if (!gl2) throw new Error('WebGL 2 is not available');

  THREE.ColorManagement.enabled = false;
  const dpr = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: dpr < 2, alpha: false, stencil: false, powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x0b0a24, 1);
  renderer.sortObjects = true;

  lockPage();
  const world = new World();
  const fx = new Fx(world);
  const audio = new Sound();
  const hud = new Hud();
  const input = new Input(document.getElementById('touch'));
  const game = new Game({ world, fx, hud, audio, input });

  let tier = 0;
  let size = { w: 0, h: 0 };
  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, TIERS[tier].pr);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    size = { w, h };
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
    world.resize(w, h, buf.x, buf.y);
  }
  function applyTier() {
    fx.quality = TIERS[tier].fx;
    world.skyU.uClouds.value = TIERS[tier].clouds;
    resize();
  }
  applyTier();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  // warm every shader up front so the first explosion does not hitch
  try {
    const hidden = [];
    world.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    renderer.compile(world.scene, world.camera);
    for (const o of hidden) o.visible = false;
  } catch (e) { console.warn(e); }

  // ---------------------------------------------------------------- menus
  hud.setMuted(audio.muted);
  hud.setBest(game.best);
  let overAt = 0;

  // A finger landing is not a "user gesture" on phones, a finger lifting is.
  const unlock = (e) => {
    if (e && e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    audio.unlock();
  };
  input.onAny = unlock;
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  function startGame() {
    hud.showTitle(false);
    hud.showOver(false);
    hud.showPause(false);
    game.paused = false;
    input.reset();
    game.start();
  }
  function setPaused(on) {
    if (game.state !== 'play') return;
    if (on === game.paused) return;
    game.setPaused(on);
    hud.showPause(on, 'WAVE ' + game.level + ' \u00b7 ' + Math.floor(game.score).toLocaleString('en-US') + ' PTS');
    input.reset();
    if (on) game.saveBest();
  }
  function toggleMute() {
    audio.setMuted(!audio.muted);
    hud.setMuted(audio.muted);
    if (!audio.muted) audio.ui();
  }
  game.onGameOver = (info) => {
    overAt = performance.now();
    info.sub = info.level >= 9 ? 'A LEGENDARY NIGHT OF CARVING' : info.level >= 4 ? 'THE PATCH WILL REMEMBER YOU' : 'THE PUMPKINS WIN THIS ROUND';
    hud.showOver(true, info);
    hud.setBoss(null, 0);
    hud.el.btnPause.classList.add('hidden');
    setTimeout(() => hud.overReady(), 900);
  };

  // pointerdown feels instant; stop the tap from also reaching the game layer
  const press = (el, fn) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn(e);
    });
  };
  // The title starts on release, so the very same tap is allowed to start the sound.
  const titleEl = document.getElementById('title');
  const titleGo = (e) => {
    if (e.cancelable) e.preventDefault();
    if (game.state === 'title') startGame();
  };
  titleEl.addEventListener('pointerup', titleGo);
  titleEl.addEventListener('touchend', titleGo);
  titleEl.addEventListener('click', titleGo);
  press(document.getElementById('over'), (e) => {
    if (game.state === 'over' && performance.now() - overAt > 900) { startGame(); input.adopt(e); }
  });
  press(document.getElementById('pause'), () => {});
  press(document.getElementById('btnResume'), () => { audio.ui(); setPaused(false); });
  press(document.getElementById('btnRestart'), () => { audio.ui(); startGame(); });
  press(document.getElementById('btnPause'), () => { audio.ui(); setPaused(!game.paused); });
  press(document.getElementById('btnMute'), toggleMute);
  press(document.getElementById('btnScreech'), () => { game.doScreech(); });
  input.onSecondFinger = () => { game.doScreech(); };
  input.onKey = (action) => {
    if (action === 'pause') {
      if (game.state === 'play') setPaused(!game.paused);
    } else if (action === 'mute') {
      toggleMute();
    } else if (action === 'screech') {
      game.doScreech();
    } else if (action === 'confirm') {
      if (game.state === 'title') startGame();
      else if (game.state === 'over' && performance.now() - overAt > 900) startGame();
      else if (game.paused) setPaused(false);
    }
  };

  // leaving the tab pauses the game and silences it
  let hiddenNow = document.hidden;
  document.addEventListener('visibilitychange', () => {
    hiddenNow = document.hidden;
    if (hiddenNow) {
      setPaused(true);
      game.saveBest();
      audio.suspend();
    } else {
      last = performance.now();
    }
  });
  window.addEventListener('pagehide', () => { game.saveBest(); });
  window.addEventListener('blur', () => { if (game.state === 'play') setPaused(true); });

  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; setPaused(true); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; resize(); });

  // ---------------------------------------------------------------- loop
  let last = performance.now();
  let frames = 0, acc = 0, accN = 0, bad = 0, errors = 0, droppedFrom = 0, govern = true;
  let firstFrame = false;

  function loop(now) {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000;
    last = now;
    if (hiddenNow || lost) return;
    const rdt = Math.min(0.05, Math.max(0.001, raw));
    try {
      game.frame(rdt);
      renderer.render(world.scene, world.camera);
      errors = 0;
    } catch (err) {
      console.error(err);
      if (++errors > 30) {
        window.__fatal('Oh, pumpkin seeds!', 'Something went wrong while drawing the game. Please reload the page.', String((err && err.message) || err));
        errors = -1e9;
      }
      return;
    }
    if (!firstFrame) {
      firstFrame = true;
      window.__booted = true;
      const l = document.getElementById('loading');
      if (l) { l.classList.add('gone'); setTimeout(() => l.remove(), 700); }
      // the game is drawing, so any start-up warning shown earlier was a false alarm
      const ft = document.getElementById('fatal');
      if (ft) ft.classList.add('hidden');
    }
    // frame-rate governor: step the effects down when frames run long. If a
    // step down does not help (e.g. iOS Low Power Mode caps at 30 fps) undo it.
    frames++;
    if (govern && frames > 90 && !game.paused && raw < 0.25) {
      acc += raw; accN++;
      if (accN >= 75) {
        const avg = acc / accN;
        acc = 0; accN = 0;
        if (droppedFrom > 0) {
          if (avg > droppedFrom * 0.88) {
            tier = Math.max(0, tier - 1);
            govern = false;
            applyTier();
          }
          droppedFrom = 0;
          bad = 0;
        } else {
          if (avg > 0.0215) bad++; else bad = Math.max(0, bad - 1);
          if (bad >= 2 && tier < TIERS.length - 1) {
            droppedFrom = avg;
            tier++;
            bad = 0;
            frames = 30;
            applyTier();
          }
        }
      }
    }
  }
  requestAnimationFrame(loop);

  // handy for testing from the console
  window.__pi = { game, world, fx, audio, hud, input, renderer, get tier() { return tier; } };
}
