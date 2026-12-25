import * as THREE from 'three';
import {
    createInstancedPumpkinMaterial,
    createBossPumpkinMaterial,
    createShieldMaterial
} from './shaders.js';
import { createPowerUpTexture } from './textures.js';
import { POWERUP_INFO, WORLD } from './constants.js';

/**
 * Builds a sculpted 3D ribbed pumpkin geometry with authentic ridges and top/bottom dimples.
 */
export function createRibbedPumpkinGeometry(radius = 0.68, widthSegs = 22, heightSegs = 14) {
    const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const angle = Math.atan2(v.x, v.z);
        const yNorm = v.y / radius; // -1..1
        const equator = Math.max(0, 1 - yNorm * yNorm);

        // 10 crisp pumpkin ribs around circumference
        const rib = 1 + 0.11 * Math.cos(angle * 10) * Math.pow(equator, 0.55);
        // Squash slightly wider than tall & indent poles
        const poleIndent = 1 - 0.18 * Math.pow(Math.abs(yNorm), 4);

        v.x *= rib * 1.07;
        v.z *= rib * 1.02;
        v.y *= 0.84 * poleIndent;

        pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
}

/**
 * Builds a sculpted 3D Midnight Bat-Wing Fighter (used for player and spectral clones).
 */
export function createBatShipMesh(isClone = false, glowTexture = null) {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
        color: isClone ? 0x5c36b8 : 0x3b2478,
        emissive: isClone ? 0x2c1466 : 0x160a38,
        emissiveIntensity: 0.9,
        roughness: 0.38,
        metalness: 0.35
    });

    const wingMat = new THREE.MeshStandardMaterial({
        color: isClone ? 0x8964ff : 0x674dff,
        emissive: isClone ? 0x3d1fa8 : 0x24126b,
        emissiveIntensity: 0.75,
        roughness: 0.42,
        metalness: 0.25,
        side: THREE.DoubleSide
    });

    const eyeMat = new THREE.MeshBasicMaterial({
        color: isClone ? 0x00f0ff : 0xff2a2a
    });

    // Sleek bat fuselage
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bodyMat);
    body.scale.set(0.95, 0.7, 1.38);
    group.add(body);

    // Bat head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bodyMat);
    head.position.set(0, 0.1, -0.34);
    group.add(head);

    // Pointed bat ears
    const earGeo = new THREE.ConeGeometry(0.09, 0.34, 4);
    for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, bodyMat);
        ear.position.set(side * 0.15, 0.28, -0.36);
        ear.rotation.z = -side * 0.26;
        ear.rotation.x = -0.2;
        group.add(ear);
    }

    // Glowing bat eyes
    const eyeGeo = new THREE.SphereGeometry(0.06, 8, 8);
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(side * 0.11, 0.16, -0.56);
        group.add(eye);
    }

    // Articulated scalloped bat wings (left & right pivots for flapping!)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.16);
    wingShape.quadraticCurveTo(0.45, 0.34, 0.92, 0.1);
    wingShape.quadraticCurveTo(0.75, -0.05, 0.68, -0.24);
    wingShape.quadraticCurveTo(0.48, -0.1, 0.36, -0.28);
    wingShape.quadraticCurveTo(0.18, -0.12, 0, -0.18);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.05,
        bevelEnabled: false
    });
    wingGeo.rotateX(-Math.PI / 2);

    const leftWingPivot = new THREE.Group();
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.scale.x = -1;
    leftWingPivot.position.set(-0.22, 0.02, 0.02);
    leftWingPivot.add(leftWing);
    group.add(leftWingPivot);

    const rightWingPivot = new THREE.Group();
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWingPivot.position.set(0.22, 0.02, 0.02);
    rightWingPivot.add(rightWing);
    group.add(rightWingPivot);

    // Glowing violet twin thruster core at tail
    const thrusterMat = new THREE.MeshBasicMaterial({
        color: isClone ? 0x62fff2 : 0xb36bff
    });
    const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 8), thrusterMat);
    thruster.rotation.x = Math.PI / 2;
    thruster.position.set(0, 0.0, 0.56);
    group.add(thruster);

    // Muzzle flash sprite + subtle aiming sightline (main ship only)
    let shieldMesh = null;
    let shieldMat = null;
    let muzzleFlash = null;
    let aimGuide = null;
    let aimGuideMat = null;
    if (!isClone) {
        shieldMat = createShieldMaterial();
        shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), shieldMat);
        shieldMesh.scale.set(1.12, 0.82, 1.05);
        group.add(shieldMesh);

        const muzzleGeo = new THREE.OctahedronGeometry(0.22, 0);
        const muzzleMat = new THREE.MeshBasicMaterial({
            color: 0xffd88a,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        muzzleFlash = new THREE.Mesh(muzzleGeo, muzzleMat);
        muzzleFlash.position.set(0, 0.02, -0.76);
        group.add(muzzleFlash);

        // Soft circular ground hover-glow puddle anchoring the bat ship in 3D space
        const hoverGeo = new THREE.PlaneGeometry(2.8, 2.8);
        hoverGeo.rotateX(-Math.PI / 2);
        const hoverMat = new THREE.MeshBasicMaterial({
            map: glowTexture,
            color: 0x8b5cff,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const hoverDisc = new THREE.Mesh(hoverGeo, hoverMat);
        hoverDisc.position.set(0, -WORLD.FLIGHT_Y + 0.06, 0.08);
        group.add(hoverDisc);

        // Crisp faint vertical aim sightline on the playfield to eliminate 3D parallax guesswork
        const guideGeo = new THREE.PlaneGeometry(0.12, 19.5);
        guideGeo.rotateX(-Math.PI / 2);
        guideGeo.translate(0, -WORLD.FLIGHT_Y + 0.08, -10.4);
        aimGuideMat = new THREE.MeshBasicMaterial({
            color: 0xa47aff,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        aimGuide = new THREE.Mesh(guideGeo, aimGuideMat);
        group.add(aimGuide);
    }

    group.userData = {
        leftWingPivot,
        rightWingPivot,
        thruster,
        shieldMesh,
        shieldMat,
        muzzleFlash,
        aimGuide,
        aimGuideMat,
        wingMat
    };

    if (isClone) {
        group.scale.setScalar(0.66);
    }

    return group;
}

/**
 * Instanced 3D Pumpkin Wave Renderer (1 draw call for all pumpkin bodies + 1 draw call for stems).
 */
export class InstancedPumpkinPool {
    constructor(scene, faceAtlas, maxCount = 60) {
        this.maxCount = maxCount;
        this.bodyGeo = createRibbedPumpkinGeometry(0.64, 20, 14);
        this.bodyMat = createInstancedPumpkinMaterial(faceAtlas);

        this.colors = new Float32Array(maxCount * 3);
        this.states = new Float32Array(maxCount * 4);
        this.bodyGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(this.colors, 3));
        this.bodyGeo.setAttribute('aState', new THREE.InstancedBufferAttribute(this.states, 4));

        this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, maxCount);
        this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.bodyMesh.frustumCulled = false;
        this.bodyMesh.count = 0;
        scene.add(this.bodyMesh);

        // Organic curved pumpkin vine stems instanced mesh
        const stemGeo = new THREE.CylinderGeometry(0.055, 0.14, 0.38, 6, 3);
        const sPos = stemGeo.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
            const y = sPos.getY(i); // -0.19..0.19
            const t = (y + 0.19) / 0.38;
            sPos.setX(i, sPos.getX(i) + t * t * 0.14);
            sPos.setZ(i, sPos.getZ(i) - t * t * 0.05);
        }
        stemGeo.translate(0, 0.65, 0);
        stemGeo.computeVertexNormals();
        const stemMat = new THREE.MeshStandardMaterial({
            color: 0x3f7a24,
            emissive: 0x102408,
            roughness: 0.72
        });
        this.stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, maxCount);
        this.stemMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.stemMesh.frustumCulled = false;
        this.stemMesh.count = 0;
        scene.add(this.stemMesh);

        this._dummy = new THREE.Object3D();
        this._color = new THREE.Color();
    }

    sync(pumpkins, elapsed) {
        this.bodyMat.uniforms.uTime.value = elapsed;
        let idx = 0;

        for (let i = 0; i < pumpkins.length && idx < this.maxCount; i++) {
            const p = pumpkins[i];
            if (!p.alive) continue;

            // Squash & stretch on hit recoil + gentle eerie bob
            const bob = Math.sin(elapsed * 3.4 + p.phase) * 0.08;
            const recoilSquash = 1 + p.recoil * 0.24;
            const recoilFlatten = 1 - p.recoil * 0.2;
            const nervous = p.carveStage >= 2 ? Math.sin(elapsed * 26 + p.phase * 7) * 0.05 : 0;

            this._dummy.position.set(p.x + nervous, WORLD.FLIGHT_Y + bob, p.z);
            // Tilt slightly up toward camera so glowing carved faces stare straight at the player!
            this._dummy.rotation.set(
                -0.46 + p.recoil * 0.28,
                Math.sin(elapsed * 1.9 + p.phase) * 0.14,
                Math.sin(elapsed * 2.5 + p.phase) * 0.07
            );
            this._dummy.scale.set(
                p.scale * recoilSquash,
                p.scale * recoilFlatten,
                p.scale * recoilSquash
            );
            this._dummy.updateMatrix();

            this.bodyMesh.setMatrixAt(idx, this._dummy.matrix);
            this.stemMesh.setMatrixAt(idx, this._dummy.matrix);

            this._color.setHex(p.colorHex);
            this.colors[idx * 3] = this._color.r;
            this.colors[idx * 3 + 1] = this._color.g;
            this.colors[idx * 3 + 2] = this._color.b;

            this.states[idx * 4] = p.carveStage;
            this.states[idx * 4 + 1] = p.faceStyle;
            this.states[idx * 4 + 2] = p.hitFlash;
            this.states[idx * 4 + 3] = p.phase;
            idx++;
        }

        this.bodyMesh.count = idx;
        this.stemMesh.count = idx;
        this.bodyMesh.instanceMatrix.needsUpdate = true;
        this.stemMesh.instanceMatrix.needsUpdate = true;
        this.bodyGeo.attributes.aColor.needsUpdate = true;
        this.bodyGeo.attributes.aState.needsUpdate = true;
    }
}

