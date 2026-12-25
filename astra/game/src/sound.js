// A little clockwork band. All timing and pitch slides run on the audio clock.
const hz = n => 440 * 2 ** ((n-69)/12);
const BASS = [38,38,34,33,38,41,43,33];
const BELLS = [74,81,77,76, 74,70,69,73, 74,77,81,84, 82,79,76,73];
const CHIME = [62,65,69,72,74,77,81,84];
export class Sound {
    constructor() {
        this.beat=0;
        this.next=0;
        this.paused=false;
        this.muted=false;
        try { this.muted=localStorage.getItem('moonblade.quiet')==='yes'; } catch {}
    }
    unlock() {
        try {
            if (!this.ctx) {
                const c=new (window.AudioContext || window.webkitAudioContext)();
                const out=c.createGain();
                out.gain.value=this.muted?0:.64;
                const limit=c.createDynamicsCompressor();
                limit.threshold.value=-14;
                limit.ratio.value=5;
                out.connect(limit).connect(c.destination);
                const noise=c.createBuffer(1,Math.ceil(c.sampleRate*.46),c.sampleRate);
                const wave=noise.getChannelData(0);
                for (let i=0;i<wave.length;i++) wave[i]=Math.random()*2-1;
                this.noise=noise;
                this.out=out;
                this.ctx=c;
            }
            if (this.ctx.state!=='running') this.ctx.resume().catch(()=>{});
        } catch { /* Silent play is still available. */ }
    }
    volume(paused) {
        this.paused=paused;
        if (!this.ctx) return;
        this.out.gain.setTargetAtTime(this.muted||paused?0:.64,this.ctx.currentTime,.009);
    }
    toggle() {
        this.unlock();
        this.muted=!this.muted;
        try { localStorage.setItem('moonblade.quiet',this.muted?'yes':'no'); } catch {}
        this.volume(this.paused);
        if (!this.muted) this.cue('catch');
    }
    note(type,f,end,t,duration,gain,attack=.004) {
        const c=this.ctx;
        const env=c.createGain();
        const hiss=type==='noise';
        const source=hiss?c.createBufferSource():c.createOscillator();
        let pitch;
        if (hiss) {
            source.buffer=this.noise;
            const filter=c.createBiquadFilter();
            filter.type='bandpass';
            pitch=filter.frequency;
            source.connect(filter).connect(env);
        } else {
            source.type=type;
            pitch=source.frequency;
            source.connect(env);
        }
        pitch.setValueAtTime(f,t);
        pitch.exponentialRampToValueAtTime(end,t+duration);
        env.gain.setValueAtTime(.0001,t);
        env.gain.exponentialRampToValueAtTime(gain,t+attack);
        env.gain.exponentialRampToValueAtTime(.0001,t+duration);
        env.connect(this.out);
        source.start(t);
        source.stop(t+duration+.005);
    }
    tick(run) {
        if (!this.ctx || this.muted || this.paused || run.clear) return;
        const time=this.ctx.currentTime;
        if (this.next<time-.04) this.next=time+.01;
        while (this.next<time+.09) {
            const t=this.next, b=this.beat++, k=b%8;
            const bass=hz(BASS[(b>>3)%8]);
            const boss=run.kind>=0;
            const beat=boss ? .12 : .15;
            if (k===0 || k===5 || (boss && k===3)) {
                const f=k===5 ? bass*1.5 : bass;
                this.note('triangle',f,f,t,.39,.146);
                this.note('sine',116,42,t,.17,.15);
            }
            if (k%4===2) this.note('noise',3800,1500,t,.075,.042);
            if (k===4) this.note('noise',1800,340,t,.17,.069);
            if (k===0 || k===3 || k===6 || (boss && k===7)) {
                const i=((b>>3)*2+(k===0?0:1))%16;
                const f=hz(BELLS[i]+(boss ? [0,-12,12][run.kind]:0));
                this.note('sine',2*f,f*1.996,t,.2,.029);
                this.note('triangle',f,f*.992,t,.45,.059,.008);
                this.note('sine',f,f,t+beat*1.5,.32,.024);
            }
            this.next+=beat;
        }
    }
    cue(name,value) {
        if (!this.ctx || this.muted || this.paused) return;
        const t=this.ctx.currentTime;
        const tone=(wave,f,end,d,v,delay=0)=>this.note(wave,f,end,t+delay,d,v);
        const bells=(notes,interval=.074)=>notes.forEach((n,i)=>tone('triangle',hz(n),hz(n),.37,.13,i*interval));
        switch(name) {
            case 'shot':
                tone('triangle',840,210,.094,.075);
                tone('noise',5200,800,.063,.054);
                break;
            case 'laser':
                tone('sine',730,381,.105,.048);
                break;
            case 'cut':
                tone('noise',2400,430,.115,.16);
                tone('sine',value%2?353:510,148,.126,.155);
                break;
            case 'burst':
                tone('noise',1100,160,.245,.24);
                tone('sine',197,39,.26,.25);
                bells([CHIME[(value-1)%8]]);
                break;
            case 'throw':
                this.note('noise',400,5800,t,.38,.21,.085);
                tone('sine',120,780,.36,.106);
                break;
            case 'catch': tone('sine',865,430,.21,.11); break;
            case 'ready': bells([81,86]); break;
            case 'pickup': bells([74,77,81,86],.052); break;
            case 'hex':
                this.note('sine',220,880,t,.95,.09,.72);
                tone('noise',3700,120,.23,.14,.98);
                break;
            case 'hurt':
                tone('noise',3000,220,.4,.18);
                tone('sawtooth',174,49,.38,.095);
                break;
            case 'boom':
                for (let i=0;i<4;i++) {
                    tone('noise',2300,160,.45,.3,i*.132);
                    tone('sine',135,31,.7,.26,i*.132);
                }
                break;
            case 'wave': bells([50,57,62]); break;
            case 'clear': bells([62,69,74,77,81,86],.108); break;
            case 'over': bells([74,69,65,61,50],.155); break;
        }
    }
}
