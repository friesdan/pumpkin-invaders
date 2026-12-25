// One-thumb control: drag anywhere to fly in both directions (relative, so the finger never
// sits on the bat), hold to throw, quick tap or second finger to release the lantern.
// Mouse: the reticle goes where the pointer is. Keyboard: arrows or WASD, Space to throw.
export class Input {
    constructor(stage, handlers) {
        this.h = handlers;
        this.dx = 0; this.dy = 0; // pixels dragged since last read
        this.mouseX = null; this.mouseY = 0; // absolute mouse position, 0..1
        this.held = false;
        this.keys = new Set();
        this.id = null;
        this.path = 0; this.downAt = 0;
        this.kbd = false;

        const down = (e) => {
            this.h.gesture();
            if (e.pointerType === 'mouse') {
                if (e.button === 2) { this.h.super(); return; }
                this.held = true; this.kbd = false; this.mouseX = e.clientX / window.innerWidth; this.mouseY = e.clientY / window.innerHeight;
                this.h.tap(e.clientX, e.clientY);
                return;
            }
            this.kbd = false; this.mouseX = null;
            if (this.id !== null && this.id !== e.pointerId) { this.h.super(); return; } // second finger
            this.id = e.pointerId;
            this.held = true;
            this.lastX = e.clientX; this.lastY = e.clientY; this.path = 0; this.downAt = e.timeStamp;
            this.h.tap(e.clientX, e.clientY);
        };
        const move = (e) => {
            if (e.pointerType === 'mouse') { this.mouseX = e.clientX / window.innerWidth; this.mouseY = e.clientY / window.innerHeight; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) this.kbd = false; return; }
            if (e.pointerId !== this.id) return;
            const mx = e.clientX - this.lastX, my = e.clientY - this.lastY;
            this.dx += mx; this.dy += my; this.path += Math.abs(mx) + Math.abs(my);
            this.lastX = e.clientX; this.lastY = e.clientY;
        };
        const up = (e) => {
            this.h.gesture();
            if (e.pointerType === 'mouse') { this.held = false; return; }
            if (e.pointerId === this.id) {
                this.id = null; this.held = false;
                if (e.type === 'pointerup' && e.timeStamp - this.downAt < 210 && this.path < 14) this.h.quick();
            }
        };
        stage.addEventListener('pointerdown', down);
        window.addEventListener('pointermove', move, { passive: true });
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        // iOS: these keep Safari from scrolling, zooming, selecting or showing the loupe.
        stage.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
        document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
        document.addEventListener('touchend', () => this.h.gesture(), { passive: true });
        for (const t of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault());

        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
            this.h.gesture();
            if (e.repeat) return;
            this.keys.add(k);
            if (k === 'p' || k === 'escape') this.h.pause();
            else if (k === 'm') this.h.mute();
            else if (k === 'shift' || k === 'e' || k === 'x' || k === 'enter') this.h.super();
            if (k === ' ' || k === 'enter') this.h.key();
            if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' '].includes(k)) { this.kbd = true; this.mouseX = null; }
        });
        window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
        window.addEventListener('blur', () => this.reset());
    }
    reset() { this.keys.clear(); this.held = false; this.id = null; this.dx = this.dy = 0; }
    has(...k) { return k.some((q) => this.keys.has(q)) ? 1 : 0; }
    get axisX() { return this.has('arrowright', 'd') - this.has('arrowleft', 'a'); }
    get axisY() { return this.has('arrowup', 'w') - this.has('arrowdown', 's'); }
    get firing() { return this.held || this.keys.has(' '); }
    take() { const d = [this.dx, this.dy]; this.dx = this.dy = 0; return d; }
}