/**
 * 3D Boss Entity with unique sculpted accessories per boss personality:
 * - king: Golden spiked crown + floating ember orbs
 * - librarian: Oversized round spectacles with glinting blue lenses + floating arcane ring
 * - pumpula: Upturned vampire collar + orbiting spectral mini-bats
 * - cyber: Neon visor scanner + twin rotating plasma rings
 */
export class BossMeshController {
    constructor(scene, faceAtlas) {
        this.group = new THREE.Group();
        this.group.visible = false;

        this.bodyGeo = createRibbedPumpkinGeometry(0.85, 28, 18);
        this.bodyMat = createBossPumpkinMaterial(faceAtlas);
        this.bodyMesh = new THREE.Mesh(this.bodyGeo, this.bodyMat);
        this.group.add(this.bodyMesh);

        // Stem
        const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.18, 0.45, 7),
            new THREE.MeshStandardMaterial({ color: 0x3b6e22, roughness: 0.7 })
        );
        stem.position.y = 0.78;
        this.group.add(stem);

        this.accessoryRoot = new THREE.Group();
        this.group.add(this.accessoryRoot);

        // Boss ground aura disc (anchors huge boss in the moonlit fog!)
        const auraGeo = new THREE.RingGeometry(1.1, 2.35, 32);
        auraGeo.rotateX(-Math.PI / 2);
        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0xffaa00,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        this.groundAura = new THREE.Mesh(auraGeo, this.auraMat);
        this.groundAura.position.set(0, 0.09, -6.8);
        this.groundAura.visible = false;
        scene.add(this.groundAura);

        // Telegraphed vertical laser lane warning + blazing plasma beam for Cyber Pumpkin
        const warnGeo = new THREE.PlaneGeometry(1.75, 22);
        warnGeo.rotateX(-Math.PI / 2);
        this.warningMat = new THREE.MeshBasicMaterial({
            color: 0xff2ec4,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.warningLane = new THREE.Mesh(warnGeo, this.warningMat);
        this.warningLane.position.set(0, 0.14, 1.5);
        this.warningLane.visible = false;
        scene.add(this.warningLane);

        const cyberBeamGeo = new THREE.CylinderGeometry(0.62, 0.75, 22, 12, 1, true);
        cyberBeamGeo.rotateX(Math.PI / 2);
        this.cyberBeamMat = new THREE.MeshBasicMaterial({
            color: 0xff5ce0,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.cyberBeam = new THREE.Mesh(cyberBeamGeo, this.cyberBeamMat);
        this.cyberBeam.position.set(0, WORLD.FLIGHT_Y, 1.5);
        this.cyberBeam.visible = false;
        scene.add(this.cyberBeam);

        this.currentId = null;
        this.orbiters = [];
        scene.add(this.group);
    }

    configure(bossConfig) {
        this.currentId = bossConfig.id;
        this.bodyMat.uniforms.uColor.value.setHex(bossConfig.color);
        this.bodyMat.uniforms.uGlowColor.value.setHex(bossConfig.glow);
        this.auraMat.color.setHex(bossConfig.glow);
        this.bodyMat.uniforms.uFaceStyle.value = bossConfig.faceStyle;
        this.bodyMat.uniforms.uStage.value = 0;
        this.bodyMat.uniforms.uHitFlash.value = 0;

        // Rebuild boss-specific 3D accessories
        while (this.accessoryRoot.children.length > 0) {
            this.accessoryRoot.remove(this.accessoryRoot.children[0]);
        }
        this.orbiters = [];

        const goldMat = new THREE.MeshStandardMaterial({
            color: 0xffd23f,
            emissive: 0x8a5200,
            emissiveIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.85
        });

        if (bossConfig.id === 'king') {
            // Spiked Royal Crown
            const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 8, 18), goldMat);
            crownBand.rotation.x = Math.PI / 2;
            crownBand.position.y = 0.72;
            this.accessoryRoot.add(crownBand);

            const spikeGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2;
                const spike = new THREE.Mesh(spikeGeo, goldMat);
                spike.position.set(Math.cos(a) * 0.44, 0.94, Math.sin(a) * 0.44);
                this.accessoryRoot.add(spike);
            }
            // Floating lantern orbs
            const orbMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
            for (let i = 0; i < 3; i++) {
                const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), orbMat);
                this.accessoryRoot.add(orb);
                this.orbiters.push(orb);
            }
        } else if (bossConfig.id === 'librarian') {
            // Iconic round spectacles (homage to Dan's Pumpkin Librarian!)
            const frameMat = new THREE.MeshStandardMaterial({ color: 0x161224, metalness: 0.6, roughness: 0.3 });
            const lensMat = new THREE.MeshBasicMaterial({
                color: 0x7be0ff,
                transparent: true,
                opacity: 0.68
            });
            for (const side of [-1, 1]) {
                const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20), frameMat);
                rim.position.set(side * 0.34, 0.14, 0.82);
                this.accessoryRoot.add(rim);

                const lens = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), lensMat);
                lens.position.set(side * 0.34, 0.14, 0.81);
                this.accessoryRoot.add(lens);
            }
            const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), frameMat);
            bridge.position.set(0, 0.14, 0.83);
            this.accessoryRoot.add(bridge);

            // Orbiting glowing arcane spellbooks
            const bookMat = new THREE.MeshStandardMaterial({
                color: 0x5c3aff,
                emissive: 0x3716a8,
                emissiveIntensity: 0.8
            });
            for (let i = 0; i < 4; i++) {
                const book = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.08), bookMat);
                this.accessoryRoot.add(book);
                this.orbiters.push(book);
            }
        } else if (bossConfig.id === 'pumpula') {
            // Upturned Vampire Collar
            const collarMat = new THREE.MeshStandardMaterial({
                color: 0x25093d,
                emissive: 0x52082b,
                emissiveIntensity: 0.55,
                side: THREE.DoubleSide
            });
            const collar = new THREE.Mesh(
                new THREE.CylinderGeometry(1.15, 0.72, 0.72, 10, 1, true, Math.PI * 0.65, Math.PI * 1.7),
                collarMat
            );
            collar.position.set(0, 0.2, -0.15);
            this.accessoryRoot.add(collar);

            // Orbiting crimson bat guards
            const batMat = new THREE.MeshBasicMaterial({ color: 0xff2b6d });
            for (let i = 0; i < 3; i++) {
                const orb = new THREE.Mesh(new THREE.TetrahedronGeometry(0.2), batMat);
                this.accessoryRoot.add(orb);
                this.orbiters.push(orb);
            }
        } else {
            // Cyber Pumpkin visor + twin rotating plasma rings
            const visorMat = new THREE.MeshBasicMaterial({ color: 0xff2ec4 });
            const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.18), visorMat);
            visor.position.set(0, 0.18, 0.82);
            this.accessoryRoot.add(visor);

            const ringMat = new THREE.MeshBasicMaterial({
                color: 0x4dffba,
                transparent: true,
                opacity: 0.75
            });
            const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 8, 28), ringMat);
            const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.035, 8, 28), visorMat);
            ring2.rotation.x = Math.PI / 3;
            this.accessoryRoot.add(ring1);
            this.accessoryRoot.add(ring2);
            this.orbiters.push(ring1, ring2);
        }

        this.group.visible = true;
    }

    sync(boss, elapsed) {
        if (!boss || !boss.alive) {
            this.group.visible = false;
            this.groundAura.visible = false;
            this.warningLane.visible = false;
            this.cyberBeam.visible = false;
            return;
        }
        this.group.visible = true;
        this.groundAura.visible = true;
        this.groundAura.position.set(boss.x, 0.09, boss.z);
        this.groundAura.rotation.z = elapsed * 0.7;
        const auraPulse = 1 + Math.sin(elapsed * 5.2) * 0.1;
        this.groundAura.scale.setScalar((boss.baseScale * 0.56) * auraPulse);
        this.auraMat.opacity = 0.25 + (boss.damage / boss.maxHp) * 0.35;

        const dmgRatio = boss.damage / boss.maxHp;
        // Progressive carving on the giant boss (eyes appear by 33%, full blazing mouth by 66%)
        const stage = dmgRatio * 2.25;
        // Swells menacingly as damaged (classic Pumpkin Invaders thrill!)
        const swell = boss.baseScale * (1 + dmgRatio * 0.36);
        const recoil = boss.recoil || 0;

        this.bodyMat.uniforms.uTime.value = elapsed;
        this.bodyMat.uniforms.uStage.value = stage;
        this.bodyMat.uniforms.uHitFlash.value = boss.hitFlash;

        this.group.position.set(
            boss.x,
            WORLD.FLIGHT_Y + 0.65 + Math.sin(elapsed * 2.6) * 0.22,
            boss.z
        );
        this.group.rotation.set(
            -0.38 + recoil * 0.22,
            Math.sin(elapsed * 1.5) * 0.24,
            Math.sin(elapsed * 2.1) * 0.08
        );
        this.group.scale.set(
            swell * (1 + recoil * 0.12),
            swell * (1 - recoil * 0.1),
            swell * (1 + recoil * 0.12)
        );

        // Blink transparency during teleport/mist-blink
        this.group.visible = boss.blinkTimer > 0 ? Math.sin(elapsed * 45) > -0.2 : true;

        // Animate accessories
        if (this.currentId === 'cyber' && this.orbiters.length >= 2) {
            this.orbiters[0].rotation.z = elapsed * 1.9;
            this.orbiters[0].rotation.x = Math.sin(elapsed) * 0.6;
            this.orbiters[1].rotation.y = -elapsed * 2.3;
        } else {
            for (let i = 0; i < this.orbiters.length; i++) {
                const a = elapsed * 2.2 + (i / this.orbiters.length) * Math.PI * 2;
                this.orbiters[i].position.set(
                    Math.cos(a) * 1.28,
                    0.15 + Math.sin(a * 2) * 0.25,
                    Math.sin(a) * 0.9
                );
                this.orbiters[i].rotation.y = -a;
            }
        }

        // Cyber boss telegraphed beam lane + active 3D vertical laser column
        if (boss.beamCharge > 0) {
            this.warningLane.visible = true;
            this.warningLane.position.set(boss.beamTargetX, 0.14, boss.z + 11.2);
            const pulse = 0.35 + 0.35 * Math.sin(elapsed * 32);
            this.warningMat.opacity = boss.beamFiring > 0 ? 0.85 : pulse * boss.beamCharge;
            this.warningMat.color.setHex(boss.beamFiring > 0 ? 0xffffff : 0xff2ec4);
            this.warningLane.scale.x = boss.beamFiring > 0 ? 1.25 : 0.75 + 0.25 * boss.beamCharge;

            this.cyberBeam.visible = boss.beamFiring > 0;
            if (boss.beamFiring > 0) {
                this.cyberBeam.position.set(boss.beamTargetX, WORLD.FLIGHT_Y, boss.z + 11.2);
                const w = 0.85 + Math.sin(elapsed * 60) * 0.22;
                this.cyberBeam.scale.set(w, w, 1);
            }
        } else {
            this.warningLane.visible = false;
            this.cyberBeam.visible = false;
        }
    }
}

