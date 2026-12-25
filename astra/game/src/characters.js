// Symmetric forms share the same hand-drawn half. All coordinates are local to the sprite.
const INK = '#1d0b30';
export function path(c, shape, fill, stroke, width = 2) {
    const p = new Path2D(shape);
    if (fill) {
        c.fillStyle = fill;
        c.fill(p);
    }
    if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.stroke(p);
    }
}
export function oval(c, x, y, w, h, fill) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
}
export function shade(c, y, end, ...colors) {
    const g=c.createLinearGradient(0,y,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
}
function mirror(c,draw) {
    c.save();
    draw();
    c.scale(-1,1);
    draw();
    c.restore();
}
export function pumpkin(c,face,kind) {
    const witch=kind===1, king=kind===2;
    const colors=witch ? ['#ffe4fb','#fc95eb','#dc2bb0','#712197','#3d123e'] :
        king ? ['#fffdb0','#ffdd5e','#ffad08','#ef5421','#9f183b'] :
        ['#fff196','#ffb126','#ff7514','#ed3d15','#97153c'];
    const skin=shade(c,-64,69,...colors);
    const rim=witch?'#ffb9f9':'#ffe382';
    const seam=witch?'#861977':'#bd321d';
    // Curled stem and spring tendril
    path(c,'M-13 -48Q-7 -71 -23 -78L-6 -90Q9 -83 11 -58L17 -48Z',shade(c,-89,-48,'#b9dc49','#3d832d','#224238'),INK,5);
    path(c,'M-14 -77L-6 -84Q3 -74 3 -60Z','#e0eb59');
    path(c,'M6 -59C34 -88 52 -64 40 -59C29 -54 29 -71 39 -66',null,'#92c343',4);
    // Plump lobes with a continuous outline and reflected rim light
    const shape='M0 -58C-22 -69 -38 -60 -42 -55C-91 -55 -94 51 -42 52Q-20 67 0 60Q20 67 42 52C94 51 91 -55 42 -55C38 -60 22 -69 0 -58Z';
    path(c,shape,skin,INK,7);
    mirror(c,()=>{
        path(c,'M41 -53C69 -53 80 -11 73 12Q72 -38 41 -53',rim);
        path(c,'M37 -55C58 -60 78 35 35 54C62 32 60 -40 37 -55',seam);
        path(c,'M6 -55Q23 -66 40 -51Q20 -54 6 -43',rim);
        path(c,'M16 -52C35 -40 31 35 17 58Q36 23 33 -17Q32 -43 16 -52',seam+'99');
        path(c,'M33 46Q59 38 68 14Q62 49 33 46','#ffbc513d');
        path(c,'M1 55Q37 49 63 30Q58 47 41 48Q22 62 1 55',seam);
        oval(c,45,-37,4,6,rim);
        oval(c,52,-32,2,2,rim);
        oval(c,61,6,2,3,seam);
        oval(c,55,10,1.8,2,seam);
    });
    path(c,'M-18 -39Q-12 -59 13 -48L8 -43Q-7 -46 -18 -39',rim);
    if (!face) return;
    const light=shade(c,-28,44,'#ff8e0c','#fff887','#fffede','#ffe537');
    const eye=king?'M8 -13L34 -34L53 -18L37 2L19 -2Z':
        witch?'M13 -9Q21 -42 49 -28Q60 -2 30 -1Q14 -1 13 -9Z':
        'M10 -12Q34 -17 54 -36Q53 -4 40 -2Q20 3 10 -12Z';
    const grin='M-58 8L-41 15L-38 25L-28 27L-26 19L-9 22L-4 28L7 28L11 21L33 18L33 25L41 22L43 15L58 8Q47 35 24 41L21 35L13 36L10 45Q-24 49 -44 30Z';
    function cut(p) {
        path(c,p,INK,'#ffb634',5);
        path(c,p,INK,INK,3);
        c.save();
        c.translate(0,1);
        c.scale(.87,.77);
        c.shadowBlur=8;
        c.shadowColor='#ffb200';
        path(c,p,light);
        c.restore();
    }
    mirror(c,()=>{
        cut(eye);
        if (kind===0) path(c,'M14 -20Q31 -25 52 -41Q38 -24 14 -20','#a22b21');
    });
    if (face>1) {
        cut('M0 -5L8 9L-7 9Z');
        cut(grin);
        if (kind===0) mirror(c,()=>path(c,'M14 22L26 20L21 41Z','#fffdea',INK,1.4));
    }
}
export function costume(c,kind) {
    if (kind===0) {
        path(c,'M-61 -44Q-29 -56 -42 -101L-52 -115Q3 -134 46 -112Q30 -84 32 -59L62 -48Q28 -37 -10 -45Z',shade(c,-127,-41,'#885fb5','#36215c','#1c102d'),INK,6);
        path(c,'M-40 -105Q-31 -85 -31 -69L-11 -70L-17 -107Z','#9163d1');
        path(c,'M-34 -73Q-3 -82 33 -73L34 -55Q0 -61 -34 -56Z','#ef3658',INK,3);
        path(c,'M-54 -44Q-8 -69 60 -48',null,'#aa83ea',4);
        oval(c,0,-114,46,8,'#24173f');
        path(c,'M-44 -117Q-10 -130 39 -118',null,'#e694ff',3);
        path(c,'M-4 -69L5 -80L15 -69L6 -60Z','#ffcf48',INK,2);
    } else if (kind===1) {
        path(c,'M-84 -44L-42 -70Q3 -153 54 -105L75 -86L30 -91L44 -57Q80 -52 90 -71Q88 -31 25 -44Q-24 -55 -84 -44Z',shade(c,-124,-35,'#ab65ff','#5c32ad','#23143c'),INK,5);
        path(c,'M-39 -72L-28 -86Q-1 -94 34 -77L41 -60Q3 -78 -39 -72','#61ffd6');
        path(c,'M-21 -90L-11 -73L-21 -64L-32 -75Z','#ffde54',INK,3);
        path(c,'M-62 -53Q-22 -67 48 -48',null,'#d79cff',4);
    } else {
        path(c,'M-50 -47L-69 -102L-31 -79L0 -122L30 -80L67 -102L49 -46Q0 -60 -50 -47',shade(c,-114,-42,'#fffcd0','#ffce24','#db4a0a'),INK,6);
        path(c,'M-48 -54Q-7 -68 48 -54',null,'#fffcb6',6);
        path(c,'M-13 -85L0 -104L13 -85L0 -69Z','#ff3877',INK,4);
        mirror(c,()=>oval(c,40,-77,5,7,'#ad2dcc'));
    }
}
export function wing(c) {
    path(c,'M1 0Q26 -33 50 -32L44 -24Q71 -36 95 -26Q81 -16 86 13Q61 -4 53 25Q36 6 22 32L3 17Z',shade(c,-30,32,'#ac63fd','#5a2a94','#271549'),INK,5);
    path(c,'M4 5Q25 -24 49 -31L40 -21Q68 -33 92 -26Q44 -22 4 5','#eac1ff');
    path(c,'M10 2Q49 -22 79 -25Q45 -14 52 22Q41 0 22 27Q28 5 48 -10Z','#361861');
    path(c,'M81 -23Q74 -11 83 9Q68 -5 59 4Z','#361861');
}
export function bat(c) {
    mirror(c,()=>{
        c.save();
        c.scale(.94,.86);
        wing(c);
        c.restore();
    });
    path(c,'M-20 -6L-26 -39L-8 -24Q0 -28 8 -24L26 -39L20 -6Q29 12 0 36Q-29 12 -20 -6',shade(c,-34,32,'#8457da','#282056','#110c2a'),'#81ffec',4);
    path(c,'M-20 -8Q-3 0 0 9Q4 0 20 -8L18 12Q0 32 -18 12','#130d2c');
    mirror(c,()=>{
        path(c,'M4 5L18 -3Q17 12 5 11Z','#76fff6');
        path(c,'M13 -17L22 -31L18 -14Z','#ff60a7');
        path(c,'M27 -6L66 -17L38 -5L33 6Z','#5affe9');
    });
    path(c,'M-8 15L0 18L8 15L0 25Z','#ffae40');
}
