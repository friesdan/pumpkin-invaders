import { oval, path, shade } from './characters.js';

export function sky(c,w,h,unit,mid,title) {
    let seed=1247;
    function random() {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/4294967296;
    }
    c.lineJoin='round';
    c.lineCap='round';
    c.fillStyle=shade(c,0,h*.87,'#100926','#22124e','#462182','#9e438c','#ff855c');
    c.fillRect(0,0,w,h);
    const x=w/2+(title?0:unit*76), y=mid+(title?0:unit*56);
    const radius=(title?129:92)*unit;
    const glow=c.createRadialGradient(x,y,0,x,y,radius*2.55);
    glow.addColorStop(0,'#ffd790');
    glow.addColorStop(.38,'#ffa354a8');
    glow.addColorStop(.68,'#ff4c6444');
    glow.addColorStop(1,'#fa52c000');
    oval(c,x,y,radius*2.55,radius*2.55,glow);
    for (let i=0;i<240;i++) {
        const xx=random()*w, yy=random()*h*.72;
        const r=unit*(random()*.9+.32);
        oval(c,xx,yy,r,r,i%3?'#ffcba69c':'#c3c7ff');
    }
    // Etched moon with craters and thin rings
    c.save();
    c.translate(x,y);
    c.scale(radius/100,radius/100);
    for (const r of [114,119,139]) {
        c.beginPath();
        c.arc(0,0,r,0,Math.PI*2);
        c.strokeStyle='#ffdd9b59';
        c.lineWidth=r===114?1.25:.5;
        c.stroke();
    }
    oval(c,0,0,103,103,'#ffbf7d75');
    oval(c,0,0,100,100,shade(c,-100,100,'#fffee3','#fff4af','#ffa858'));
    for (const [cx,cy,r] of [[57,-50,15],[74,-28,5],[-78,-19,9],[-66,-42,6],[-35,47,27],[54,19,8],[40,42,13],[-24,-70,6]]) {
        oval(c,cx,cy+2,r,r,'#ffffd439');
        oval(c,cx,cy,r,r,'#eb7d4433');
    }
    c.restore();
    // Narrow windswept cloud banks
    for (let i=0;i<28;i++) {
        c.save();
        c.translate(random()*w,h*(.26+.45*random()));
        const s=(.25+random())*unit;
        c.scale(s*(i%2?1:-1),s);
        path(c,'M-124 3Q-60 1 -42 -5Q-29 -16 -9 -10Q17 -31 45 -7L120 -5L50 -1L75 2L-14 6Z',
            shade(c,-15,7,'#ffb29455','#a55d9466'));
        c.restore();
    }
    for (let i=0;i<3;i++) {
        const ridge=h*(.715+i*.065), color=['#653976','#3b245a','#20163e'][i];
        c.fillStyle=color;
        c.beginPath();
        c.moveTo(0,h);
        for (let xx=0;xx<=w+14;xx+=14) {
            c.lineTo(xx,ridge+unit*(19*Math.sin(xx*.019/unit+i*2)+random()*7));
        }
        c.lineTo(w,h);
        c.fill();
        for (let xx=0;xx<w;xx+=unit*(18+random()*23)) {
            c.save();
            c.translate(xx,ridge+27*unit);
            c.scale(unit*(.4+random()),unit*(.25+random()));
            path(c,'M-14 10L-6 -24H-11L-4 -43H-8L0 -76L7 -42H4L11 -22H7L16 9Z',color);
            c.restore();
        }
    }
    function tower(tx,ty,s) {
        c.save();
        c.translate(tx,ty);
        c.rotate(.06);
        c.scale(s,s);
        path(c,'M-17 135L-12 -22L-19 -27L-15 -33L-21 -33Q-2 -63 -5 -109Q0 -64 22 -36L14 -36L17 -30L12 -25L19 135Z','#291340');
        path(c,'M-4 -99Q4 -59 22 -36L11 -37Z','#7d3b71');
        path(c,'M-5 -102Q-14 -109 -25 -102Q-15 -101 -5 -97Z','#fb6657');
        for (let j=0;j<4;j++) {
            for (let k=0;k<2;k++) {
                c.save();
                c.translate(-7+9*k,-17+24*j);
                path(c,'M0 10V1L2 -3L5 1V10Z',random()<.7?'#ffb74a':'#5e376a');
                c.restore();
            }
        }
        c.restore();
    }
    for (const side of [-1,1]) {
        c.save();
        c.translate(w/2,h*.69);
        c.scale(unit*side,unit);
        const edge=Math.min(w/unit*.51,265);
        tower(edge-65,26,.69);
        tower(edge-32,-5,1.23);
        tower(edge-5,24,.9);
        // Twisted foreground limbs and headstones
        c.translate(w/unit*.5,0);
        path(c,'M12 125H-56L-9 10L-42 -54L-39 -107L-93 -150L-127 -153L-84 -155L-44 -131L-54 -180L-33 -202L-49 -175L-27 -115L-26 -70L0 -109L-10 -203L24 -258Z','#150f31');
        path(c,'M-32 -71L-72 -104L-94 -93L-113 -99L-89 -98L-75 -112L-88 -132L-53 -100L-38 -99Z','#150f31');
        for(let i=0;i<6;i++) {
            c.save();
            c.translate(-random()*200,random()*44+98);
            c.rotate(random()*.65-.35);
            path(c,i%2?'M-10 12V-20Q-9 -39 10 -23V12Z':'M-4 12V-14H-12V-21H-4V-32H4V-21H12V-14H4V12Z','#120e2e');
            c.restore();
        }
        c.restore();
    }
    c.fillStyle=shade(c,h*.64,h*.98,'#4d1f6900','#1a1036dc','#0d0924');
    c.fillRect(0,h*.64,w,h*.36);
    if (!title) {
        c.fillStyle=shade(c,0,h,'#100a2880','#160f376a','#21103b80','#110b2ddd');
        c.fillRect(0,0,w,h);
    }
}