/**
 * Pooled 3D Carving Knives (Normal + Giant Cyan Pierce Cleavers) via two InstancedMeshes.
 */
export class KnifePoolRenderer {
    constructor(scene, maxCount = 90) {
        this.maxCount = maxCount;

        // Silver triangular blade
        const bladeGeo = new THREE.ConeGeometry(0.11, 0.62, 4);
        bladeGeo.rotateX(-Math.PI / 2);
        bladeGeo.scale(1.0, 0.35, 1.0);
        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0xe6f2ff,
            emissive: 0x6ba6ff,
            emissiveIntensity: 0.75,
            roughness: 0.15,
            metalness: 0.9
        });
        this.bladeMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, maxCount);
        this.bladeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.bladeMesh.frustumCulled = false;
        this.bladeMesh.count = 0;
        scene.add(this.bladeMesh);

        // Orange handle
        const handleGeo = new THREE.BoxGeometry(0.1, 0.08, 0.28);
        handleGeo.translate(0, 0, 0.38);
        const handleMat = new THREE.MeshStandardMaterial({
            color: 0xff8014,
            emissive: 0xff5200,
            emissiveIntensity: 0.8
        });
        this.handleMesh = new THREE.InstancedMesh(handleGeo, handleMat, maxCount);
        this.handleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.handleMesh.frustumCulled = false;
        this.handleMesh.count = 0;
        scene.add(this.handleMesh);

        // Luminous blade streak contrail behind each knife for crisp arcade readability
        const trailGeo = new THREE.PlaneGeometry(0.24, 1.35);
        trailGeo.rotateX(-Math.PI / 2);
        trailGeo.translate(0, 0, 0.78);
        const trailMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, maxCount);
        this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.trailMesh.frustumCulled = false;
        this.trailMesh.setColorAt(0, new THREE.Color(0xffffff));
        this.trailMesh.count = 0;
        scene.add(this.trailMesh);

        this._dummy = new THREE.Object3D();
        this._trailDummy = new THREE.Object3D();
        this._color = new THREE.Color();
    }

    sync(bullets, elapsed) {
        let idx = 0;
        for (let i = 0; i < bullets.length && idx < this.maxCount; i++) {
            const b = bullets[i];
            if (!b.active) continue;
            const s = b.pierce ? 2.15 : 1.05;
            this._dummy.position.set(b.x, WORLD.FLIGHT_Y, b.z);
            this._dummy.rotation.set(0, 0, elapsed * (b.pierce ? 18 : 11) + b.spin);
            this._dummy.scale.set(s, s, s);
            this._dummy.updateMatrix();
            this.bladeMesh.setMatrixAt(idx, this._dummy.matrix);
            this.handleMesh.setMatrixAt(idx, this._dummy.matrix);

            this._trailDummy.position.set(b.x, WORLD.FLIGHT_Y - 0.04, b.z);
            this._trailDummy.rotation.set(0, 0, 0);
            this._trailDummy.scale.set(b.pierce ? 2.2 : 1.0, 1, b.pierce ? 1.8 : 1.0);
            this._trailDummy.updateMatrix();
            this.trailMesh.setMatrixAt(idx, this._trailDummy.matrix);
            this._color.setHex(b.pierce ? 0x45fff0 : 0xffb35c);
            this.trailMesh.setColorAt(idx, this._color);
            idx++;
        }
        this.bladeMesh.count = idx;
        this.handleMesh.count = idx;
        this.trailMesh.count = idx;
        this.bladeMesh.instanceMatrix.needsUpdate = true;
        this.handleMesh.instanceMatrix.needsUpdate = true;
        this.trailMesh.instanceMatrix.needsUpdate = true;
        if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    }
}

