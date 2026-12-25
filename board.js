// The shared high-score board: one file for every version of the game.
//
// A page loads it after the tabs:  <script src="board.js" data-game="original"></script>
// A game in the page's iframe tells it two things:
//   parent.postMessage({ type: 'pumpkin-over', score }, location.origin)   the run really ended
//   parent.postMessage({ type: 'pumpkin-start' }, location.origin)         a new run began
// While a run is being played (not paused) the game also sets window.pumpkinBeat to a new number
// every frame. That is how this page knows how long people really play.
// The original runs in the page itself and calls PumpkinBoard.watch() once a frame instead.
(() => {
    'use strict';
    const script = document.currentScript, GAME = script.dataset.game || '';
    const API = new URL('api/scores', script.src).href;
    const WAIT = Number(script.dataset.wait) || 900;  // ms to watch the ship go down before the panel shows
    const MAX_NAME = 20;
    const tabs = document.getElementById('tabs'), frame = document.querySelector('iframe');
    const games = [...tabs.querySelectorAll('a[data-game]')].map((a) => ({ id: a.dataset.game, short: a.firstChild.textContent, full: a.dataset.full }));
    const fullName = (id) => (games.find((g) => g.id === id) || {}).full || '';

    const store = {
        get(k, d) { try { return JSON.parse(localStorage.getItem('pumpkin-board-' + k)) ?? d; } catch { return d; } },
        set(k, v) { try { localStorage.setItem('pumpkin-board-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
    };

    // ---- names: SAME RULES as in functions/api/scores.js, line for line. Change both together.
    // (No lookbehind: a regex with one stops the whole page script on iPhones before iOS 16.4.)
    /* name rules start */
    const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFE00-\uFE0F\uFFA0\u{E0100}-\u{E01EF}]/u;
    // The joiner and the style mark are invisible too, but some emoji fall apart without them.
    function drop(c, last, next) {
        if (c === '\u200D') return !(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]/u.test(last) && /\p{Extended_Pictographic}/u.test(next));
        if (c === '\uFE0F') return !/[\p{Extended_Pictographic}#*0-9]/u.test(last);
        return HIDDEN.test(c);
    }
    function cleanName(text) {
        const kept = [];
        [...text.replace(/\s+/gu, ' ')].forEach((c, i, all) => { if (!drop(c, kept[kept.length - 1] || '', all[i + 1] || '')) kept.push(c); });
        return kept.join('').normalize('NFC').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim().replace(/^[\p{M}\s]+$/u, '');
    }
    /* name rules end */
    // Cut at 20 without slicing an emoji in half.
    function clip(text, max = MAX_NAME) {
        if ([...text].length <= max) return text;
        const parts = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter().segment(text)].map((s) => s.segment) : [...text];
        let out = '', n = 0;
        for (const p of parts) { n += [...p].length; if (n > max) break; out += p; }
        return out;
    }

    // ---- network -------------------------------------------------------------------------------
    // refused = the server read it and said no. Anything else is worth another try.
    async function call(url, options) {
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
        try {
            const r = await fetch(url, { ...options, cache: 'no-store', signal: stop.signal });
            const body = await r.json();
            if (r.ok) return body;
            throw Object.assign(new Error(body.error), { plain: true, refused: r.status < 500 && r.status !== 429 && r.status !== 408 });
        } finally { clearTimeout(timer); }
    }
    const load = (game) => call(API + '?game=' + encodeURIComponent(game));
    const post = (run) => call(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: run.game, name: run.name, score: run.score, runId: run.runId }) });

    // Scores somebody pressed Save on stay on this device until the server has answered. The run id
    // makes sending one twice harmless.
    const outbox = {
        all: () => store.get('unsent', []),
        // false when the browser keeps nothing (private mode)
        put(run) { store.set('unsent', [...this.all().filter((r) => r.runId !== run.runId), { game: run.game, name: run.name, score: run.score, runId: run.runId }].slice(-30)); return this.all().some((r) => r.runId === run.runId); },
        drop(run) { store.set('unsent', this.all().filter((r) => r.runId !== run.runId)); },
        busy: false,
        async send() {
            if (this.busy) return;
            this.busy = true;
            for (const r of this.all()) {
                if (run && run.runId === r.runId) continue; // its own panel is open
                try { await post(r); this.drop(r); } catch (e) { if (e.refused) this.drop(r); else break; }
            }
            this.busy = false;
        },
    };

    function newId() {
        if (crypto.randomUUID) return crypto.randomUUID();
        return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    // ---- the panel -----------------------------------------------------------------------------
    const el = (tag, props = {}, ...kids) => {
        const n = Object.assign(document.createElement(tag), props);
        n.append(...kids.filter((k) => k != null));
        return n;
    };
    const host = el('div', { id: 'pumpkin-board', hidden: true });
    host.style.cssText = 'position:fixed;left:0;right:0;top:0;height:100%;z-index:2147483000;margin:0;padding:0';
    const root = host.attachShadow({ mode: 'open' });
    const css = `
:host([hidden]){display:none!important}
*{box-sizing:border-box;margin:0;padding:0}
.shade{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;
 padding:calc(12px + env(safe-area-inset-top,0px)) 14px calc(12px + env(safe-area-inset-bottom,0px));
 font:400 16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f3eaff;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}
.shade.shown{background:rgba(9,4,16,.72);box-shadow:0 0 0 100vmax rgba(9,4,16,.72)}
.shade:not(.shown) .card{opacity:0}
.card{width:100%;max-width:420px;max-height:100%;display:flex;flex-direction:column;overflow:hidden;outline:0;
 background:#1b1028;border:1px solid #4b3565;border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.6)}
.fresh .card{animation:in .22s ease-out}
@keyframes in{from{opacity:0;transform:translateY(10px)}}
@media (prefers-reduced-motion:reduce){.fresh .card{animation:none}}
.head{padding:18px 20px 0;text-align:center;flex:none}
h2{font-size:20px;line-height:1.2;font-weight:700;color:#fff;overflow-wrap:anywhere}
.sub{color:#c3b1da;font-size:15px;margin-top:4px;overflow-wrap:anywhere}
.big{font-size:52px;line-height:1.05;font-weight:800;color:#ff9a3d;font-variant-numeric:tabular-nums;margin-top:6px;letter-spacing:-.02em}
.big.long{font-size:38px}
form{padding:14px 20px 20px;overflow:auto;touch-action:pan-y;flex:0 1 auto}
label{display:block;font-size:15px;color:#d9caec;margin-bottom:6px}
input{width:100%;height:50px;border-radius:12px;border:2px solid #5d4480;background:#0f0818;color:#fff;font:600 18px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:0 14px;outline:0;-webkit-appearance:none;appearance:none;-webkit-user-select:text;user-select:text}
input:focus{border-color:#ff8a2a}
input::placeholder{color:#8a76a5;font-weight:400}
.note{min-height:0;font-size:15px;color:#ffc58a;margin-top:10px}
.note:empty{display:none}
.row{display:flex;gap:10px;margin-top:14px}
button{font:700 16px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:48px;border-radius:12px;border:0;padding:0 18px;color:#e9dcff;background:#35234c;cursor:pointer;flex:1;touch-action:manipulation;-webkit-user-select:none;user-select:none}
button.go{background:#ff7a18;color:#1a0d05;flex:1.6}
button:disabled{opacity:.6;cursor:default}
button:focus-visible,a:focus-visible{outline:3px solid #ffd09a;outline-offset:2px}
.games{display:flex;flex-wrap:wrap;gap:6px;padding:12px 14px 0;flex:none}
.games button{min-height:40px;padding:0 2px;font-size:14px;font-weight:600;min-width:0;flex:1 1 62px}
.games button[aria-pressed=true]{background:#ff7a18;color:#1a0d05}
.list{list-style:none;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;margin-top:12px;padding:0 12px;flex:0 1 auto;min-height:96px}
.list li{display:grid;grid-template-columns:30px minmax(0,1fr) auto 50px;gap:8px;align-items:center;min-height:36px;padding:0 8px;border-radius:9px;font-variant-numeric:tabular-nums}
.list li:nth-child(odd){background:#24163a}
.rank{color:#a893c4;text-align:right;font-size:14px}
.name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;line-height:1.7;unicode-bidi:isolate}
.score{font-weight:700;color:#ffb36b}
.date{color:#a893c4;font-size:12px;text-align:right;white-space:nowrap}
.list li.me{background:#ff7a18;color:#1a0d05}
.list li.me *{color:#1a0d05}
.list li.gap{min-height:14px;background:none;display:block;text-align:center;color:#a893c4;line-height:14px}
.msg{padding:26px 20px 14px;text-align:center;color:#d9caec}
.foot{padding:12px 14px 14px;flex:none;display:flex;gap:10px}
@media (max-height:430px){.head{padding-top:10px}.big,.big.long{font-size:30px;margin-top:0}form{padding:8px 16px 10px}.row{margin-top:8px}label{margin-bottom:3px}input{height:44px}button{min-height:44px}.foot{padding:8px 12px}}
`;
    const shade = el('div', { className: 'shade' });
    root.append(el('style', { textContent: css }), shade);

    let run = null;        // the finished run waiting for Save or Skip
    let phase = 'closed';  // closed | wait (run over, panel about to show) | open
    let view = 0;          // grows with every screen, so a late answer cannot paint over a newer one
    let timer = 0, armedAt = 0, lastOver = -1e9, scrollY = 0, quiet = [];
    const pressed = new Set();

    function card(label, ...kids) {
        const c = el('div', { className: 'card', tabIndex: -1 }, ...kids);
        c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', label);
        view++;
        shade.replaceChildren(c);
        return c;
    }

    // From here until close() the game gets no taps and no keys.
    function block() {
        if (phase !== 'closed') return;
        phase = 'wait';
        scrollY = window.scrollY;
        pressed.clear();
        if (!host.isConnected) document.body.append(host);
        host.hidden = false;
        if (!shade.firstChild) card('High scores');
        quiet = [...document.body.children].filter((n) => n !== host && !n.inert);
        for (const n of quiet) n.inert = true;
        fit();
        shade.firstChild.focus({ preventScroll: true });
    }
    function reveal() {
        phase = 'open';
        shade.classList.add('shown', 'fresh');
        setTimeout(() => shade.classList.remove('fresh'), 300);
        armedAt = performance.now() + 350; // a thumb still hammering Fire must not press Save or Skip
    }
    function close() {
        clearTimeout(timer);
        if (phase === 'closed') return;
        phase = 'closed'; run = null; view++;
        if (root.activeElement) root.activeElement.blur();
        host.hidden = true;
        shade.classList.remove('shown', 'fresh');
        shade.replaceChildren();
        for (const n of quiet) n.inert = false;
        quiet = [];
        if (window.scrollY !== scrollY) window.scrollTo(0, scrollY); // the iPhone keyboard moves the page
        if (frame) { frame.focus({ preventScroll: true }); frame.contentWindow.focus(); } else window.focus();
    }

    // Keep the panel inside what the on-screen keyboard leaves free.
    const vv = window.visualViewport;
    function fit() {
        if (phase === 'closed' || !vv) return;
        host.style.top = vv.offsetTop + 'px';
        host.style.height = vv.height + 'px';
    }
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }

    // ---- screens -------------------------------------------------------------------------------
    const number = (n) => n.toLocaleString('en-US');

    function offer() {
        const mine = run;
        const input = el('input', { id: 'name', type: 'text', placeholder: 'Any name you like', value: clip(cleanName(String(store.get('name', '')))), autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
        input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'words'); input.setAttribute('data-1p-ignore', ''); input.setAttribute('data-lpignore', 'true');
        const note = el('p', { className: 'note' }); note.setAttribute('role', 'alert');
        const saveBtn = el('button', { type: 'submit', className: 'go', textContent: 'Save' });
        const skipBtn = el('button', { type: 'button', textContent: 'Skip' });
        const form = el('form', { noValidate: true },
            el('label', { htmlFor: 'name', textContent: 'Put your name on the high-score board' }), input, note,
            el('div', { className: 'row' }, skipBtn, saveBtn));
        const big = el('p', { className: 'big' + (mine.score >= 1e7 ? ' long' : ''), textContent: number(mine.score) });
        card('Save your score', el('div', { className: 'head' }, el('h2', { textContent: 'Your score' }), big), form);
        const here = view;

        input.addEventListener('input', (e) => { if (!e.isComposing && input.value !== clip(input.value)) input.value = clip(input.value); note.textContent = ''; });
        input.addEventListener('compositionend', () => { input.value = clip(input.value); });
        skipBtn.addEventListener('click', () => { if (armed()) close(); });
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!armed() || saveBtn.disabled) return;
            const name = clip(cleanName(input.value));
            if (!name) { note.textContent = 'Type a name first.'; input.focus(); return; }
            input.value = name; mine.name = name;
            store.set('name', name);
            const kept = outbox.put(mine);
            saveBtn.disabled = input.disabled = true; saveBtn.textContent = 'Saving…'; note.textContent = '';
            try {
                const got = await post(mine);
                outbox.drop(mine);
                keep(mine);
                if (view === here) saved(mine, got);
                outbox.send();
            } catch (err) {
                if (err.refused) outbox.drop(mine); else keep(mine);
                if (view !== here) return;
                saveBtn.disabled = input.disabled = false;
                saveBtn.textContent = 'Try again';
                skipBtn.textContent = err.refused ? 'Skip' : 'Close';
                note.textContent = err.refused ? err.message
                    : (err.plain ? err.message : 'No connection to the score board.') + (kept ? ' Your score is safe on this device. Try again now, or it is sent the next time you are here.' : ' Your score is still here. Please try again.');
                if (err.refused) input.focus(); else if (hasKeyboard()) saveBtn.focus();
            }
        });
        return input;
    }
    // The original also keeps its own list on this device.
    function keep(r) { if (r.onSave && !r.kept) { r.kept = true; try { r.onSave(clip(r.name, 15), r.score); } catch (e) { console.error(e); } } }

    function saved(mine, got) {
        const close1 = el('button', { textContent: 'Back to the game' });
        close1.addEventListener('click', close);
        const list = el('ol', { className: 'list' });
        paint(list, got.scores, got.rank);
        if (got.rank > got.scores.length) list.append(el('li', { className: 'gap', textContent: '···' }), line({ rank: got.rank, name: mine.name, score: mine.score, date: Date.now() }, true));
        card('High scores', el('div', { className: 'head' },
            el('h2', { textContent: got.rank === 1 ? 'You are number 1!' : 'You are number ' + number(got.rank) }),
            el('p', { className: 'sub', textContent: fullName(mine.game) + ' high scores' })),
        list, el('div', { className: 'foot' }, close1));
        (hasKeyboard() ? close1 : shade.firstChild).focus({ preventScroll: true });
        const me = list.querySelector('.me');
        if (me) list.scrollTop = me.offsetTop - list.offsetTop - list.clientHeight / 2 + 18;
    }

    function line(s, me) {
        const li = el('li', { className: me ? 'me' : '' },
            el('span', { className: 'rank', textContent: number(s.rank) }),
            el('span', { className: 'name', textContent: s.name, dir: 'auto' }),
            el('span', { className: 'score', textContent: number(s.score) }),
            el('span', { className: 'date', textContent: day(s.date) }));
        if (me) li.setAttribute('aria-current', 'true');
        return li;
    }
    function day(ms) {
        const d = new Date(ms), old = Date.now() - ms > 300 * 864e5;
        return d.toLocaleDateString('en-US', old ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' });
    }
    function paint(list, scores, mine) { list.replaceChildren(...scores.map((s) => line(s, s.rank === mine))); }

    async function board(game) {
        const chips = el('div', { className: 'games' }, ...games.map((g) => {
            const b = el('button', { textContent: g.short });
            b.setAttribute('aria-pressed', String(g.id === game));
            b.addEventListener('click', () => board(g.id));
            return b;
        }));
        const body = el('div', { className: 'msg', textContent: 'Loading…' });
        const shut = el('button', { textContent: 'Close' });
        shut.addEventListener('click', close);
        const c = card('High scores', el('div', { className: 'head' }, el('h2', { textContent: 'High scores' }), el('p', { className: 'sub', textContent: fullName(game) })), chips, body, el('div', { className: 'foot' }, shut));
        c.focus({ preventScroll: true });
        const here = view;
        try {
            const { scores } = await load(game);
            if (view !== here) return;
            if (!scores.length) { body.textContent = 'No scores yet. Yours can be the first.'; return; }
            const list = el('ol', { className: 'list' });
            paint(list, scores);
            body.replaceWith(list);
        } catch (e) {
            if (view !== here) return;
            const again = el('button', { className: 'go', textContent: 'Try again' });
            again.addEventListener('click', () => board(game));
            body.textContent = e.plain ? e.message : 'Could not load the scores. Check your connection.';
            shut.before(again);
        }
    }

    const hasKeyboard = () => matchMedia('(pointer: fine)').matches;
    const armed = () => performance.now() >= armedAt;

    // ---- what the games and the tab bar call ---------------------------------------------------
    function over(score, onSave) {
        score = Math.floor(Number(score));
        const now = performance.now();
        if (phase === 'wait' && run) { if (score > run.score) run.score = score; return; } // told twice in one frame
        if (!(score > 0) || !Number.isSafeInteger(score) || run || now - lastOver < 1500) return;
        lastOver = now;
        if (phase === 'open') close();
        run = { game: GAME, score, runId: newId(), onSave };
        block();
        timer = setTimeout(() => {
            const input = offer();
            reveal();
            // With a real keyboard you can type at once. On a phone the keyboard waits for a tap.
            if (hasKeyboard()) { input.focus({ preventScroll: true }); input.select(); } else shade.firstChild.focus({ preventScroll: true });
        }, WAIT);
    }
    function start() { lastOver = -1e9; close(); }

    function openBoard() {
        if (phase !== 'closed') return;
        pauseGame();
        block();
        board(GAME || games[0].id);
        reveal();
        armedAt = 0;
        outbox.send();
    }
    // Every version pauses itself when its page is hidden. Tell it so, for a moment, and it uses
    // its own pause and pause screen. The original on a computer cannot do that, so it gets a P.
    function pauseGame() {
        if (api.pause) { api.pause(); return; }
        const d = frame && frame.contentDocument;
        if (!d) return;
        const tell = () => d.dispatchEvent(new frame.contentWindow.Event('visibilitychange'));
        try {
            Object.defineProperty(d, 'hidden', { configurable: true, get: () => true });
            tell();
        } finally { delete d.hidden; }
        tell(); // and visible again: Fable draws nothing until it hears that. It stays paused.
    }

    // ---- how much each game is played ------------------------------------------------------------
    // One 'start' for each run, and the seconds really played: only while the game's beat goes on,
    // so not while it is paused or hidden. Nothing here waits for an answer or shows an error.
    const plays = (() => {
        const url = new URL('api/plays', script.src).href, LONGEST = 2 * 60 * 60;
        let live = false, unsent = 0, total = 0, beat, last = 0;
        // A random number this device makes up once. If the browser keeps nothing, nobody is counted:
        // the same person would look like a new one every time.
        function visitor() {
            let id = store.get('visitor', '');
            if (typeof id !== 'string' || id.length < 8) { store.set('visitor', newId()); id = store.get('visitor', ''); }
            return id;
        }
        function send(event, seconds) {
            try {
                const id = visitor();
                if (!id) return;
                const body = JSON.stringify({ game: GAME, visitor: id, event, seconds });
                // keepalive: it still goes out when the page is being closed. Not a beacon if we can help it:
                // Safari's engine sometimes sends a beacon's Blob as an empty body while a game is busy.
                if ('keepalive' in Request.prototype) fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
                else navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
            } catch { /* counting must never disturb a game */ }
        }
        const pulse = () => { try { return frame ? frame.contentWindow.pumpkinBeat : beat; } catch { return undefined; } };
        let seen;
        function tick() {
            const now = performance.now(), b = pulse();
            if (live && b !== undefined && b !== seen) {
                const add = Math.max(0, Math.min((now - last) / 1000, 1.5, LONGEST - total));
                unsent += add; total += add;
            }
            seen = b; last = now;
        }
        function flush() {
            if (!live) return;
            tick();
            const whole = Math.floor(unsent);
            if (whole > 0) { unsent -= whole; send('end', whole); }
        }
        function end() { if (!live) return; tick(); unsent = Math.round(unsent); flush(); live = false; }
        function begin() { end(); live = true; unsent = total = 0; seen = pulse(); last = performance.now(); send('start'); }
        if (GAME) {
            setInterval(tick, 1000);
            // Leaving in the middle of a run: the last moment a phone lets a page speak is when it is hidden.
            document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
            window.addEventListener('pagehide', flush);
        }
        return { begin, end, get live() { return live; }, beat(n) { beat = n; } };
    })();

    // ---- keys ----------------------------------------------------------------------------------
    const inside = (e) => e.composedPath().includes(host);
    window.addEventListener('keydown', (e) => {
        if (phase === 'closed') return;
        const held = e.repeat && !pressed.has(e.code);  // still down from the game
        pressed.add(e.code);
        const live = phase === 'open' && !held && performance.now() >= armedAt, typing = live && inside(e);
        if (live && e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
        if (live && e.key === 'Tab') { trap(e); return; }
        if (!typing && !(e.metaKey || e.ctrlKey)) e.preventDefault();
        if (!typing) e.stopImmediatePropagation();
    }, true);
    window.addEventListener('keyup', (e) => {
        if (phase === 'closed') return;
        if (pressed.has(e.code)) return;
        // Let go of a key that was down when the run ended: the game must hear it, or the ship drifts.
        if (frame) { const w = frame.contentWindow; w.document.dispatchEvent(new w.KeyboardEvent('keyup', { key: e.key, code: e.code, bubbles: true })); }
    }, true);
    for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, (e) => { if (t !== 'keyup' || pressed.has(e.code)) e.stopPropagation(); });
    for (const t of ['keydown', 'keypress']) tabs.addEventListener(t, (e) => e.stopPropagation());
    function trap(e) {
        const all = [...root.querySelectorAll('button:not(:disabled),input:not(:disabled)')], at = all.indexOf(root.activeElement);
        e.preventDefault(); e.stopImmediatePropagation();
        if (all.length) all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
    // A click beside the field, or one still meant for the game, must not take the focus out of it.
    shade.addEventListener('mousedown', (e) => { if (!armed() || (hasKeyboard() && !e.target.closest('input,button'))) e.preventDefault(); });
    // Taps on the panel stay on the panel.
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend']) host.addEventListener(t, (e) => e.stopPropagation());

    // ---- wiring --------------------------------------------------------------------------------
    window.addEventListener('message', (e) => {
        if (!frame || e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
        if (e.data.type === 'pumpkin-over') { plays.end(); over(e.data.score); }
        else if (e.data.type === 'pumpkin-start') { plays.begin(); start(); }
    });
    const button = document.getElementById('scores-tab');
    button.addEventListener('click', () => { button.blur(); openBoard(); });
    window.addEventListener('online', () => outbox.send());
    outbox.send();

    let wasOver = false;
    const api = window.PumpkinBoard = {
        over, start, open: openBoard, close, pause: null,
        // Called once a frame by the original: notices both the end of a run and the next start.
        // On a computer it starts by itself when the page opens, so a run only counts as played from
        // the first move or shot (touched).
        watch(isOver, score, onSave, running, touched) {
            if (running && !isOver) {
                plays.beat(performance.now());
                if (touched && !plays.live) plays.begin();
            }
            if (isOver) plays.end();
            if (isOver === wasOver) return;
            wasOver = isOver;
            if (isOver) over(score, onSave); else start();
        },
    };
})();
