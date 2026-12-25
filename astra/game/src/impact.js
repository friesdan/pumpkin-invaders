const { random, sin, cos, max } = Math;
export class Effects {
    constructor() {
        this.pool = Array.from({length:360}, () => ({life:0}));
        this.index = this.kick = this.shake = this.freeze = this.slow = this.red = 0;
    }
    emit(name,x,y,w,life,vx=0,vy=0,gravity=0,spin=0,grow=0) {
        const f=this.pool[this.index];
        this.index=(this.index+1)%this.pool.length;
        f.name=name;
        f.x=x;
        f.y=y;
        f.w=w;
        f.life=f.initial=life;
        f.vx=vx;
        f.vy=vy;
        f.gravity=gravity;
        f.spin=spin;
        f.grow=grow;
    }
    on(type,x,y) {
        const boss=type==='boom', burst=boss || type==='burst', hurt=type==='hurt';
        if (type==='shot' || type==='laser') {
            this.kick=1;
            this.emit('spark',x,y,30,.092,0,-90);
            return;
        }
        if (type==='wave' || type==='clear') return;
        if (boss) this.slow=.94;
        if (hurt) this.red=.36;
        if (burst || hurt) {
            this.shake=max(this.shake,boss?12:hurt?8:2.6);
            this.freeze=boss ? .095 : hurt ? .06 : .024;
        }
        const amount=boss?130:burst?24:hurt?20:7;
        const radius=boss?140:burst?48:23;
        this.emit('ring',x,y,radius,.32,0,0,0,0,2.1);
        this.emit('spark',x,y,radius*1.8,.19);
        for (let i=0;i<(this.low?amount*.55:amount);i++) {
            const a=random()*6.28, v=(.5+random())*(boss?420:burst?220:150);
            const shard=burst && i%3===0;
            this.emit(shard?'rind':i%2?'star':'seed',x,y,
                (shard?19:10)*(random()+.55)*(boss?2:1),(.3+random()*.45)*(boss?1.35:1),
                sin(a)*v,cos(a)*v-80,480,(random()-.5)*20);
            if (burst && i%6===0) this.emit('smoke',x,y,50,.7,sin(a)*v*.42,cos(a)*v*.4-60,0,0,1.4);
        }
    }
    tick(dt) {
        this.slow=max(0,this.slow-dt);
        this.freeze=max(0,this.freeze-dt);
        this.red=max(0,this.red-dt);
        this.kick=max(0,this.kick-dt*10);
        this.shake*=Math.exp(-dt*11);
        const step=this.freeze ? 0 : dt*(this.slow ? .19 : 1);
        for (const f of this.pool) {
            if (f.life<=0) continue;
            f.x+=f.vx*step;
            f.y+=f.vy*step;
            f.vy+=f.gravity*step;
            f.life-=step;
        }
        return step;
    }
    draw(put) {
        for (const f of this.pool) {
            if (f.life<=0) continue;
            const t=1-f.life/f.initial;
            const w=f.w*(f.grow ? 1+f.grow*t : 1-t*t);
            put(f.name,f.x,f.y,w,t*f.spin,(1-t)*(f.name==='smoke' ? .38 : 1.15));
        }
    }
}
