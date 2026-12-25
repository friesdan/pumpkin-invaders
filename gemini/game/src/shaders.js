import * as THREE from 'three';

/**
 * Custom instanced 3D pumpkin material with progressive jack-o'-lantern face carving,
 * recessed bevel rim, flickering inner candlelight, moonlight rim glow, and hit flash.
 * Standard WebGL1/WebGL2 GLSL for rock-solid iOS Safari compatibility.
 */
export function createInstancedPumpkinMaterial(faceAtlas) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uFaceAtlas: { value: faceAtlas },
            uTime: { value: 0 },
            uLightDir: { value: new THREE.Vector3(-0.35, 0.72, 0.58).normalize() },
            uMoonColor: { value: new THREE.Color(0xcbdcff) }
        },
        vertexShader: /* glsl */ `
            attribute vec3 aColor;
            attribute vec4 aState; // x = stage (0..2), y = faceStyle (0..2), z = hitFlash (0..1), w = phase

            varying vec3 vNormalWorld;
            varying vec3 vViewDir;
            varying vec3 vLocalPos;
            varying vec3 vColor;
            varying vec4 vState;

            void main() {
                vColor = aColor;
                vState = aState;
                vLocalPos = position;

                mat4 modelMat = modelMatrix * instanceMatrix;
                vec4 worldPos = modelMat * vec4(position, 1.0);
                vNormalWorld = normalize(mat3(modelMat) * normal);
                vViewDir = normalize(cameraPosition - worldPos.xyz);

                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D uFaceAtlas;
            uniform float uTime;
            uniform vec3 uLightDir;
            uniform vec3 uMoonColor;

            varying vec3 vNormalWorld;
            varying vec3 vViewDir;
            varying vec3 vLocalPos;
            varying vec3 vColor;
            varying vec4 vState;

            void main() {
                vec3 N = normalize(vNormalWorld);
                vec3 V = normalize(vViewDir);

                // Organic ribbed skin darkening in vertical creases
                float angle = atan(vLocalPos.x, vLocalPos.z);
                float rib = 0.5 + 0.5 * cos(angle * 10.0);
                vec3 baseSkin = vColor * mix(0.66, 1.14, rib);

                // Top & bottom subtle shading
                float vertGrad = smoothstep(-0.6, 0.5, vLocalPos.y);
                baseSkin *= mix(0.72, 1.08, vertGrad);

                // Diffuse + moonlight rim + specular wax sheen
                float ndl = max(dot(N, uLightDir), 0.0);
                vec3 H = normalize(uLightDir + V);
                float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.36;
                float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);

                vec3 lit = baseSkin * (0.36 + 0.86 * ndl)
                         + uMoonColor * (rim * 0.56 + spec);

                // Project front face UVs onto the forward (+Z) hemisphere of the pumpkin (radius ~0.64)
                float frontMask = smoothstep(0.06, 0.28, vLocalPos.z);
                float u = clamp(vLocalPos.x * 0.64 + 0.5, 0.02, 0.98);
                float styleIdx = floor(vState.y + 0.5);
                float localV = clamp(0.5 - vLocalPos.y * 0.78, 0.04, 0.96);
                // Atlas has 3 rows stacked top-to-bottom; CanvasTexture flipY = true
                float vAtlas = (2.0 - styleIdx + (1.0 - localV)) / 3.0;

                vec3 maskSample = texture2D(uFaceAtlas, vec2(u, vAtlas)).rgb;
                float stage = vState.x;
                float eyeOn = smoothstep(0.35, 0.85, stage);
                float mouthOn = smoothstep(1.35, 1.85, stage);

                float carveCut = max(maskSample.r * eyeOn, maskSample.g * mouthOn) * frontMask;
                float bevelGlow = maskSample.b * max(eyeOn * 0.55, mouthOn) * frontMask;

                // Animated flickering inner candlelight
                float flicker = 0.86
                    + 0.14 * sin(uTime * 15.0 + vState.w * 6.283)
                    + 0.07 * sin(uTime * 27.0 + vLocalPos.y * 8.0);

                // Carved rind rim (warm orange-gold cut flesh around edges)
                vec3 cutRind = vec3(1.0, 0.44, 0.06) * (0.95 * flicker);
                lit = mix(lit, lit * 0.65 + cutRind * 0.65, clamp(bevelGlow * (1.0 - carveCut) * 0.95, 0.0, 1.0));

                // Glowing fire interior inside carved eyes, nose, and mouth
                float innerGrad = smoothstep(-0.35, 0.35, -vLocalPos.y);
                vec3 fireCore = mix(vec3(1.0, 0.94, 0.52), vec3(1.0, 0.48, 0.05), innerGrad) * (1.55 * flicker);
                // Extra intensity when fully carved (Stage 2)
                fireCore *= mix(1.0, 1.25, mouthOn);

                vec3 color = mix(lit, fireCore, smoothstep(0.25, 0.62, carveCut));

                // Subtle warm glow bleeding onto surrounding ribs when fully carved
                color += vec3(1.0, 0.42, 0.05) * (mouthOn * 0.14 * frontMask * flicker);

                // Crisp white-amber impact flash on hit
                color = mix(color, vec3(1.0, 0.96, 0.84), vState.z * 0.82);

                gl_FragColor = vec4(color, 1.0);
            }
        `
    });
}

