import * as THREE from 'three';

function createCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

/**
 * Generates a 3-row carved face atlas for progressive jack-o'-lantern carving.
 * Red channel = Eyes cutout mask (Stage 1+)
 * Green channel = Nose + Mouth cutout mask (Stage 2+)
 * Blue channel = Soft inner bevel / carved rind rim around cutouts
 */
export function createCarvedFaceAtlas() {
    const size = 512;
    const rows = 3;
    const rowH = size / rows;

    const eyeCanvas = createCanvas(size, size);
    const mouthCanvas = createCanvas(size, size);
    const eyeCtx = eyeCanvas.getContext('2d');
    const mouthCtx = mouthCanvas.getContext('2d');

    eyeCtx.fillStyle = '#000';
    eyeCtx.fillRect(0, 0, size, size);
    mouthCtx.fillStyle = '#000';
    mouthCtx.fillRect(0, 0, size, size);

    const drawEyes = (ctx, style, cx, cy, s) => {
        ctx.fillStyle = '#fff';
        if (style === 0) {
            // Classic jagged triangles
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * s * 0.24, cy - s * 0.16);
                ctx.lineTo(cx + dir * s * 0.08, cy + s * 0.02);
                ctx.lineTo(cx + dir * s * 0.36, cy + s * 0.02);
                ctx.closePath();
                ctx.fill();
            }
        } else if (style === 1) {
            // Wicked slanted angry eyes
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * s * 0.07, cy - s * 0.01);
                ctx.lineTo(cx + dir * s * 0.36, cy - s * 0.18);
                ctx.lineTo(cx + dir * s * 0.32, cy + s * 0.04);
                ctx.lineTo(cx + dir * s * 0.12, cy + s * 0.06);
                ctx.closePath();
                ctx.fill();
            }
        } else {
            // Spooky crescent / diamond eyes
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * s * 0.22, cy - s * 0.19);
                ctx.lineTo(cx + dir * s * 0.36, cy - s * 0.05);
                ctx.lineTo(cx + dir * s * 0.22, cy + s * 0.07);
                ctx.lineTo(cx + dir * s * 0.08, cy - s * 0.05);
                ctx.closePath();
                ctx.fill();
            }
        }
    };

    const drawNoseAndMouth = (ctx, style, cx, cy, s) => {
        ctx.fillStyle = '#fff';
        // Nose
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.01);
        ctx.lineTo(cx - s * 0.07, cy + s * 0.12);
        ctx.lineTo(cx + s * 0.07, cy + s * 0.12);
        ctx.closePath();
        ctx.fill();

        if (style === 0) {
            // Classic zigzag jack-o'-lantern grin
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.38, cy + s * 0.18);
            ctx.lineTo(cx - s * 0.24, cy + s * 0.30);
            ctx.lineTo(cx - s * 0.14, cy + s * 0.21);
            ctx.lineTo(cx, cy + s * 0.33);
            ctx.lineTo(cx + s * 0.14, cy + s * 0.21);
            ctx.lineTo(cx + s * 0.24, cy + s * 0.30);
            ctx.lineTo(cx + s * 0.38, cy + s * 0.18);
            ctx.lineTo(cx + s * 0.30, cy + s * 0.39);
            ctx.lineTo(cx + s * 0.14, cy + s * 0.32);
            ctx.lineTo(cx, cy + s * 0.42);
            ctx.lineTo(cx - s * 0.14, cy + s * 0.32);
            ctx.lineTo(cx - s * 0.30, cy + s * 0.39);
            ctx.closePath();
            ctx.fill();
        } else if (style === 1) {
            // Fanged scary roar
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.39, cy + s * 0.20);
            ctx.quadraticCurveTo(cx, cy + s * 0.12, cx + s * 0.39, cy + s * 0.20);
            ctx.quadraticCurveTo(cx + s * 0.30, cy + s * 0.43, cx, cy + s * 0.43);
            ctx.quadraticCurveTo(cx - s * 0.30, cy + s * 0.43, cx - s * 0.39, cy + s * 0.20);
            ctx.closePath();
            ctx.fill();
            // Carve fang silhouettes in black
            ctx.fillStyle = '#000';
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * s * 0.22, cy + s * 0.16);
                ctx.lineTo(cx + dir * s * 0.16, cy + s * 0.29);
                ctx.lineTo(cx + dir * s * 0.10, cy + s * 0.17);
                ctx.closePath();
                ctx.fill();

                ctx.beginPath();
                ctx.moveTo(cx + dir * s * 0.12, cy + s * 0.42);
                ctx.lineTo(cx + dir * s * 0.07, cy + s * 0.32);
                ctx.lineTo(cx + dir * s * 0.02, cy + s * 0.42);
                ctx.closePath();
                ctx.fill();
            }
        } else {
            // Toothy mischievous grin
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.38, cy + s * 0.21);
            ctx.quadraticCurveTo(cx, cy + s * 0.26, cx + s * 0.38, cy + s * 0.21);
            ctx.quadraticCurveTo(cx + s * 0.28, cy + s * 0.42, cx, cy + s * 0.42);
            ctx.quadraticCurveTo(cx - s * 0.28, cy + s * 0.42, cx - s * 0.38, cy + s * 0.21);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#000';
            ctx.fillRect(cx - s * 0.18, cy + s * 0.21, s * 0.09, s * 0.09);
            ctx.fillRect(cx + s * 0.08, cy + s * 0.33, s * 0.09, s * 0.10);
            ctx.fillRect(cx - s * 0.02, cy + s * 0.22, s * 0.08, s * 0.08);
        }
    };

    // Draw each face style centered in its horizontal band (face occupies front UV region)
    for (let row = 0; row < rows; row++) {
        const cy = row * rowH + rowH * 0.48;
        const cx = size * 0.5;
        const scale = rowH * 0.92;
        drawEyes(eyeCtx, row, cx, cy, scale);
        drawNoseAndMouth(mouthCtx, row, cx, cy, scale);
    }

    // Create soft bevel rim canvas using shadowBlur (100% reliable across all iOS Safari versions)
    const rimCanvas = createCanvas(size, size);
    const rimCtx = rimCanvas.getContext('2d');
    rimCtx.fillStyle = '#000';
    rimCtx.fillRect(0, 0, size, size);
    rimCtx.shadowColor = '#ffffff';
    rimCtx.shadowBlur = 12;
    rimCtx.drawImage(eyeCanvas, 0, 0);
    rimCtx.drawImage(mouthCanvas, 0, 0);
    rimCtx.shadowBlur = 6;
    rimCtx.drawImage(eyeCanvas, 0, 0);
    rimCtx.drawImage(mouthCanvas, 0, 0);
    rimCtx.shadowBlur = 0;

    // Pack R = eyes, G = mouth+nose, B = soft bevel halo
    const outCanvas = createCanvas(size, size);
    const outCtx = outCanvas.getContext('2d');
    const eyeData = eyeCtx.getImageData(0, 0, size, size).data;
    const mouthData = mouthCtx.getImageData(0, 0, size, size).data;
    const rimData = rimCtx.getImageData(0, 0, size, size).data;
    const outImg = outCtx.createImageData(size, size);
    const out = outImg.data;

    for (let i = 0; i < out.length; i += 4) {
        out[i] = eyeData[i];
        out[i + 1] = mouthData[i];
        out[i + 2] = rimData[i];
        out[i + 3] = 255;
    }
    outCtx.putImageData(outImg, 0, 0);

    const tex = new THREE.CanvasTexture(outCanvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Soft radial glow texture for sparks, moonlight halo, smoke puffs, and laser bloom.
 */
export function createGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,180,90,0.45)', outer = 'rgba(0,0,0,0)') {
    const c = createCanvas(128, 128);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}

