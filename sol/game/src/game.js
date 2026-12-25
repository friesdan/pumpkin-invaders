'use strict';

(() => {
    const canvas = document.getElementById('world');
    const ctx = canvas.getContext('2d', { alpha: false });
    const $ = id => document.getElementById(id);
    if (!ctx) {
        $('description').textContent = 'This device cannot display the game canvas.';
        $('start').disabled = true;
        return;
    }

    const W = 400;
    const SHIP_MARGIN = 35;
    const TAU = Math.PI * 2;
    const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
    const rand = (lo, hi) => lo + Math.random() * (hi - lo);
    const powerNames = ['PIERCE', 'CLONES', 'LASER', 'RAPID FIRE', 'SHIELD'];
    const powerColors = ['#ffd395', '#dbb5ff', '#82eaff', '#ffab87', '#89f5ca'];
    const powerIcons = ['✦', 'Ⅱ', 'ϟ', '»', '◇'];
    const bosses = [
        { name: 'THE BELLKEEPER', line: 'RINGS OF FIRE', type: 1 },
        { name: 'THE BOG WITCH', line: 'BEWARE THE CURSE', type: 2 },
        { name: 'THE HARVEST KING', line: 'DODGE THE ROYAL GUARD', type: 3 }
    ];

    class Pool {
        constructor(size) {
            this.items = [];
            this.free = Array.from({ length: size }, () => ({}));
        }

        add(values) {
            if (!this.free.length) return;
            const item = this.free.pop();
            Object.assign(item, values);
            this.items.push(item);
            return item;
        }

        remove(index) {
            const item = this.items[index];
            const last = this.items.pop();
            if (index < this.items.length) this.items[index] = last;
            this.free.push(item);
        }

        clear() {
            while (this.items.length) this.free.push(this.items.pop());
        }
    }

    let H = 600;
    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;
    let pixelRatio = 1;
    let bg;
    let state = 'title';
    const motes = Array.from({length:36},()=>({x:rand(0,W),y:rand(0,1),speed:rand(1.5,8),r:rand(.4,1.4),phase:rand(0,TAU)}));
    let score = 0;
    let best = 0;
    let wave = 1;
    let lives = 3;
    let combo = 0;
    let comboTime = 0;
    let killed = 0;
    let waveTotal = 1;
    let waveTime = 0;
    let transition = 0;
    let shake = 0;
    let flash = 0;
    let slow = 0;
    let messageTime = 0;
    let time = 0;
    let effects = 1;
    let averageFrame = 16.7;
    let lastFrame = 0;
    let lastHud = 0;
    let storedBest = best;
    let muted = false;
    let boss = null;
    let enemies = [];
    const keys = new Set();
    let pointer = null;
    let previousX = 0;
    let targetX = W / 2;
    let padGain = 1;
    const player = { x: W / 2, y: H - 53, hull: 100, invulnerable: 0, fire: 0, bank: 0, recoil: 0 };
    const powers = [0,0,0,0,0];
    const shots = new Pool(110);
    const hazards = new Pool(160);
    const drops = new Pool(18);
    const particles = new Pool(500);
    const rings = new Pool(40);
    const labels = new Pool(28);
    const links = new Pool(40);

    try { best = Number(localStorage.getItem('lantern-raid-best')) || 0; } catch {}
    try { muted = localStorage.getItem('lantern-raid-muted') === '1'; } catch {}
    storedBest = best;

    function sound(name, value) {
        if (window.RaidSound) window.RaidSound.effect(name, value);
    }

    function unlockSound() {
        if (window.RaidSound) window.RaidSound.unlock(muted);
    }

    function saveBest() {
        best = Math.max(best, score);
        if (best !== storedBest) {
            storedBest = best;
            try { localStorage.setItem('lantern-raid-best', String(best)); } catch {}
        }
    }

    function resize() {
        const rect = canvas.getBoundingClientRect();
        const oldH = H;
        H = Math.round(clamp(rect.height / Math.max(1, rect.width) * W, 380, 760));
        scale = Math.min(rect.width / W, rect.height / H);
        offsetX = (rect.width - W * scale) / 2;
        offsetY = (rect.height - H * scale) / 2;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        pixelRatio = ratio;
        canvas.width = Math.max(1, Math.round(rect.width * ratio));
        canvas.height = Math.max(1, Math.round(rect.height * ratio));
        player.y = H - 53;
        for (const e of enemies) {
            e.y *= H / oldH;
            e.baseY *= H / oldH;
        }
        if (boss) boss.y *= H / oldH;
        for (const pool of [shots, hazards, drops, particles, rings, labels, links]) {
            for (const item of pool.items) {
                item.y *= H / oldH;
                if (pool===links) item.endY *= H / oldH;
            }
        }
        if (!bg || H !== oldH) bg = Art.background(W,H);
    }

    function announce(text, seconds = 1.8) {
        $('announcement').textContent = text;
        messageTime = seconds;
    }

    function showScreen(kind) {
        $('screen').hidden = false;
        const title = $('title');
        const description = $('description');
        const start = $('start');
        if (kind === 'title') {
            $('kicker').textContent = 'A MIDNIGHT FLIGHT';
            title.innerHTML = 'PUMPKIN<br>INVADERS';
            $('subtitle').textContent = 'LANTERN RAID';
            description.textContent = 'Carve the haunted harvest. Light the sky.';
            start.innerHTML = 'TAKE FLIGHT <span>➜</span>';
            $('hint').textContent = 'Hold & drag to fly and fire';
        } else if (kind === 'paused') {
            $('kicker').textContent = 'FLIGHT SUSPENDED';
            title.textContent = 'PAUSED';
            $('subtitle').textContent = 'WAVE ' + String(wave).padStart(2,'0');
            description.textContent = 'The midnight harvest awaits.';
            start.innerHTML = 'RESUME <span>➜</span>';
            $('hint').textContent = 'Press P or tap to return';
        } else {
            $('kicker').textContent = score >= best && score ? 'NEW BEST FLIGHT' : 'THE LANTERNS RETURN';
            title.textContent = 'GAME OVER';
            $('subtitle').textContent = score.toLocaleString() + ' PTS';
            description.textContent = 'Wave ' + wave + ' reached · Best ' + best.toLocaleString();
            start.innerHTML = 'FLY AGAIN <span>↻</span>';
            $('hint').textContent = 'One more run?';
        }
        $('pause').textContent = kind === 'paused' ? '▶' : 'Ⅱ';
        $('pause').setAttribute('aria-label', kind === 'paused' ? 'Resume game' : 'Pause game');
    }

    function begin() {
        unlockSound();
        if (state === 'paused') {
            state = 'play';
        } else {
            score = 0; wave = 1; lives = 3; combo = 0; comboTime = 0;
            player.x = targetX = W / 2;
            player.hull = 100; player.invulnerable = 0; player.fire = 0;
            player.bank = 0; player.recoil = 0;
            powers.fill(0);
            parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
            for (const pool of [shots,hazards,drops,particles,rings,labels,links]) pool.clear();
            keys.clear();
            pointer = null;
            slow = shake = flash = 0;
            state = 'play';
            startWave();
        }
        $('screen').hidden = true;
        $('pause').textContent = 'Ⅱ';
        $('pause').setAttribute('aria-label','Pause game');
        updateHud();
    }

    function pause() {
        if (state === 'paused') {
            begin();
        } else if (state === 'play') {
            state = 'paused';
            keys.clear(); pointer = null;
            if (window.RaidSound) window.RaidSound.update(false,false,wave);
            showScreen('paused');
        }
    }

    function startWave() {
        enemies = [];
        boss = null;
        shots.clear();
        hazards.clear();
        waveTime = 0;
        transition = 0;
        killed = 0;
        if (wave % 2 === 0) {
            const index = (wave / 2 - 1) % bosses.length;
            const config = bosses[index];
            const hp = Math.min(230, 18 + wave * 16);
            boss = {
                ...config, x: W / 2, y: H * .24, hp, maxHp: hp, r: 66,
                fire: 2.2, attack: 0, hit: 0, dead: false
            };
            waveTotal = hp;
            announce(config.name + '\n' + config.line, 2.5);
            sound('boss');
        } else {
            const cols = wave === 1 ? 4 : 5;
            const rows = wave === 1 ? 2 : Math.min(4, 2 + Math.floor(wave / 3));
            const spacing = cols === 4 ? 81 : 62;
            for (let row=0;row<rows;row++) {
                for (let col=0;col<cols;col++) {
                    const x = W/2 + (col-(cols-1)/2)*spacing;
                    const y = 88+row*62;
                    const type = wave >= 5 && (row+col)%5===0 ? 5 : wave >= 3 && (row+col)%4===0 ? 4 : 0;
                    const hp = type===5 ? 4 : 3;
                    const canShoot = wave > 1 || (row===1 && col%2===0);
                    enemies.push({
                        x, y: -70-row*45, baseX:x, baseY:y, row, col,
                        r: type===5 ? 25 : wave===1 ? 26 : 23, hp, maxHp:hp, type,
                        hit:0, phase:rand(0,TAU), fire:canShoot?rand(4.5,7.5):Infinity, dead:false
                    });
                }
            }
            waveTotal = enemies.length;
            announce(wave === 1 ? 'WAVE 01 · FIRST HARVEST' : 'WAVE ' + String(wave).padStart(2,'0'), 1.8);
            sound('wave');
        }
    }

    function burst(x,y,color,count = 18,power = 1) {
        const n = Math.ceil(count * effects);
        for (let i=0;i<n;i++) {
            const angle = rand(0,TAU), speed = rand(25,220)*power, life = rand(.18,.75);
            particles.add({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life,max:life,size:rand(1.3,5.8)*power,color,spin:rand(-6,6),angle,smoke:i%6===0});
        }
    }

    function ring(x,y,r,color) {
        rings.add({x,y,r,life:.55,max:.55,color});
    }

    function floating(x,y,text,color = '#ffe2a5') {
        labels.add({x,y,text,color,life:1,max:1});
    }

    function addScore(points) {
        score += points;
        best = Math.max(best, score);
    }

    function drop(x,y,type) {
        drops.add({x,y,type,vy:55,age:0});
    }

    function collect(type) {
        if (type === 4) {
            player.hull = Math.min(100, player.hull + 50);
        } else {
            powers[type] = Math.max(powers[type], type === 2 ? 7 : 10);
        }
        floating(player.x,player.y-28,powerNames[type],powerColors[type]);
        if(wave===1 && type===0) announce('PIERCE KNIVES · THROUGH THE CROWD',1.8);
        burst(player.x,player.y,powerColors[type],16);
        ring(player.x,player.y,26,powerColors[type]);
        sound('power');
    }

    function damageEnemy(e, amount, chain = false) {
        if (e.dead) return;
        const previous = e.hp;
        e.hp -= amount;
        e.hit = .1;
        burst(e.x,e.y,'#ffc069',chain ? 4 : 7,.65);
        if (e.hp > 0) {
            if (Math.ceil(previous * 3 / e.maxHp) !== Math.ceil(e.hp * 3 / e.maxHp)) {
                ring(e.x,e.y,e.r*.65,'#ffdc8a');
                burst(e.x,e.y,'#fff0ac',12,.8);
                shake = Math.max(shake,1.5);
                sound('carve',e.maxHp-e.hp);
            } else sound('hit');
            return;
        }
        e.dead = true;
        combo = comboTime > 0 ? combo+1 : 1;
        comboTime = 2.5;
        const multiplier = Math.min(8,combo);
        const isBoss = e === boss;
        const points = (isBoss ? 1200 : 100)*multiplier;
        addScore(points);
        killed++;
        shake = isBoss ? 15 : Math.max(shake,4);
        flash = isBoss ? .6 : Math.max(flash,.12);
        ring(e.x,e.y,e.r,isBoss ? '#fff19f' : '#ffae59');
        burst(e.x,e.y,'#ff985a',isBoss ? 90 : 27,isBoss ? 1.8 : 1);
        burst(e.x,e.y,'#ffe8a0',isBoss ? 70 : 14,isBoss ? 1.5 : .8);
        floating(e.x,e.y-14,'+'+points+(chain?' CHAIN':''),chain?'#91ffd8':'#ffe6ac');
        sound(isBoss ? 'defeat' : 'burst',multiplier);
        if (isBoss) {
            slow = .85;
            hazards.clear();
            drop(e.x,e.y,player.hull < 70 ? 4 : (wave/2)%4);
            announce('BOSS CARVED!',1.8);
        } else {
            if (killed === 2 && wave === 1) drop(e.x,e.y,0);
            else if (killed % 4 === 0) drop(e.x,e.y,player.hull < 50 ? 4 : Math.floor(rand(0,5)));
            // A near blast completes a carved lantern. An intact shell absorbs it.
            for (const other of enemies) {
                if (!other.dead && other.hp < other.maxHp && Math.hypot(other.x-e.x,other.y-e.y) < 85) {
                    links.add({x:e.x,y:e.y,endX:other.x,endY:other.y,life:.22,max:.22});
                    damageEnemy(other,1,true);
                }
            }
        }
    }

    function hurt(amount) {
        if (player.invulnerable > 0 || state !== 'play') return;
        player.hull = Math.max(0,player.hull-amount);
        player.invulnerable = .75;
        comboTime = 0;
        combo = 0;
        shake = 10;
        flash = .35;
        ring(player.x,player.y,24,'#8df9e6');
        burst(player.x,player.y,'#a9ffe7',26);
        sound('hurt');
        if (player.hull === 0) {
            lives--;
            if (lives <= 0) {
                state = 'over';
                pointer = null;
                keys.clear();
                $('announcement').textContent = '';
                saveBest();
                burst(player.x,player.y,'#9dfce6',80,1.5);
                showScreen('over');
                sound('over');
                parent.postMessage({ type: 'pumpkin-over', score: score }, location.origin); // [site scores]
            } else {
                player.hull = 100;
                player.invulnerable = 2;
                hazards.clear();
                announce('BAT RESPAWNED',1.4);
            }
        }
    }

    function fireShot(x,y,vx,pierce,clone=false) {
        const shot=shots.add({x:clamp(x,10,W-10),y,vx,vy:-560,pierce,clone});
        if (shot) {
            if (!shot.hits) shot.hits = new Set();
            else shot.hits.clear();
        }
    }

    function shootClones(pierce) {
        if (powers[1] <= 0) return;
        fireShot(clamp(player.x-38,16,W-16),player.y-8,-18,pierce,true);
        fireShot(clamp(player.x+38,16,W-16),player.y-8,18,pierce,true);
    }

    function shoot() {
        const pierce = powers[0] > 0;
        fireShot(player.x,player.y-15,0,pierce);
        shootClones(pierce);
        player.recoil = .11;
        burst(player.x,player.y-17,pierce?'#ffd78d':'#8eeed5',5,.45);
        sound('shot',pierce ? 1 : 0);
    }

    function enemyShot(x,y,vx,vy,r=5,kind=0) {
        hazards.add({x,y,vx,vy,r,kind,age:0,near:false});
    }

    function aim(x,y,speed) {
        const angle = Math.atan2(player.y-y,player.x-x);
        enemyShot(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed,6,1);
    }

    function updateBoss(dt) {
        if (!boss || boss.dead) return;
        boss.hit = Math.max(0,boss.hit-dt);
        boss.x = W/2+Math.sin(waveTime*(boss.type===2 ? .92 : .65))*108;
        boss.y = H*.24+Math.sin(waveTime*1.4)*12;
        boss.fire -= dt;
        if (boss.fire > 0) return;
        boss.attack++;
        const phase = 1-boss.hp/boss.maxHp;
        const speed = Math.min(260,100+wave*12+phase*36);
        if (boss.type === 1) {
            const count = phase>.5 ? 7 : 5;
            for (let i=0;i<count;i++) {
                const angle = Math.PI/2+(i-(count-1)/2)*.25;
                enemyShot(boss.x,boss.y+38,Math.cos(angle)*speed,Math.sin(angle)*speed,6,0);
            }
        } else if (boss.type === 2) {
            aim(boss.x-34,boss.y+26,speed+25);
            aim(boss.x+34,boss.y+26,speed+25);
            for (let i=0;i<5;i++) enemyShot(40+i*80,boss.y+25,Math.sin(i+boss.attack)*30,speed*.75,5,2);
        } else {
            const gap = boss.attack%4;
            for(let i=0;i<8;i++) {
                if (i===gap*2 || i===gap*2+1) continue;
                enemyShot(25+i*50,boss.y+45,0,speed,7,0);
            }
            aim(boss.x,boss.y+25,speed*.95);
            if (phase>.55) {
                aim(boss.x-35,boss.y+30,speed*.85);
                aim(boss.x+35,boss.y+30,speed*.85);
            }
        }
        boss.fire = Math.max(.78,2.05-wave*.08-phase*.48);
        ring(boss.x,boss.y,boss.r*.75,'#fca87b');
        sound('enemy');
    }

    function updateEnemies(dt) {
        const descent = Math.min(13, 2.3 + wave*.78);
        for (const e of enemies) {
            if (e.dead) continue;
            e.hit = Math.max(0,e.hit-dt);
            const enter = Math.min(1,waveTime*1.6-e.row*.18);
            const swoop = e.type===4 ? Math.max(0,Math.sin(waveTime*1.12+e.phase))*42 : 0;
            const y = e.baseY + Math.max(0,waveTime-2)*descent + swoop + Math.sin(waveTime*1.7+e.phase)*6;
            e.y += (y-e.y)*Math.min(1,dt*(enter<1?3:9));
            const drift = Math.sin(waveTime*(.9+wave*.04)+e.row*.65)*Math.min(24,11+wave*1.6);
            const zigzag = e.type===4 ? Math.sin(waveTime*2.5+e.phase)*21 : 0;
            e.x = clamp(e.baseX+drift+zigzag,e.r,W-e.r);
            if (e.y > player.y-22) {
                e.dead = true;
                killed++;
                hurt(34);
                burst(e.x,e.y,'#f7a260',18);
                continue;
            }
            e.fire -= dt;
            if (e.fire <= 0 && e.y > 30) {
                const speed = 95+Math.min(125,wave*11);
                if (e.type===5) {
                    enemyShot(e.x,e.y+16,-32,speed,5,2);
                    enemyShot(e.x,e.y+16,32,speed,5,2);
                } else aim(e.x,e.y+15,speed);
                e.fire = rand(4.8,9)/Math.min(2.8,1+wave*.12);
            }
        }
    }

    function updateParticles(dt) {
        for (let i=particles.items.length-1;i>=0;i--) {
            const p = particles.items[i];
            p.life -= dt;
            if (p.life <= 0) { particles.remove(i); continue; }
            p.x += p.vx*dt; p.y += p.vy*dt;
            p.vx *= Math.exp(-dt*1.8); p.vy += 100*dt;
            p.angle += p.spin*dt;
        }
        for (const pool of [rings,labels,links]) {
            for(let i=pool.items.length-1;i>=0;i--) {
                const p=pool.items[i];
                p.life-=dt;
                if(p.life<=0) pool.remove(i);
                else if (pool===labels) p.y-=24*dt;
            }
        }
    }

    function update(dt,realDt) {
        if (state !== 'play') {
            if (state !== 'paused') updateParticles(dt);
            return;
        }
        waveTime += dt;
        messageTime -= realDt;
        if (messageTime <= 0 && $('announcement').textContent) $('announcement').textContent = '';
        comboTime = Math.max(0,comboTime-dt);
        if (!comboTime) combo = 0;
        player.invulnerable = Math.max(0,player.invulnerable-dt);
        player.recoil = Math.max(0,player.recoil-dt);
        for(let i=0;i<powers.length;i++) powers[i]=Math.max(0,powers[i]-dt);

        const direction = Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
        if (direction) targetX = clamp(targetX+direction*340*dt,SHIP_MARGIN,W-SHIP_MARGIN);
        const oldX = player.x;
        player.x += (targetX-player.x)*(1-Math.exp(-dt*24));
        player.bank += (clamp((player.x-oldX)*.055,-.3,.3)-player.bank)*Math.min(1,dt*12);
        const firing = pointer !== null || keys.has(' ') || powers[3] > 0;
        player.fire -= dt;
        if (firing && player.fire <= 0 && transition === 0) {
            player.fire = powers[3] > 0 ? .105 : .18;
            if (powers[2] > 0) {
                const targets = boss ? [boss] : enemies;
                for (const e of targets) {
                    if (!e.dead && e.y<player.y && Math.abs(e.x-player.x)<e.r*.8+10) damageEnemy(e,e===boss?1.5:2);
                }
                shootClones(powers[0] > 0);
                sound('laser');
            } else shoot();
        }

        updateEnemies(dt);
        if (state !== 'play') return;
        updateBoss(dt);

        for(let i=shots.items.length-1;i>=0;i--) {
            const b=shots.items[i];
            const previousY=b.y;
            b.x+=b.vx*dt; b.y+=b.vy*dt;
            if (b.y < -30 || b.x < -10 || b.x > W+10) { shots.remove(i); continue; }
            const targets = boss ? [boss] : enemies;
            let hit=null;
            for (const e of targets) {
                if (e.dead || b.hits.has(e)) continue;
                if (Math.abs(b.x-e.x)<e.r*.83+4 && b.y<e.y+e.r*.7 && previousY>e.y-e.r*.7 && (!hit||e.y>hit.y)) hit=e;
            }
            if (hit) {
                damageEnemy(hit,hit === boss && b.clone ? .65 : 1);
                if (b.pierce) b.hits.add(hit);
                else { shots.remove(i); continue; }
            }
            for(let j=hazards.items.length-1;j>=0;j--) {
                const h=hazards.items[j];
                if (Math.abs(b.x-h.x)<h.r+5 && b.y<h.y+h.r && previousY>h.y-h.r) {
                    burst(h.x,h.y,'#ffa575',7,.6);
                    hazards.remove(j);
                    addScore(10);
                    if (!b.pierce) shots.remove(i);
                    break;
                }
            }
        }

        for(let i=hazards.items.length-1;i>=0;i--) {
            const h=hazards.items[i];
            if(h.kind===2 && h.age<2.2) {
                h.vx=clamp(h.vx+clamp((player.x-h.x)*.7,-55,55)*dt,-88,88);
            }
            h.x+=h.vx*dt; h.y+=h.vy*dt; h.age+=dt;
            if (h.y>H+25 || h.x < -35 || h.x > W+35) { hazards.remove(i); continue; }
            const distance = Math.hypot(player.x-h.x,player.y-h.y);
            if (distance < h.r+12) {
                hazards.remove(i);
                hurt(boss?26:18);
                if (state !== 'play') return;
                if (hazards.items.length === 0) break;
            } else if (!h.near && distance < h.r+23 && h.y > player.y && player.invulnerable === 0) {
                h.near = true;
                addScore(30);
                floating(player.x,player.y-20,'+30 GRAZE','#a2f4e0');
                sound('graze');
            }
        }

        for(let i=drops.items.length-1;i>=0;i--) {
            const p=drops.items[i];
            p.age+=dt;
            const distance=Math.hypot(player.x-p.x,player.y-p.y);
            p.y+=p.vy*dt;
            if(distance<105 || transition>0) {
                p.x+=(player.x-p.x)*Math.min(1,dt*4);
                p.y+=(player.y-p.y)*Math.min(1,dt*3);
            }
            if(distance<27) { collect(p.type); drops.remove(i); }
            else if(p.y>H+20) drops.remove(i);
        }

        updateParticles(dt);
        if (state !== 'play') return;
        if (transition > 0) {
            transition -= dt;
            if(transition<=0) {
                wave++;
                player.hull=Math.min(100,player.hull+12);
                startWave();
            }
        } else if ((boss && boss.dead) || (!boss && enemies.every(e=>e.dead))) {
            transition = boss ? 1.45 : 1.8;
            hazards.clear();
            if(!boss) {
                announce('HARVEST CLEARED',1.5);
                sound('wave');
            }
        }
    }

    function setText(id, value) {
        const element = $(id);
        if(element.textContent !== value) element.textContent = value;
    }

    function updateHud() {
        setText('score',String(score).padStart(6,'0'));
        setText('best',String(best).padStart(6,'0'));
        setText('wave','WAVE ' + String(wave).padStart(2,'0'));
        setText('lives','◆ '.repeat(lives).trim() + (lives < 3 ? ' ' + '◇ '.repeat(3-lives).trim() : ''));
        setText('shield',Math.ceil(player.hull)+'%');
        $('hull').style.width = player.hull+'%';
        $('hull').style.background = player.hull<35 ? '#fa836a' : '#79e3d0';
        const progress = boss ? 1-Math.max(0,boss.hp)/boss.maxHp : killed/waveTotal;
        $('progress').firstElementChild.style.width = clamp(progress*100,0,100)+'%';
        const active = powers.slice(0,4).map((p,i)=>p>0?powerNames[i]+' '+Math.ceil(p)+'s':'').filter(Boolean);
        setText('weapon',active.length ? active.join(' · ') : 'CARVING KNIVES');
        $('thumb').style.left = (player.x/W*100)+'%';
        $('touchpad').classList.toggle('active',pointer!==null);
    }

    function drawAtmosphere() {
        if (effects > .5) {
            ctx.globalAlpha = .75;
            const drift=(time*8)%520;
            ctx.drawImage(Art.fog(),drift-450,H*.34,520,H*.14);
            ctx.drawImage(Art.fog(),drift+70,H*.34,520,H*.14);
            ctx.globalAlpha=.48;
            ctx.drawImage(Art.fog(),W-((time*5)%550)-400,H*.68,580,H*.18);
            ctx.drawImage(Art.fog(),W-((time*5)%550)+180,H*.68,580,H*.18);
        }
        for(let i=0;i<motes.length*effects;i++) {
            const m=motes[i];
            const y=(m.y*H+time*m.speed)%H;
            const x=m.x+Math.sin(time*.65+m.phase)*9;
            ctx.globalAlpha=.25+Math.sin(time*2+m.phase)*.16;
            Art.oval(ctx,x,y,m.r,m.r,'#ffe2a9');
        }
        ctx.globalAlpha=1;
    }

    function drawEnemy(e, demo = false) {
        if (e.dead || e.y < -90) return;
        const stage = e.hp <= e.maxHp/3 ? 2 : e.hp <= e.maxHp*2/3 ? 1 : 0;
        const pulse = e.hit > 0 ? 1+e.hit*.9 : 1;
        const s=e.r*2.85*pulse;
        ctx.save();
        ctx.translate(e.x,e.y);
        ctx.rotate(Math.sin(time*2+(e.phase||0))*.035);
        if(stage > 0) {
            ctx.globalAlpha = .48 + .12*Math.sin(time*7+e.x);
            ctx.drawImage(Art.bloom(),-s*.53,-s*.42,s*1.06,s*1.06);
            ctx.globalAlpha=1;
        }
        ctx.drawImage(Art.pumpkin(e.type,stage),-s/2,-s*.53,s,s);
        if(e.hit>0) {
            ctx.globalAlpha=e.hit*2.7;
            ctx.drawImage(Art.bloom(),-s*.44,-s*.42,s*.88,s*.88);
            ctx.globalAlpha=1;
        }
        if(!demo && e===boss) {
            const width=130;
            ctx.fillStyle='#101727'; ctx.fillRect(-width/2,e.r+10,width,7);
            ctx.fillStyle='#ffb26c'; ctx.fillRect(-width/2,e.r+10,width*Math.max(0,e.hp)/e.maxHp,7);
            ctx.strokeStyle='#d3a483'; ctx.strokeRect(-width/2,e.r+10,width,7);
            if(e.fire<.45) {
                ctx.strokeStyle='#ffd58c'; ctx.globalAlpha=(.45-e.fire)*1.9; ctx.lineWidth=2;
                ctx.beginPath(); ctx.arc(0,0,e.r+12+e.fire*30,0,TAU); ctx.stroke();
            }
        }
        ctx.restore();
    }

    function drawBat(x,y,size=1,alpha=1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x,y+player.recoil*32);
        ctx.rotate(player.bank);
        const flicker = Math.sin(time*36)*4;
        const exhaust=ctx.createLinearGradient(0,12,0,49+flicker);
        exhaust.addColorStop(0,'#caffdf'); exhaust.addColorStop(.25,'#76efd7'); exhaust.addColorStop(1,'#76efd700');
        Art.polygon(ctx,[[-7,15],[0,48+flicker],[7,15]],exhaust);
        ctx.drawImage(Art.bat(),-43*size,-29*size,86*size,58*size);
        ctx.restore();
    }

    function draw() {
        const ratio=pixelRatio;
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.fillStyle='#0d1526';
        ctx.fillRect(0,0,canvas.width/ratio,canvas.height/ratio);
        ctx.translate(offsetX,offsetY);
        ctx.scale(scale,scale);
        ctx.save();
        ctx.beginPath(); ctx.rect(0,0,W,H); ctx.clip();
        ctx.drawImage(bg,0,0,W,H);
        if(state!=='title') {
            ctx.fillStyle='#0a122536';
            ctx.fillRect(0,0,W,H);
        }
        drawAtmosphere();
        if (state==='title') {
            drawEnemy({x:W*.5,y:H*.22,r:60,type:3,hp:1,maxHp:3,hit:0},true);
            drawEnemy({x:W*.21,y:H*.33,r:25,type:0,hp:2,maxHp:3,hit:0},true);
            drawEnemy({x:W*.80,y:H*.31,r:28,type:0,hp:3,maxHp:3,hit:0},true);
            drawBat(W*.5,H*.85,.9);
        } else {
            ctx.translate(rand(-shake,shake),rand(-shake,shake)*.45);
            for(const e of enemies) drawEnemy(e);
            if(boss && !boss.dead && boss.type===3 && boss.fire<.6) {
                const gap=(boss.attack+1)%4;
                ctx.globalAlpha=(.6-boss.fire)*.42;
                ctx.fillStyle='#fca36e';
                for(let i=0;i<8;i++) if(i!==gap*2 && i!==gap*2+1) ctx.fillRect(i*50,boss.y+40,50,H-boss.y-40);
                ctx.globalAlpha=1;
            }
            if(boss) drawEnemy(boss);
            for(const b of shots.items) {
                const color=b.pierce?'#ffcc72':'#b9f5e7';
                ctx.strokeStyle=color+'40'; ctx.lineWidth=b.pierce?10:7;
                ctx.beginPath(); ctx.moveTo(b.x,b.y+20); ctx.lineTo(b.x,b.y-10); ctx.stroke();
                ctx.strokeStyle=color; ctx.lineWidth=b.pierce?4:2.8;
                ctx.beginPath(); ctx.moveTo(b.x,b.y+13); ctx.lineTo(b.x,b.y-12); ctx.stroke();
                Art.polygon(ctx,[[b.x,b.y-15],[b.x+4,b.y+3],[b.x,b.y+9],[b.x-4,b.y+3]],'#fff6d2');
            }
            for(const h of hazards.items) {
                ctx.strokeStyle='#fa8c6d80'; ctx.lineWidth=2;
                ctx.beginPath(); ctx.moveTo(h.x,h.y); ctx.lineTo(h.x-h.vx*.075,h.y-h.vy*.075); ctx.stroke();
                Art.oval(ctx,h.x,h.y,h.r+4,h.r+4,'#f7836650');
                Art.oval(ctx,h.x,h.y,h.r,h.r,h.kind===2?'#d6a4ff':'#ff9a6b','#ffd3a6',1.1);
                Art.oval(ctx,h.x-1,h.y-1,h.r*.4,h.r*.4,'#fff1bd');
            }
            for(const p of drops.items) {
                const color=powerColors[p.type];
                const r=14+Math.sin(time*5+p.age)*1.5;
                Art.oval(ctx,p.x,p.y,r+5,r+5,color+'33');
                Art.oval(ctx,p.x,p.y,r,r,'#182b39',color,2);
                ctx.fillStyle=color; ctx.font='bold 19px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle';
                ctx.fillText(powerIcons[p.type],p.x,p.y);
            }
            if(state!=='over') {
                const firing=pointer!==null||keys.has(' ')||powers[3]>0;
                if(powers[2]>0 && firing && transition===0) {
                    ctx.fillStyle='#7fe5ff38'; ctx.fillRect(player.x-12,0,24,player.y);
                    ctx.fillStyle='#90effa'; ctx.fillRect(player.x-4,0,8,player.y);
                    ctx.fillStyle='#f7fff0'; ctx.fillRect(player.x-1.5,0,3,player.y);
                }
                if (powers[1]>0) {
                    drawBat(clamp(player.x-38,16,W-16),player.y+8,.65,.72);
                    drawBat(clamp(player.x+38,16,W-16),player.y+8,.65,.72);
                }
                drawBat(player.x,player.y,1,player.invulnerable > 0 && Math.floor(time*12)%2 === 0 ? .55 : 1);
                if(player.invulnerable>0) {
                    ctx.strokeStyle='#80f0d5'; ctx.lineWidth=1.6; ctx.beginPath(); ctx.arc(player.x,player.y,33,0,TAU); ctx.stroke();
                }
            }
        }
        for(const l of links.items) {
            ctx.globalAlpha=l.life/l.max;
            ctx.strokeStyle='#ffba5c75'; ctx.lineWidth=8;
            ctx.beginPath(); ctx.moveTo(l.x,l.y); ctx.lineTo(l.endX,l.endY); ctx.stroke();
            ctx.strokeStyle='#fff4ba'; ctx.lineWidth=2.5;
            ctx.beginPath(); ctx.moveTo(l.x,l.y);
            ctx.quadraticCurveTo((l.x+l.endX)/2,(l.y+l.endY)/2-13,l.endX,l.endY);
            ctx.stroke();
        }
        for(const r of rings.items) {
            ctx.globalAlpha=r.life/r.max; ctx.strokeStyle=r.color; ctx.lineWidth=2.5;
            ctx.beginPath(); ctx.arc(r.x,r.y,r.r+(1-r.life/r.max)*65,0,TAU); ctx.stroke();
        }
        for(const p of particles.items) {
            ctx.globalAlpha=p.life/p.max;
            ctx.fillStyle=p.color;
            if(p.smoke) {
                ctx.globalAlpha*=.22;
                ctx.beginPath(); ctx.arc(p.x,p.y,p.size*(2-p.life/p.max)*2,0,TAU); ctx.fill();
            } else {
                ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.angle);
                ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size*1.6); ctx.restore();
            }
        }
        ctx.globalAlpha=1;
        ctx.textAlign='center'; ctx.textBaseline='middle';
        for(const l of labels.items) {
            ctx.globalAlpha=Math.min(1,l.life*3); ctx.font='bold 12px monospace';
            ctx.lineWidth=3; ctx.strokeStyle='#152234'; ctx.strokeText(l.text,l.x,l.y);
            ctx.fillStyle=l.color; ctx.fillText(l.text,l.x,l.y);
        }
        ctx.globalAlpha=1;
        ctx.restore();
        if(combo>1 && state==='play') {
            ctx.textAlign='left'; ctx.font='bold 16px monospace'; ctx.fillStyle='#ffd18c';
            ctx.fillText('×'+Math.min(combo,8)+' CHAIN',12,H-104);
            ctx.fillStyle='#ffbc6b'; ctx.fillRect(12,H-92,70*comboTime/2.5,2);
        }
        if(flash>0) {
            ctx.fillStyle='rgba(255,213,156,'+Math.min(.18,flash*.3)+')'; ctx.fillRect(0,0,W,H);
        }
    }

    function frame(now) {
        const elapsed=lastFrame?now-lastFrame:16.7;
        lastFrame=now;
        averageFrame=averageFrame*.97+Math.min(100,elapsed)*.03;
        effects = averageFrame > 24 ? .48 : averageFrame > 19 ? .75 : 1;
        const dt=Math.min(.05,elapsed/1000);
        time+=dt;
        if (state==='play') window.pumpkinBeat = performance.now(); // [site scores]
        if(state!=='paused') {
            shake*=Math.exp(-dt*14);
            flash=Math.max(0,flash-dt);
            slow=Math.max(0,slow-dt);
        }
        update(dt * (slow > 0 ? .30 : 1),dt);
        if(window.RaidSound) window.RaidSound.update(state==='play',Boolean(boss&&!boss.dead),wave);
        draw();
        if(now-lastHud>100) { updateHud(); saveBest(); lastHud=now; }
        requestAnimationFrame(frame);
    }

    function movePointer(ev) {
        if (ev.pointerId!==pointer) return;
        targetX=clamp(targetX+(ev.clientX-previousX)*padGain,SHIP_MARGIN,W-SHIP_MARGIN);
        previousX=ev.clientX;
    }

    function attachPointer(element) {
        element.addEventListener('pointerdown',ev=>{
            if(state!=='play'||pointer!==null||ev.button>0) return;
            ev.preventDefault();
            unlockSound();
            pointer=ev.pointerId;
            previousX=ev.clientX;
            padGain=W/Math.max(100,element.getBoundingClientRect().width)*1.6;
            element.setPointerCapture(ev.pointerId);
            player.fire=0;
        });
        element.addEventListener('pointermove',movePointer);
        for(const name of ['pointerup','pointercancel','lostpointercapture']) {
            element.addEventListener(name,ev=>{ if(ev.pointerId===pointer) pointer=null; });
        }
    }

    attachPointer($('touchpad'));
    attachPointer(canvas);
    $('start').addEventListener('click',begin);
    $('pause').addEventListener('click',pause);
    $('mute').addEventListener('click',()=>{
        muted=!muted;
        unlockSound();
        $('mute').textContent=muted?'×':'♪';
        $('mute').setAttribute('aria-label',muted?'Unmute sound':'Mute sound');
        try { localStorage.setItem('lantern-raid-muted',muted?'1':'0'); } catch {}
    });
    $('mute').textContent=muted?'×':'♪';
    $('mute').setAttribute('aria-label',muted?'Unmute sound':'Mute sound');
    document.addEventListener('keydown',ev=>{
        const key=ev.key.toLowerCase();
        if(['arrowleft','arrowright','a','d',' ','p','enter','escape'].includes(key)) ev.preventDefault();
        if((key==='p'||key==='escape')&&!ev.repeat) { pause(); return; }
        if((key==='enter'||key===' ')&&state!=='play'&&!ev.repeat) { begin(); return; }
        keys.add(key);
        if(key===' '&&!ev.repeat) unlockSound();
    });
    document.addEventListener('keyup',ev=>keys.delete(ev.key.toLowerCase()));
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) { saveBest(); if(state==='play') pause(); } });
    window.addEventListener('blur',()=>{ keys.clear(); pointer=null; });
    window.addEventListener('resize',resize);
    document.addEventListener('contextmenu',ev=>ev.preventDefault());
    document.addEventListener('touchmove',ev=>ev.preventDefault(),{passive:false});
    // Cache all shell variants and the ship before the first flight.
    for(let type=0;type<6;type++) for(let stage=0;stage<3;stage++) Art.pumpkin(type,stage);
    Art.bat();
    Art.fog();
    Art.bloom();
    resize();
    updateHud();
    requestAnimationFrame(frame);
})();
