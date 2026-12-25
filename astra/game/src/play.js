export const NAMES = ['Baron Bite', 'Hex Hazel', 'King Candycorn'];
export const TAUNTS = ['Love at first bite!', 'Mind the hex!', 'Let it rain candy!'];
export const ITEMS = ['Laser', 'Clones', 'Shield', 'Autoshoot', 'Pierce'];
export const SHIP = 540;
const { abs, sin, cos, min, max, random } = Math;
export const clamp = (x, lo = 18, hi = 372) => min(hi, max(lo,x));

export class Run {
    constructor(event) {
        this.event = event;
        this.score = this.chain = this.timer = this.charge = this.buffer = this.cool = this.guard = 0;
        this.level = 0;
        this.lives = 4;
        this.x = this.target = 195;
        this.power = [0,0,0,0,0];
        this.drops = [];
        this.next();
    }
    next() {
        const level = ++this.level;
        this.kind = level % 3 === 0 ? (level / 3 - 1) % 3 : -1;
        this.time = this.clear = this.volley = this.kills = this.hex = 0;
        this.caster = null;
        this.hexX = 195;
        this.attack = level === 1 ? 3 : 1.6;
        this.enemies = [];
        this.shots = [];
        this.hazards = [];
        this.blade = null;
        this.total = 0;
        this.boss = null;
        const add = (x,y,r,hp) => {
            const e = { x,y,r,hp,max:hp, home:x, row:y, flash:0, queued:0, id:this.enemies.length };
            this.enemies.push(e);
            this.total += hp;
            return e;
        };
        if (this.kind >= 0) {
            this.boss = add(195,150,70,level === 3 ? 42 : 52 + min(94, level * 6));
        } else {
            const cols = level < 4 ? 5 : 6;
            const rows = level === 1 ? 2 : level < 5 ? 3 : 4;
            for (let i = 0; i < rows; i++) {
                for (let j = 0; j < cols; j++) {
                    add(195 + (j - (cols-1)/2) * (cols === 5 ? 65 : 54), 86 + i*65, cols === 5 ? 26 : 23, 3);
                }
            }
        }
        this.left = this.total;
        this.event('wave');
    }
    press() {
        this.buffer=.16;
    }
    release() {
        if (!this.ready || this.clear || this.blade) return;
        this.blade = { x:this.x, y:SHIP-20, returning:false, hit:new Set() };
        this.charge = 0;
        this.event('throw',this.x,SHIP);
    }
    get ready() { return this.charge >= 1; }
    hit(e, damage) {
        if (!e.hp) return;
        // A pierce, a return hit and two clones can arrive together.
        // Let every carved face light up before applying the next cut.
        if (!this.boss && (damage>1 || e.flash>.045)) {
            e.queued=min(e.hp,e.queued+damage);
            if (e.flash>.045) return;
            e.queued--;
            damage=1;
        }
        damage = min(e.hp,damage);
        e.hp -= damage;
        this.left -= damage;
        e.flash = .11;
        if (e.hp) {
            this.score += 10 * damage;
            this.event('cut',e.x,e.y,e.max-e.hp);
            return;
        }
        this.chain = this.timer > 0 ? this.chain+1 : 1;
        this.timer = 2.2;
        this.score += (this.boss ? 1200 : 100) * min(10,this.chain);
        this.event(this.boss ? 'boom' : 'burst',e.x,e.y,this.chain);
        this.kills++;
        if (!this.boss && (this.kills===1 || random() < .115)) {
            const type=this.kills===1 && this.level===1 ? 1 : Math.floor(random()*5);
            this.drops.push({ x:e.x,y:e.y,type });
        }
    }
    hurt() {
        if (this.guard > 0) return;
        if (this.power[2]) this.power[2] = 0;
        else this.lives--;
        this.guard = 1.5;
        this.timer = 0;
        this.event('hurt',this.x,SHIP);
    }
    volleyFire(e) {
        const speed = 135 + min(160,this.level*15);
        const aim = (this.x-e.x)*speed/max(180,SHIP-e.y);
        const fire = (vx,vy=speed,x=e.x) => this.hazards.push({ x,y:e.y+e.r*.6,vx,vy });
        const k = this.volley++;
        if (this.kind === 0) {
            const count=e.hp>this.total*.45 ? 1 : 2;
            for (let j=-count;j<=count;j++) fire(aim*.46+j*57);
        } else if (this.kind === 1) {
            if (k%2===0) {
                this.hex=.99;
                this.hexX=clamp(this.x,39,351);
                this.event('hex',this.hexX,SHIP);
            } else {
                for (let j=0;j<7;j++) if (j !== k%7) fire(0,speed,30+55*j);
            }
        } else if (this.kind === 2) {
            for (let j=-3;j<=3;j++) fire(j*68+sin(k)*55,speed-abs(j)*24);
        } else {
            fire(aim * (this.level === 1 ? .35 : .87));
        }
    }
    shoot(x) {
        if (this.power[0]) {
            for (const e of this.enemies) if (abs(e.x-x)<e.r+5) this.hit(e,1);
        } else {
            this.shots.push({ x,y:SHIP-16,pierce:!!this.power[4],hit:0 });
        }
    }
    step(dt,held,move) {
        this.time += dt;
        this.guard = max(0,this.guard-dt);
        this.timer = max(0,this.timer-dt);
        const p = this.power;
        if (move) this.target = clamp(this.target + move*dt*345);
        this.x += (this.target-this.x)*(1-Math.exp(-dt*27));
        for (let j=this.drops.length-1;j>=0;j--) {
            const d = this.drops[j];
            d.y += dt * (this.clear ? 360 : 134);
            if (abs(d.x-this.x)<39 && abs(d.y-SHIP)<31) {
                p[d.type] = d.type === 2 ? 1 : 8;
                this.event('pickup',d.x,d.y,d.type);
                this.drops.splice(j,1);
            } else if (d.y>610) this.drops.splice(j,1);
        }
        if (this.clear) {
            this.clear -= dt;
            if (this.clear <= 0) this.next();
            return;
        }
        for (let j=0;j<p.length;j++) if (j!==2) p[j]=max(0,p[j]-dt);
        if (this.hex>0) {
            this.hex-=dt;
            if (this.hex<=0) {
                if (abs(this.x-this.hexX)<48) this.hurt();
                this.hex=-.18;
            }
        } else if (this.hex<0) this.hex=min(0,this.hex+dt);
        for (const e of this.enemies) {
            e.flash = max(0,e.flash-dt);
            if (e.queued && e.flash<=.045) {
                e.queued--;
                this.hit(e,1);
            }
            const t = this.time;
            if (this.boss) {
                const f=t*(.87+.16*this.kind);
                e.x = 195 + 94*(this.kind===1 ? Math.tanh(2*sin(f)) : sin(f));
                e.y = 172 + (this.kind===2 ? 59*abs(sin(f*2)) : 23*cos(t*1.7));
            } else {
                e.x = e.home + 28*sin(t*(1+min(1.6,this.level*.16))+(e.row-151)*.008);
                e.y = e.row + 9*cos(t*2+e.id) + t*min(18,4+this.level*1.7);
                if (e.hp && e.y>SHIP-33) {
                    this.hurt();
                    e.row -= 310;
                }
            }
        }
        this.attack -= dt;
        if (this.attack<=.36 && !this.caster) {
            this.caster=this.enemies[Math.floor(random()*this.enemies.length)];
        }
        if (this.attack<=0) {
            if (this.caster.hp) this.volleyFire(this.caster);
            this.caster=null;
            const interval=this.kind===0 ? 1.63 : this.kind===1 ? 1.35 : 1.12;
            this.attack = this.boss ? interval*(this.boss.hp<this.total/2 ? .77 : 1) : max(.39,1.64-this.level*.19);
        }
        this.firing = held || !!p[3] || this.buffer>0;
        this.buffer=max(0,this.buffer-dt);
        this.cool -= dt;
        if (this.firing && this.cool<=0) {
            this.buffer=0;
            this.shoot(this.x);
            if (p[1]) {
                this.shoot(this.x-50);
                this.shoot(this.x+50);
            }
            this.cool = p[3] ? .071 : p[0] ? .09 : .145;
            this.event(p[0] ? 'laser':'shot',this.x,SHIP-20);
        }
        if (held && !this.ready) {
            this.charge=min(1,this.charge+dt*.62);
            if (this.ready) this.event('ready',this.x,SHIP);
        }
        for (let j=this.shots.length-1;j>=0;j--) {
            const s=this.shots[j];
            s.y-=dt*855;
            for (let i=this.enemies.length-1;i>=0;i--) {
                const e=this.enemies[i];
                const mask=1<<e.id;
                if (!e.hp || (mask&s.hit) || abs(s.x-e.x)>e.r+3 || abs(s.y-e.y)>e.r+7) continue;
                s.hit |= mask;
                this.hit(e,s.pierce ? 2 : 1);
                if (!s.pierce) break;
            }
            if (s.y<0 || (s.hit && !s.pierce)) this.shots.splice(j,1);
        }
        const b=this.blade;
        if (b) {
            b.y += dt*(b.returning ? 720 : -810);
            if (b.returning) b.x += (this.x-b.x)*min(1,dt*810/max(5,SHIP-b.y));
            for (const e of this.enemies) {
                if (!b.hit.has(e) && abs(b.x-e.x)<e.r+48 && abs(b.y-e.y)<e.r+35) {
                    this.hit(e,this.boss ? 4 : 2);
                    b.hit.add(e);
                }
            }
            if (b.y<32) {
                b.returning=true;
                b.hit.clear();
            }
            if (b.y>=SHIP) {
                this.event('catch',this.x,SHIP);
                this.blade=null;
            }
        }
        for (let j=this.enemies.length-1;j>=0;j--) if (!this.enemies[j].hp) this.enemies.splice(j,1);
        if (!this.enemies.length) {
            this.clear=this.boss ? 2.5 : 1.45;
            this.shots.length=this.hazards.length=0;
            this.blade=null;
            this.hex=0;
            this.firing=false;
            if (this.boss) this.lives=min(4,this.lives+1);
            this.event('clear');
            return;
        }
        for (let j=this.hazards.length-1;j>=0;j--) {
            const h=this.hazards[j];
            h.x+=dt*h.vx;
            h.y+=dt*h.vy;
            if (this.kind===2 && (h.x<10 || h.x>380)) {
                h.vx*=-1;
                h.x=clamp(h.x,10,380);
            }
            const dx=abs(h.x-this.x);
            if (b && abs(h.x-b.x)<55 && abs(h.y-b.y)<55) this.score+=25;
            else if (p[0] && this.firing && (dx<13 || (p[1] && abs(dx-50)<13))) this.score+=10;
            else if (dx<19 && abs(h.y-SHIP)<16) this.hurt();
            else if (h.y<610 && h.x>-20 && h.x<410) continue;
            this.hazards.splice(j,1);
        }
    }
}
