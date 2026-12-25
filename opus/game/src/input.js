// One-thumb control: drag anywhere to fly (relative, so the finger never sits on the
// bat), hold to throw, flick up to release the lantern. Keyboard and mouse too.
export class Input {
    constructor(stage, handlers) {
        this.h = handlers;
        this.dx = 0;          // pixels dragged since last read
        this.mouseX = null;   // absolute mouse position, 0..1
        this.held = false;
        this.keys = new Set();
        this.id = null;
        this.trail = [];
        this.lastFlick = 0;
        this.kbd = false;

        const down = (e) => {
            this.h.gesture();
            if (e.pointerType === 'mouse') {
                if (e.button === 2) { this.h.super(); return; }
                this.held = true; this.kbd = false; this.mouseX = e.clientX / window.innerWidth;
                this.h.tap(e.clientX, e.clientY);
                return;
            }
            this.kbd = false; this.mouseX = null;
            if (this.id !== null && this.id !== e.pointerId) { this.h.super(); return; } // second finger
            this.id = e.pointerId;
            this.held = true;
            this.lastX = e.clientX;
            this.trail = [[e.timeStamp, e.clientX, e.clientY]];
            this.h.tap(e.clientX, e.clientY);
        };
        const move = (e) => {
            if (e.pointerType === 'mouse') { this.mouseX = e.clientX / window.innerWidth; return; }
            if (e.pointerId !== this.id) return;
            this.dx += e.clientX - this.lastX;
            this.lastX = e.clientX;
            const T = this.trail;
            T.push([e.timeStamp, e.clientX, e.clientY]);
            while (T.length > 2 && e.timeStamp - T[0][0] > 110) T.shift();
            const ax = Math.abs(e.clientX - T[0][1]), ay = T[0][2] - e.clientY;
            if (ay > 46 && ay > ax * 1.7 && e.timeStamp - this.lastFlick > 500) { this.lastFlick = e.timeStamp; this.h.super(); }
        };
        const up = (e) => {
            this.h.gesture();
            if (e.pointerType === 'mouse') { this.held = false; return; }
            if (e.pointerId === this.id) { this.id = null; this.held = false; }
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
            else if (k === 'arrowup' || k === 'w' || k === 'shift' || k === 'e') this.h.super();
            else if (k === ' ' || k === 'enter') this.h.key();
            if (['arrowleft', 'arrowright', 'a', 'd', ' '].includes(k)) { this.kbd = true; this.mouseX = null; }
        });
        window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
        window.addEventListener('blur', () => this.reset());
    }
    reset() { this.keys.clear(); this.held = false; this.id = null; this.dx = 0; }
    get axis() { return (this.keys.has('arrowright') || this.keys.has('d') ? 1 : 0) - (this.keys.has('arrowleft') || this.keys.has('a') ? 1 : 0); }
    get firing() { return this.held || this.keys.has(' '); }
    takeDx() { const d = this.dx; this.dx = 0; return d; }
}