/**
 * Painted Harvest Moon texture with warm amber craters and misty surface mottling.
 */
export function createHarvestMoonTexture() {
    const size = 512;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.44;

    // Outer moon aura
    const aura = ctx.createRadialGradient(cx, cy, r * 0.78, cx, cy, size * 0.5);
    aura.addColorStop(0, 'rgba(255, 224, 150, 0.85)');
    aura.addColorStop(0.55, 'rgba(255, 166, 74, 0.25)');
    aura.addColorStop(1, 'rgba(255, 130, 40, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, size, size);

    // Moon disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    const base = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.22, r * 0.1, cx, cy, r * 1.1);
    base.addColorStop(0, '#fff7dc');
    base.addColorStop(0.55, '#ffd789');
    base.addColorStop(0.88, '#e89b44');
    base.addColorStop(1, '#c46a24');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Soft maria / craters
    const craters = [
        [-0.28, -0.18, 0.22, 0.14],
        [0.18, -0.24, 0.19, 0.12],
        [0.24, 0.12, 0.25, 0.15],
        [-0.12, 0.22, 0.18, 0.11],
        [-0.36, 0.15, 0.12, 0.10],
        [0.02, -0.02, 0.14, 0.09],
        [0.34, -0.05, 0.11, 0.10]
    ];
    for (const [ox, oy, cr, alpha] of craters) {
        const g = ctx.createRadialGradient(
            cx + ox * r,
            cy + oy * r,
            cr * r * 0.1,
            cx + ox * r,
            cy + oy * r,
            cr * r
        );
        g.addColorStop(0, `rgba(148, 72, 24, ${alpha})`);
        g.addColorStop(0.75, `rgba(170, 88, 30, ${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(170, 88, 30, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox * r, cy + oy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Subtle rim glow
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.65)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}

/**
 * Power-up badge face texture with clear arcade iconography.
 */
export function createPowerUpTexture(type, hexColor, label) {
    const size = 128;
    const c = createCanvas(size, size);
    const ctx = c.getContext('2d');
    const cx = 64;
    const cy = 64;

    const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 60);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.32, hexColor);
    bg.addColorStop(0.85, '#120822');
    bg.addColorStop(1, hexColor);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 55, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#090414';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hexColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (type === 'laser') {
        // Lightning bolt
        ctx.beginPath();
        ctx.moveTo(72, 26);
        ctx.lineTo(48, 66);
        ctx.lineTo(65, 66);
        ctx.lineTo(54, 102);
        ctx.lineTo(84, 56);
        ctx.lineTo(66, 56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else if (type === 'clone') {
        // Twin bat wings icon
        for (const ox of [-16, 16]) {
            ctx.beginPath();
            ctx.moveTo(cx + ox, 44);
            ctx.lineTo(cx + ox - 14, 70);
            ctx.lineTo(cx + ox, 62);
            ctx.lineTo(cx + ox + 14, 70);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
    } else if (type === 'shield') {
        // Crest shield
        ctx.beginPath();
        ctx.moveTo(cx, 28);
        ctx.lineTo(92, 42);
        ctx.lineTo(86, 76);
        ctx.lineTo(cx, 98);
        ctx.lineTo(42, 76);
        ctx.lineTo(36, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else if (type === 'autoshoot') {
        // Triple rapid darts
        for (const ox of [-18, 0, 18]) {
            ctx.beginPath();
            ctx.moveTo(cx + ox, 32);
            ctx.lineTo(cx + ox - 7, 56);
            ctx.lineTo(cx + ox + 7, 56);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(cx + ox - 3, 56, 6, 26);
        }
    } else if (type === 'pierce') {
        // Oversized carving blade
        ctx.beginPath();
        ctx.moveTo(cx, 22);
        ctx.lineTo(78, 72);
        ctx.lineTo(69, 72);
        ctx.lineTo(69, 98);
        ctx.lineTo(59, 98);
        ctx.lineTo(59, 72);
        ctx.lineTo(50, 72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, 110);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}