/**
 * Pooled Enemy Projectiles (Mini Pumpkin Grenades & Glowing Boss Shots) via InstancedMesh.
 */
export class EnemyShotRenderer {
    constructor(scene, maxCount = 80) {
        this.maxCount = maxCount;
        const geo = new THREE.IcosahedronGeometry(0.28, 1);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.setColorAt(0, new THREE.Color(0xffffff));
        this.mesh.count = 0;
        scene.add(this.mesh);

        this._dummy = new THREE.Object3D();
        this._color = new THREE.Color();
    }

    sync(shots, elapsed) {
        let idx = 0;
        for (let i = 0; i < shots.length && idx < this.maxCount; i++) {
            const s = shots[i];
            if (!s.active) continue;
            const pulse = 1 + Math.sin(elapsed * 18 + i) * 0.14;
            this._dummy.position.set(s.x, WORLD.FLIGHT_Y, s.z);
            this._dummy.rotation.set(elapsed * 4.5, elapsed * 5.2, 0);
            this._dummy.scale.setScalar(s.radius * 3.1 * pulse);
            this._dummy.updateMatrix();
            this.mesh.setMatrixAt(idx, this._dummy.matrix);
            this._color.setHex(s.colorHex);
            this.mesh.setColorAt(idx, this._color);
            idx++;
        }
        this.mesh.count = idx;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
}

/**
 * 3D Tumbling Carved Pumpkin Rind Shards (InstancedMesh) + Additive Sparks/Embers (Points).
 */
export class EffectsSystem {
    constructor(scene, glowTexture) {
        // 3D tumbling rind wedges
        this.maxShards = 150;
        this.shards = [];
        for (let i = 0; i < this.maxShards; i++) {
            this.shards.push({
                active: false,
                x: 0, y: 0, z: 0,
                vx: 0, vy: 0, vz: 0,
                rx: 0, ry: 0, rz: 0,
                vrx: 0, vry: 0,
                scale: 1,
                life: 0,
                maxLife: 1,
                colorHex: 0xff6a00
            });
        }
        const shardGeo = new THREE.DodecahedronGeometry(0.18, 0);
        shardGeo.scale(1.2, 0.55, 0.9);
        const shardMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xff5500,
            emissiveIntensity: 0.45,
            roughness: 0.5
        });
        this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.maxShards);
        this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.shardMesh.frustumCulled = false;
        this.shardMesh.setColorAt(0, new THREE.Color(0xffffff));
        this.shardMesh.count = 0;
        scene.add(this.shardMesh);

        // Glowing spark & smoke particles (single Points draw call)
        this.maxSparks = 280;
        this.sparks = [];
        this.sparkPos = new Float32Array(this.maxSparks * 3);
        this.sparkCol = new Float32Array(this.maxSparks * 3);
        for (let i = 0; i < this.maxSparks; i++) {
            this.sparks.push({
                active: false,
                x: 0, y: -50, z: 0,
                vx: 0, vy: 0, vz: 0,
                life: 0, maxLife: 1,
                r: 1, g: 0.7, b: 0.2
            });
            this.sparkPos[i * 3 + 1] = -50;
        }
        const sparkGeo = new THREE.BufferGeometry();
        sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
        sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
        const sparkMat = new THREE.PointsMaterial({
            map: glowTexture,
            size: 0.85,
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        this.sparkPoints.frustumCulled = false;
        scene.add(this.sparkPoints);

        // Expanding harvest light shockwave rings
        this.rings = [];
        const ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
        ringGeo.rotateX(-Math.PI / 2);
        for (let i = 0; i < 12; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffaa33,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const m = new THREE.Mesh(ringGeo, mat);
            m.visible = false;
            scene.add(m);
            this.rings.push({ mesh: m, mat, active: false, life: 0, maxLife: 0.4, maxScale: 3 });
        }

        // Warm candle smoke puffs rising from freshly carved & burst pumpkins
        this.smokePuffs = [];
        for (let i = 0; i < 18; i++) {
            const mat = new THREE.SpriteMaterial({
                map: glowTexture,
                color: 0x9b82a8,
                transparent: true,
                opacity: 0,
                depthWrite: false
            });
            const sp = new THREE.Sprite(mat);
            sp.visible = false;
            scene.add(sp);
            this.smokePuffs.push({
                sprite: sp,
                mat,
                active: false,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 0.8,
                baseScale: 1
            });
        }
        this._smokeCursor = 0;

        this._dummy = new THREE.Object3D();
        this._color = new THREE.Color();
        this._shardCursor = 0;
        this._sparkCursor = 0;
    }

    spawnCarveChips(x, z, colorHex = 0xff7a14, count = 6) {
        this._spawnShards(x, WORLD.FLIGHT_Y, z, colorHex, count, 4.2, 0.75);
        this._spawnSparks(x, WORLD.FLIGHT_Y, z, 0xffcc44, count + 2, 5.0);
        this.spawnSmoke(x, z, 1, 0.9);
    }

    spawnBurst(x, z, colorHex = 0xff6a00, scale = 1.0) {
        const shardCount = Math.min(26, Math.round(11 * scale));
        const sparkCount = Math.min(48, Math.round(18 * scale));
        this._spawnShards(x, WORLD.FLIGHT_Y, z, colorHex, shardCount, 6.8 * Math.sqrt(scale), 1.05 * Math.min(scale, 1.8));
        this._spawnSparks(x, WORLD.FLIGHT_Y, z, 0xffaa33, sparkCount, 8.2 * Math.sqrt(scale));
        this.spawnRing(x, z, colorHex, 2.5 * scale, 0.38);
        this.spawnSmoke(x, z, Math.min(4, Math.ceil(1.6 * scale)), 1.3 * scale);
    }

    spawnSmoke(x, z, count = 2, scale = 1.0) {
        for (let n = 0; n < count; n++) {
            const sm = this.smokePuffs[this._smokeCursor];
            this._smokeCursor = (this._smokeCursor + 1) % this.smokePuffs.length;
            sm.active = true;
            sm.life = 0;
            sm.maxLife = 0.65 + Math.random() * 0.4;
            sm.baseScale = (1.1 + Math.random() * 0.7) * Math.min(scale, 2.0);
            sm.vx = (Math.random() - 0.5) * 1.4;
            sm.vy = 1.6 + Math.random() * 1.4;
            sm.sprite.position.set(
                x + (Math.random() - 0.5) * 0.5,
                WORLD.FLIGHT_Y + 0.15,
                z + (Math.random() - 0.5) * 0.4
            );
            sm.sprite.scale.setScalar(sm.baseScale * 0.5);
            sm.mat.opacity = 0.42;
            sm.sprite.visible = true;
        }
    }

    spawnSparks(x, z, colorHex, count = 10, speed = 6.0) {
        this._spawnSparks(x, WORLD.FLIGHT_Y, z, colorHex, count, speed);
    }

    spawnRing(x, z, colorHex = 0xffaa33, maxScale = 3.0, duration = 0.36) {
        for (const r of this.rings) {
            if (!r.active) {
                r.active = true;
                r.life = 0;
                r.maxLife = duration;
                r.maxScale = maxScale;
                r.mat.color.setHex(colorHex);
                r.mat.opacity = 0.85;
                r.mesh.position.set(x, WORLD.FLIGHT_Y - 0.15, z);
                r.mesh.scale.setScalar(0.4);
                r.mesh.visible = true;
                return;
            }
        }
    }

    _spawnShards(x, y, z, colorHex, count, speed, baseScale) {
        for (let n = 0; n < count; n++) {
            const s = this.shards[this._shardCursor];
            this._shardCursor = (this._shardCursor + 1) % this.maxShards;
            const a = Math.random() * Math.PI * 2;
            const sp = speed * (0.4 + Math.random() * 0.85);
            s.active = true;
            s.x = x + (Math.random() - 0.5) * 0.4;
            s.y = y + (Math.random() - 0.5) * 0.3;
            s.z = z + (Math.random() - 0.5) * 0.4;
            s.vx = Math.cos(a) * sp;
            s.vy = 2.8 + Math.random() * 4.5;
            s.vz = Math.sin(a) * sp;
            s.rx = Math.random() * 6;
            s.ry = Math.random() * 6;
            s.rz = Math.random() * 6;
            s.vrx = (Math.random() - 0.5) * 14;
            s.vry = (Math.random() - 0.5) * 14;
            s.scale = baseScale * (0.65 + Math.random() * 0.75);
            s.life = 0;
            s.maxLife = 0.55 + Math.random() * 0.45;
            s.colorHex = colorHex;
        }
    }

    _spawnSparks(x, y, z, colorHex, count, speed) {
        this._color.setHex(colorHex);
        for (let n = 0; n < count; n++) {
            const p = this.sparks[this._sparkCursor];
            this._sparkCursor = (this._sparkCursor + 1) % this.maxSparks;
            const a = Math.random() * Math.PI * 2;
            const sp = speed * (0.3 + Math.random() * 0.9);
            p.active = true;
            p.x = x;
            p.y = y + (Math.random() - 0.5) * 0.35;
            p.z = z;
            p.vx = Math.cos(a) * sp;
            p.vy = 1.2 + Math.random() * 3.8;
            p.vz = Math.sin(a) * sp;
            p.life = 0;
            p.maxLife = 0.32 + Math.random() * 0.35;
            p.r = this._color.r;
            p.g = this._color.g;
            p.b = this._color.b;
        }
    }

    update(dt) {
        // Update 3D shards
        let sIdx = 0;
        for (let i = 0; i < this.maxShards; i++) {
            const s = this.shards[i];
            if (!s.active) continue;
            s.life += dt;
            if (s.life >= s.maxLife) {
                s.active = false;
                continue;
            }
            s.vy -= 13.5 * dt;
            s.x += s.vx * dt;
            s.y = Math.max(0.12, s.y + s.vy * dt);
            s.z += s.vz * dt;
            s.rx += s.vrx * dt;
            s.ry += s.vry * dt;

            const t = 1 - s.life / s.maxLife;
            this._dummy.position.set(s.x, s.y, s.z);
            this._dummy.rotation.set(s.rx, s.ry, s.rz);
            this._dummy.scale.setScalar(s.scale * Math.min(1, t * 2.2));
            this._dummy.updateMatrix();
            this.shardMesh.setMatrixAt(sIdx, this._dummy.matrix);
            this._color.setHex(s.colorHex);
            this.shardMesh.setColorAt(sIdx, this._color);
            sIdx++;
        }
        this.shardMesh.count = sIdx;
        this.shardMesh.instanceMatrix.needsUpdate = true;
        if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;

        // Update sparks
        for (let i = 0; i < this.maxSparks; i++) {
            const p = this.sparks[i];
            const idx = i * 3;
            if (!p.active) {
                this.sparkPos[idx + 1] = -50;
                continue;
            }
            p.life += dt;
            if (p.life >= p.maxLife) {
                p.active = false;
                this.sparkPos[idx + 1] = -50;
                continue;
            }
            p.vy -= 4.5 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            const fade = 1 - p.life / p.maxLife;
            this.sparkPos[idx] = p.x;
            this.sparkPos[idx + 1] = p.y;
            this.sparkPos[idx + 2] = p.z;
            this.sparkCol[idx] = p.r * fade;
            this.sparkCol[idx + 1] = p.g * fade;
            this.sparkCol[idx + 2] = p.b * fade;
        }
        this.sparkPoints.geometry.attributes.position.needsUpdate = true;
        this.sparkPoints.geometry.attributes.color.needsUpdate = true;

        // Update expanding shockwave rings
        for (const r of this.rings) {
            if (!r.active) continue;
            r.life += dt;
            if (r.life >= r.maxLife) {
                r.active = false;
                r.mesh.visible = false;
                continue;
            }
            const t = r.life / r.maxLife;
            r.mesh.scale.setScalar(0.4 + t * r.maxScale);
            r.mat.opacity = (1 - t) * 0.8;
        }

        // Update warm candle smoke wisps
        for (const sm of this.smokePuffs) {
            if (!sm.active) continue;
            sm.life += dt;
            if (sm.life >= sm.maxLife) {
                sm.active = false;
                sm.sprite.visible = false;
                continue;
            }
            const t = sm.life / sm.maxLife;
            sm.sprite.position.x += sm.vx * dt;
            sm.sprite.position.y += sm.vy * dt;
            sm.sprite.scale.setScalar(sm.baseScale * (0.55 + t * 1.45));
            sm.mat.opacity = (1 - t) * 0.36;
        }
    }
}

