import * as THREE from 'three';
import {
    WORLD,
    PLAYER,
    WEAPONS,
    ENEMIES,
    POWERUP_INFO,
    POWERUP_TYPES,
    BOSS_ROSTER,
    STORAGE_KEYS
} from './constants.js';
import { SoundEngine } from './audio.js';
import { createCarvedFaceAtlas } from './textures.js';
import { GameScene, hasWebGLSupport } from './scene.js';
import {
    createBatShipMesh,
    InstancedPumpkinPool,
    BossMeshController,
    KnifePoolRenderer,
    EnemyShotRenderer,
    EffectsSystem,
    LaserBeamPool,
    PowerUpRenderer,
    createWitchMesh
} from './entities.js';

class PumpkinInvadersGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.hud = {
            titleOverlay: document.getElementById('titleOverlay'),
            pauseOverlay: document.getElementById('pauseOverlay'),
            gameOverOverlay: document.getElementById('gameOverOverlay'),
            hudBar: document.getElementById('hudBar'),
            scoreVal: document.getElementById('scoreVal'),
            levelVal: document.getElementById('levelVal'),
            livesVal: document.getElementById('livesVal'),
            bestVal: document.getElementById('bestVal'),
            titleBest: document.getElementById('titleBest'),
            shieldFill: document.getElementById('shieldFill'),
            powerBar: document.getElementById('powerBar'),
            bossHud: document.getElementById('bossHud'),
            bossName: document.getElementById('bossName'),
            bossSub: document.getElementById('bossSub'),
            bossFill: document.getElementById('bossFill'),
            comboToast: document.getElementById('comboToast'),
            banner: document.getElementById('banner'),
            bannerTitle: document.getElementById('bannerTitle'),
            bannerSub: document.getElementById('bannerSub'),
            finalScore: document.getElementById('finalScore'),
            finalLevel: document.getElementById('finalLevel'),
            finalBest: document.getElementById('finalBest'),
            newBestBadge: document.getElementById('newBestBadge'),
            muteBtn: document.getElementById('muteBtn'),
            pauseBtn: document.getElementById('pauseBtn'),
            thumbHint: document.getElementById('thumbHint'),
            damageVignette: document.getElementById('damageVignette'),
            floatLayer: document.getElementById('floatLayer')
        };

        // Pre-allocate pooled 3D-projected floating score/carve popups (zero GC!)
        this._projVec = new THREE.Vector3();
        this.floatPopups = [];
        for (let i = 0; i < 14; i++) {
            const el = document.createElement('div');
            el.className = 'float-pop hidden';
            this.hud.floatLayer.appendChild(el);
            this.floatPopups.push({
                el,
                active: false,
                x: 0,
                y: 0,
                z: 0,
                life: 0,
                maxLife: 0.72
            });
        }
        this._floatCursor = 0;
        this.damageFlash = 0;

        this.sound = new SoundEngine();
        this._syncMuteIcon();

        this.bestScore = this._loadBestScore();
        this.hud.titleBest.textContent = this.bestScore.toLocaleString();
        this.hud.bestVal.textContent = this.bestScore.toLocaleString();

        // Build 3D scene & entity renderers
        this.gameScene = new GameScene(this.canvas);
        this.faceAtlas = createCarvedFaceAtlas();

        this.playerMesh = createBatShipMesh(false, this.gameScene.glowTexture);
        this.playerMesh.position.set(0, WORLD.FLIGHT_Y, WORLD.PLAYER_Z);
        this.gameScene.scene.add(this.playerMesh);

        this.cloneMeshes = [];
        for (let i = 0; i < 4; i++) {
            const cm = createBatShipMesh(true);
            cm.visible = false;
            this.gameScene.scene.add(cm);
            this.cloneMeshes.push(cm);
        }

        this.pumpkinPool = new InstancedPumpkinPool(this.gameScene.scene, this.faceAtlas, 64);
        this.bossCtrl = new BossMeshController(this.gameScene.scene, this.faceAtlas);
        this.knifePool = new KnifePoolRenderer(this.gameScene.scene, 100);
        this.enemyShotRenderer = new EnemyShotRenderer(this.gameScene.scene, 90);
        this.effects = new EffectsSystem(this.gameScene.scene, this.gameScene.glowTexture);
        this.laserPool = new LaserBeamPool(this.gameScene.scene);
        this.powerUpRenderer = new PowerUpRenderer(this.gameScene.scene);
        this.witchMesh = createWitchMesh();
        this.gameScene.scene.add(this.witchMesh);

        // Pre-allocate object pools for zero-GC gameplay
        this.bullets = Array.from({ length: 100 }, () => ({
            active: false,
            x: 0,
            z: 0,
            vz: -WEAPONS.KNIFE_SPEED,
            pierce: false,
            spin: 0,
            hitIds: null
        }));
        this.enemyShots = Array.from({ length: 90 }, () => ({
            active: false,
            x: 0,
            z: 0,
            vx: 0,
            vz: 0,
            homing: 0,
            radius: 0.25,
            damage: ENEMIES.GRENADE_DAMAGE,
            colorHex: 0xff7700,
            shootable: false
        }));
        this.powerUps = Array.from({ length: 16 }, () => ({
            active: false,
            type: 'shield',
            x: 0,
            z: 0
        }));

        // Core state
        this.state = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
        this.score = 0;
        this.lives = PLAYER.START_LIVES;
        this.shield = PLAYER.MAX_SHIELD;
        this.level = 1;
        this.combo = 0;
        this.comboTimer = 0;
        this.killsThisLevel = 0;
        this.earlyDropGiven = false;

        this.player = {
            x: 0,
            vx: 0,
            bank: 0,
            fireCooldown: 0,
            invulnTimer: 0,
            respawnTimer: 0,
            shieldHitFlash: 0,
            recoil: 0,
            muzzleFlash: 0
        };

        this.powers = {
            laser: 0,
            autoshoot: 0,
            pierce: 0
        };
        this.clones = []; // { x, z, timer, offsetX }

        this.pumpkins = [];
        this.pumpkinDir = 1;
        this.pumpkinSpeed = 1.3;
        this.nextPumpkinUid = 1;

        this.boss = null;
        this.bossDyingTimer = 0;
        this.bossBurstTick = 0;
        this.slowMoFactor = 1.0;

        this.witch = {
            active: false,
            x: 0,
            z: -10.8,
            dir: 1,
            cooldown: 14
        };

        this.waveTransitionTimer = 0;
        this.bannerTimer = 0;
        this.hitStopTimer = 0;
        this.elapsed = 0;
        this.lastFrameTs = 0;
        this._hasDragged = false;

        // Input state (multi-touch safe!)
        this.keys = { left: false, right: false, shoot: false };
        this.activePointers = new Map();
        this.pointer = {
            activeId: null,
            lastClientX: 0,
            firing: false
        };

        // Showcase pumpkins for live title screen
        this._spawnTitleShowcase();

        this._bindEvents();
        this._rafLoop = this._rafLoop.bind(this);
        requestAnimationFrame(this._rafLoop);
    }

    _loadBestScore() {
        try {
            const v = parseInt(localStorage.getItem(STORAGE_KEYS.BEST_SCORE) || '0', 10);
            return Number.isFinite(v) && v > 0 ? v : 0;
        } catch {
            return 0;
        }
    }

    _saveBestScore(val) {
        try {
            localStorage.setItem(STORAGE_KEYS.BEST_SCORE, String(val));
        } catch {
            // ignore private mode errors
        }
    }

    _spawnTitleShowcase() {
        this.pumpkins = [];
        const coords = [
            [-3.6, -5.8, 0, 1.0],
            [0, -4.6, 2, 1.38],
            [3.6, -5.8, 1, 1.0],
            [-1.9, -7.8, 1, 0.95],
            [1.9, -7.8, 2, 0.95]
        ];
        coords.forEach(([x, z, stage, sc], i) => {
            this.pumpkins.push({
                uid: this.nextPumpkinUid++,
                x,
                z,
                hp: 3,
                maxHp: 3,
                carveStage: stage,
                faceStyle: i % 3,
                isMiniBoss: false,
                canShoot: false,
                shootTimer: 99,
                alive: true,
                colorHex: 0xff6a10,
                baseScale: sc,
                scale: sc,
                hitFlash: 0,
                recoil: 0,
                phase: i * 1.3
            });
        });
    }

    _bindEvents() {
        window.addEventListener('resize', () => this.gameScene.resize());
        window.addEventListener('orientationchange', () => {
            setTimeout(() => this.gameScene.resize(), 120);
        });

        // Prevent iOS Safari bounce, double-tap zoom, and pull-to-refresh on canvas
        this.canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
        this.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
        this.canvas.addEventListener('gesturestart', (e) => e.preventDefault());

        // Single unified Pointer Events for touch + mouse drag (multi-touch safe, never fires twice!)
        this.canvas.addEventListener('pointerdown', (e) => {
            if (this.state !== 'playing') return;
            this.sound.unlock();
            this.activePointers.set(e.pointerId, e.clientX);
            if (this.pointer.activeId === null) {
                this.pointer.activeId = e.pointerId;
                this.pointer.lastClientX = e.clientX;
                try {
                    this.canvas.setPointerCapture(e.pointerId);
                } catch {
                    // ignore
                }
            }
            this.pointer.firing = true;
            // Crisp immediate shot on tap
            if (this.player.fireCooldown <= 0.05) {
                this._tryFireWeapons();
            }
        });

        this.canvas.addEventListener('pointermove', (e) => {
            if (this.state !== 'playing') return;
            if (this.activePointers.has(e.pointerId)) {
                this.activePointers.set(e.pointerId, e.clientX);
            }
            if (e.pointerId !== this.pointer.activeId) return;
            const dxPx = e.clientX - this.pointer.lastClientX;
            this.pointer.lastClientX = e.clientX;

            const screenW = Math.max(window.innerWidth, 320);
            const worldSpan = WORLD.PLAY_MAX_X - WORLD.PLAY_MIN_X;
            // Responsive 1.28x thumb sensitivity so one thumb crosses the whole field effortlessly
            const sensitivity = worldSpan * 1.28 / Math.min(screenW, 520);
            const deltaWorld = dxPx * sensitivity;

            if (Math.abs(dxPx) > 1.5 && !this._hasDragged) {
                this._hasDragged = true;
                this.hud.thumbHint.classList.add('hidden');
            }

            const prevX = this.player.x;
            this.player.x = THREE.MathUtils.clamp(
                this.player.x + deltaWorld,
                WORLD.PLAY_MIN_X,
                WORLD.PLAY_MAX_X
            );
            this.player.vx = (this.player.x - prevX) * 45;
        });

        const endPointer = (e) => {
            this.activePointers.delete(e.pointerId);
            if (e.pointerId === this.pointer.activeId) {
                // Gracefully promote another active finger if one is still touching
                const next = this.activePointers.entries().next();
                if (!next.done) {
                    this.pointer.activeId = next.value[0];
                    this.pointer.lastClientX = next.value[1];
                    this.pointer.firing = true;
                } else {
                    this.pointer.activeId = null;
                    this.pointer.firing = false;
                }
            } else if (this.activePointers.size === 0) {
                this.pointer.firing = false;
            }
        };
        this.canvas.addEventListener('pointerup', endPointer);
        this.canvas.addEventListener('pointercancel', endPointer);

        // Keyboard controls (Desktop)
        window.addEventListener('keydown', (e) => {
            if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
                this.keys.left = true;
            } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
                this.keys.right = true;
            } else if (e.code === 'Space') {
                e.preventDefault();
                this.sound.unlock();
                this.keys.shoot = true;
                if (this.state === 'title') {
                    this.startNewGame();
                } else if (this.state === 'playing' && this.player.fireCooldown <= 0.04) {
                    this._tryFireWeapons();
                }
            } else if (e.code === 'KeyP' || e.code === 'Escape') {
                if (this.state === 'playing' || this.state === 'paused') {
                    this.togglePause();
                }
            } else if (e.code === 'KeyM') {
                this.sound.toggleMute();
                this._syncMuteIcon();
            } else if (e.code === 'Enter') {
                this.sound.unlock();
                if (this.state === 'title' || this.state === 'gameover') {
                    this.startNewGame();
                } else if (this.state === 'paused') {
                    this.togglePause();
                }
            }
        });

        window.addEventListener('keyup', (e) => {
            if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
            if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
            if (e.code === 'Space') this.keys.shoot = false;
        });

        // UI Button handlers
        document.getElementById('playBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.sound.unlock();
            this.startNewGame();
        });
        document.getElementById('resumeBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.sound.unlock();
            this.togglePause();
        });
        document.getElementById('restartPauseBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.sound.unlock();
            this.startNewGame();
        });
        document.getElementById('restartOverBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            this.sound.unlock();
            this.startNewGame();
        });
        this.hud.pauseBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.state === 'playing' || this.state === 'paused') {
                this.togglePause();
            }
        });
        this.hud.muteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.sound.toggleMute();
            this._syncMuteIcon();
        });

        // Auto-pause cleanly when iPhone locks or switches apps
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (this.state === 'playing') {
                    this.setPaused(true);
                }
                this.sound.suspendForBackground();
            }
        });
    }

    _syncMuteIcon() {
        this.hud.muteBtn.textContent = this.sound.muted ? '🔇' : '🔊';
        this.hud.muteBtn.setAttribute('aria-label', this.sound.muted ? 'Unmute sound' : 'Mute sound');
    }

    startNewGame() {
        parent.postMessage({ type: 'pumpkin-start' }, location.origin); // [site scores]
        this.sound.unlock();
        this.state = 'playing';
        this.score = 0;
        this.lives = PLAYER.START_LIVES;
        this.shield = PLAYER.MAX_SHIELD;
        this.level = 1;
        this.combo = 0;
        this.comboTimer = 0;
        this.slowMoFactor = 1.0;
        this.bossDyingTimer = 0;
        this.waveTransitionTimer = 0;
        this.hitStopTimer = 0;

        this.player.x = 0;
        this.player.vx = 0;
        this.player.bank = 0;
        this.player.fireCooldown = 0;
        this.player.invulnTimer = 1.2;
        this.player.respawnTimer = 0;
        this.player.shieldHitFlash = 0;
        this.player.recoil = 0;
        this.player.muzzleFlash = 0;
        this.damageFlash = 0;
        this.activePointers.clear();
        this.pointer.activeId = null;
        this.pointer.firing = false;
        for (const fp of this.floatPopups) {
            fp.active = false;
            fp.el.classList.add('hidden');
        }

        this.powers.laser = 0;
        this.powers.autoshoot = 0;
        this.powers.pierce = 0;
        this.clones = [];
        this.boss = null;
        this.bossCtrl.group.visible = false;
        this.witch.active = false;
        this.witch.cooldown = 16;
        this.witchMesh.visible = false;

        this._clearProjectiles();
        this.laserPool.sync([], 0);
        this.gameScene.setBossAtmosphere(null);

        this.hud.pauseBtn.textContent = '❚❚';
        this.hud.comboToast.classList.add('hidden');
        this.hud.titleOverlay.classList.add('hidden');
        this.hud.pauseOverlay.classList.add('hidden');
        this.hud.gameOverOverlay.classList.add('hidden');
        this.hud.hudBar.classList.remove('hidden');
        this.hud.bossHud.classList.add('hidden');
        if (!this._hasDragged) {
            this.hud.thumbHint.classList.remove('hidden');
        }

        this._startLevel(1);
        this._updateHud();
    }

    togglePause() {
        if (this.state === 'playing') {
            this.setPaused(true);
        } else if (this.state === 'paused') {
            this.setPaused(false);
        }
    }

    setPaused(flag) {
        if (flag && this.state === 'playing') {
            this.state = 'paused';
            this.activePointers.clear();
            this.pointer.activeId = null;
            this.pointer.firing = false;
            this.sound.setLaserBuzz(false);
            this.sound.stopMusic();
            this.hud.pauseOverlay.classList.remove('hidden');
            this.hud.pauseBtn.textContent = '▶';
        } else if (!flag && this.state === 'paused') {
            this.state = 'playing';
            this.hud.pauseOverlay.classList.add('hidden');
            this.hud.pauseBtn.textContent = '❚❚';
            this.sound.resumeFromPause();
            if (this.boss && this.boss.alive) {
                this.sound.startMusic('boss', this.boss.config.musicTheme, this.level);
            } else {
                this.sound.startMusic('wave', 0, this.level);
            }
        }
    }

    _clearProjectiles() {
        for (const b of this.bullets) b.active = false;
        for (const s of this.enemyShots) s.active = false;
        for (const p of this.powerUps) p.active = false;
    }

    _showBanner(title, sub = '', duration = 1.8) {
        this.hud.bannerTitle.textContent = title;
        this.hud.bannerSub.textContent = sub;
        this.hud.banner.classList.remove('hidden');
        this.bannerTimer = duration;
    }

    _startLevel(levelNum) {
        this.level = levelNum;
        this.killsThisLevel = 0;
        this.earlyDropGiven = false;
        this._clearProjectiles();

        // Every 3rd level (3, 6, 9, 12...) is a distinct Big Boss encounter!
        if (levelNum % 3 === 0) {
            this.pumpkins = [];
            const bossIdx = Math.floor(levelNum / 3) - 1;
            const cfg = BOSS_ROSTER[bossIdx % BOSS_ROSTER.length];
            const cycle = Math.floor(bossIdx / BOSS_ROSTER.length);
            const maxHp = Math.round(cfg.baseHp * (1 + cycle * 0.45));

            this.boss = {
                config: cfg,
                x: 0,
                z: -14.5,
                targetZ: -6.8,
                vx: cfg.speed * (1 + cycle * 0.14),
                hp: maxHp,
                maxHp,
                damage: 0,
                alive: true,
                baseScale: cfg.scale,
                radius: 0.85 * cfg.scale,
                hitFlash: 0,
                recoil: 0,
                shootTimer: 1.5,
                specialTimer: 4.5,
                blinkTimer: 0,
                beamCharge: 0,
                beamFiring: 0,
                beamTargetX: 0,
                beamDealtDamage: false
            };

            this.bossCtrl.configure(cfg);
            this.gameScene.setBossAtmosphere(cfg.color);
            this.hud.bossName.textContent = cfg.name;
            this.hud.bossSub.textContent = cfg.subtitle;
            this.hud.bossFill.style.width = '100%';
            this.hud.bossHud.classList.remove('hidden');

            this._showBanner(`BOSS: ${cfg.name}`, cfg.subtitle, 2.2);
            this.sound.playBossIntro();
            this.sound.startMusic('boss', cfg.musicTheme, levelNum);
            this.gameScene.triggerShake(0.45, 0.4);
            this._updateHud();
            return;
        }

        // Standard wave formation — easy & joyful on Level 1, ramping solidly by Level 5-6+
        this.boss = null;
        this.bossCtrl.group.visible = false;
        this.hud.bossHud.classList.add('hidden');
        this.gameScene.setBossAtmosphere(null);

        const rows = levelNum === 1 ? 3 : 4;
        const cols = levelNum === 1 ? 6 : (levelNum <= 4 ? 7 : 8);
        const spacingX = cols >= 8 ? 1.52 : 1.72;
        const spacingZ = 1.62;
        const startX = -((cols - 1) * spacingX) / 2;
        const startZ = WORLD.WAVE_START_Z;

        this.pumpkinDir = 1;
        this.pumpkinSpeed = Math.min(1.15 + (levelNum - 1) * 0.34, 4.2);

        // Mini-bosses appear starting Level 2
        const miniBossCount = levelNum === 1 ? 0 : (levelNum < 5 ? 1 : 2);
        const miniCols = new Set();
        while (miniCols.size < miniBossCount) {
            miniCols.add(Math.floor(Math.random() * cols));
        }

        const shooterChance = levelNum === 1 ? 0.14 : Math.min(0.2 + levelNum * 0.035, 0.44);

        this.pumpkins = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isMiniBoss = r === 1 && miniCols.has(c);
                const canShoot = !isMiniBoss && Math.random() < shooterChance;
                const maxHp = isMiniBoss ? ENEMIES.MINIBOSS_HP + Math.floor(levelNum / 3) * 2 : ENEMIES.REGULAR_HP;

                let colorHex = 0xff6e14;
                if (isMiniBoss) colorHex = 0xc824ff;
                else if (canShoot) colorHex = 0xff4018;

                this.pumpkins.push({
                    uid: this.nextPumpkinUid++,
                    x: startX + c * spacingX,
                    z: startZ + r * spacingZ - 4.2, // swoops in from the horizon mist!
                    targetDropOffset: 4.2,
                    hp: maxHp,
                    maxHp,
                    carveStage: 0,
                    faceStyle: Math.floor(Math.random() * 3),
                    isMiniBoss,
                    canShoot,
                    shootTimer: 1.4 + Math.random() * (levelNum === 1 ? 4.8 : 3.2),
                    alive: true,
                    colorHex,
                    baseScale: isMiniBoss ? 1.18 : 0.94,
                    scale: isMiniBoss ? 1.18 : 0.94,
                    hitFlash: 0,
                    recoil: 0,
                    phase: r * 0.9 + c * 0.6
                });
            }
        }

        const subtitle = levelNum === 1
            ? 'Carve them open!'
            : (levelNum % 3 === 2 ? 'Boss approaches next...' : 'The patch grows restless');
        this._showBanner(`WAVE ${levelNum}`, subtitle, 1.55);
        this.sound.startMusic('wave', 0, levelNum);
        this._updateHud();
    }

    _spawnBullet(x, z, isPierce) {
        for (const b of this.bullets) {
            if (!b.active) {
                b.active = true;
                b.x = x;
                b.z = z;
                b.vz = isPierce ? -WEAPONS.PIERCE_SPEED : -WEAPONS.KNIFE_SPEED;
                b.pierce = isPierce;
                b.spin = Math.random() * Math.PI * 2;
                b.hitIds = isPierce ? new Set() : null;
                return true;
            }
        }
        return false;
    }

    _spawnEnemyShot(x, z, vx, vz, opts = {}) {
        for (const s of this.enemyShots) {
            if (!s.active) {
                s.active = true;
                s.x = x;
                s.z = z;
                s.vx = vx;
                s.vz = vz;
                s.homing = opts.homing || 0;
                s.radius = opts.radius || 0.25;
                s.damage = opts.damage || ENEMIES.GRENADE_DAMAGE;
                s.colorHex = opts.colorHex || 0xff7a12;
                s.shootable = Boolean(opts.shootable);
                return;
            }
        }
    }

    _spawnPowerUp(x, z, forcedType = null) {
        for (const p of this.powerUps) {
            if (!p.active) {
                p.active = true;
                p.x = THREE.MathUtils.clamp(x, WORLD.PLAY_MIN_X + 0.6, WORLD.PLAY_MAX_X - 0.6);
                p.z = z;
                p.type = forcedType || POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
                return;
            }
        }
    }

    _tryFireWeapons() {
        if (this.player.respawnTimer > 0) return;

        const hasLaser = this.powers.laser > 0;
        const hasPierce = this.powers.pierce > 0;
        const hasAuto = this.powers.autoshoot > 0;

        this.player.fireCooldown = hasAuto ? PLAYER.AUTO_FIRE_COOLDOWN : PLAYER.BASE_FIRE_COOLDOWN;

        let fired = false;
        // Main ship fires knives unless Laser is active (or fires Pierce cleavers!)
        if (!hasLaser || hasPierce) {
            let allow = true;
            if (hasPierce) {
                let activePierce = 0;
                for (const b of this.bullets) if (b.active && b.pierce) activePierce++;
                if (activePierce >= WEAPONS.MAX_PIERCE_ACTIVE) allow = false;
            }
            if (allow) {
                if (hasAuto && !hasPierce) {
                    // Twin staggered blades during RAPID overdrive!
                    this._spawnBullet(this.player.x - 0.22, WORLD.PLAYER_Z - 0.6, false);
                    this._spawnBullet(this.player.x + 0.22, WORLD.PLAYER_Z - 0.6, false);
                } else {
                    this._spawnBullet(this.player.x, WORLD.PLAYER_Z - 0.65, hasPierce);
                }
                this.player.recoil = 0.7;
                fired = true;
            }
        }

        // Clones fire extra carving knives (unless firing lasers)
        for (let i = 0; i < this.clones.length; i++) {
            const c = this.clones[i];
            const cloneHasLaser = hasLaser && (i === 0 || i === this.clones.length - 1);
            if (!cloneHasLaser) {
                this._spawnBullet(c.x, c.z - 0.55, false);
                fired = true;
            }
        }

        if (fired) {
            this.player.muzzleFlash = 1.0;
            this.sound.playShoot(hasPierce);
        }
    }

    _spawnFloatText(x, z, text, color = '#ffd86b', big = false) {
        const fp = this.floatPopups[this._floatCursor];
        this._floatCursor = (this._floatCursor + 1) % this.floatPopups.length;
        fp.active = true;
        fp.x = x;
        fp.y = WORLD.FLIGHT_Y + 0.7;
        fp.z = z;
        fp.life = 0;
        fp.maxLife = big ? 0.92 : 0.68;
        fp.el.textContent = text;
        fp.el.style.color = color;
        fp.el.classList.toggle('big', big);
        fp.el.classList.remove('hidden');
    }

    _collectPowerUp(type) {
        this.sound.playPowerUp();
        this.effects.spawnRing(this.player.x, WORLD.PLAYER_Z, 0x7affc8, 2.6, 0.35);

        if (type === 'extralife') {
            this.lives = Math.min(this.lives + 1, 9);
            this._showBanner('+1 EXTRA LIFE!', this.lives === 9 ? '9 LIVES: CAT SPIRIT!' : 'Witch Blessing', 1.4);
            this._updateHud();
            return;
        }

        const info = POWERUP_INFO[type];
        if (!info) return;

        if (type === 'shield') {
            this.shield = Math.min(PLAYER.MAX_SHIELD, this.shield + 50);
            this.player.shieldHitFlash = 0.8;
            this._showBanner('SHIELD RESTORED', '+50 Energy', 1.1);
        } else if (type === 'clone') {
            if (this.clones.length < 4) {
                this.clones.push({ x: this.player.x, z: WORLD.PLAYER_Z + 0.35, timer: info.duration });
            } else {
                for (const c of this.clones) c.timer = info.duration;
            }
            this._showBanner('BAT CLONE!', `${this.clones.length} Wingmen Active`, 1.1);
        } else if (type === 'laser') {
            this.powers.laser = info.duration;
            this._showBanner('LASER BEAM!', 'Melting Pumpkins', 1.1);
        } else if (type === 'autoshoot') {
            this.powers.autoshoot = info.duration;
            this._showBanner('RAPID OVERDRIVE!', 'Twin Hyper-Fire', 1.1);
        } else if (type === 'pierce') {
            this.powers.pierce = info.duration;
            this._showBanner('PIERCE CLEAVER!', 'Slices Whole Columns', 1.1);
        }
        this._updateHud();
    }

    _addScore(pts) {
        const mult = this.combo >= 12 ? 4 : (this.combo >= 6 ? 3 : (this.combo >= 3 ? 2 : 1));
        const gained = Math.round(pts * mult);
        this.score += gained;
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
            this._saveBestScore(this.bestScore);
        }
        return gained;
    }

    _bumpCombo() {
        this.combo++;
        this.comboTimer = 2.6;
        if (this.combo >= 3) {
            const mult = this.combo >= 12 ? 4 : (this.combo >= 6 ? 3 : 2);
            this.hud.comboToast.textContent = `${this.combo}x CARVE! (${mult}x PTS)`;
            this.hud.comboToast.classList.remove('hidden');
            this.hud.comboToast.classList.remove('pop');
            void this.hud.comboToast.offsetWidth;
            this.hud.comboToast.classList.add('pop');
            if (this.combo === 6 || this.combo === 12) {
                this.sound.playComboMilestone();
            }
        }
    }

    _damagePumpkin(p, dmg, hitX, hitZ) {
        if (!p.alive) return;
        const prevStage = p.carveStage;
        p.hp -= dmg;
        p.hitFlash = 1.0;
        p.recoil = 1.0;

        // Progressive carving thresholds: Stage 1 (eyes carved) -> Stage 2 (nose + mouth carved)
        const dmgTaken = p.maxHp - Math.max(0, p.hp);
        if (p.isMiniBoss) {
            p.carveStage = dmgTaken >= p.maxHp * 0.62 ? 2 : (dmgTaken >= p.maxHp * 0.28 ? 1 : 0);
            p.scale = p.baseScale * (1 + (dmgTaken / p.maxHp) * 0.55);
        } else {
            p.carveStage = dmgTaken >= 2 ? 2 : (dmgTaken >= 1 ? 1 : 0);
        }

        if (p.hp <= 0) {
            p.alive = false;
            this.killsThisLevel++;
            this._bumpCombo();
            const pts = this._addScore(p.isMiniBoss ? 350 : 100);
            this._spawnFloatText(p.x, p.z, p.isMiniBoss ? `SMASH! +${pts}` : `+${pts}`, p.isMiniBoss ? '#e288ff' : '#ffd86b', p.isMiniBoss);

            const burstScale = p.isMiniBoss ? 1.85 : 1.0;
            this.effects.spawnBurst(p.x, p.z, p.colorHex, burstScale);
            this.gameScene.triggerBurstLight(p.x, p.z, p.isMiniBoss ? 0xd04dff : 0xff8c24, p.isMiniBoss ? 7.5 : 4.2);
            this.gameScene.triggerShake(p.isMiniBoss ? 0.52 : 0.2, p.isMiniBoss ? 0.28 : 0.14);
            if (p.isMiniBoss) this.hitStopTimer = 0.036;
            this.sound.playPumpkinBurst(p.isMiniBoss, this.combo);

            // Mini-boss splash damage to nearby pumpkins!
            if (p.isMiniBoss) {
                for (const other of this.pumpkins) {
                    if (!other.alive) continue;
                    const d = Math.hypot(other.x - p.x, other.z - p.z);
                    if (d < 2.8) {
                        this._damagePumpkin(other, 2, other.x, other.z);
                    }
                }
            }

            // Power-up drop chance (guaranteed fun early drop on wave 1!)
            if (this.level === 1 && !this.earlyDropGiven && this.killsThisLevel === 3) {
                this.earlyDropGiven = true;
                this._spawnPowerUp(p.x, p.z, Math.random() < 0.5 ? 'pierce' : 'laser');
            } else {
                const chance = p.isMiniBoss ? 0.85 : 0.14;
                if (Math.random() < chance) {
                    this._spawnPowerUp(p.x, p.z);
                }
            }
            this._updateHud();
        } else {
            // Carved open! Juice + rind chips + sound
            this.effects.spawnCarveChips(hitX, hitZ, p.colorHex, p.carveStage > prevStage ? 8 : 4);
            if (p.carveStage > prevStage) {
                this.gameScene.triggerBurstLight(p.x, p.z, 0xffaa22, 2.4);
                this.gameScene.triggerShake(0.11, 0.08);
            }
            this.sound.playCarveHit(p.carveStage, this.combo);
        }
    }

    _damageBoss(dmg, hitX, hitZ) {
        if (!this.boss || !this.boss.alive) return;
        this.boss.damage += dmg;
        this.boss.hp = Math.max(0, this.boss.maxHp - this.boss.damage);
        this.boss.hitFlash = 1.0;
        this.boss.recoil = 0.85;

        this.effects.spawnCarveChips(hitX, hitZ, this.boss.config.color, 5);
        const pct = Math.max(0, (this.boss.hp / this.boss.maxHp) * 100);
        this.hud.bossFill.style.width = `${pct.toFixed(1)}%`;

        if (this.boss.hp <= 0) {
            // BOSS KILL CLIMAX: Crisp impact freeze -> True slow-motion + cascading explosions!
            this.boss.alive = false;
            this.hitStopTimer = 0.065;
            this.bossDyingTimer = 1.35;
            this.bossBurstTick = 0;
            this.slowMoFactor = 0.24;
            this.sound.setLaserBuzz(false);
            this.sound.stopMusic();
            this.sound.playBossDefeat();
            this.gameScene.triggerShake(0.85, 0.65);
            this.gameScene.triggerBurstLight(this.boss.x, this.boss.z, this.boss.config.glow, 11);
            this.effects.spawnBurst(this.boss.x, this.boss.z, this.boss.config.color, 2.6);

            this._bumpCombo();
            this._addScore(1500 + this.level * 250);
            this.shield = Math.min(PLAYER.MAX_SHIELD, this.shield + 35);
            this._spawnPowerUp(this.boss.x, this.boss.z, 'clone');
            this._showBanner(`${this.boss.config.name} CARVED!`, '+1500 BOSS BONUS', 2.0);
            this._updateHud();
        }
    }

    _damagePlayer(amount) {
        if (this.player.invulnTimer > 0 || this.player.respawnTimer > 0) return;

        this.shield = Math.max(0, this.shield - amount);
        this.player.shieldHitFlash = 1.0;
        this.damageFlash = 1.0;
        this.gameScene.triggerShake(0.42, 0.24);
        this.effects.spawnSparks(this.player.x, WORLD.PLAYER_Z, 0xff4455, 14, 7);

        if (this.shield <= 0) {
            this.lives--;
            this.combo = 0;
            this.comboTimer = 0;
            this.hud.comboToast.classList.add('hidden');
            this.sound.playShipLost();
            this.effects.spawnBurst(this.player.x, WORLD.PLAYER_Z, 0x8e5cff, 1.9);
            this.gameScene.triggerShake(0.75, 0.45);
            this.gameScene.triggerBurstLight(this.player.x, WORLD.PLAYER_Z, 0xff3355, 8);

            if (this.lives <= 0) {
                this._triggerGameOver();
            } else {
                this.player.respawnTimer = 1.1;
                this.player.invulnTimer = 2.6;
                this.shield = PLAYER.MAX_SHIELD;
                this._showBanner('BAT DOWN!', `${this.lives} ${this.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 1.35);
            }
        } else {
            this.sound.playShieldHit(this.shield < 30);
        }
        this._updateHud();
    }

    _triggerGameOver() {
        parent.postMessage({ type: 'pumpkin-over', score: this.score }, location.origin); // [site scores]
        this.state = 'gameover';
        this.activePointers.clear();
        this.pointer.activeId = null;
        this.pointer.firing = false;
        this.slowMoFactor = 1.0;
        this.bossDyingTimer = 0;
        this.waveTransitionTimer = 0;
        this.laserPool.sync([], 0);
        this.sound.setLaserBuzz(false);
        this.sound.stopMusic();

        const isNewBest = this.score > 0 && this.score >= this.bestScore;
        this.hud.finalScore.textContent = this.score.toLocaleString();
        this.hud.finalLevel.textContent = String(this.level);
        this.hud.finalBest.textContent = this.bestScore.toLocaleString();
        this.hud.newBestBadge.classList.toggle('hidden', !isNewBest);
        this.hud.titleBest.textContent = this.bestScore.toLocaleString();

        this.hud.hudBar.classList.add('hidden');
        this.hud.bossHud.classList.add('hidden');
        this.hud.comboToast.classList.add('hidden');
        this.hud.banner.classList.add('hidden');
        this.hud.thumbHint.classList.add('hidden');
        this.hud.gameOverOverlay.classList.remove('hidden');
    }

    _updateHud() {
        this.hud.scoreVal.textContent = this.score.toLocaleString();
        this.hud.levelVal.textContent = String(this.level);
        this.hud.livesVal.textContent = '🦇'.repeat(Math.min(this.lives, 5)) + (this.lives > 5 ? `+${this.lives - 5}` : '');
        this.hud.bestVal.textContent = this.bestScore.toLocaleString();

        const pct = Math.max(0, Math.min(100, this.shield));
        this.hud.shieldFill.style.width = `${pct}%`;
        if (pct > 65) this.hud.shieldFill.style.background = 'linear-gradient(90deg, #1fd168, #5eff9a)';
        else if (pct > 32) this.hud.shieldFill.style.background = 'linear-gradient(90deg, #ff9900, #ffd23f)';
        else this.hud.shieldFill.style.background = 'linear-gradient(90deg, #ff1e42, #ff6b4a)';

        // Render active power-up pills
        const pills = [];
        if (this.powers.laser > 0) pills.push(`<span class="pill" style="--c:#00f0ff">⚡ LASER ${Math.ceil(this.powers.laser)}s</span>`);
        if (this.powers.pierce > 0) pills.push(`<span class="pill" style="--c:#62fff2">🗡 PIERCE ${Math.ceil(this.powers.pierce)}s</span>`);
        if (this.powers.autoshoot > 0) pills.push(`<span class="pill" style="--c:#ffb72b">🔥 RAPID ${Math.ceil(this.powers.autoshoot)}s</span>`);
        if (this.clones.length > 0) pills.push(`<span class="pill" style="--c:#b66bff">🦇 CLONES x${this.clones.length}</span>`);
        this.hud.powerBar.innerHTML = pills.join('');
    }

    _updateSimulation(dt, rawDt) {
        // Banner timer (always uses real time)
        if (this.bannerTimer > 0) {
            this.bannerTimer -= rawDt;
            if (this.bannerTimer <= 0) {
                this.hud.banner.classList.add('hidden');
            }
        }

        // Boss slow-motion dying climax
        if (this.bossDyingTimer > 0) {
            this.bossDyingTimer -= rawDt;
            this.bossBurstTick -= rawDt;
            if (this.boss && this.bossBurstTick <= 0) {
                this.bossBurstTick = 0.16;
                const ox = this.boss.x + (Math.random() - 0.5) * 3.4;
                const oz = this.boss.z + (Math.random() - 0.5) * 2.6;
                this.effects.spawnBurst(ox, oz, this.boss.config.glow, 1.35);
                this.gameScene.triggerShake(0.45, 0.2);
                this.sound.playPumpkinBurst(true, this.combo);
            }
            if (this.bossDyingTimer <= 0) {
                this.slowMoFactor = 1.0;
                this.boss = null;
                this.bossCtrl.group.visible = false;
                this.hud.bossHud.classList.add('hidden');
                this.waveTransitionTimer = 0.8;
            }
        }

        // Wave transition countdown
        if (this.waveTransitionTimer > 0) {
            this.waveTransitionTimer -= rawDt;
            if (this.waveTransitionTimer <= 0) {
                this._startLevel(this.level + 1);
            }
        }

        // Combo decay
        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) {
                this.combo = 0;
                this.hud.comboToast.classList.add('hidden');
            }
        }

        // Power-up timers
        let powerTicked = false;
        for (const k of ['laser', 'autoshoot', 'pierce']) {
            if (this.powers[k] > 0) {
                this.powers[k] = Math.max(0, this.powers[k] - dt);
                powerTicked = true;
            }
        }
        for (let i = this.clones.length - 1; i >= 0; i--) {
            this.clones[i].timer -= dt;
            if (this.clones[i].timer <= 0) {
                this.clones.splice(i, 1);
                powerTicked = true;
            }
        }
        if (powerTicked && Math.floor(this.elapsed * 4) !== Math.floor((this.elapsed - dt) * 4)) {
            this._updateHud();
        }

        // Player keyboard movement
        const moveAxis = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
        if (moveAxis !== 0) {
            const prevX = this.player.x;
            this.player.x = THREE.MathUtils.clamp(
                this.player.x + moveAxis * PLAYER.SPEED_KEYBOARD * dt,
                WORLD.PLAY_MIN_X,
                WORLD.PLAY_MAX_X
            );
            this.player.vx = (this.player.x - prevX) / Math.max(dt, 0.001);
        } else if (this.pointer.activeId === null) {
            this.player.vx *= Math.pow(0.001, dt);
        }

        // Smooth ship banking into steering direction
        const targetBank = THREE.MathUtils.clamp(-this.player.vx * 0.045, -0.52, 0.52);
        this.player.bank += (targetBank - this.player.bank) * Math.min(1, dt * 12);
        this.player.recoil = Math.max(0, this.player.recoil - dt * 5.5);
        this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt * 14);
        this.player.shieldHitFlash = Math.max(0, this.player.shieldHitFlash - dt * 3.8);
        this.damageFlash = Math.max(0, this.damageFlash - rawDt * 4.2);
        if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
        if (this.player.respawnTimer > 0) this.player.respawnTimer = Math.max(0, this.player.respawnTimer - dt);

        // Update clone wingmen in tight V-formation
        const cloneSlots = [-1.45, 1.45, -2.55, 2.55];
        for (let i = 0; i < this.clones.length; i++) {
            const c = this.clones[i];
            const tx = THREE.MathUtils.clamp(this.player.x + cloneSlots[i], WORLD.PLAY_MIN_X, WORLD.PLAY_MAX_X);
            const tz = WORLD.PLAYER_Z + (i >= 2 ? 0.55 : 0.25);
            c.x += (tx - c.x) * Math.min(1, dt * 11);
            c.z += (tz - c.z) * Math.min(1, dt * 11);
        }

        // Firing logic (holding thumb, holding Space, or Rapid Overdrive active)
        this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
        const wantsFire = this.pointer.firing || this.keys.shoot || this.powers.autoshoot > 0;
        if (wantsFire && this.player.fireCooldown <= 0 && this.waveTransitionTimer <= 0 && this.bossDyingTimer <= 0) {
            this._tryFireWeapons();
        }

        // Continuous Laser Beams (player + outermost clones!)
        const laserOrigins = [];
        if (this.powers.laser > 0 && this.player.respawnTimer <= 0) {
            if (this.powers.pierce <= 0) {
                laserOrigins.push({ x: this.player.x, z: WORLD.PLAYER_Z });
            }
            if (this.clones.length === 1) {
                laserOrigins.push({ x: this.clones[0].x, z: this.clones[0].z });
            } else if (this.clones.length >= 2) {
                laserOrigins.push({ x: this.clones[0].x, z: this.clones[0].z });
                laserOrigins.push({ x: this.clones[this.clones.length - 1].x, z: this.clones[this.clones.length - 1].z });
            }
        }
        this.laserPool.sync(laserOrigins, this.elapsed);

        let laserSizzling = false;
        if (laserOrigins.length > 0) {
            for (const beam of laserOrigins) {
                // Damage pumpkins in beam path
                for (const p of this.pumpkins) {
                    if (!p.alive) continue;
                    const hitW = WEAPONS.LASER_HALF_WIDTH + ENEMIES.PUMPKIN_RADIUS * p.scale * 0.85;
                    if (Math.abs(p.x - beam.x) < hitW && p.z < beam.z) {
                        this._damagePumpkin(p, WEAPONS.LASER_DPS_REGULAR * dt, beam.x, p.z + 0.3);
                        laserSizzling = true;
                        if (Math.random() < 0.35) {
                            this.effects.spawnSparks(beam.x, p.z + 0.3, 0x00f0ff, 2, 4.5);
                        }
                    }
                }
                // Damage witch in beam path
                if (this.witch.active && Math.abs(this.witch.x - beam.x) < WEAPONS.LASER_HALF_WIDTH + 0.8) {
                    this.witch.active = false;
                    this.witchMesh.visible = false;
                    this._spawnPowerUp(this.witch.x, this.witch.z, 'extralife');
                    this.effects.spawnBurst(this.witch.x, this.witch.z, 0xff4fa3, 1.5);
                    this.sound.playWitchChime();
                    const wPts = this._addScore(500);
                    this._spawnFloatText(this.witch.x, this.witch.z, `+${wPts} +1UP!`, '#ff77c4', true);
                    laserSizzling = true;
                }
                // Damage boss in beam path
                if (this.boss && this.boss.alive) {
                    const hitW = WEAPONS.LASER_HALF_WIDTH + this.boss.radius * 0.85;
                    if (Math.abs(this.boss.x - beam.x) < hitW) {
                        this._damageBoss(WEAPONS.LASER_DPS_BOSS * dt, beam.x, this.boss.z + 0.9);
                        laserSizzling = true;
                        if (Math.random() < 0.45) {
                            this.effects.spawnSparks(beam.x, this.boss.z + 0.8, 0x00f0ff, 2, 5.5);
                        }
                    }
                }
            }
        }
        this.sound.setLaserBuzz(laserOrigins.length > 0, laserSizzling);

        // Update bullets & collisions
        for (const b of this.bullets) {
            if (!b.active) continue;
            b.z += b.vz * dt;
            if (b.z < WORLD.FAR_Z - 2.5) {
                b.active = false;
                continue;
            }
            const br = b.pierce ? WEAPONS.PIERCE_RADIUS : WEAPONS.KNIFE_RADIUS;

            // Check witch hit
            if (this.witch.active && Math.hypot(b.x - this.witch.x, b.z - this.witch.z) < br + 0.85) {
                this.witch.active = false;
                this.witchMesh.visible = false;
                this._spawnPowerUp(this.witch.x, this.witch.z, 'extralife');
                this.effects.spawnBurst(this.witch.x, this.witch.z, 0xff4fa3, 1.5);
                this.sound.playWitchChime();
                this._addScore(500);
                if (!b.pierce) {
                    b.active = false;
                    continue;
                }
            }

            // Check shootable boss projectiles!
            let consumed = false;
            for (const s of this.enemyShots) {
                if (!s.active || !s.shootable) continue;
                if (Math.hypot(b.x - s.x, b.z - s.z) < br + s.radius + 0.2) {
                    s.active = false;
                    this.effects.spawnSparks(s.x, s.z, s.colorHex, 8, 5);
                    const shotPts = this._addScore(35);
                    this._spawnFloatText(s.x, s.z, `+${shotPts}`, '#7ef4ff', false);
                    if (!b.pierce) {
                        b.active = false;
                        consumed = true;
                        break;
                    }
                }
            }
            if (consumed) continue;

            // Check pumpkin wave hits
            for (const p of this.pumpkins) {
                if (!p.alive) continue;
                if (b.pierce && b.hitIds.has(p.uid)) continue;
                const pr = ENEMIES.PUMPKIN_RADIUS * p.scale;
                if (Math.hypot(b.x - p.x, b.z - p.z) < br + pr) {
                    this._damagePumpkin(p, b.pierce ? 2 : 1, b.x, b.z);
                    if (b.pierce) {
                        b.hitIds.add(p.uid);
                    } else {
                        b.active = false;
                        consumed = true;
                        break;
                    }
                }
            }
            if (consumed) continue;

            // Check boss hit
            if (this.boss && this.boss.alive && (!b.pierce || !b.hitIds.has(-999))) {
                if (Math.hypot(b.x - this.boss.x, b.z - this.boss.z) < br + this.boss.radius) {
                    this._damageBoss(b.pierce ? 2.2 : 1, b.x, b.z);
                    this.sound.playCarveHit(2, this.combo);
                    if (b.pierce) {
                        b.hitIds.add(-999);
                    } else {
                        b.active = false;
                    }
                }
            }
        }

        // Update pumpkin wave movement
        if (this.pumpkins.length > 0 && this.waveTransitionTimer <= 0) {
            let aliveCount = 0;
            let hitEdge = false;
            let breached = false;

            for (const p of this.pumpkins) {
                if (!p.alive) continue;
                aliveCount++;
                p.hitFlash = Math.max(0, p.hitFlash - dt * 6.5);
                p.recoil = Math.max(0, p.recoil - dt * 5.2);

                // Smooth swoop-in at wave start
                if (p.targetDropOffset > 0) {
                    const step = Math.min(p.targetDropOffset, dt * 8.5);
                    p.z += step;
                    p.targetDropOffset -= step;
                } else {
                    p.x += this.pumpkinDir * this.pumpkinSpeed * dt;
                    if (p.x > WORLD.PLAY_MAX_X - 0.45 && this.pumpkinDir > 0) hitEdge = true;
                    if (p.x < WORLD.PLAY_MIN_X + 0.45 && this.pumpkinDir < 0) hitEdge = true;
                }

                // Shooting pumpkins toss glowing mini-pumpkin grenades
                if (p.canShoot && p.targetDropOffset <= 0) {
                    p.shootTimer -= dt;
                    if (p.shootTimer <= 0) {
                        p.shootTimer = Math.max(1.8, 4.4 - this.level * 0.25) + Math.random() * 2.5;
                        this._spawnEnemyShot(p.x, p.z + 0.55, 0, ENEMIES.GRENADE_SPEED + this.level * 0.22, {
                            radius: 0.24,
                            damage: ENEMIES.GRENADE_DAMAGE,
                            colorHex: 0xff7b14,
                            shootable: false
                        });
                    }
                }

                if (p.z >= WORLD.BREACH_Z) {
                    breached = true;
                }
            }

            if (hitEdge) {
                this.pumpkinDir *= -1;
                const dropZ = 0.68 + Math.min(this.level * 0.05, 0.35);
                for (const p of this.pumpkins) {
                    if (p.alive) p.z += dropZ;
                }
            }

            if (breached) {
                this._triggerGameOver();
                return;
            }

            if (aliveCount === 0) {
                this.sound.playWaveClear();
                this._showBanner(`WAVE ${this.level} CLEARED!`, 'Prepare for the next patch...', 1.25);
                this.waveTransitionTimer = 1.3;
            }
        }

        // Update Boss AI & Attacks
        if (this.boss && this.boss.alive) {
            const b = this.boss;
            b.hitFlash = Math.max(0, b.hitFlash - dt * 7);
            b.recoil = Math.max(0, b.recoil - dt * 5);
            if (b.blinkTimer > 0) b.blinkTimer = Math.max(0, b.blinkTimer - dt);

            // Dramatic entrance glide from horizon
            if (b.z < b.targetZ) {
                b.z = Math.min(b.targetZ, b.z + dt * 6.5);
            } else {
                const enraged = b.hp < b.maxHp * 0.45 ? 1.28 : 1.0;
                b.x += b.vx * enraged * dt;
                const edge = WORLD.PLAY_MAX_X - b.radius * 0.72;
                if (b.x > edge) { b.x = edge; b.vx = -Math.abs(b.vx); }
                if (b.x < -edge) { b.x = -edge; b.vx = Math.abs(b.vx); }

                b.shootTimer -= dt * enraged;
                b.specialTimer -= dt;

                if (b.shootTimer <= 0) {
                    b.shootTimer = b.config.fireInterval;
                    this._fireBossAttack(b);
                }

                // Boss-specific signature abilities!
                if (b.config.pattern === 'librarian' && b.specialTimer <= 0) {
                    // Lateral arcane shimmer blink + twin spellbook burst
                    b.specialTimer = 4.6;
                    b.blinkTimer = 0.42;
                    this.sound.playBossTeleport();
                    this.effects.spawnSparks(b.x, b.z, 0x58c7ff, 18, 6);
                    b.x = THREE.MathUtils.clamp(-b.x * 0.75 + (Math.random() - 0.5) * 2.5, -4.2, 4.2);
                    this.effects.spawnRing(b.x, b.z, 0x58c7ff, 3.2, 0.35);
                } else if (b.config.pattern === 'pumpula' && b.specialTimer <= 0) {
                    // Vampire mist-blink + homing cursed pumpkins
                    b.specialTimer = 4.2;
                    b.blinkTimer = 0.48;
                    this.sound.playBossTeleport();
                    this.effects.spawnBurst(b.x, b.z, 0x992bff, 1.1);
                    b.x = (Math.random() - 0.5) * 8.2;
                    this._spawnEnemyShot(b.x, b.z + 1.2, 0, 5.8, {
                        homing: 3.1,
                        radius: 0.38,
                        damage: ENEMIES.BOSS_SHOT_DAMAGE,
                        colorHex: 0xff2b6d,
                        shootable: true
                    });
                } else if (b.config.pattern === 'cyber') {
                    // Telegraphed vertical plasma lane strike
                    if (b.beamCharge <= 0 && b.specialTimer <= 0) {
                        b.beamCharge = 0.01;
                        b.beamFiring = 0;
                        b.beamDealtDamage = false;
                        b.beamTargetX = this.player.x;
                        b.specialTimer = 5.2;
                        this.sound.playCyberCharge(false);
                    } else if (b.beamCharge > 0 && b.beamFiring <= 0) {
                        b.beamCharge += dt * 0.95;
                        if (b.beamCharge >= 1.0) {
                            b.beamFiring = 0.42;
                            b.beamDealtDamage = false;
                            this.sound.playCyberCharge(true);
                            this.gameScene.triggerShake(0.38, 0.25);
                        }
                    } else if (b.beamFiring > 0) {
                        b.beamFiring -= dt;
                        if (!b.beamDealtDamage && Math.abs(this.player.x - b.beamTargetX) < 1.05) {
                            b.beamDealtDamage = true;
                            this._damagePlayer(28);
                        }
                        if (b.beamFiring <= 0) {
                            b.beamCharge = 0;
                        }
                    }
                }
            }
        }

        // Bonus Flying Witch (on regular waves >= level 2)
        if (!this.boss && this.level >= 2 && this.waveTransitionTimer <= 0) {
            if (!this.witch.active) {
                this.witch.cooldown -= dt;
                if (this.witch.cooldown <= 0) {
                    this.witch.active = true;
                    this.witch.dir = Math.random() < 0.5 ? 1 : -1;
                    this.witch.x = -this.witch.dir * 8.5;
                    this.witch.z = -10.8;
                    this.witch.cooldown = 24 + Math.random() * 14;
                    this.witchMesh.visible = true;
                    this.witchMesh.rotation.y = this.witch.dir > 0 ? 0 : Math.PI;
                    this.sound.playWitchChime();
                }
            } else {
                this.witch.x += this.witch.dir * 5.2 * dt;
                this.witchMesh.position.set(
                    this.witch.x,
                    WORLD.FLIGHT_Y + 0.8 + Math.sin(this.elapsed * 7) * 0.22,
                    this.witch.z
                );
                if (Math.abs(this.witch.x) > 9.5) {
                    this.witch.active = false;
                    this.witchMesh.visible = false;
                }
            }
        } else {
            this.witchMesh.visible = false;
        }

        // Update Enemy Projectiles
        for (const s of this.enemyShots) {
            if (!s.active) continue;
            if (s.homing > 0) {
                const dx = this.player.x - s.x;
                s.vx += Math.sign(dx) * s.homing * dt;
                s.vx = THREE.MathUtils.clamp(s.vx, -4.6, 4.6);
            }
            s.x += s.vx * dt;
            s.z += s.vz * dt;

            if (s.z > WORLD.PLAYER_Z + 3.2 || Math.abs(s.x) > WORLD.PLAY_MAX_X + 2.5) {
                s.active = false;
                continue;
            }

            if (this.player.respawnTimer <= 0 &&
                Math.hypot(s.x - this.player.x, s.z - WORLD.PLAYER_Z) < s.radius + PLAYER.RADIUS * 0.82) {
                s.active = false;
                this._damagePlayer(s.damage);
            }
        }

        // Update Power-Up Drops
        for (const p of this.powerUps) {
            if (!p.active) continue;
            p.z += 4.3 * dt;
            if (p.z > WORLD.PLAYER_Z + 3.0) {
                p.active = false;
                continue;
            }
            if (this.player.respawnTimer <= 0 &&
                Math.hypot(p.x - this.player.x, p.z - WORLD.PLAYER_Z) < 1.12) {
                p.active = false;
                this._collectPowerUp(p.type);
            }
        }
    }

    _fireBossAttack(b) {
        const pattern = b.config.pattern;
        const dx = this.player.x - b.x;
        const dz = WORLD.PLAYER_Z - b.z;
        const dist = Math.max(Math.hypot(dx, dz), 0.1);
        const aimVx = (dx / dist) * 6.8;
        const aimVz = (dz / dist) * 6.8;

        if (pattern === 'king') {
            // 3-way royal fireball spread + 1 shootable homing fireball
            for (const spread of [-2.4, 0, 2.4]) {
                this._spawnEnemyShot(b.x, b.z + 1.1, spread, 7.2, {
                    radius: 0.34,
                    damage: ENEMIES.BOSS_SHOT_DAMAGE,
                    colorHex: 0xffaa00,
                    shootable: true
                });
            }
        } else if (pattern === 'librarian') {
            // Sweeping twin arcane books aimed toward player
            this._spawnEnemyShot(b.x - 0.7, b.z + 1.0, aimVx - 1.3, Math.max(5.8, aimVz), {
                radius: 0.34,
                damage: ENEMIES.BOSS_SHOT_DAMAGE,
                colorHex: 0x58c7ff,
                shootable: true
            });
            this._spawnEnemyShot(b.x + 0.7, b.z + 1.0, aimVx + 1.3, Math.max(5.8, aimVz), {
                radius: 0.34,
                damage: ENEMIES.BOSS_SHOT_DAMAGE,
                colorHex: 0xffe46b,
                shootable: true
            });
        } else if (pattern === 'pumpula') {
            // Crescent fang fan
            for (const ang of [-0.38, -0.13, 0.13, 0.38]) {
                this._spawnEnemyShot(b.x, b.z + 1.1, Math.sin(ang) * 8.2, Math.cos(ang) * 7.6, {
                    radius: 0.32,
                    damage: ENEMIES.BOSS_SHOT_DAMAGE,
                    colorHex: 0xd65cff,
                    shootable: true
                });
            }
        } else {
            // Cyber twin neon bolts + homing orb
            this._spawnEnemyShot(b.x - 0.9, b.z + 1.0, aimVx, Math.max(6.8, aimVz), {
                radius: 0.32,
                damage: ENEMIES.BOSS_SHOT_DAMAGE,
                colorHex: 0x4dffba,
                shootable: true
            });
            this._spawnEnemyShot(b.x + 0.9, b.z + 1.0, aimVx, Math.max(6.8, aimVz), {
                radius: 0.32,
                damage: ENEMIES.BOSS_SHOT_DAMAGE,
                colorHex: 0xff2ec4,
                shootable: true
            });
        }
    }

    _syncVisuals(dt) {
        // Animate Hero Bat Ship wings, bank, hover, and Fresnel Shield
        const flap = Math.sin(this.elapsed * 13.5) * 0.34;
        const ud = this.playerMesh.userData;
        ud.leftWingPivot.rotation.z = -flap;
        ud.rightWingPivot.rotation.z = flap;
        ud.thruster.scale.set(1, 0.85 + Math.sin(this.elapsed * 36) * 0.25, 1);

        const respawnHide = this.player.respawnTimer > 0;
        const blinkHide = this.player.invulnTimer > 0 && Math.sin(this.elapsed * 32) < -0.25;
        this.playerMesh.visible = this.state !== 'gameover' && !respawnHide && !blinkHide;

        this.playerMesh.position.set(
            this.player.x,
            WORLD.FLIGHT_Y + Math.sin(this.elapsed * 4.5) * 0.08,
            WORLD.PLAYER_Z + this.player.recoil * 0.22
        );
        this.playerMesh.rotation.set(
            -this.player.recoil * 0.18,
            0,
            this.player.bank
        );

        // Shield dome color shifts cleanly with shield HP
        if (ud.shieldMat && ud.shieldMesh) {
            const pct = this.shield / PLAYER.MAX_SHIELD;
            ud.shieldMesh.visible = this.shield > 0 && this.state === 'playing';
            ud.shieldMat.uniforms.uTime.value = this.elapsed;
            ud.shieldMat.uniforms.uHit.value = this.player.shieldHitFlash;
            ud.shieldMat.uniforms.uAlpha.value = 0.22 + pct * 0.45 + this.player.shieldHitFlash * 0.35;
            if (pct > 0.65) ud.shieldMat.uniforms.uColor.value.setHex(0x35ff7a);
            else if (pct > 0.32) ud.shieldMat.uniforms.uColor.value.setHex(0xffb72b);
            else ud.shieldMat.uniforms.uColor.value.setHex(0xff2a44);
        }

        // Muzzle flash, aim guide, and combo/9-lives wing aura
        if (ud.muzzleFlash) {
            const mf = this.player.muzzleFlash;
            ud.muzzleFlash.visible = mf > 0.02 && this.state === 'playing';
            ud.muzzleFlash.material.opacity = mf * 0.9;
            ud.muzzleFlash.material.color.setHex(this.powers.pierce > 0 ? 0x62fff2 : 0xffd57a);
            ud.muzzleFlash.scale.setScalar(0.55 + mf * 1.15);
        }
        if (ud.aimGuide && ud.aimGuideMat) {
            ud.aimGuide.visible = this.state === 'playing' && !respawnHide;
            if (this.powers.laser > 0) {
                ud.aimGuideMat.color.setHex(0x00f0ff);
                ud.aimGuideMat.opacity = 0.28;
            } else if (this.powers.pierce > 0) {
                ud.aimGuideMat.color.setHex(0x62fff2);
                ud.aimGuideMat.opacity = 0.24;
            } else {
                ud.aimGuideMat.color.setHex(0xa97dff);
                ud.aimGuideMat.opacity = 0.14;
            }
        }
        if (ud.wingMat) {
            // 9-Lives Golden Cat Spirit Easter Egg OR Hot 10x+ Combo Wing Glow!
            if (this.lives >= 9) {
                ud.wingMat.emissive.setHex(0xff6a00);
                ud.wingMat.emissiveIntensity = 1.2 + Math.sin(this.elapsed * 10) * 0.35;
            } else if (this.combo >= 10) {
                ud.wingMat.emissive.setHex(0xff8c1a);
                ud.wingMat.emissiveIntensity = 0.95;
            } else {
                ud.wingMat.emissive.setHex(0x24126b);
                ud.wingMat.emissiveIntensity = 0.75;
            }
        }

        // Low-shield pulse + hit damage screen vignette
        const lowShieldPulse = (this.state === 'playing' && this.shield > 0 && this.shield <= 30)
            ? 0.24 + 0.18 * (0.5 + 0.5 * Math.sin(this.elapsed * 9))
            : 0;
        const vigAlpha = Math.min(0.85, Math.max(this.damageFlash * 0.75, lowShieldPulse));
        this.hud.damageVignette.style.opacity = vigAlpha > 0.01 ? vigAlpha.toFixed(3) : '0';

        // Update 3D-projected floating score popups
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        for (const fp of this.floatPopups) {
            if (!fp.active) continue;
            fp.life += dt;
            if (fp.life >= fp.maxLife) {
                fp.active = false;
                fp.el.classList.add('hidden');
                continue;
            }
            const t = fp.life / fp.maxLife;
            this._projVec.set(fp.x, fp.y + t * 1.4, fp.z);
            this._projVec.project(this.gameScene.camera);
            const sx = (this._projVec.x * 0.5 + 0.5) * vw;
            const sy = (-this._projVec.y * 0.5 + 0.5) * vh;
            const scale = t < 0.18 ? 0.7 + (t / 0.18) * 0.45 : 1.15 - (t - 0.18) * 0.25;
            fp.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
            fp.el.style.opacity = (1 - Math.pow(t, 2.2)).toFixed(3);
        }

        // Sync Clone Wingmen
        for (let i = 0; i < this.cloneMeshes.length; i++) {
            const cm = this.cloneMeshes[i];
            if (i < this.clones.length && this.state === 'playing') {
                const c = this.clones[i];
                cm.visible = true;
                cm.position.set(c.x, WORLD.FLIGHT_Y + Math.sin(this.elapsed * 5 + i) * 0.08, c.z);
                cm.rotation.z = this.player.bank * 0.85;
                cm.userData.leftWingPivot.rotation.z = -flap;
                cm.userData.rightWingPivot.rotation.z = flap;
            } else {
                cm.visible = false;
            }
        }

        this.pumpkinPool.sync(this.pumpkins, this.elapsed);
        this.bossCtrl.sync(this.boss, this.elapsed);
        this.knifePool.sync(this.bullets, this.elapsed);
        this.enemyShotRenderer.sync(this.enemyShots, this.elapsed);
        this.powerUpRenderer.sync(this.powerUps, this.elapsed);
        this.effects.update(dt);
    }

    _rafLoop(ts) {
        requestAnimationFrame(this._rafLoop);

        if (!this.lastFrameTs) this.lastFrameTs = ts;
        const rawDt = Math.min((ts - this.lastFrameTs) / 1000, 0.05);
        this.lastFrameTs = ts;

        this.gameScene.recordFrameDt(rawDt);
        if (this.state === 'playing') window.pumpkinBeat = performance.now(); // [site scores]

        if (this.state === 'paused') {
            this.gameScene.render();
            return;
        }

        // Micro hitstop freeze-frame for punchy arcade impact feel!
        if (this.hitStopTimer > 0) {
            this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
            this.gameScene.update(rawDt, this.elapsed, this.player.x, false, this.slowMoFactor);
            this.gameScene.render();
            return;
        }

        const simDt = rawDt * this.slowMoFactor;
        this.elapsed += simDt;

        if (this.state === 'playing') {
            this._updateSimulation(simDt, rawDt);
        } else if (this.state === 'title') {
            // Gently sway the hero bat ship on the live title backdrop
            this.player.x = Math.sin(this.elapsed * 0.9) * 1.4;
            this.player.bank = -Math.cos(this.elapsed * 0.9) * 0.16;
        }

        this._syncVisuals(simDt);
        this.gameScene.update(rawDt, this.elapsed, this.player.x, this.state === 'title', this.slowMoFactor);
        this.gameScene.render();
    }
}

// Boot safely with WebGL check so unsupported browsers never see a black screen
const fallbackEl = document.getElementById('webglFallback');
if (!hasWebGLSupport()) {
    fallbackEl.classList.remove('hidden');
} else {
    try {
        new PumpkinInvadersGame();
    } catch (err) {
        console.error('Failed to initialize Pumpkin Invaders 3D:', err);
        fallbackEl.classList.remove('hidden');
    }
}
