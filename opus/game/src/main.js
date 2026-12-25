// Boot, main loop, menus, saved progress, automatic quality.
import { Gfx, G, updateLights, TIERS } from './gfx.js';
import { World } from './world.js';
import { Fx } from './fx.js';
import { Audio } from './audio.js';
import { UI, clock } from './ui.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { cut } from './font.js';

const $ = (id) => document.getElementById(id);
const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('pi-light-' + k)); return v ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pi-light-' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const params = new URLSearchParams(location.search);

function boot() {
    if (window.__noGL) return;
    const gfx = new Gfx($('gl'));
    const world = new World(gfx);
    const fx = new Fx(gfx);
    const audio = new Audio();
    audio.muted = !!store.get('muted', false);
    const ui = new UI(gfx);
    let paused = false, resume = 1, startLevel = 1, overAt = 0;

    const pause = (on = !paused) => {
        if (game.state !== 'play' && on) return;
        if (on === paused) return;
        paused = on;
        ui.mode(on ? 'pause' : game.state === 'play' ? 'play' : game.state);
        input.reset();
        if (on) audio.suspend(); else { audio.unlock(); resume = 0; last = performance.now(); }
    };
    const mute = () => {
        audio.setMuted(!audio.muted);
        store.set('muted', audio.muted);
        paintMute();
    };
    const paintMute = () => { for (const b of [$('btnMute'), $('btnMute2')]) b.textContent = audio.muted ? 'Sound is off' : 'Sound is on'; };

    const input = new Input($('stage'), {
        gesture: () => { if (!paused) audio.unlock(); },
        tap: () => { if (game.state === 'title' && !paused) game.titleTap(startLevel); },
        key: () => { if (paused) pause(false); else if (game.state === 'title') game.titleTap(startLevel); else if (game.state === 'over' && performance.now() - overAt > 900) again(startLevel); },
        super: () => { if (!paused) game.super(); },
        pause: () => pause(),
        mute,
    });
    const game = new Game({ gfx, world, fx, audio, ui, input });

    // ------------------------------------------------------------ menus
    $('logo').innerHTML = cut('PUMPKIN', { animate: 0.03, weight: 1.2 }) + cut('INVADERS', { animate: 0.03, weight: 1.2 }) + '<span>Let the light out</span>';
    $('pausedword').innerHTML = cut('PAUSED', { weight: 1.15 });
    const gates = [1, 4, 7, 10];
    const paintTitle = () => {
        const best = store.get('best', 0), reach = store.get('reach', 1), bl = store.get('bestLevel', 1);
        $('best').textContent = best ? `Best ${best.toLocaleString()}, reached ${clock(bl).label}${bl > 12 ? ' on night ' + clock(bl).night : ''}` : 'One night. Twelve hours. Reach the dawn.';
        const box = $('startfrom');
        box.innerHTML = '';
        const open = gates.filter((g) => g <= reach);
        if (open.length > 1) for (const g of open) {
            const b = document.createElement('button');
            b.textContent = clock(g).label; b.className = g === startLevel ? 'on' : '';
            b.addEventListener('click', () => { startLevel = g; audio.click(); paintTitle(); });
            box.appendChild(b);
        }
        paintMute();
    };
    const again = (level) => {
        startLevel = level;
        paused = false;
        $('over').classList.remove('in');
        game.start(level);
    };
    const btn = (id, fn) => $(id).addEventListener('click', (e) => { e.stopPropagation(); audio.unlock(); audio.click(); fn(); $(id).blur(); });
    btn('btnPause', () => pause(true));
    btn('btnResume', () => pause(false));
    btn('btnRestart', () => { pause(false); again(startLevel); });
    btn('btnMute', mute); btn('btnMute2', mute);
    btn('btnAgain', () => again(startLevel));
    btn('btnContinue', () => again(checkpoint()));
    $('lantern').addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); if (!paused && !game.super() && game.state === 'play') ui.hint('Burst pumpkins to fill the lantern', 1.8); });
    const checkpoint = () => { const L = ((game.level - 1) % 12) + 1; return game.level - L + Math.floor((L - 1) / 3) * 3 + 1; };

    const saveScore = () => {
        const best = store.get('best', 0), fresh = game.score > best;
        if (fresh) store.set('best', game.score);
        if (game.level > store.get('bestLevel', 1)) store.set('bestLevel', game.level);
        return fresh;
    };
    game.onProgress = (l) => {
        const n = Math.min(l, 10); // later nights restart from the first one's gates
        if (n > store.get('reach', 1)) store.set('reach', n);
        saveScore();
    };
    game.onOver = () => {
        const old = store.get('best', 0), fresh = saveScore();
        overAt = performance.now() + 700;
        const c = clock(game.level);
        $('overword').innerHTML = cut(c.label, { weight: 1.15 });
        const lines = game.boss ? ['The dark has a face, and it won this time.', 'So close to cutting it open.'] : ['The dark got you. It can be cut.', 'The candles gutter. Light them again.', 'The pumpkins are laughing. Rude.'];
        $('overline').textContent = lines[(Math.random() * lines.length) | 0] + (game.bestChain > 3 ? ` Longest combo: ${game.bestChain}.` : '');
        $('overscore').innerHTML = cut(game.score, { weight: 1.15 });
        $('overbest').textContent = fresh && old ? 'New best score!' : `Best ${Math.max(old, game.score).toLocaleString()}`;
        $('btnAgain').textContent = `Fly again`;
        const cp = checkpoint(), b = $('btnContinue');
        b.style.display = cp !== startLevel ? '' : 'none';
        b.textContent = `Start from ${clock(cp).label}`;
        setTimeout(() => { if (game.state === 'over') { ui.noBanner(); ui.mode('over'); void $('over').offsetWidth; $('over').classList.add('in'); } }, 1300);
    };
    game.onDawn = (next) => {
        ui.banner('SUNRISE', 'You let the light out.', 6.5);
        audio.level = 2; audio.song = 0;
        for (let i = 0; i < 10; i++) game.after(1.2 + i * 0.4, () => { if (game.state === 'play') { const x = (Math.random() * 2 - 1) * gfx.fieldW * 0.8, y = 9 + Math.random() * 9; fx.burst(x, y, 1.1, [1, 0.6, 0.15]); audio.burst(i, 1); if (i % 3 === 1) game.dropCandy(x, y); } });
        game.after(7.5, () => { if (game.state === 'play') game.beginLevel(next); });
    };

    paintTitle();
    ui.mode('title');
    // Compile every shader now so the first burst does not hitch.
    gfx.renderer.setRenderTarget(gfx.rt);
    gfx.renderer.compile(gfx.scene, gfx.camera);
    gfx.renderer.setRenderTarget(null);

    // ------------------------------------------------------------ system events
    let rz = 0;
    const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => gfx.resize()); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.state === 'play') pause(true); else audio.suspend(); } else last = performance.now(); });
    $('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (game.state === 'play') pause(true); });

    // ------------------------------------------------------------ automatic quality
    const Q = { sum: 0, n: 0, cool: 1.5, prev: 0, drops: 0, locked: params.has('q') };
    gfx.setTier(params.has('q') ? +params.get('q') : Math.min(3, store.get('tier', 3) + 1));
    const quality = (raw) => {
        if (Q.locked || document.hidden) return;
        if (Q.cool > 0) { Q.cool -= raw; return; }
        if (raw > 0.25) return;
        Q.sum += raw; Q.n++;
        if (Q.n < 75) return;
        const avg = Q.sum / Q.n;
        Q.sum = Q.n = 0;
        if (avg <= 0.0205) return;
        // Low Power Mode caps Safari at 30 fps: if dropping detail did not help, put it back.
        if (Q.drops && avg > Q.prev * 0.93) { gfx.setTier(gfx.tier + 1); Q.locked = true; return; }
        if (gfx.tier === 0) { Q.locked = true; return; }
        Q.prev = avg; Q.drops++; Q.cool = 0.8;
        gfx.setTier(gfx.tier - 1);
        store.set('tier', gfx.tier);
    };

    // ------------------------------------------------------------ loop
    let last = performance.now(), hudT = 0;
    const step = (dt) => {
        G.uTime.value = (G.uTime.value + dt) % 3600;
        updateLights(dt * Math.max(0.25, game.ts));
        world.update(dt * game.ts);
        gfx.updateCamera(dt, game.bx);
        game.update(dt);
    };
    const frame = (now) => {
        requestAnimationFrame(frame);
        const raw = Math.max(0, (now - last) / 1000);
        last = now;
        if (!paused) {
            let dt = Math.min(raw, 0.05);
            resume = Math.min(1, resume + dt * 1.6);
            dt *= 0.08 + 0.92 * resume * resume;
            if (dt > 0.024) { step(dt / 2); step(dt / 2); } else step(dt);
            audio.update(raw);
            hudT -= raw;
            if (hudT <= 0 && game.state !== 'title') { hudT = 0.05; ui.hud(game); }
            quality(raw);
            if (game.state === 'play') window.pumpkinBeat = performance.now(); // [site scores]
        }
        gfx.render();
        if (!document.body.dataset.ready) { document.body.dataset.ready = '1'; $('msg').className = ''; }
    };
    if (params.has('level')) startLevel = Math.max(1, parseInt(params.get('level'), 10) || 1);
    if (params.has('debug')) window.__pi = { game, gfx, world, fx, audio, ui, input, step, pause, TIERS };
    requestAnimationFrame(frame);
}

boot();
