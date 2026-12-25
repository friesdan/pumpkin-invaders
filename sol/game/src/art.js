'use strict';

const Art = (() => {
    const TAU = Math.PI * 2;
    const sprites = new Map();

    function surface(w, h) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        return canvas;
    }

    function oval(ctx, x, y, rx, ry, fill, stroke, width = 1) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
            ctx.lineWidth = width;
            ctx.strokeStyle = stroke;
            ctx.stroke();
        }
    }

    function polygon(ctx, points, fill, stroke, width = 1) {
        ctx.beginPath();
        ctx.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = width;
            ctx.stroke();
        }
    }

    const palettes = [
        ['#ffe09a', '#f69b36', '#a34032', '#54203b'],
        ['#ffd1ed', '#c46eaa', '#703d89', '#331d52'],
        ['#d1f3bb', '#7dbf78', '#376f67', '#203747'],
        ['#ffe6a2', '#fd903d', '#b23d42', '#461c40'],
        ['#e8ed9a', '#9dbe65', '#467e69', '#234351'],
        ['#ffbded', '#ad7dc5', '#654888', '#30284f']
    ];

    function pumpkin(type, stage) {
        const key = type + ':' + stage;
        if (sprites.has(key)) return sprites.get(key);
        const canvas = surface(256, 256);
        const c = canvas.getContext('2d');
        c.translate(128, 132);
        const [light, mid, shade, dark] = palettes[type];
        const glow = c.createRadialGradient(0, 0, 45, 0, 0, 125);
        glow.addColorStop(0, stage ? '#ffb45550' : '#e9813e20');
        glow.addColorStop(1, '#ffb45500');
        oval(c, 0, 0, 125, 125, glow);
        oval(c, 0, 55, 88, 22, '#08101c66');
        // Overlapping ribs with individually lit surfaces give the shell its depth.
        for (const [x, y, rx, ry] of [[-43, 2, 44, 62], [43, 2, 44, 62], [-27, 0, 45, 69], [27, 0, 45, 69], [0, 1, 36, 72]]) {
            const g = c.createRadialGradient(x - 15, y - 32, 4, x + 12, y + 12, 78);
            g.addColorStop(0, light);
            g.addColorStop(.34, mid);
            g.addColorStop(.74, shade);
            g.addColorStop(1, dark);
            oval(c, x, y, rx, ry, g, dark, 2.5);
        }
        // The light traces the curved ribs, with a dark seam between each lobe.
        c.save();
        c.strokeStyle = '#fff1c03d';
        c.lineCap = 'round';
        c.lineWidth = 2.7;
        for (let x of [-56,-32,-9,24,48]) {
            c.beginPath();
            c.moveTo(x-4,-48);
            c.quadraticCurveTo(x-15,-24,x-10,15);
            c.stroke();
        }
        c.restore();
        c.lineJoin = 'round';
        polygon(c, [[-13,-66],[-19,-94],[-7,-103],[6,-94],[10,-69],[1,-63]], '#546b59', '#233b3b', 3);
        polygon(c, [[-13,-66],[-11,-94],[-7,-100],[-2,-92],[0,-66]], '#9aa56a');
        c.beginPath();
        c.moveTo(8,-80);
        c.bezierCurveTo(28,-107,53,-87,35,-73);
        c.strokeStyle = '#adc47d';
        c.lineWidth = 4;
        c.stroke();
        function cut(points) {
            polygon(c, points, '#211521', dark, 7);
            c.save();
            c.translate(0, 2);
            const flame=c.createLinearGradient(0,-36,0,57);
            flame.addColorStop(0,'#b65124');
            flame.addColorStop(.27,'#ffb54d');
            flame.addColorStop(.65,'#ffdf83');
            flame.addColorStop(1,'#fff8c0');
            c.shadowColor = '#ffb94f';
            c.shadowBlur = 13;
            polygon(c, points, flame, '#4b2331', 2.5);
            c.restore();
        }
        if (stage > 0) {
            if (type === 1) {
                cut([[-56,-17],[-19,-32],[-8,-4],[-20,6],[-48,1]]);
                cut([[56,-17],[19,-32],[8,-4],[20,6],[48,1]]);
            } else if (type === 2) {
                cut([[-59,-15],[-43,-31],[-13,-20],[-18,1],[-45,10]]);
                cut([[59,-15],[43,-31],[13,-20],[18,1],[45,10]]);
            } else {
                cut([[-59,-29],[-10,-10],[-25,7],[-49,0]]);
                cut([[59,-29],[10,-10],[25,7],[49,0]]);
            }
        }
        if (stage > 1) {
            cut([[0,0],[-10,18],[10,18]]);
            cut([[-60,18],[-35,31],[-24,23],[-14,36],[0,28],[14,36],[26,23],[38,31],[60,18],[45,44],[20,56],[-20,56],[-45,44]]);
        }
        if (type === 1) {
            // Bellkeeper: bronze bell collar and handle.
            c.strokeStyle = '#ffca84'; c.lineWidth = 5;
            c.beginPath(); c.arc(0,-50,32,Math.PI,TAU); c.stroke();
            polygon(c,[[-66,47],[-78,68],[78,68],[66,47],[35,61],[-35,61]], '#7e4c56','#e9ab70',3);
        } else if (type === 2) {
            polygon(c,[[-71,-54],[-94,-41],[87,-41],[65,-56],[37,-57],[14,-108],[-5,-119],[-35,-68]], '#153a4a','#a2d8da',3);
            polygon(c,[[-40,-59],[36,-56],[41,-45],[-49,-46]], '#8875ac');
        } else if (type === 3) {
            polygon(c,[[-60,-59],[-70,-103],[-27,-79],[0,-116],[28,-79],[70,-103],[60,-59]], '#d6a04d','#ffe2a0',3);
            oval(c,0,-80,7,10,'#8af1d7','#3b615c',2);
        } else if (type===4) {
            polygon(c,[[0,-64],[-43,-94],[-24,-66]],'#c0d49d','#34675e',3);
            polygon(c,[[3,-64],[46,-98],[29,-66]],'#b1d59b','#34675e',3);
        } else if (type===5) {
            polygon(c,[[-70,-47],[-85,-75],[-48,-63],[-42,-44]],'#a5aad4','#523977',3);
            polygon(c,[[70,-47],[85,-75],[48,-63],[42,-44]],'#a5aad4','#523977',3);
        }
        sprites.set(key, canvas);
        return canvas;
    }

    function bat() {
        if (sprites.has('bat')) return sprites.get('bat');
        const canvas = surface(180, 120);
        const c = canvas.getContext('2d');
        c.translate(90, 58);
        const g = c.createLinearGradient(0,-34,0,38);
        g.addColorStop(0,'#b7f5e6'); g.addColorStop(.27,'#516d9b'); g.addColorStop(.65,'#253353'); g.addColorStop(1,'#111a30');
        for (const sign of [-1,1]) {
            c.save(); c.scale(sign,1);
            polygon(c,[[0,-15],[16,-10],[38,-35],[79,-25],[67,13],[45,5],[32,24],[17,13],[0,29]],g,'#9dcfda',1.8);
            polygon(c,[[19,-6],[38,-30],[71,-23],[45,-7],[32,18]],'#35436b','#667fa0',1.4);
            polygon(c,[[39,-30],[79,-25],[66,-15]],'#c5f5dc');
            polygon(c,[[45,4],[67,13],[55,4]],'#75c9c5');
            c.restore();
        }
        polygon(c,[[-17,-7],[-17,-36],[-5,-22],[5,-22],[17,-36],[17,-7],[12,25],[0,37],[-12,25]],g,'#d0eddf',2);
        polygon(c,[[-8,-3],[0,-14],[8,-3],[4,15],[-4,15]],'#152c3e','#b3e2d7',1.5);
        oval(c,-8,-13,3,3,'#ffe193'); oval(c,8,-13,3,3,'#ffe193');
        polygon(c,[[-8,20],[0,34],[8,20],[0,23]],'#7cf4d7');
        sprites.set('bat',canvas);
        return canvas;
    }

    function random(seed) {
        return () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    function background(w, h) {
        const canvas = surface(w * 2, h * 2);
        const c = canvas.getContext('2d');
        c.scale(2,2);
        const rand = random(1812);
        const sky = c.createLinearGradient(0,0,0,h);
        sky.addColorStop(0,'#10162d'); sky.addColorStop(.44,'#493751'); sky.addColorStop(.74,'#29384b'); sky.addColorStop(1,'#0d1829');
        c.fillStyle = sky; c.fillRect(0,0,w,h);
        for (let i=0;i<105;i++) {
            const x=rand()*w, y=rand()*h*.68, r=rand()*1.25+.25;
            oval(c,x,y,r,r,rand()>.88?'#e6ab78':'#c9bcc85a');
        }
        const mx=w*.65, my=h*.18, mr=Math.min(w*.26,h*.19);
        const halo=c.createRadialGradient(mx,my,mr*.4,mx,my,mr*2);
        halo.addColorStop(0,'#f7d8a46b'); halo.addColorStop(.48,'#f7d8a429'); halo.addColorStop(1,'#eab28c00');
        oval(c,mx,my,mr*2,mr*2,halo);
        const moon=c.createRadialGradient(mx-mr*.35,my-mr*.35,0,mx,my,mr);
        moon.addColorStop(0,'#fff1c6'); moon.addColorStop(.7,'#f9d6a4'); moon.addColorStop(1,'#d79486');
        oval(c,mx,my,mr,mr,moon);
        c.strokeStyle='#ffdeb080'; c.lineWidth=1;
        c.beginPath(); c.arc(mx,my,mr,0,TAU); c.stroke();
        c.save(); c.beginPath(); c.arc(mx,my,mr,0,TAU); c.clip();
        for(let i=0;i<26;i++) {
            oval(c,mx+(rand()-.5)*mr*1.8,my+(rand()-.5)*mr*1.8,rand()*mr*.2+2,rand()*mr*.08+1,'#ae82751e');
        }
        c.restore();
        // Layered ridge silhouettes, a crooked town and foreground ironwork.
        for(let layer=0;layer<3;layer++) {
            const y=h*(.70+layer*.08);
            c.beginPath(); c.moveTo(0,h); c.lineTo(0,y);
            for(let x=0;x<=w+25;x+=25) c.lineTo(x,y-rand()*h*.12);
            c.lineTo(w,h); c.closePath();
            c.fillStyle=['#3a4054','#26394a','#192c3b'][layer]; c.fill();
        }
        // Distant church spire, crooked roofs and ember-lit windows.
        const steepleX=w*.20, steepleY=h*.77;
        polygon(c,[[steepleX-15,steepleY],[steepleX-14,steepleY-h*.15],
            [steepleX,steepleY-h*.27],[steepleX+12,steepleY-h*.15],[steepleX+15,steepleY]],'#263748');
        c.fillStyle='#d3a07991'; c.fillRect(steepleX-3,steepleY-h*.14,6,15);
        for (let x=-12;x<w;x+=25+rand()*15) {
            const y=h*(.78+rand()*.085), bw=17+rand()*18, bh=20+rand()*43;
            c.fillStyle='#152637'; c.fillRect(x,y-bh,bw,bh+100);
            polygon(c,[[x-5,y-bh],[x+bw*.45,y-bh-13-rand()*19],[x+bw+5,y-bh]],'#101f31');
            for(let j=0;j<2;j++) {
                const lit=rand()>.48;
                if(lit) {
                    const light=c.createRadialGradient(x+7+j*9,y-bh+13,0,x+7+j*9,y-bh+13,13);
                    light.addColorStop(0,'#ffb16d44'); light.addColorStop(1,'#ffb16d00');
                    oval(c,x+7+j*9,y-bh+13,13,13,light);
                }
                c.fillStyle=lit?'#e4a164c0':'#354956'; c.fillRect(x+5+j*9,y-bh+9,4,8);
            }
        }
        for (const x of [11,w-11]) {
            c.strokeStyle='#101c2c'; c.lineWidth=7; c.beginPath();
            c.moveTo(x,h); c.quadraticCurveTo(x+(x<w/2?-10:10),h*.75,x,h*.43); c.stroke();
            for(let j=0;j<5;j++) {
                const y=h*(.48+j*.055), side=x<w/2?1:-1;
                c.lineWidth=4-j*.25; c.beginPath(); c.moveTo(x,y+20);
                c.quadraticCurveTo(x+side*35,y-5,x+side*(15+rand()*36),y-22); c.stroke();
            }
        }
        const ground=c.createLinearGradient(0,h*.78,0,h);
        ground.addColorStop(0,'#0b142000'); ground.addColorStop(1,'#0b1420');
        c.fillStyle=ground; c.fillRect(0,h*.78,w,h*.22);
        // Very light print grain keeps the scene from looking like a flat gradient.
        c.fillStyle='#c9d5e00b';
        for(let i=0;i<2200;i++) c.fillRect(rand()*w,rand()*h,.8,.8);
        return canvas;
    }

    function fog() {
        if (sprites.has('fog')) return sprites.get('fog');
        const canvas=surface(480,120), c=canvas.getContext('2d');
        const rand=random(6032);
        for(let i=0;i<14;i++) {
            const x=45+rand()*390, y=35+rand()*50, r=24+rand()*46;
            c.save(); c.translate(x,y); c.scale(2.2,.5);
            const g=c.createRadialGradient(0,0,0,0,0,r);
            g.addColorStop(0,'#b7b0bb25'); g.addColorStop(.52,'#8ea6c019'); g.addColorStop(1,'#a2a3c000');
            oval(c,0,0,r,r,g); c.restore();
        }
        sprites.set('fog',canvas);
        return canvas;
    }

    function bloom() {
        if (sprites.has('bloom')) return sprites.get('bloom');
        const canvas=surface(72,72), c=canvas.getContext('2d');
        const g=c.createRadialGradient(36,36,1,36,36,36);
        g.addColorStop(0,'#fff2bdcd'); g.addColorStop(.18,'#ffc36d6f');
        g.addColorStop(.5,'#ff9e3933'); g.addColorStop(1,'#ffa14100');
        oval(c,36,36,36,36,g);
        sprites.set('bloom',canvas);
        return canvas;
    }

    return { pumpkin, bat, background, fog, bloom, oval, polygon };
})();