/**
 * Laser Beam Visuals (up to 3 simultaneous cyan plasma beams: player + 2 outermost clones).
 */
export class LaserBeamPool {
    constructor(scene) {
        this.beams = [];
        const outerGeo = new THREE.CylinderGeometry(0.28, 0.28, 26, 10, 1, true);
        outerGeo.rotateX(Math.PI / 2);
        outerGeo.translate(0, 0, -13);

        const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 26, 8, 1, true);
        coreGeo.rotateX(Math.PI / 2);
        coreGeo.translate(0, 0, -13);

        const outerMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        for (let i = 0; i < 3; i++) {
            const g = new THREE.Group();
            g.add(new THREE.Mesh(outerGeo, outerMat));
            g.add(new THREE.Mesh(coreGeo, coreMat));
            g.visible = false;
            scene.add(g);
            this.beams.push(g);
        }
    }

    sync(activeOrigins, elapsed) {
        const pulse = 0.9 + Math.sin(elapsed * 42) * 0.16;
        for (let i = 0; i < this.beams.length; i++) {
            if (i < activeOrigins.length) {
                const o = activeOrigins[i];
                this.beams[i].visible = true;
                this.beams[i].position.set(o.x, WORLD.FLIGHT_Y, o.z - 0.45);
                this.beams[i].scale.set(pulse, pulse, 1);
            } else {
                this.beams[i].visible = false;
            }
        }
    }
}