/**
 * Custom single-mesh Boss Pumpkin Shader (same glowing progressive carving + custom glow tint).
 */
export function createBossPumpkinMaterial(faceAtlas) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uFaceAtlas: { value: faceAtlas },
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(0xff5a14) },
            uGlowColor: { value: new THREE.Color(0xffcc44) },
            uStage: { value: 0 },
            uFaceStyle: { value: 1 },
            uHitFlash: { value: 0 },
            uLightDir: { value: new THREE.Vector3(-0.32, 0.72, 0.62).normalize() }
        },
        vertexShader: /* glsl */ `
            varying vec3 vNormalWorld;
            varying vec3 vViewDir;
            varying vec3 vLocalPos;

            void main() {
                vLocalPos = position;
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vNormalWorld = normalize(mat3(modelMatrix) * normal);
                vViewDir = normalize(cameraPosition - worldPos.xyz);
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D uFaceAtlas;
            uniform float uTime;
            uniform vec3 uColor;
            uniform vec3 uGlowColor;
            uniform float uStage;
            uniform float uFaceStyle;
            uniform float uHitFlash;
            uniform vec3 uLightDir;

            varying vec3 vNormalWorld;
            varying vec3 vViewDir;
            varying vec3 vLocalPos;

            void main() {
                vec3 N = normalize(vNormalWorld);
                vec3 V = normalize(vViewDir);

                float angle = atan(vLocalPos.x, vLocalPos.z);
                float rib = 0.5 + 0.5 * cos(angle * 12.0);
                vec3 baseSkin = uColor * mix(0.65, 1.15, rib);

                float ndl = max(dot(N, uLightDir), 0.0);
                vec3 H = normalize(uLightDir + V);
                float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.42;
                float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);

                vec3 lit = baseSkin * (0.36 + 0.88 * ndl)
                         + uGlowColor * (rim * 0.78)
                         + vec3(0.85, 0.9, 1.0) * spec;

                float frontMask = smoothstep(0.08, 0.34, vLocalPos.z);
                float u = clamp(vLocalPos.x * 0.48 + 0.5, 0.02, 0.98);
                float localV = clamp(0.5 - vLocalPos.y * 0.60, 0.04, 0.96);
                float vAtlas = (2.0 - floor(uFaceStyle + 0.5) + (1.0 - localV)) / 3.0;

                vec3 maskSample = texture2D(uFaceAtlas, vec2(u, vAtlas)).rgb;
                float eyeOn = smoothstep(0.2, 0.95, uStage);
                float mouthOn = smoothstep(1.15, 1.95, uStage);

                float carveCut = max(maskSample.r * eyeOn, maskSample.g * mouthOn) * frontMask;
                float bevel = maskSample.b * max(eyeOn * 0.6, mouthOn) * frontMask;

                float flicker = 0.85 + 0.15 * sin(uTime * 16.0) + 0.08 * cos(uTime * 29.0 + vLocalPos.x * 6.0);
                vec3 fireCore = mix(vec3(1.0, 0.98, 0.72), uGlowColor, 0.45) * (1.75 * flicker);

                lit = mix(lit, lit * 0.6 + uGlowColor * 0.55, clamp(bevel * (1.0 - carveCut), 0.0, 1.0));
                vec3 color = mix(lit, fireCore, smoothstep(0.24, 0.60, carveCut));

                // Glowing cracks appear when boss is near death (stage > 1.7)
                float anger = smoothstep(1.5, 2.0, uStage);
                float crack = smoothstep(0.92, 0.99, sin(angle * 12.0 + vLocalPos.y * 9.0) * 0.5 + 0.5);
                color += uGlowColor * crack * anger * 0.65 * flicker;

                color = mix(color, vec3(1.0, 0.97, 0.9), uHitFlash * 0.85);
                gl_FragColor = vec4(color, 1.0);
            }
        `
    });
}

