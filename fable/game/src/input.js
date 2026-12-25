// One thumb: touch anywhere and drag. The bat moves by how far the thumb
// moved (not to where it is), so the thumb can rest low on the screen and
// never cover the action. Keyboard and mouse work too.
export class Input {
  constructor(surface) {
    this.surface = surface;
    this.dx = 0;            // accumulated horizontal drag in CSS px
    this.touching = false;
    this.pointerId = null;
    this.lastX = 0;
    this.keys = Object.create(null);
    this.onSecondFinger = null;
    this.onKey = null;      // (action) => void : 'pause' | 'screech' | 'mute' | 'confirm'
    this.onAny = null;      // called on any pointer/key press (used to unlock audio)
    this.usedTouch = false;
    this.moved = 0;

    const down = (e) => {
      if (this.onAny) this.onAny(e);
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.pointerType !== 'mouse') this.usedTouch = true;
      if (this.pointerId === null) {
        this.pointerId = e.pointerId;
        this.lastX = e.clientX;
        this.touching = true;
      } else if (e.pointerId !== this.pointerId) {
        if (this.onSecondFinger) this.onSecondFinger();
      }
    };
    const move = (e) => {
      if (e.pointerId !== this.pointerId) return;
      const d = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.dx += d;
      this.moved += Math.abs(d);
    };
    const up = (e) => {
      if (this.onAny) this.onAny(e);
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.touching = false;
    };
    this._down = down;
    surface.addEventListener('pointerdown', down);
    // moves and releases are watched on the window so a drag that began on a
    // menu (the very first tap) keeps steering the bat
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const c = e.code;
      if (c === 'ArrowLeft' || c === 'ArrowRight' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'Space') e.preventDefault();
      if (this.onAny) this.onAny(e);
      if (e.repeat) return;
      this.keys[c] = true;
      if (!this.onKey) return;
      if (c === 'KeyP' || c === 'Escape') this.onKey('pause');
      else if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyS' || c === 'ArrowDown' || c === 'KeyE') this.onKey('screech');
      else if (c === 'KeyM') this.onKey('mute');
      else if (c === 'Enter' || c === 'Space') this.onKey('confirm');
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => this.reset());
  }

  // take over a press that started on a menu overlay
  adopt(e) {
    if (!e || e.pointerId === undefined) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType !== 'mouse') this.usedTouch = true;
    this.pointerId = e.pointerId;
    this.lastX = e.clientX;
    this.touching = true;
    this.dx = 0;
  }

  reset() {
    this.keys = Object.create(null);
    this.pointerId = null;
    this.touching = false;
    this.dx = 0;
  }

  consumeDx() { const d = this.dx; this.dx = 0; return d; }

  axis() {
    const k = this.keys;
    return ((k.ArrowRight || k.KeyD) ? 1 : 0) - ((k.ArrowLeft || k.KeyA) ? 1 : 0);
  }

  get fireHeld() {
    const k = this.keys;
    return !!(k.Space || k.ArrowUp || k.KeyW || k.KeyX || k.KeyF);
  }
}

// Stop the page from scrolling, zooming, selecting or rubber-banding.
export function lockPage() {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  const opts = { passive: false };
  document.addEventListener('touchstart', stop, opts);
  document.addEventListener('touchmove', stop, opts);
  document.addEventListener('touchend', stop, opts);
  document.addEventListener('gesturestart', stop, opts);
  document.addEventListener('gesturechange', stop, opts);
  document.addEventListener('gestureend', stop, opts);
  document.addEventListener('dblclick', stop, opts);
  document.addEventListener('contextmenu', stop, opts);
  document.addEventListener('selectstart', stop, opts);
  document.addEventListener('dragstart', stop, opts);
  window.addEventListener('wheel', stop, opts);
}