/**
 * Power-up 3D Glowing Coins Pool (spinning arcade tokens with clear procedural icons).
 */
export class PowerUpRenderer {
    constructor(scene) {
        this.materials = {};
        for (const key of Object.keys(POWERUP_INFO)) {
            const info = POWERUP_INFO[key];
            const tex = createPowerUpTexture(key, info.css, info.short);
            this.materials[key] = new THREE.SpriteMaterial({
                map: tex,
                transparent: true,
                depthWrite: false
            });
        }
        // Extra life heart token material
        const lifeTex = createPowerUpTexture('shield', '#ff4fa3', '+1 UP');
        this.materials.extralife = new THREE.SpriteMaterial({
            map: lifeTex,
            transparent: true,
            depthWrite: false
        });

        this.sprites = [];
        for (let i = 0; i < 16; i++) {
            const s = new THREE.Sprite(this.materials.shield);
            s.visible = false;
            s.scale.set(1.25, 1.25, 1);
            scene.add(s);
            this.sprites.push(s);
        }
    }

    sync(powerUps, elapsed) {
        for (let i = 0; i < this.sprites.length; i++) {
            if (i < powerUps.length && powerUps[i].active) {
                const p = powerUps[i];
                const sp = this.sprites[i];
                sp.visible = true;
                sp.material = this.materials[p.type] || this.materials.shield;
                const pulse = 1.22 + Math.sin(elapsed * 9 + i) * 0.12;
                sp.scale.set(pulse, pulse, 1);
                sp.position.set(p.x, WORLD.FLIGHT_Y + 0.15 + Math.sin(elapsed * 6 + i) * 0.14, p.z);
            } else {
                this.sprites[i].visible = false;
            }
        }
    }
}

