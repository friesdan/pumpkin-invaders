// main.js — boot, renderer, camera fit, input, main loop.
// Fails loudly on screen (never black) if WebGL or the Three.js CDN is missing.
import * as THREE from 'three';
import { buildTextures, buildEnvironment } from './art.js';
import { createGame, FIELD } from './game.js';
import { sound } from './audio.js';
import { createUI } from './ui.js';

const fatal = (msg) => { if (window.__PI_FATAL) window.__PI_FATAL(msg); };
window.addEventListener('error', (e) => {
  if (!window.__PI_BOOTED && e && e.message) fatal('Something broke during take-off: ' + e.message);
});

const input = { pdx: 0, pdy: 0, wppX: 0.02, wppY: 0.02, keys: new Set() };
let renderer, scene, camera, game, ui, playerLight;
let dragId = null, lastPX = 0, lastPY = 0;

function fitCamera() {
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  camera.aspect = aspect;
  if (aspect < 1) { // portrait phone: pull back so the whole field fits
    camera.fov = 70;
    camera.position.set(0, 8.4, 15.8);
  } else {
    camera.fov = 55;
    camera.position.set(0, 7.6, 13.2);
  }
  camera.updateProjectionMatrix();
  camera.lookAt(0, 3.4, -14);
  camera.updateMatrixWorld();
  // World-units-per-pixel at the player plane: makes drag 1:1 with the bat.
  const a = new THREE.Vector3(-FIELD.x, 4, 0).project(camera);
  const b = new THREE.Vector3(FIELD.x, 4, 0).project(camera);
  const c = new THREE.Vector3(0, FIELD.yMin, 0).project(camera);
  const d = new THREE.Vector3(0, FIELD.yMax, 0).project(camera);
  const spanX = Math.abs(b.x - a.x) * 0.5 * w, spanY = Math.abs(d.y - c.y) * 0.5 * h;
  if (spanX > 1) input.wppX = (FIELD.x * 2) / spanX;
  if (spanY > 1) input.wppY = (FIELD.yMax - FIELD.yMin) / spanY;
  if (game) game.syncCamBase();
}

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitCamera();
}

function bindInput(canvas) {
  // --- one-thumb relative drag: finger travel steers, ship rides above it.
  canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (dragId !== null) return;
    if (e.isPrimary === false) return;
    dragId = e.pointerId;
    lastPX = e.clientX; lastPY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older Safari */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    input.pdx += e.clientX - lastPX;
    input.pdy += e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
  });
  const endDrag = (e) => { if (e.pointerId === dragId) dragId = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  // --- iOS hardening: no scroll, zoom, callout, or double-fire.
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // --- desktop keys.
  const keyMap = {
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (keyMap[e.key] || e.key === ' ') e.preventDefault(); return; }
    sound.unlock();
    if (keyMap[e.key]) { input.keys.add(keyMap[e.key]); e.preventDefault(); return; }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (game.state === 'title' || game.state === 'over') { sound.click(); game.start(); }
      return;
    }
    if (e.key === 'p' || e.key === 'P') {
      if (game.state === 'play' || game.state === 'card') game.setPaused(true);
      else if (game.state === 'pause') game.setPaused(false);
    }
    if (e.key === 'm' || e.key === 'M') ui.setMuted(sound.toggleMute());
    if (e.key === 'Escape' && game.state === 'pause') game.setPaused(false);
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.key]) input.keys.delete(keyMap[e.key]);
  });
  window.addEventListener('blur', () => input.keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (game.state === 'play' || game.state === 'card')) game.setPaused(true);
    else if (!document.hidden) sound.unlock();
  });
}

function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    fatal('This phone could not start WebGL, which Night Flight needs for its 3D night sky. ' +
      'Try updating iOS / Safari, or turn off any “lockdown” browsing mode, then reload.');
    return;
  }
  if (!renderer.getContext()) {
    fatal('This phone could not start WebGL, which Night Flight needs for its 3D night sky. ' +
      'Try updating iOS / Safari, or turn off any “lockdown” browsing mode, then reload.');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  document.getElementById('game').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);

  // Moonlight rig: violet sky fill, cold moon key, warm bat glow, flash light.
  scene.add(new THREE.HemisphereLight(0x9a7bff, 0x2a1400, 0.85));
  const moonLight = new THREE.DirectionalLight(0xbfd4ff, 1.0);
  moonLight.position.set(-25, 32, -40);
  moonLight.target.position.set(0, 3, -20);
  scene.add(moonLight, moonLight.target);
  playerLight = new THREE.PointLight(0xff9a3c, 1.0, 20, 1.6);
  scene.add(playerLight);
  const flashLight = new THREE.PointLight(0xff8a2e, 0, 40, 1.4);
  scene.add(flashLight);

  const T = buildTextures();
  const env = buildEnvironment(scene, T);

  ui = createUI({
    onStart: () => { sound.unlock(); sound.click(); game.start(); },
    onPause: () => { sound.click(); game.setPaused(true); },
    onResume: () => { sound.unlock(); sound.click(); game.setPaused(false); },
    onRestart: () => { sound.unlock(); sound.click(); game.setPaused(false); game.start(); },
    onMute: () => { sound.unlock(); ui.setMuted(sound.toggleMute()); },
  });

  game = createGame({
    scene, camera, env, sound, ui, input, T, flashLight, playerLight,
    setPixelRatio: (q) => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q)),
  });

  bindInput(renderer.domElement);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
  onResize();
  // In case the watchdog fired during a slow CDN fetch, stand down.
  document.getElementById('fatal').classList.add('hidden');
  game.showTitle();

  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dtReal = Math.min((now - last) / 1000, 0.1);
    last = now;
    game.update(dtReal);
    renderer.render(scene, camera);
    if (!window.__PI_BOOTED) window.__PI_BOOTED = true;
  });
}

boot();
