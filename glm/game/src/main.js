// Boot: check for 3D, load the engine, hand over to app.js. Any failure here shows a message
// instead of a black screen.
const fail = (html) => {
  if (window.__bootFail) window.__bootFail(html);
};

try {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) {
    fail('<b>This phone or browser cannot show 3D graphics.</b><br>WebGL is switched off or unavailable. Try another browser, or turn off Low Power Mode.');
  } else {
    await import('three');
    const app = await import('./app.js');
    app.start();
  }
} catch (e) {
  fail('<b>The game could not start.</b><br>The 3D engine did not load. Check your connection and reload the page.');
}