/**
 * Bonus Flying Witch on a Broomstick (streaks across moonlit sky for +1 Life!).
 */
export function createWitchMesh() {
    const group = new THREE.Group();
    const broom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x7c4a1d })
    );
    broom.rotation.z = Math.PI / 2;
    group.add(broom);

    const bristles = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.55, 6),
        new THREE.MeshStandardMaterial({ color: 0xd9a838 })
    );
    bristles.rotation.z = -Math.PI / 2;
    bristles.position.x = -0.88;
    group.add(bristles);

    const cloak = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.72, 7),
        new THREE.MeshStandardMaterial({ color: 0x1a0c2e, emissive: 0x2a104f, emissiveIntensity: 0.6 })
    );
    cloak.position.set(0.08, 0.32, 0);
    group.add(cloak);

    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x8ef58e, emissive: 0x2f752f, emissiveIntensity: 0.5 })
    );
    head.position.set(0.1, 0.74, 0);
    group.add(head);

    const hat = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.55, 7),
        new THREE.MeshStandardMaterial({ color: 0x4b118a, emissive: 0x6218ad, emissiveIntensity: 0.7 })
    );
    hat.position.set(0.08, 1.06, 0);
    hat.rotation.z = 0.18;
    group.add(hat);

    group.visible = false;
    return group;
}
