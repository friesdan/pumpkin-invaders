import { STORAGE_KEYS } from './constants.js';

/**
 * Self-contained Web Audio procedural synthesizer & Halloween arcade music sequencer.
 * Zero external audio files. Strictly unlocked on first user gesture for iOS Safari.
 */
export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.noiseBuffer = null;
        this.muted = false;
        this.unlocked = false;

        this.musicMode = 'none'; // 'none' | 'wave' | 'boss'
        this.bossTheme = 0;
        this.stepIndex = 0;
        this.nextNoteTime = 0;
        this.schedulerId = null;
        this.tempo = 132;

        // Continuous laser sizzle node
        this.laserOsc = null;
        this.laserFilter = null;
        this.laserGain = null;
        this.laserActive = false;

        try {
            this.muted = localStorage.getItem(STORAGE_KEYS.MUTED) === '1';
        } catch {
            this.muted = false;
        }
    }

    ensureContext() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            this.ctx = new AudioCtx();

            this.compressor = this.ctx.createDynamicsCompressor();
            this.compressor.threshold.value = -14;
            this.compressor.knee.value = 18;
            this.compressor.ratio.value = 6;
            this.compressor.attack.value = 0.004;
            this.compressor.release.value = 0.16;
            this.compressor.connect(this.ctx.destination);

            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : 0.82;
            this.masterGain.connect(this.compressor);

            this.musicGain = this.ctx.createGain();
            this.musicGain.gain.value = 0.28;
            this.musicGain.connect(this.masterGain);

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.value = 0.9;
            this.sfxGain.connect(this.masterGain);

            this.noiseBuffer = this._createNoiseBuffer(0.6);
        }
        return this.ctx;
    }

    _createNoiseBuffer(seconds) {
        const length = Math.floor(this.ctx.sampleRate * seconds);
        const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buf;
    }

    unlock() {
        const ctx = this.ensureContext();
        if (!ctx) return;
        if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
            ctx.resume().catch(() => {});
        }
        if (!this.unlocked) {
            try {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                g.gain.value = 0.0001;
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(ctx.currentTime);
                osc.stop(ctx.currentTime + 0.015);
                this.unlocked = true;
            } catch {
                // ignore
            }
        }
    }

    setMuted(flag) {
        this.muted = Boolean(flag);
        try {
            localStorage.setItem(STORAGE_KEYS.MUTED, this.muted ? '1' : '0');
        } catch {
            // ignore storage errors
        }
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime, 0.02);
        }
        if (this.muted) {
            this.setLaserBuzz(false);
        }
    }

    toggleMute() {
        this.unlock();
        this.setMuted(!this.muted);
        return this.muted;
    }

    suspendForBackground() {
        this.setLaserBuzz(false);
        this.stopMusic();
        if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
        }
    }

    resumeFromPause() {
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
            this.ctx.resume().catch(() => {});
        }
    }

    // --- SOUND EFFECTS ---

    playShoot(isPierce = false) {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;

        if (isPierce) {
            // Ringing spectral cleaver slice
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(980, now);
            osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
            g.gain.setValueAtTime(0.14, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(now);
            osc.stop(now + 0.17);
            return;
        }

        // Crisp knife throw whoosh + metallic glint
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(760 + Math.random() * 80, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.075);
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.085);

        if (this.noiseBuffer) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.setValueAtTime(2600, now);
            const ng = this.ctx.createGain();
            ng.gain.setValueAtTime(0.055, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            src.connect(filter);
            filter.connect(ng);
            ng.connect(this.sfxGain);
            src.start(now);
            src.stop(now + 0.055);
        }
    }

    playCarveHit(stage = 1, combo = 0) {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const pitchBoost = Math.min(combo * 14, 240);

        // Hollow woody gourd thunk + bright carve crack
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        const base = stage >= 2 ? 320 : 250;
        osc.frequency.setValueAtTime(base + pitchBoost, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.085);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(950 + pitchBoost, now);
        filt.Q.value = 1.6;

        osc.connect(filt);
        filt.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.095);
    }

    playPumpkinBurst(isBig = false, combo = 0) {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;

        // Low resonant pop
        const sub = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(isBig ? 150 : 210, now);
        sub.frequency.exponentialRampToValueAtTime(42, now + (isBig ? 0.34 : 0.18));
        sg.gain.setValueAtTime(isBig ? 0.38 : 0.24, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + (isBig ? 0.36 : 0.19));
        sub.connect(sg);
        sg.connect(this.sfxGain);
        sub.start(now);
        sub.stop(now + (isBig ? 0.38 : 0.2));

        // Crunchy rind burst noise
        if (this.noiseBuffer) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filt = this.ctx.createBiquadFilter();
            filt.type = 'bandpass';
            filt.frequency.setValueAtTime(isBig ? 620 : 1100, now);
            filt.Q.value = 0.9;
            const ng = this.ctx.createGain();
            ng.gain.setValueAtTime(isBig ? 0.28 : 0.16, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + (isBig ? 0.32 : 0.14));
            src.connect(filt);
            filt.connect(ng);
            ng.connect(this.sfxGain);
            src.start(now);
            src.stop(now + (isBig ? 0.34 : 0.15));
        }

        // Sparkling combo chime
        const chime = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        chime.type = 'triangle';
        const scaleNotes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        const freq = scaleNotes[combo % scaleNotes.length];
        chime.frequency.setValueAtTime(freq, now + 0.02);
        chime.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.16);
        cg.gain.setValueAtTime(0.11, now + 0.02);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        chime.connect(cg);
        cg.connect(this.sfxGain);
        chime.start(now + 0.02);
        chime.stop(now + 0.19);
    }

    playPowerUp() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, now + i * 0.05);
            g.gain.setValueAtTime(0.18, now + i * 0.05);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.18);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(now + i * 0.05);
            osc.stop(now + i * 0.05 + 0.19);
        });
    }

    playShieldHit(low = false) {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(low ? 220 : 340, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playShipLost() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [440, 392, 349.23, 293.66];
        notes.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(f, now + i * 0.14);
            osc.frequency.exponentialRampToValueAtTime(f * 0.86, now + i * 0.14 + 0.14);
            g.gain.setValueAtTime(0.2, now + i * 0.14);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.16);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(now + i * 0.14);
            osc.stop(now + i * 0.14 + 0.17);
        });
    }

    playBossIntro() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        // Dramatic spooky minor organ chord swell
        const chord = [146.83, 174.61, 220.0, 277.18]; // D minor + dim tension
        chord.forEach((f) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(f, now);
            const filt = this.ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.setValueAtTime(900, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.11, now + 0.12);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
            osc.connect(filt);
            filt.connect(g);
            g.connect(this.sfxGain);
            osc.start(now);
            osc.stop(now + 1.0);
        });
    }

    playBossDefeat() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        // Slow-mo sub drop
        const boom = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(160, now);
        boom.frequency.exponentialRampToValueAtTime(32, now + 0.9);
        bg.gain.setValueAtTime(0.45, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        boom.connect(bg);
        bg.connect(this.sfxGain);
        boom.start(now);
        boom.stop(now + 1.0);

        // Victorious arcade fanfare
        const fanfare = [587.33, 659.25, 783.99, 880, 1174.66];
        fanfare.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            const t = now + 0.35 + i * 0.09;
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.2, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(t);
            osc.stop(t + 0.34);
        });
    }

    playWaveClear() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [440, 554.37, 659.25, 880];
        notes.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            const t = now + i * 0.08;
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.18, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(t);
            osc.stop(t + 0.26);
        });
    }

    playWitchChime() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(1120, now + 0.28);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.34);
    }

    playBossTeleport() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(720, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(940, now + 0.26);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.29);
    }

    playCyberCharge(firing = false) {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        if (firing) {
            osc.frequency.setValueAtTime(280, now);
            osc.frequency.exponentialRampToValueAtTime(68, now + 0.34);
            g.gain.setValueAtTime(0.24, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        } else {
            osc.frequency.setValueAtTime(260, now);
            osc.frequency.exponentialRampToValueAtTime(860, now + 0.55);
            g.gain.setValueAtTime(0.09, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        }
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1600, now);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + (firing ? 0.38 : 0.6));
    }

    playComboMilestone() {
        if (this.muted || !this.unlocked || !this.ctx) return;
        const now = this.ctx.currentTime;
        [587.33, 880, 1174.66].forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, now + i * 0.04);
            g.gain.setValueAtTime(0.14, now + i * 0.04);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.22);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(now + i * 0.04);
            osc.stop(now + i * 0.04 + 0.23);
        });
    }

    setLaserBuzz(active, sizzling = false) {
        if (!this.ctx || !this.unlocked || this.muted) {
            active = false;
        }
        if (active && !this.laserActive) {
            this.laserOsc = this.ctx.createOscillator();
            this.laserFilter = this.ctx.createBiquadFilter();
            this.laserGain = this.ctx.createGain();
            this.laserOsc.type = 'sawtooth';
            this.laserOsc.frequency.value = 115;
            this.laserFilter.type = 'bandpass';
            this.laserFilter.frequency.value = 640;
            this.laserFilter.Q.value = 2.0;
            this.laserGain.gain.value = 0.06;
            this.laserOsc.connect(this.laserFilter);
            this.laserFilter.connect(this.laserGain);
            this.laserGain.connect(this.sfxGain);
            this.laserOsc.start();
            this.laserActive = true;
        } else if (active && this.laserActive && this.laserOsc) {
            const now = this.ctx.currentTime;
            this.laserOsc.frequency.setTargetAtTime(sizzling ? 165 + Math.random() * 35 : 112, now, 0.03);
            this.laserGain.gain.setTargetAtTime(sizzling ? 0.09 : 0.045, now, 0.03);
        } else if (!active && this.laserActive) {
            try {
                this.laserOsc.stop();
                this.laserOsc.disconnect();
            } catch {
                // ignore
            }
            this.laserOsc = null;
            this.laserFilter = null;
            this.laserGain = null;
            this.laserActive = false;
        }
    }

    // --- PROCEDURAL HALLOWEEN ARCADE MUSIC ---

    startMusic(mode = 'wave', bossTheme = 0, level = 1) {
        if (!this.unlocked) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        const modeChanged = this.musicMode !== mode || this.bossTheme !== bossTheme;
        this.musicMode = mode;
        this.bossTheme = bossTheme;
        this.tempo = mode === 'boss' ? 148 : Math.min(128 + (level - 1) * 3, 152);
        if (modeChanged) this.stepIndex = 0;

        if (this.schedulerId) return;
        this.stepIndex = 0;
        this.nextNoteTime = ctx.currentTime + 0.06;
        this.schedulerId = setInterval(() => this._scheduleStep(), 45);
    }

    stopMusic() {
        if (this.schedulerId) {
            clearInterval(this.schedulerId);
            this.schedulerId = null;
        }
        this.musicMode = 'none';
    }

    _scheduleStep() {
        if (!this.ctx || this.musicMode === 'none') return;
        if (this.ctx.state !== 'running') return;

        // Guard against catching up in a burst after Safari tab suspend/resume
        if (this.nextNoteTime < this.ctx.currentTime - 0.1) {
            this.nextNoteTime = this.ctx.currentTime + 0.04;
        }

        const stepSec = (60 / this.tempo) / 2; // eighth notes
        while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
            this._playMusicStep(this.stepIndex, this.nextNoteTime, stepSec);
            this.nextNoteTime += stepSec;
            this.stepIndex = (this.stepIndex + 1) % 32;
        }
    }

    _playMusicStep(step, time, dur) {
        if (this.muted) return;

        // D harmonic minor Halloween groove (D3=146.83, E3=164.81, F3=174.61, G3=196, A3=220, Bb3=233.08, C#4=277.18, D4=293.66)
        const waveBass = [
            146.83, 0, 146.83, 220, 174.61, 0, 164.81, 146.83,
            116.54, 0, 116.54, 174.61, 138.59, 0, 164.81, 220
        ];
        const waveLead = [
            587.33, 0, 698.46, 659.25, 587.33, 0, 554.37, 0,
            440.0, 587.33, 698.46, 880.0, 932.33, 880.0, 698.46, 554.37
        ];

        const bossBasses = [
            [146.83, 146.83, 220, 146.83, 174.61, 146.83, 138.59, 164.81],
            [130.81, 130.81, 196.0, 155.56, 174.61, 155.56, 123.47, 146.83],
            [164.81, 164.81, 246.94, 196.0, 220.0, 196.0, 155.56, 164.81],
            [110.0, 220.0, 110.0, 233.08, 110.0, 220.0, 164.81, 138.59]
        ];
        const bossLeads = [
            [587.33, 622.25, 587.33, 440, 554.37, 0, 587.33, 880],
            [523.25, 0, 622.25, 587.33, 523.25, 493.88, 523.25, 783.99],
            [659.25, 783.99, 739.99, 659.25, 622.25, 0, 659.25, 987.77],
            [440, 554.37, 659.25, 880, 932.33, 880, 659.25, 554.37]
        ];

        let bassFreq = 0;
        let leadFreq = 0;

        if (this.musicMode === 'boss') {
            const bi = this.bossTheme % bossBasses.length;
            bassFreq = bossBasses[bi][step % 8];
            leadFreq = step % 2 === 0 ? bossLeads[bi][(step >> 1) % 8] : 0;
        } else {
            bassFreq = waveBass[step % 16];
            leadFreq = waveLead[step % 16];
        }

        if (bassFreq > 0) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = this.musicMode === 'boss' ? 'sawtooth' : 'triangle';
            osc.frequency.setValueAtTime(bassFreq, time);

            const filt = this.ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.setValueAtTime(this.musicMode === 'boss' ? 750 : 520, time);

            g.gain.setValueAtTime(this.musicMode === 'boss' ? 0.28 : 0.24, time);
            g.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.92);

            osc.connect(filt);
            filt.connect(g);
            g.connect(this.musicGain);
            osc.start(time);
            osc.stop(time + dur * 0.95);
        }

        if (leadFreq > 0) {
            // Spooky harpsichord-like pluck
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(leadFreq, time);

            const filt = this.ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.setValueAtTime(2200, time);
            filt.frequency.exponentialRampToValueAtTime(600, time + dur * 0.85);

            g.gain.setValueAtTime(0.11, time);
            g.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.88);

            osc.connect(filt);
            filt.connect(g);
            g.connect(this.musicGain);
            osc.start(time);
            osc.stop(time + dur * 0.9);
        }

        // Subtle arcade kick drum pulse on beats 1 & 3
        if (step % 4 === 0) {
            const kick = this.ctx.createOscillator();
            const kg = this.ctx.createGain();
            kick.type = 'sine';
            kick.frequency.setValueAtTime(118, time);
            kick.frequency.exponentialRampToValueAtTime(42, time + 0.09);
            kg.gain.setValueAtTime(this.musicMode === 'boss' ? 0.28 : 0.2, time);
            kg.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
            kick.connect(kg);
            kg.connect(this.musicGain);
            kick.start(time);
            kick.stop(time + 0.12);
        }

        // Crisp hi-hat pulse percussion on off-beats
        if (this.noiseBuffer && (step % 4 === 2 || (this.musicMode === 'boss' && step % 2 === 1))) {
            const src = this.ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            const filt = this.ctx.createBiquadFilter();
            filt.type = 'highpass';
            filt.frequency.setValueAtTime(4800, time);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.04, time);
            g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
            src.connect(filt);
            filt.connect(g);
            g.connect(this.musicGain);
            src.start(time);
            src.stop(time + 0.05);
        }
    }
}
