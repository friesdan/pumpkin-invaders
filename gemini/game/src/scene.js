import * as THREE from 'three';
import { createGroundMistMaterial } from './shaders.js';
import { createGlowTexture, createHarvestMoonTexture } from './textures.js';
import { WORLD } from './constants.js';

/**
 * Checks WebGL availability safely before creating Three.js renderer.
 */
export function hasWebGLSupport() {
    try {
        const test = document.createElement('canvas');
        return Boolean(
            window.WebGLRenderingContext &&
            (test.getContext('webgl2') || test.getContext('webgl') || test.getContext('experimental-webgl'))
        );
    } catch {
        return false;
    }
}

/**
 * Sets up the Three.js Renderer, Scene, Responsive Portrait/Landscape Camera,
 * Moonlit Haunted Orchard backdrop, dynamic lights, and Adaptive Quality Monitor.
 */
export class GameScene {
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance'
        });
        this.renderer.setClearColor(0x090517, 1);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;

        this.qualityTier = 'high'; // 'high' | 'medium' | 'low'
        this.maxPixelRatio = 2;
        this._fpsSamples = [];
        this._lowFpsTimer = 0;

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x110824, 0.018);

        this.camera = new THREE.PerspectiveCamera(45, 1, 0.5, 140);
        this.baseCameraPos = new THREE.Vector3(0, 17, 22);
        this.baseLookAt = new THREE.Vector3(0, 0.4, -1.6);
        this.titleModeBlend = 1.0; // 1 = heroic title framing, 0 = gameplay framing

        // Screen shake & flash state
        this.shakeTime = 0;
        this.shakeMagnitude = 0;
        this.groundFlash = 0;

        this.glowTexture = createGlowTexture(
            'rgba(255,255,255,1)',
            'rgba(255,175,75,0.45)',
            'rgba(255,110,20,0)'
        );
        this.mistTexture = createGlowTexture(
            'rgba(180,165,240,0.28)',
            'rgba(120,95,195,0.12)',
            'rgba(20,10,45,0)'
        );

        this._buildLights();
        this._buildEnvironment();
        this.resize();
    }

    _buildLights() {
        // Cool moonlight ambient + warm autumn ground bounce
        this.hemiLight = new THREE.HemisphereLight(0x8ba7ff, 0x3b1a0c, 0.95);
        this.scene.add(this.hemiLight);

        // Harvest moon directional backlight/keylight
        this.moonLight = new THREE.DirectionalLight(0xffdca8, 1.35);
        this.moonLight.position.set(-6, 18, -14);
        this.scene.add(this.moonLight);

        // Rim fill from player side
        this.fillLight = new THREE.DirectionalLight(0x7c6aff, 0.6);
        this.fillLight.position.set(5, 8, 14);
        this.scene.add(this.fillLight);

        // Dynamic action point light (moves to big explosions & carved flashes)
        this.burstLight = new THREE.PointLight(0xff8c24, 0, 18, 1.6);
        this.burstLight.position.set(0, 2.5, 0);
        this.scene.add(this.burstLight);

        // Player thruster / lantern accent light
        this.playerLight = new THREE.PointLight(0x8855ff, 1.2, 8, 1.8);
        this.playerLight.position.set(0, 1.5, WORLD.PLAYER_Z);
        this.scene.add(this.playerLight);
    }

    _buildEnvironment() {
        // 1. Swirling moonlit mist ground plane
        this.groundMat = createGroundMistMaterial();
        const groundGeo = new THREE.PlaneGeometry(76, 86, 1, 1);
        groundGeo.rotateX(-Math.PI / 2);
        this.ground = new THREE.Mesh(groundGeo, this.groundMat);
        this.ground.position.set(0, 0, -8);
        this.scene.add(this.ground);

        // 2. Giant Harvest Moon on the upper horizon
        const moonTex = createHarvestMoonTexture();
        const moonMat = new THREE.SpriteMaterial({
            map: moonTex,
            transparent: true,
            depthWrite: false,
            fog: false
        });
        this.moon = new THREE.Sprite(moonMat);
        this.moon.position.set(0, 13.5, -39);
        this.moon.scale.set(22, 22, 1);
        this.scene.add(this.moon);

        // Soft moon halo behind moon
        const haloMat = new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: 0xff9a38,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false
        });
        this.moonHalo = new THREE.Sprite(haloMat);
        this.moonHalo.position.set(0, 13.2, -40);
        this.moonHalo.scale.set(42, 34, 1);
        this.scene.add(this.moonHalo);

        // 3. Starfield canopy
        const starCount = 260;
        const starPositions = new Float32Array(starCount * 3);
        const starColors = new Float32Array(starCount * 3);
        const c = new THREE.Color();
        for (let i = 0; i < starCount; i++) {
            starPositions[i * 3] = (Math.random() - 0.5) * 86;
            starPositions[i * 3 + 1] = 8 + Math.random() * 28;
            starPositions[i * 3 + 2] = -46 + Math.random() * 34;
            const hue = Math.random() < 0.3 ? 0.1 : 0.62;
            c.setHSL(hue, 0.45, 0.72 + Math.random() * 0.25);
            starColors[i * 3] = c.r;
            starColors[i * 3 + 1] = c.g;
            starColors[i * 3 + 2] = c.b;
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
        const starMat = new THREE.PointsMaterial({
            size: 0.38,
            vertexColors: true,
            transparent: true,
            opacity: 0.88,
            fog: false,
            depthWrite: false
        });
        this.stars = new THREE.Points(starGeo, starMat);
        this.scene.add(this.stars);

        // 4. Haunted Wrought-Iron Fence & Spooky Silhouette Trees flanking the orchard lane
        this._buildHauntedBorder();

        // 5. Moonbeams, drifting fog wisps & tiny bats silhouette-crossing the Harvest Moon
        this._buildAtmosphereLayers();

        // 6. Drifting autumn lantern embers rising through the moonlight
        this._buildFloatingEmbers();
    }

    _buildAtmosphereLayers() {
        // Soft diagonal moonbeam shafts descending from the Harvest Moon
        const beamMat = new THREE.MeshBasicMaterial({
            map: this.glowTexture,
            color: 0xffd796,
            transparent: true,
            opacity: 0.11,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
            side: THREE.DoubleSide
        });
        this.moonBeams = [];
        const beamGeo = new THREE.PlaneGeometry(14, 34);
        for (let i = 0; i < 2; i++) {
            const beam = new THREE.Mesh(beamGeo, beamMat);
            beam.position.set(i === 0 ? -4.5 : 4.2, 6.5, -28 - i * 3);
            beam.rotation.z = i === 0 ? -0.28 : 0.24;
            this.scene.add(beam);
            this.moonBeams.push(beam);
        }

        // Low-altitude drifting moonlight mist wisps across the orchard
        this.mistWisps = [];
        const mistMat = new THREE.SpriteMaterial({
            map: this.mistTexture,
            color: 0x9b88e8,
            transparent: true,
            opacity: 0.48,
            depthWrite: false
        });
        for (let i = 0; i < 10; i++) {
            const sp = new THREE.Sprite(mistMat);
            const x = (Math.random() - 0.5) * 24;
            const z = -19 + i * 2.7;
            const sx = 8 + Math.random() * 7;
            const sy = 2.6 + Math.random() * 1.8;
            sp.position.set(x, 0.75 + Math.random() * 0.9, z);
            sp.scale.set(sx, sy, 1);
            this.scene.add(sp);
            this.mistWisps.push({
                sprite: sp,
                speed: (0.45 + Math.random() * 0.55) * (i % 2 === 0 ? 1 : -1),
                baseY: sp.position.y,
                phase: i * 1.1
            });
        }

        // Tiny silhouette bats gliding across the giant Harvest Moon
        this.moonBats = [];
        const batMat = new THREE.MeshBasicMaterial({
            color: 0x0b0518,
            fog: false,
            side: THREE.DoubleSide
        });
        const wingGeo = new THREE.BufferGeometry();
        const wingVerts = new Float32Array([
            0, 0, 0,  -0.55, 0.25, 0,  -0.25, -0.18, 0,
            0, 0, 0,   0.55, 0.25, 0,   0.25, -0.18, 0
        ]);
        wingGeo.setAttribute('position', new THREE.BufferAttribute(wingVerts, 3));
        for (let i = 0; i < 6; i++) {
            const bat = new THREE.Mesh(wingGeo, batMat);
            bat.position.set(-14 + i * 5.2, 10.5 + (i % 3) * 2.2, -35.5);
            const sc = 0.65 + (i % 3) * 0.28;
            bat.scale.setScalar(sc);
            this.scene.add(bat);
            this.moonBats.push({
                mesh: bat,
                speed: 1.4 + (i % 3) * 0.45,
                baseY: bat.position.y,
                phase: i * 1.7,
                baseScale: sc
            });
        }
    }

    _buildHauntedBorder() {
        const darkMat = new THREE.MeshStandardMaterial({
            color: 0x17102a,
            roughness: 0.88,
            metalness: 0.25
        });
        const capMat = new THREE.MeshStandardMaterial({
            color: 0xff8c24,
            emissive: 0xff6a00,
            emissiveIntensity: 1.4,
            roughness: 0.4
        });

        const fenceGroup = new THREE.Group();

        // Wrought-iron fence posts with tiny glowing lantern finials along left & right edges
        const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.5, 6);
        const lanternGeo = new THREE.OctahedronGeometry(0.16, 0);
        const railGeo = new THREE.BoxGeometry(0.08, 0.08, 28);

        for (const side of [-1, 1]) {
            const x = side * 7.15;

            const railTop = new THREE.Mesh(railGeo, darkMat);
            railTop.position.set(x, 1.15, -3);
            fenceGroup.add(railTop);

            const railBot = new THREE.Mesh(railGeo, darkMat);
            railBot.position.set(x, 0.55, -3);
            fenceGroup.add(railBot);

            for (let z = -16; z <= 10; z += 4.3) {
                const post = new THREE.Mesh(postGeo, darkMat);
                post.position.set(x, 0.75, z);
                fenceGroup.add(post);

                const lantern = new THREE.Mesh(lanternGeo, capMat);
                lantern.position.set(x, 1.62, z);
                fenceGroup.add(lantern);
            }
        }

        // Gnarled crooked Halloween trees in silhouette along the flanks & horizon ridge
        const treeConfigs = [
            { x: -10.5, z: -18, s: 1.65, rot: 0.3 },
            { x: 10.8, z: -17, s: 1.55, rot: -0.4 },
            { x: -12.5, z: -6, s: 1.35, rot: 0.6 },
            { x: 12.2, z: -5, s: 1.4, rot: -0.5 },
            { x: -8.6, z: -26, s: 2.1, rot: 0.1 },
            { x: 9.1, z: -25, s: 2.0, rot: -0.2 }
        ];

        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.48, 4.4, 6);
        const branchGeo = new THREE.CylinderGeometry(0.06, 0.16, 2.5, 5);

        for (const cfg of treeConfigs) {
            const tree = new THREE.Group();
            const trunk = new THREE.Mesh(trunkGeo, darkMat);
            trunk.position.y = 2.1;
            trunk.rotation.z = cfg.x < 0 ? -0.14 : 0.14;
            tree.add(trunk);

            for (let b = 0; b < 3; b++) {
                const br = new THREE.Mesh(branchGeo, darkMat);
                br.position.set((b - 1) * 0.45, 3.6 + b * 0.35, 0);
                br.rotation.z = (b - 1) * 0.65 + (cfg.x < 0 ? -0.2 : 0.2);
                br.rotation.x = (b % 2 === 0 ? 1 : -1) * 0.22;
                tree.add(br);
            }
            tree.position.set(cfg.x, 0, cfg.z);
            tree.scale.setScalar(cfg.s);
            tree.rotation.y = cfg.rot;
            fenceGroup.add(tree);
        }

        // Distant silhouette hills
        const hillGeo = new THREE.ConeGeometry(16, 6.5, 7);
        const hill1 = new THREE.Mesh(hillGeo, darkMat);
        hill1.position.set(-15, 1.5, -34);
        hill1.scale.set(1.5, 1, 0.5);
        fenceGroup.add(hill1);

        const hill2 = new THREE.Mesh(hillGeo, darkMat);
        hill2.position.set(16, 1.2, -33);
        hill2.scale.set(1.6, 0.9, 0.5);
        fenceGroup.add(hill2);

        this.scene.add(fenceGroup);
    }

    _buildFloatingEmbers() {
        this.emberCount = 90;
        const pos = new Float32Array(this.emberCount * 3);
        this.emberVel = new Float32Array(this.emberCount * 3);

        for (let i = 0; i < this.emberCount; i++) {
            pos[i * 3] = (Math.random() - 0.5) * 24;
            pos[i * 3 + 1] = 0.3 + Math.random() * 7.5;
            pos[i * 3 + 2] = -18 + Math.random() * 28;
            this.emberVel[i * 3] = (Math.random() - 0.5) * 0.4;
            this.emberVel[i * 3 + 1] = 0.4 + Math.random() * 0.7;
            this.emberVel[i * 3 + 2] = 0.35 + Math.random() * 0.55;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
            map: this.glowTexture,
            color: 0xffa838,
            size: 0.42,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.embers = new THREE.Points(geo, mat);
        this.scene.add(this.embers);
    }

    resize() {
        const w = Math.max(window.innerWidth, 1);
        const h = Math.max(window.innerHeight, 1);
        const aspect = w / h;

        const dpr = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
        this.renderer.setPixelRatio(dpr);
        this.renderer.setSize(w, h, false);

        this.camera.aspect = aspect;

        // Compute adaptive heroic camera framing for both portrait iPhone and landscape/desktop
        const isPortrait = aspect < 0.85;
        this.camera.fov = isPortrait ? 47 : 44;
        this.camera.updateProjectionMatrix();

        const halfVFov = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
        const tanV = Math.tan(halfVFov);

        // Fit full horizontal playfield width (14.4 units incl. fence margin)
        const targetWidth = 14.8;
        const distForWidth = (targetWidth / Math.max(aspect, 0.38)) / (2 * tanV);

        // Also ensure vertical depth fits cleanly in landscape
        const targetHeight = 18.8;
        const distForDepth = targetHeight / (2 * tanV);

        const dist = Math.max(distForWidth, distForDepth);

        // Elevation angle: ~46 deg in portrait so moon + trees crown top and thumb apron sits cleanly at bottom
        const elevDeg = isPortrait ? 45 : 49;
        const elev = THREE.MathUtils.degToRad(elevDeg);

        // Shift lookAt slightly forward in portrait so player sits around 74% down screen (thumb below ship!)
        const lookZ = isPortrait ? -0.4 : -1.5;
        this.baseLookAt.set(0, 0.3, lookZ);
        this.baseCameraPos.set(
            0,
            Math.sin(elev) * dist,
            lookZ + Math.cos(elev) * dist
        );

        this.camera.position.copy(this.baseCameraPos);
        this.camera.lookAt(this.baseLookAt);
    }

    triggerShake(magnitude = 0.45, duration = 0.25) {
        this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
        this.shakeTime = Math.max(this.shakeTime, duration);
    }

    triggerBurstLight(x, z, colorHex = 0xff8c24, intensity = 5.5) {
        this.burstLight.position.set(x, 2.2, z);
        this.burstLight.color.setHex(colorHex);
        this.burstLight.intensity = Math.max(this.burstLight.intensity, intensity);
        this.groundFlash = Math.min(1, this.groundFlash + 0.55);
    }

    setBossAtmosphere(bossColorHex = null) {
        if (bossColorHex !== null) {
            this.groundMat.uniforms.uBossTint.value.setHex(bossColorHex).multiplyScalar(0.32);
        } else {
            this.groundMat.uniforms.uBossTint.value.setHex(0x281845);
        }
    }

    /**
     * Monitors rolling frame time and steps down quality automatically if FPS dips below 48 on mobile.
     */
    recordFrameDt(rawDt) {
        if (rawDt <= 0 || rawDt > 0.5) return;
        this._fpsSamples.push(1 / rawDt);
        if (this._fpsSamples.length > 45) this._fpsSamples.shift();

        if (this._fpsSamples.length >= 30) {
            let sum = 0;
            for (let i = 0; i < this._fpsSamples.length; i++) sum += this._fpsSamples[i];
            const avgFps = sum / this._fpsSamples.length;

            if (avgFps < 47) {
                this._lowFpsTimer += rawDt;
                if (this._lowFpsTimer > 2.0) {
                    this._lowFpsTimer = 0;
                    this._stepDownQuality();
                }
            } else {
                this._lowFpsTimer = Math.max(0, this._lowFpsTimer - rawDt * 0.5);
            }
        }
    }

    _stepDownQuality() {
        if (this.qualityTier === 'high') {
            this.qualityTier = 'medium';
            this.maxPixelRatio = 1.5;
            this.embers.geometry.setDrawRange(0, 50);
            this.resize();
        } else if (this.qualityTier === 'medium') {
            this.qualityTier = 'low';
            this.maxPixelRatio = 1.2;
            this.embers.geometry.setDrawRange(0, 24);
            this.playerLight.intensity = 0;
            this.resize();
        }
    }

    update(dt, elapsed, playerX, isTitleScreen, slowMoFactor = 1.0) {
        this.groundMat.uniforms.uTime.value = elapsed;
        this.groundFlash = Math.max(0, this.groundFlash - dt * 2.8);
        this.groundMat.uniforms.uFlash.value = this.groundFlash;

        // Smooth blend between heroic title showcase angle and crisp gameplay angle
        const targetBlend = isTitleScreen ? 1.0 : 0.0;
        this.titleModeBlend += (targetBlend - this.titleModeBlend) * Math.min(1, dt * 3.8);

        // Animate floating lantern embers
        const posArr = this.embers.geometry.attributes.position.array;
        const activeEmbers = this.qualityTier === 'low' ? 24 : (this.qualityTier === 'medium' ? 50 : this.emberCount);
        for (let i = 0; i < activeEmbers; i++) {
            const idx = i * 3;
            posArr[idx] += (this.emberVel[idx] + Math.sin(elapsed * 1.4 + i) * 0.25) * dt;
            posArr[idx + 1] += this.emberVel[idx + 1] * dt;
            posArr[idx + 2] += this.emberVel[idx + 2] * dt;

            if (posArr[idx + 1] > 8.5 || posArr[idx + 2] > 12) {
                posArr[idx] = (Math.random() - 0.5) * 22;
                posArr[idx + 1] = 0.2;
                posArr[idx + 2] = -17 + Math.random() * 24;
            }
        }
        this.embers.geometry.attributes.position.needsUpdate = true;

        // Gentle harvest moon pulse & drifting mist wisps + moon-crossing bats
        const moonPulse = 1 + Math.sin(elapsed * 1.2) * 0.03;
        this.moonHalo.scale.set(42 * moonPulse, 34 * moonPulse, 1);

        if (this.moonBeams) {
            for (let i = 0; i < this.moonBeams.length; i++) {
                this.moonBeams[i].rotation.z = (i === 0 ? -0.28 : 0.24) + Math.sin(elapsed * 0.35 + i) * 0.05;
            }
        }
        if (this.mistWisps && this.qualityTier !== 'low') {
            for (const w of this.mistWisps) {
                w.sprite.position.x += w.speed * dt;
                w.sprite.position.y = w.baseY + Math.sin(elapsed * 0.7 + w.phase) * 0.18;
                if (w.sprite.position.x > 16) w.sprite.position.x = -16;
                if (w.sprite.position.x < -16) w.sprite.position.x = 16;
            }
        }
        if (this.moonBats) {
            for (const b of this.moonBats) {
                b.mesh.position.x += b.speed * dt;
                b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.4 + b.phase) * 0.65;
                // Wing flap via Y-scale oscillation
                const flapScale = 0.35 + 0.85 * Math.abs(Math.sin(elapsed * 9.5 + b.phase));
                b.mesh.scale.set(b.baseScale, b.baseScale * flapScale, 1);
                if (b.mesh.position.x > 16) b.mesh.position.x = -16;
            }
        }

        // Decay burst point light
        if (this.burstLight.intensity > 0.01) {
            this.burstLight.intensity *= Math.pow(0.06, dt);
        } else {
            this.burstLight.intensity = 0;
        }

        this.playerLight.position.x = playerX;

        // Camera position with gentle hero pan + title showcase + screen shake + slow-mo punch-in
        let cx = this.baseCameraPos.x + playerX * 0.14 * (1 - this.titleModeBlend);
        let cy = this.baseCameraPos.y;
        let cz = this.baseCameraPos.z;

        let lx = this.baseLookAt.x + playerX * 0.08 * (1 - this.titleModeBlend);
        let ly = this.baseLookAt.y;
        let lz = this.baseLookAt.z;

        if (this.titleModeBlend > 0.001) {
            const b = this.titleModeBlend;
            cx += Math.sin(elapsed * 0.42) * 2.4 * b;
            cy = THREE.MathUtils.lerp(cy, 5.4, b);
            cz = THREE.MathUtils.lerp(cz, 15.2, b);
            ly = THREE.MathUtils.lerp(ly, 2.2, b);
            lz = THREE.MathUtils.lerp(lz, -3.5, b);
        }

        // Subtle zoom-in during boss kill slow-motion
        if (slowMoFactor < 0.9) {
            const zoom = (1 - slowMoFactor) * 0.16;
            cx = THREE.MathUtils.lerp(cx, lx, zoom);
            cy = THREE.MathUtils.lerp(cy, ly + 2.5, zoom);
            cz = THREE.MathUtils.lerp(cz, lz + 4.0, zoom);
        }

        // Screen shake
        if (this.shakeTime > 0) {
            this.shakeTime = Math.max(0, this.shakeTime - dt);
            const decay = this.shakeMagnitude * (this.shakeTime > 0 ? 1 : 0);
            cx += (Math.random() - 0.5) * 2 * decay;
            cy += (Math.random() - 0.5) * 1.4 * decay;
            lx += (Math.random() - 0.5) * 0.8 * decay;
            this.shakeMagnitude *= Math.pow(0.04, dt);
        }

        this.camera.position.set(cx, cy, cz);
        this.camera.lookAt(lx, ly, lz);
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}