/**
 * Swirling moonlit ground fog & orchard lane shader.
 */
export function createGroundMistMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uBossTint: { value: new THREE.Color(0x281845) },
            uFlash: { value: 0 }
        },
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            varying vec3 vWorldPos;
            void main() {
                vUv = uv;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform vec3 uBossTint;
            uniform float uFlash;
            varying vec2 vUv;
            varying vec3 vWorldPos;

            float hash(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
            }

            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
                    u.y
                );
            }

            void main() {
                vec2 p = vWorldPos.xz * 0.14;
                float n1 = noise(p + vec2(uTime * 0.12, uTime * 0.35));
                float n2 = noise(p * 2.1 - vec2(uTime * 0.18, -uTime * 0.25));
                float mist = n1 * 0.62 + n2 * 0.38;

                // Dark autumnal earth with moonlight-tinted rolling fog
                vec3 earth = vec3(0.035, 0.022, 0.068);
                vec3 moonMist = mix(vec3(0.14, 0.11, 0.28), uBossTint, 0.45);
                vec3 col = mix(earth, moonMist, smoothstep(0.28, 0.82, mist));

                // Subtle glowing lane rails at PLAY_MIN_X / PLAY_MAX_X (+/- 6.4)
                float edgeDist = abs(abs(vWorldPos.x) - 6.7);
                float rail = exp(-edgeDist * 4.5) * smoothstep(-16.0, -8.0, vWorldPos.z) * smoothstep(12.5, 8.5, vWorldPos.z);
                col += vec3(0.58, 0.28, 0.85) * rail * 0.36;

                // Subtle breach danger line near z = 6.1
                float breachDist = abs(vWorldPos.z - 6.1);
                float breachLine = exp(-breachDist * 7.0) * smoothstep(7.0, 5.5, abs(vWorldPos.x));
                col += vec3(0.95, 0.36, 0.12) * breachLine * 0.22;

                // Moonlight pool toward horizon
                float moonPool = exp(-length((vWorldPos.xz - vec2(0.0, -14.0)) * vec2(0.09, 0.07)));
                col += vec3(0.95, 0.64, 0.28) * moonPool * (0.20 + mist * 0.16);

                // Fade into horizon mist
                float horizonFade = smoothstep(-28.0, -10.0, vWorldPos.z);
                col = mix(vec3(0.06, 0.04, 0.13), col, horizonFade);

                // Impact flash from explosions
                col += vec3(1.0, 0.56, 0.2) * uFlash * 0.18;

                gl_FragColor = vec4(col, 1.0);
            }
        `
    });
}

/**
 * Fresnel energy shield dome shader for the bat ship.
 */
export function createShieldMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: {
            uColor: { value: new THREE.Color(0x35ff7a) },
            uAlpha: { value: 0.65 },
            uTime: { value: 0 },
            uHit: { value: 0 }
        },
        vertexShader: /* glsl */ `
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            varying vec3 vLocal;
            void main() {
                vLocal = position;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vNormalW = normalize(mat3(modelMatrix) * normal);
                vViewDir = normalize(cameraPosition - wp.xyz);
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            uniform float uAlpha;
            uniform float uTime;
            uniform float uHit;
            varying vec3 vNormalW;
            varying vec3 vViewDir;
            varying vec3 vLocal;

            void main() {
                float fresnel = pow(1.0 - max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0), 2.2);
                float scan = 0.85 + 0.15 * sin(vLocal.y * 14.0 - uTime * 6.0);
                float alpha = (fresnel * 0.85 + 0.12 + uHit * 0.5) * uAlpha * scan;
                vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), uHit * 0.65);
                gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
            }
        `
    });
}
