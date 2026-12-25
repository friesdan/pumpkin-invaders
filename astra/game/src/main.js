import { Effects } from './impact.js';
import { Sound } from './sound.js';
import { makeBatch } from './batch.js';
import { sky } from './night.js';
import { paint } from './art.js';
import { Run, NAMES, TAUNTS, ITEMS, SHIP, clamp } from './play.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const touch = matchMedia('(pointer: coarse)').matches;
const keys = new Set();
const sound = new Sound();
const fx = new Effects();
let frames=0, elapsed=0, recordAtStart=0;
let batch, pointer = null, lastX, run;
let area,inset;
let w,h,scale,top,base,sy,clock=0,mode='title',best=0;
const position = x => w/2+(x-195)*scale;
const height = y => top+y*sy;

function resize() {
    frame.dirty=true;
    const safe = getComputedStyle($('safe'));
    // A collapsing view can report a zero height during rotation.
    w=Math.max(1,canvas.clientWidth);
    h=Math.max(1,canvas.clientHeight);
    inset=parseFloat(safe.paddingTop);
    area=Math.max(160,h-inset-parseFloat(safe.paddingBottom));
    const width=Math.max(96,Math.min(w-parseFloat(safe.paddingLeft)-parseFloat(safe.paddingRight),area*.84));
    scale=width/390;
    base=Math.min(scale,area/(mode==='title' ? 792 : 705));
    $('stage').style.width=width+'px';
    $('stage').style.setProperty('--unit',Math.max(11,16*Math.min(scale,area/705))+'px');
    $('stage').classList.toggle('wide',w>area*.94);
    const head=Math.max(51,55*base)+area*.015;
    top=inset+head;
    sy=(area*.81-head)/SHIP;
    $('progress').style.top=head+'px';
    $('boss').style.top=head+7+'px';
    const ratio=Math.min(fx.low ? 1.25 : 2,devicePixelRatio,Math.sqrt(4200000/(w*h)));
    for (const c of [canvas,$('sky')]) {
        c.width=Math.round(w*ratio);
        c.height=Math.round(h*ratio);
    }
    const c=$('sky').getContext('2d');
    c.setTransform(ratio,0,0,ratio,0,0);
    sky(c,w,h,base,inset+area*.49,mode==='title');
}
function event(type,x,y,value) {
    fx.on(type,x,y);
    sound.cue(type,value);
}
function showMute() {
    $('volume').setAttribute('d',sound.muted?'M16 9L22 15M16 15L22 9':'M16 8Q20 12 16 16M19 5Q26 12 19 19');
    $('mute').setAttribute('aria-label',sound.muted?'Enable sound':'Mute sound');
}
function show(next) {
    const wasTitle=mode==='title';
    mode=next;
    if (wasTitle && mode!=='title') resize();
    document.body.dataset.screen=mode;
    pointer=null;
    keys.clear();
    const title=mode==='title', play=mode==='play', pause=mode==='pause';
    sound.volume(pause);
    if (mode==='over') sound.cue('over');
    if (mode==='over') parent.postMessage({ type: 'pumpkin-over', score: run.score }, location.origin); // [site scores]
    $('menu').hidden=play;
    $('record').hidden=play;
    for (const id of ['stats','level','pause','hud']) $(id).hidden=!play;
    document.querySelector('h1').innerHTML=title?'PUMPKIN<br>INVADERS':pause?'PAUSED':'GAME<br>OVER';
    $('edition').hidden=!title;
    const record=mode==='over' && run.score>recordAtStart ? 'NEW BEST · ' : '';
    $('result').innerHTML=title?'':record+'WAVE '+run.level+'<br>'+run.score+' POINTS';
    $('action').textContent=title?'PLAY':pause?'RESUME':'RETRY';
    $('guide').innerHTML=touch?'Hold & drag below the bat to fire<br>Lift when charged to throw the moonblade':'A / D or arrows to move · Hold space to fire<br>Release to throw a moonblade · P to pause';
    $('best').textContent=String(best).padStart(6,'0');
}
function start() {
    sound.unlock();
    if (mode!=='pause') {
        recordAtStart=best;
        Object.assign(fx,new Effects(),{low:fx.low});
        run=new Run(event);
        parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
    }
    show('play');
}
function update(id,text) {
    if ($(id).textContent!==text) $(id).textContent=text;
}
function hud(r) {
    update('level','WAVE '+String(r.level).padStart(2,'0'));
    update('score',String(r.score).padStart(6,'0'));
    update('life','♥'.repeat(r.lives));
    update('boss',r.boss ? NAMES[r.kind].toUpperCase() : '');
    const combo=r.timer && r.chain>1 ? r.chain+'× COMBO':'';
    if (combo!==$('combo').textContent) {
        update('combo',combo);
        if (combo && $('combo').animate) $('combo').animate(
            [{transform:'scale(1.37) rotate(-4deg)'},{transform:'scale(1)'}],{duration:180});
    }
    let message='';
    if (r.clear) message=r.boss ? 'BOSS DOWN!' : 'WAVE CLEAR';
    else if (r.boss && r.time<1.5) message=TAUNTS[r.kind];
    update('banner',message);
    $('hint').classList.toggle('ready',r.ready);
    update('hint',r.ready?'RELEASE  •  MOONBLADE':r.blade?'STEER THE RETURN':touch?'HOLD & DRAG':'HOLD SPACE');
    update('gear',ITEMS.map((name,i)=>r.power[i]?name+' '+(i===2?'':Math.ceil(r.power[i])):'').filter(Boolean).join('  '));
    $('charge').firstElementChild.style.transform='scaleX('+r.charge+')';
    $('progress').firstElementChild.style.transform='scaleX('+(r.left/r.total)+')';
}
function villain(x,y,r,kind,face,tilt,flash=0,flap=0) {
    const { sprite }=batch;
    sprite('fire',x,y,3.25*r,null,0,.54);
    for (let i=-1;i<=1;i+=2) {
        sprite('wing',x+i*1.07*r,y-.06*r-flap*.21*r,i*1.49*r,null,-i*(.04+flap*.3));
    }
    sprite('boss'+kind+face,x,y,r*3.27,null,tilt,1,flash);
}
function draw() {
    const { sprite }=batch;
    const t=clock, cx=w/2;
    const depth=Math.min(scale,sy*1.12);
    if (!fx.low) {
        for (let i=0;i<6;i++) {
            const x=w*((i*.36+t*.027)%1);
            sprite('smoke',x,inset+area*(.66+.035*Math.sin(t+i)),470*base,85*base,0,.19);
        }
    }
    for (let i=1;i<(fx.low?13:40);i++) {
        const x=w*(i*.618%1)+Math.sin(t+i)*9;
        const y=h*(1-((i*.373+t*.016)%1));
        sprite('star',x,y,(i%6===0?15:6)*base,null,t*.2,.48+.44*Math.sin(t*3+i));
    }
    if (mode==='title') {
        const center=inset+area*.51;
        for (let i=0;i<8;i++) {
            const side=i%2?1:-1;
            const x=cx+side*(135+34*Math.sin(i*45+t*.5))*base;
            const y=center+(38*i-143)*base;
            sprite('swarm',x,y,base*(21+i%3*9),base*(8+6*Math.sin(t*9+i)),side*.37);
        }
        const sway=Math.sin(t*2.3);
        villain(cx,center+sway*6*base,90*base,0,2,-.115+.055*sway,0,Math.sin(t*4));
        const flight=inset+area*.647;
        sprite('arc',cx,flight-base*32,363*base,null,-.15,.95);
        const bx=cx+Math.sin(t*1.7)*base*24;
        sprite('glow',bx,flight,165*base,null,0,.84);
        sprite('bat',bx,flight+base*4*Math.cos(t*3.4),108*base,null,.14*Math.cos(t*1.7));
        sprite('logo',cx,inset+area*.188,382*base,null,-.035);
    } else {
        const r=run;
        const dx=(Math.random()-.5)*fx.shake*scale;
        const dy=(Math.random()-.5)*fx.shake*scale;
        function put(tile,x,y,width,angle=0,opacity=1,flash=0) {
            sprite(tile,position(x)+dx,height(y)+dy,width*scale,null,angle,opacity,flash);
        }
        if (r.hex) {
            const x=position(r.hexX), y=height(330);
            const strike=r.hex<0;
            sprite('warning',x,y,86*scale,528*sy,0,strike ? .76 : .21+.12*Math.sin(clock*26));
            if (strike) sprite('warning',x,y,19*scale,528*sy,0,1,1);
            else put('mark',r.hexX,SHIP-62,32+Math.sin(t*22)*4);
        }
        for (const e of r.enemies) {
            const face=r.boss ? Math.min(2,Math.ceil(3*(1-e.hp/e.max))) : e.max-e.hp;
            const enter=clamp((r.time-e.id*.013)*3.8,0,1);
            const bob=Math.sin(clock*3+e.id);
            if (r.caster===e) {
                put('fire',e.x,e.y,156*depth/scale,0,.74);
                put('ring',e.x,e.y,(e.r*2.1+r.attack*92)*depth/scale,0,.6);
            }
            if (r.boss) {
                villain(position(e.x)+dx,height(e.y)+dy,e.r*depth*enter*(1+.45*e.flash),r.kind,face,.08*bob,e.flash*4,Math.sin(t*5));
            } else {
                const y=e.y-60*(1-enter)**2-e.flash*38;
                if (face) put('fire',e.x,y,88,0,.6);
                put('jack'+face,e.x,y,2.37*e.r*depth/scale*enter*(1+e.flash*.96),.1*bob,enter,e.flash*5);
            }
        }
        for (const s of r.shots) {
            put('glow',s.x,s.y,38,0,.47);
            put('knife',s.x,s.y,s.pierce?15:10);
        }
        for (const d of r.drops) {
            put('glow',d.x,d.y,66,0,.52);
            put('drop'+d.type,d.x,d.y,34,.1*Math.sin(4*t));
        }
        for (const a of r.hazards) {
            put('fire',a.x,a.y,46,0,.85);
            if (r.kind===2) put('candy',a.x,a.y,28,clock*5);
            else put('orb',a.x,a.y,21,-Math.atan2(a.vx,a.vy));
        }
        const b=r.blade;
        if (b) {
            put('glow',b.x,b.y,184,0,.65);
            for (let i=3;i>=0;i--) put('moon',b.x,b.y+(b.returning?-1:1)*i*9,110,clock*16-i*.41,1/(1+2*i));
        }
        function ship(x,size) {
            if (r.firing && r.power[0]) sprite('beam',position(x),height(SHIP/2),10*scale,SHIP*sy);
            put('glow',x,SHIP,size*1.65,0,r.ready ? .82 : .38);
            if (r.power[2]) put('ring',x,SHIP,size*1.18,0,.8);
            const tilt=clamp((r.target-r.x)*.012,-.35,.35);
            put('bat',x,SHIP+fx.kick*4,size,tilt,r.guard && Math.sin(clock*32)>0 ? .4 : 1);
            if (r.ready) put('moon',x,SHIP,65,clock*5,.68);
        }
        if (r.power[1]) {
            ship(r.x-50,40);
            ship(r.x+50,40);
        }
        ship(r.x,76);
        fx.draw(put);
        if (fx.red) sprite('fire',w/2,height(SHIP),w*2,h*2,0,fx.red);
        if (mode==='play') hud(r);
    }
    batch.flush(w,h);
}
function frame(now) {
    let dt=clamp((now-frame.last)/1000,0,.06);
    frame.last=now;
    if ((mode==='pause' || mode==='over') && !frame.dirty) {
        requestAnimationFrame(frame);
        return;
    }
    frame.dirty=false;
    if (mode!=='pause') clock+=dt;
    if (!fx.low && mode==='play') {
        elapsed+=dt;
        if (++frames>=90) {
            if (elapsed>2.08) {
                fx.low=true;
                resize();
            }
            frames=elapsed=0;
        }
    }
    if (mode==='play') {
        dt=fx.tick(dt);
        if (mode==='play') window.pumpkinBeat = performance.now(); // [site scores]
        const move=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
        const steps=Math.ceil(dt*100);
        for (let i=0;i<steps && run.lives;i++) run.step(dt/steps,pointer!==null || keys.has('Space'),move);
        if (run.score>best) {
            best=run.score;
            try { localStorage.setItem('moonblade.best',best); } catch {}
        }
        if (!run.lives) show('over');
        else sound.tick(run);
    }
    draw();
    requestAnimationFrame(frame);
}
function pause() { if (mode==='play') show('pause'); }
function fail(message) {
    $('error').hidden=false;
    $('error').textContent=message;
}
function init() {
    try { best=Number(localStorage.getItem('moonblade.best'))||0; } catch {}
    batch=makeBatch(canvas,paint);
    resize();
    show('title');
    $('start').onclick=()=>{ if (mode!=='play') start(); };
    // A thumb can keep holding Play and drag straight into a run.
    $('start').onpointerdown=e=>{
        if (e.pointerType!=='touch' || mode==='play') return;
        e.preventDefault();
        start();
        press(e);
    };
    $('pause').onclick=pause;
    showMute();
    $('mute').onclick=()=>{
        sound.toggle();
        showMute();
    };
    function press(e) {
        if (mode!=='play' || pointer!==null) return;
        sound.unlock();
        run.press();
        pointer=e.pointerId;
        try { canvas.setPointerCapture(pointer); } catch { /* Window also receives uncaptured moves. */ }
        lastX=e.clientX;
        if (e.pointerType==='mouse') run.target=clamp(195+(lastX-w/2)/scale);
    }
    canvas.onpointerdown=press;
    window.onpointermove=e=>{
        if (pointer!==e.pointerId) return;
        run.target=clamp(run.target+(e.clientX-lastX)*(e.pointerType==='mouse'?1:1.48)/scale);
        lastX=e.clientX;
    };
    // Safari may only grant audio activation at the end of a tap.
    window.addEventListener('touchend',()=>sound.unlock(),{passive:true});
    window.onpointerup=window.onpointercancel=canvas.onlostpointercapture=e=>{
        if (pointer!==e.pointerId) return;
        pointer=null;
        if (e.type==='pointerup') run.release();
    };
    window.onkeydown=e=>{
        if (!['KeyP','KeyA','KeyD','ArrowLeft','ArrowRight','Space','Enter'].includes(e.code)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (mode!=='play' && (e.code==='Space' || e.code==='Enter' || (mode==='pause' && e.code==='KeyP'))) start();
        else if (e.code==='KeyP') pause();
        if (mode==='play') {
            if (e.code==='Space') run.press();
            keys.add(e.code);
        }
    };
    window.onkeyup=e=>{
        if (keys.delete(e.code) && e.code==='Space' && mode==='play') run.release();
    };
    window.onblur=pause;
    window.onpagehide=pause;
    window.onpageshow=()=>{ frame.dirty=true; };
    document.onvisibilitychange=()=>{ if (document.hidden) pause(); };
    window.onresize=resize;
    canvas.oncontextmenu=e=>e.preventDefault();
    document.addEventListener('touchmove',e=>e.preventDefault(),{ passive:false });
    document.addEventListener('gesturestart',e=>e.preventDefault(),{ passive:false });
    canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); pause(); fail('Graphics paused. Waiting for WebGL…'); });
    canvas.addEventListener('webglcontextrestored',()=>{
        try {
            batch=makeBatch(canvas,paint);
            frame.dirty=true;
            $('error').hidden=true;
        } catch (err) { fail(err.message); }
    });
    frame.last=performance.now();
    requestAnimationFrame(frame);
}
try { init(); } catch (err) { fail(err.message); }
