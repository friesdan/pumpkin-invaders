'use strict';

// Small procedural synth. All voices and the score are generated after a gesture.
window.RaidSound = (() => {
    let context = null;
    let master;
    let music;
    let effects;
    let noiseBuffer;
    let muted = false;
    let playing = false;
    let step = 0;
    let nextBeat = 0;
    let lastEffect = -1;
    let bossTheme = false;
    const notes = [50, 46, 53, 48];
    const bassPattern = [0, null, null, 0, 7, null, 0, null, 12, null, 7, null, 3, null, 7, null];
    const bellPattern = [12, null, 19, null, null, 15, null, 17, 12, null, null, 22, null, 19, 15, null];
    const midi = note => 440 * Math.pow(2, (note - 69) / 12);

    function unlock(silent) {
        muted = silent;
        if (!context) {
            const Audio = window.AudioContext || window.webkitAudioContext;
            if (!Audio) return;
            try {
                context = new Audio();
                master = context.createGain();
                master.gain.value = muted ? 0 : .58;
                // Keep overlapping chains and boss explosions punchy without clipping.
                if (typeof context.createDynamicsCompressor === 'function') {
                    const limiter = context.createDynamicsCompressor();
                    limiter.threshold.value = -12;
                    limiter.knee.value = 16;
                    limiter.ratio.value = 5;
                    limiter.attack.value = .003;
                    limiter.release.value = .15;
                    master.connect(limiter);
                    limiter.connect(context.destination);
                } else {
                    master.connect(context.destination);
                }
                music = context.createGain();
                effects = context.createGain();
                music.gain.value = .23;
                effects.gain.value = .76;
                music.connect(master);
                effects.connect(master);
                noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * .55), context.sampleRate);
                const samples = noiseBuffer.getChannelData(0);
                for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
            } catch {
                context = null;
                return;
            }
        }
        master.gain.setTargetAtTime(muted ? 0 : .58, context.currentTime, .015);
        if (context.state !== 'running') context.resume().catch(() => {});
    }

    function tone(start, end, length, type, volume, at, destination = effects, attack = .006) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, start), at);
        if (end !== start) osc.frequency.exponentialRampToValueAtTime(Math.max(20,end), at + length * .85);
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), at + Math.min(attack, length*.35));
        gain.gain.exponentialRampToValueAtTime(.0001, at + length);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(at);
        osc.stop(at + length + .015);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    }

    function noise(length, volume, frequency, at, destination = effects, kind='bandpass') {
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        source.buffer = noiseBuffer;
        filter.type = kind;
        filter.frequency.value = frequency;
        filter.Q.value = .8;
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume), at+.004);
        gain.gain.exponentialRampToValueAtTime(.0001, at+length);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(destination);
        source.start(at, Math.random()*.12);
        source.stop(at+length+.015);
        source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    }

    function bell(note, at, volume, destination = music, length = .32) {
        const f = midi(note);
        tone(f, f, length, 'sine', volume, at, destination, .008);
        tone(f*2.01, f*2.01, length*.65, 'sine', volume*.26, at, destination, .004);
        tone(f*3.02, f*3.02, length*.35, 'sine', volume*.10, at, destination, .004);
    }

    function effect(name, value = 0) {
        if (!context || context.state !== 'running' || muted) return;
        const at = context.currentTime;
        if ((name==='hit'||name==='carve') && at-lastEffect<.026) return;
        if (name==='hit'||name==='carve') lastEffect=at;
        switch (name) {
            case 'shot':
                tone(value ? 990 : 720, 140, .075, 'triangle', .075, at);
                noise(.045,.035,3400,at);
                break;
            case 'laser':
                tone(220,540,.12,'triangle',.075,at);
                tone(660,880,.10,'sine',.04,at);
                break;
            case 'hit':
                noise(.064,.07,1400,at);
                tone(160,80,.06,'triangle',.06,at);
                break;
            case 'carve':
                noise(.085,.13,2500,at);
                bell(value===1?76:81,at,.18,effects,.16);
                break;
            case 'burst':
                noise(.22,.19,900,at,effects,'lowpass');
                tone(115,42,.23,'triangle',.17,at);
                bell(67+Math.min(value,8),at+.025,.13,effects,.25);
                break;
            case 'graze':
                bell(88,at,.075,effects,.15);
                break;
            case 'enemy':
                tone(220,100,.17,'square',.035,at);
                tone(117,95,.22,'sine',.10,at);
                break;
            case 'hurt':
                noise(.21,.13,500,at,effects,'lowpass');
                tone(110,42,.24,'sawtooth',.12,at);
                tone(420,95,.18,'triangle',.10,at);
                break;
            case 'power':
                [72,79,84,88].forEach((note,i)=>bell(note,at+i*.057,.19,effects,.3));
                break;
            case 'wave':
                [62,69,74].forEach((note,i)=>bell(note,at+i*.095,.12,effects,.4));
                break;
            case 'boss':
                tone(65,42,.5,'triangle',.20,at);
                [57,56,50].forEach((note,i)=>bell(note,at+.12+i*.17,.18,effects,.45));
                break;
            case 'defeat':
                noise(.45,.25,600,at,effects,'lowpass');
                tone(100,29,.5,'triangle',.22,at);
                [62,65,69,74,81].forEach((note,i)=>bell(note,at+.2+i*.085,.19,effects,.5));
                break;
            case 'over':
                [69,65,62,50].forEach((note,i)=>bell(note,at+i*.21,.14,effects,.55));
                break;
        }
    }

    function rhythm(at, isBoss, wave) {
        const beat = step % 16;
        const bar = Math.floor(step / 16) % 4;
        const root = notes[bar];
        const bass = bassPattern[beat];
        if (bass !== null) {
            const f = midi(root - 12 + bass);
            tone(f,f*.998,.21,'triangle',.23,at,music,.022);
            tone(f*2,f*2,.13,'sine',.10,at,music,.01);
        }
        const note = bellPattern[beat];
        if (note !== null && (bar%2===0 || beat!==3)) {
            const pitch = root + note + (isBoss && beat===11 ? -1 : 0);
            bell(pitch,at + (beat%2)*.013,.15,music,.37);
        }
        if (beat === 0 || beat === 8 || (isBoss && beat === 10)) {
            tone(100,36,.14,'sine',.30,at,music,.005);
        }
        if (beat === 4 || beat === 12) noise(.105,.16,1200,at,music);
        if (beat % 2 === 0 || isBoss) noise(.035,.05,7200,at,music,'highpass');
        if (beat===0) {
            const third = bar===0||bar===2 ? 3 : 4;
            for(const interval of [0,third,7]) {
                const f=midi(root+interval+12);
                tone(f,f*1.002,1.6,'sine',.06,at,music,.15);
            }
        }
        if (isBoss && beat===6) {
            bell(root+25,at,.12,music,.21);
            bell(root+24,at+.12,.12,music,.2);
        }
        if(wave>=5 && beat===14) bell(root+24,at,.07,music,.15);
        step++;
    }

    function update(active, isBoss, wave) {
        if (!context || context.state !== 'running') return;
        if (!active || muted) {
            if (playing) music.gain.setTargetAtTime(.0001,context.currentTime,.035);
            playing = false;
            return;
        }
        const now = context.currentTime;
        if (!playing || bossTheme !== isBoss) {
            step = 0;
            nextBeat = now+.025;
            playing = true;
            bossTheme = isBoss;
            music.gain.setTargetAtTime(.23,now,.08);
        }
        if (nextBeat < now-.18) nextBeat = now+.025;
        const interval = 60/(isBoss ? 132 : 112)/4;
        while (nextBeat < now+.11) {
            rhythm(nextBeat,isBoss,wave);
            nextBeat += interval;
        }
    }

    return { unlock, effect, update };
})();
