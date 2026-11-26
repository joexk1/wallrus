import * as THREE from 'three';

export const meta = {
  title: 'Cipher Monolith Field',
  category: 'Cyber & Sci-Fi',
  author: 'Wallrus Core',
  description:
    'Infinite architectural expanse of hovering dark smoked-glass monoliths etched with cascading katakana and hex glyph streams above a mirror-grid floor and volumetric mist.',
  controls: [
    { key: '1', label: 'Emerald Cipher' },
    { key: '2', label: 'Ghost Cyan' },
    { key: '3', label: 'Sentinel Red' },
    { key: '4', label: 'Golden Construct' },
    { key: 'Space', label: 'Decryption Wave' },
  ],
};

const PRESETS = {
  '1': {
    name: 'Emerald Cipher',
    bgSky: new THREE.Color(0x020806),
    fogColor: new THREE.Color(0x030e09),
    fogDensity: 0.0165,
    glyphCore: new THREE.Color(0x10f578),
    glyphHead: new THREE.Color(0xd9ffe9),
    waveAccent: new THREE.Color(0x22d3ee),
    glassTint: new THREE.Color(0x04120c),
    mistColor: new THREE.Color(0x0c3b24),
    rainSpeed: 1.0,
    exposure: 1.06,
  },
  '2': {
    name: 'Ghost Cyan',
    bgSky: new THREE.Color(0x020712),
    fogColor: new THREE.Color(0x041022),
    fogDensity: 0.016,
    glyphCore: new THREE.Color(0x22d3ee),
    glyphHead: new THREE.Color(0xe0faff),
    waveAccent: new THREE.Color(0x34d399),
    glassTint: new THREE.Color(0x051326),
    mistColor: new THREE.Color(0x0c2d48),
    rainSpeed: 1.08,
    exposure: 1.08,
  },
  '3': {
    name: 'Sentinel Red',
    bgSky: new THREE.Color(0x0a0204),
    fogColor: new THREE.Color(0x140408),
    fogDensity: 0.0175,
    glyphCore: new THREE.Color(0xff294d),
    glyphHead: new THREE.Color(0xffdde3),
    waveAccent: new THREE.Color(0xff9e2c),
    glassTint: new THREE.Color(0x180509),
    mistColor: new THREE.Color(0x3b0a14),
    rainSpeed: 1.28,
    exposure: 1.08,
  },
  '4': {
    name: 'Golden Construct',
    bgSky: new THREE.Color(0x090602),
    fogColor: new THREE.Color(0x140e04),
    fogDensity: 0.016,
    glyphCore: new THREE.Color(0xfbbf24),
    glyphHead: new THREE.Color(0xfffbeb),
    waveAccent: new THREE.Color(0x38bdf8),
    glassTint: new THREE.Color(0x171005),
    mistColor: new THREE.Color(0x382608),
    rainSpeed: 0.92,
    exposure: 1.04,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 50;
  camera.near = 0.3;
  camera.far = 220;
  camera.position.set(0.0, 6.8, 25.0);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 4.4, -14.0);
  controls.minDistance = 6.0;
  controls.maxDistance = 58.0;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.44,
    radius: 0.45,
    threshold: 0.7,
  });

  let targetPreset = PRESETS['1'];
  const state = {
    bgSky: targetPreset.bgSky.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    glyphCore: targetPreset.glyphCore.clone(),
    glyphHead: targetPreset.glyphHead.clone(),
    waveAccent: targetPreset.waveAccent.clone(),
    glassTint: targetPreset.glassTint.clone(),
    mistColor: targetPreset.mistColor.clone(),
    rainSpeed: targetPreset.rainSpeed,
    exposure: targetPreset.exposure,
    cursorWorld: new THREE.Vector3(0, 3.5, -6),
    waveOrigin: new THREE.Vector3(0, 2.0, -14.0),
    waveRadius: 999.0,
    wavePower: 0.0,
    decryptSweepZ: 999.0,
    decryptPower: 0.0,
  };

  renderer.toneMappingExposure = state.exposure;
  scene.background = state.bgSky.clone();

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uSpeed: { value: state.rainSpeed },
    uFogColor: { value: state.fogColor.clone() },
    uFogDensity: { value: state.fogDensity },
    uGlyphCore: { value: state.glyphCore.clone() },
    uGlyphHead: { value: state.glyphHead.clone() },
    uWaveAccent: { value: state.waveAccent.clone() },
    uGlassTint: { value: state.glassTint.clone() },
    uCursorWorld: { value: state.cursorWorld.clone() },
    uWaveOrigin: { value: state.waveOrigin.clone() },
    uWaveRadius: { value: 999.0 },
    uWavePower: { value: 0.0 },
    uDecryptZ: { value: 999.0 },
    uDecryptPower: { value: 0.0 },
  };

  // --- Atmospheric Cyber Vault Sky Dome ---
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: state.bgSky.clone() },
      uHorizon: { value: state.fogColor.clone() },
      uGlyphCore: sharedUniforms.uGlyphCore,
      uTime: sharedUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGlyphCore;
      uniform float uTime;
      varying vec3 vDir;

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.6));
        // Subtle distant vertical data curtains on the far horizon
        float pillars = pow(0.5 + 0.5 * sin(vDir.x * 42.0 + sin(vDir.x * 13.0) * 2.0), 8.0);
        col += uGlyphCore * pillars * exp(-h * 9.0) * (0.08 + 0.04 * sin(uTime * 1.2 + vDir.x * 10.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(185, 36, 24), skyMat));

  // --- 160 Hovering Smoked-Glass Cipher Monoliths (InstancedMesh) ---
  const monolithCount = 160;
  const slabGeo = new THREE.BoxGeometry(1.55, 7.6, 0.36);
  const monoAttr = new Float32Array(monolithCount * 4);
  const monolithSpecs = [];

  for (let i = 0; i < monolithCount; i++) {
    const row = Math.floor(i / 10);
    const colIdx = i % 10;
    const side = colIdx < 5 ? -1.0 : 1.0;
    const lane = colIdx < 5 ? colIdx : colIdx - 5;

    // Staggered architectural cathedral avenue leaving central sightline open
    const baseX = side * (3.1 + lane * 4.4 + (row % 2) * 1.45) + noise.noise2D(i * 0.7, row * 0.4) * 0.85;
    const baseZ = 15.5 - row * 5.6 + noise.noise2D(colIdx * 1.3, row * 0.9) * 1.35;
    const hScale = 0.78 + Math.abs(noise.fbm2D(baseX * 0.08, baseZ * 0.08, 3)) * 0.95 + (lane > 2 ? 0.35 : 0.0);
    const wScale = 0.85 + (i % 4) * 0.14;
    const baseY = 0.85 + (i % 5) * 0.28 + (7.6 * hScale) * 0.5;
    const phase = (i * 0.6180339) * Math.PI * 2.0;
    const rotY = side * -0.14 + noise.noise2D(i * 1.9, 2.3) * 0.08;

    monolithSpecs.push({ baseX, baseY, baseZ, wScale, hScale, phase, rotY });
    monoAttr[i * 4 + 0] = phase;
    monoAttr[i * 4 + 1] = hScale;
    monoAttr[i * 4 + 2] = (i * 17.31) % 100.0;
    monoAttr[i * 4 + 3] = 7.0 + (i % 4) * 2.0; // glyph columns across slab
  }

  slabGeo.setAttribute('aMonoData', new THREE.InstancedBufferAttribute(monoAttr, 4));

  const monolithMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aMonoData;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vMono;

      void main() {
        vUv = uv;
        vMono = aMonoData;
        #ifdef USE_INSTANCING
          mat4 inst = instanceMatrix;
        #else
          mat4 inst = mat4(1.0);
        #endif
        vec4 wp = modelMatrix * inst * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * mat3(inst) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uGlyphCore;
      uniform vec3 uGlyphHead;
      uniform vec3 uWaveAccent;
      uniform vec3 uGlassTint;
      uniform vec3 uCursorWorld;
      uniform vec3 uWaveOrigin;
      uniform float uWaveRadius;
      uniform float uWavePower;
      uniform float uDecryptZ;
      uniform float uDecryptPower;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vMono;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      // Crisp procedural Katakana / Hex multi-stroke cyber glyph SDF
      float cyberGlyph(vec2 cellUv, float seed) {
        vec2 p = cellUv * 2.0 - 1.0;
        if (abs(p.x) > 0.72 || abs(p.y) > 0.76) return 0.0;

        float s1 = fract(seed * 1.37);
        float s2 = fract(seed * 2.91);
        float s3 = fract(seed * 5.13);
        float s4 = fract(seed * 7.73);

        float stroke = 0.0;
        // Top horizontal katakana bar
        if (s1 > 0.22) {
          stroke = max(stroke, smoothstep(0.14, 0.05, abs(p.y - 0.48)) * step(abs(p.x), 0.58));
        }
        // Middle crossbar or hex split
        if (s2 > 0.35) {
          stroke = max(stroke, smoothstep(0.13, 0.05, abs(p.y + 0.02)) * step(abs(p.x - 0.08), 0.48));
        }
        // Vertical spine or dual hex rails
        float vx = s3 > 0.5 ? 0.28 : -0.18;
        stroke = max(stroke, smoothstep(0.14, 0.05, abs(p.x - vx)) * step(abs(p.y), 0.62));

        // Diagonal katakana sweep stroke
        if (s4 > 0.3) {
          float diag = abs((p.x + 0.15) - (p.y + 0.2) * (s1 > 0.5 ? 0.75 : -0.75));
          stroke = max(stroke, smoothstep(0.14, 0.05, diag) * step(abs(p.y + 0.12), 0.52));
        }
        // Corner accent tick
        if (s2 < 0.55) {
          stroke = max(stroke, smoothstep(0.16, 0.06, length(p - vec2(-0.38, 0.24))));
        }
        return clamp(stroke, 0.0, 1.0);
      }

      vec3 evalStreamLayer(vec2 uvCoord, float cols, float rows, float layerSeed, float speedBoost) {
        vec2 grid = vec2(cols, rows);
        vec2 gUv = uvCoord * grid;
        vec2 id = floor(gUv);
        vec2 f = fract(gUv);

        float colHash = hash21(vec2(id.x, layerSeed));
        float streamSpeed = (1.8 + colHash * 3.4) * uSpeed * (1.0 + speedBoost * 0.85);
        float headPos = fract(-uTime * streamSpeed * 0.09 + colHash * 7.13);
        float rowNorm = 1.0 - (id.y / rows);

        // Distance behind falling droplet head (wrapping cleanly down the slab)
        float trailDist = fract(headPos - rowNorm);
        float trailLen = 0.26 + 0.32 * fract(colHash * 3.7);
        float trail = smoothstep(trailLen, 0.0, trailDist);
        trail = pow(trail, 1.65);

        float isHead = smoothstep(0.038, 0.0, trailDist);
        // Characters mutate rapidly right near the glowing head, slower along the tail
        float charTick = floor(uTime * (isHead > 0.2 ? 14.0 : 1.6) + colHash * 20.0);
        float charSeed = hash21(id + vec2(layerSeed, charTick * 0.13));

        float g = cyberGlyph(f, charSeed);
        vec3 col = mix(uGlyphCore, uGlyphHead, isHead * 0.92) * g * (trail * 1.18 + isHead * 0.95);
        return col;
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0), 3.2);

        // Cursor proximity luminance wave
        float cursorDist = length(vWorldPos.xz - uCursorWorld.xz);
        float cursorBoost = exp(-cursorDist * cursorDist * 0.018);

        // Radial click shockwave + Spacebar decryption sweep
        float dWave = length(vWorldPos - uWaveOrigin);
        float radialRing = exp(-pow((dWave - uWaveRadius) * 0.35, 2.0)) * uWavePower;
        float decryptBand = exp(-pow((vWorldPos.z - uDecryptZ) * 0.18, 2.0)) * uDecryptPower;
        float surge = clamp(radialRing + decryptBand, 0.0, 2.0);

        vec3 glass = uGlassTint + mix(uGlyphCore, uWaveAccent, 0.35) * fresnel * 0.32;

        // Broad front/back faces show dual-depth glyph streams; narrow side edges glow like cut smoked glass
        float isBroadFace = step(0.5, abs(n.z));
        vec3 glyphLight = vec3(0.0);

        if (isBroadFace > 0.5) {
          float cols = vMono.w;
          float rows = floor(28.0 * vMono.y);
          float boost = cursorBoost * 0.8 + surge * 1.2;

          // Front etched layer + deeper parallax interior layer
          vec2 parallaxUv = vUv + viewDir.xy * 0.028;
          vec3 frontStream = evalStreamLayer(vUv, cols, rows, vMono.z, boost);
          vec3 innerStream = evalStreamLayer(parallaxUv, cols * 1.5, rows * 1.5, vMono.z + 41.7, boost) * 0.38;

          glyphLight = (frontStream + innerStream) * (0.85 + cursorBoost * 0.75 + surge * 1.45);
          glyphLight = mix(glyphLight, uWaveAccent * length(glyphLight) * 1.45, clamp(surge * 0.75, 0.0, 1.0));

          // Subtle bevel frame glow along monolith perimeter
          float edgeX = min(vUv.x, 1.0 - vUv.x);
          float edgeY = min(vUv.y, 1.0 - vUv.y);
          float bevel = smoothstep(0.045, 0.008, min(edgeX, edgeY * 3.5));
          glass += mix(uGlyphCore, uWaveAccent, clamp(surge + cursorBoost * 0.4, 0.0, 1.0)) * bevel * (0.28 + surge * 0.85);
        } else {
          // Smoked-glass side edge internal light-piping
          float sidePulse = 0.45 + 0.55 * sin(vUv.y * 16.0 - uTime * 3.5 + vMono.x);
          glass += mix(uGlyphCore, uWaveAccent, clamp(surge, 0.0, 1.0)) * (0.22 + 0.35 * sidePulse + surge * 0.9);
        }

        vec3 col = glass + glyphLight;
        col += uWaveAccent * surge * 0.24;

        // Ground mist blend near bottom of monoliths + distance fog
        float lowMist = exp(-max(vWorldPos.y, 0.0) * 0.65) * 0.32;
        col = mix(col, uFogColor + uGlyphCore * 0.08, lowMist);

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const monolithInst = new THREE.InstancedMesh(slabGeo, monolithMat, monolithCount);
  monolithInst.frustumCulled = false;
  scene.add(monolithInst);

  // --- Dark Reflective Obsidian Grid Floor ---
  const floorGeo = new THREE.PlaneGeometry(180, 180);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, 0, -32);

  const floorMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uGlyphCore;
      uniform vec3 uWaveAccent;
      uniform vec3 uCursorWorld;
      uniform vec3 uWaveOrigin;
      uniform float uWaveRadius;
      uniform float uWavePower;
      uniform float uDecryptZ;
      uniform float uDecryptPower;

      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float distCam = length(cameraPosition - vWorldPos);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.0);

        // Architectural circuit grid lines
        vec2 g = abs(fract(xz * 0.25 - 0.5) - 0.5);
        float lw = 0.012 + distCam * 0.0005;
        float grid = max(1.0 - smoothstep(0.003, lw, g.x), 1.0 - smoothstep(0.003, lw, g.y));

        // Reflected vertical cipher columns shimmer across the obsidian floor
        float colRefl = exp(-pow(abs(abs(xz.x) - 3.2), 1.6) * 0.22)
                      + exp(-pow(abs(abs(xz.x) - 7.6), 1.6) * 0.22)
                      + exp(-pow(abs(abs(xz.x) - 12.0), 1.6) * 0.22);
        float streamShimmer = 0.5 + 0.5 * sin(xz.y * 0.8 + uTime * 2.6 + hash21(floor(xz * 0.5)) * 6.28);

        float cursorGlow = exp(-pow(length(xz - uCursorWorld.xz), 2.0) * 0.025);
        float dWave = length(vWorldPos - vec3(uWaveOrigin.x, 0.0, uWaveOrigin.z));
        float ring = exp(-pow((dWave - uWaveRadius) * 0.42, 2.0)) * uWavePower;
        float decrypt = exp(-pow((xz.y - uDecryptZ) * 0.2, 2.0)) * uDecryptPower;

        vec3 base = vec3(0.01, 0.016, 0.018);
        vec3 refl = uGlyphCore * colRefl * streamShimmer * (0.24 + fresnel * 0.42);
        vec3 circuit = mix(uGlyphCore, uWaveAccent, clamp(ring + decrypt + cursorGlow * 0.5, 0.0, 1.0))
                     * grid * (0.14 + cursorGlow * 0.55 + ring * 1.4 + decrypt * 0.9);

        vec3 col = base + refl + circuit + uWaveAccent * (ring * 0.55 + decrypt * 0.35);

        float fogF = 1.0 - exp(-pow(distCam * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  scene.add(floorMesh);

  // --- Volumetric Ground Mist Layers ---
  const mistUniforms = {
    uTime: sharedUniforms.uTime,
    uMistColor: { value: state.mistColor.clone() },
    uWaveAccent: sharedUniforms.uWaveAccent,
    uWaveOrigin: sharedUniforms.uWaveOrigin,
    uWaveRadius: sharedUniforms.uWaveRadius,
    uWavePower: sharedUniforms.uWavePower,
  };
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: mistUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uMistColor;
      uniform vec3 uWaveAccent;
      uniform vec3 uWaveOrigin;
      uniform float uWaveRadius;
      uniform float uWavePower;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.08 + vec2(uTime * 0.035, -uTime * 0.022);
        float n = vnoise(p) * 0.6 + vnoise(p * 2.3 - uTime * 0.04) * 0.4;
        float edgeFade = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x))
                       * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));

        float dWave = length(vWorldPos.xz - uWaveOrigin.xz);
        float surge = exp(-pow((dWave - uWaveRadius) * 0.3, 2.0)) * uWavePower;

        vec3 col = mix(uMistColor, uWaveAccent * 0.65, clamp(surge, 0.0, 1.0));
        float alpha = smoothstep(0.28, 0.85, n) * edgeFade * (0.16 + surge * 0.18);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  for (let i = 0; i < 3; i++) {
    const mistPlane = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), mistMat);
    mistPlane.rotation.x = -Math.PI / 2;
    mistPlane.position.set(0, 0.35 + i * 0.58, -26.0);
    scene.add(mistPlane);
  }

  // --- Ascending Phosphor Data Motes (Points) ---
  const moteCount = 750;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3 + 0] = (Math.random() - 0.5) * 76.0;
    motePos[i * 3 + 1] = Math.random() * 18.0;
    motePos[i * 3 + 2] = 18.0 - Math.random() * 96.0;
    moteSeeds[i] = Math.random();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: sharedUniforms.uGlyphCore,
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float h = fract((p.y + uTime * (0.45 + aSeed * 0.8)) / 18.0);
        p.y = h * 18.0;
        p.x += sin(uTime * 0.7 + aSeed * 12.0) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vAlpha = sin(h * 3.14159) * clamp(1.0 - (-mv.z / 95.0), 0.0, 1.0);
        gl_PointSize = (2.2 + aSeed * 2.4) * (24.0 / max(-mv.z, 1.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float soft = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(uColor * 1.25, soft * vAlpha * 0.65);
      }
    `,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

  function selectPreset(key) {
    if (PRESETS[key]) {
      targetPreset = PRESETS[key];
      ctx.toast(`Protocol: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      selectPreset(key);
    } else if (key === ' ' || key === 'Space') {
      state.decryptSweepZ = -82.0;
      state.decryptPower = 1.65;
      ctx.toast('System-Wide Decryption Wave!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects([monolithInst, floorMesh], false);
    if (hits.length > 0) {
      state.waveOrigin.copy(hits[0].point);
      state.waveRadius = 0.6;
      state.wavePower = 1.75;
      ctx.toast(
        hits[0].object === monolithInst
          ? 'Monolith Cipher Shockwave!'
          : 'Grid Resonance Pulse!'
      );
    } else {
      state.decryptSweepZ = -80.0;
      state.decryptPower = 1.5;
      ctx.toast('Horizon Cipher Pulse!');
    }
  });

  const dummy = new THREE.Object3D();
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  const desiredCam = new THREE.Vector3();
  const targetCursor = new THREE.Vector3();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 2.8);
    state.bgSky.lerp(targetPreset.bgSky, blend);
    state.fogColor.lerp(targetPreset.fogColor, blend);
    state.fogDensity += (targetPreset.fogDensity - state.fogDensity) * blend;
    state.glyphCore.lerp(targetPreset.glyphCore, blend);
    state.glyphHead.lerp(targetPreset.glyphHead, blend);
    state.waveAccent.lerp(targetPreset.waveAccent, blend);
    state.glassTint.lerp(targetPreset.glassTint, blend);
    state.mistColor.lerp(targetPreset.mistColor, blend);
    state.rainSpeed += (targetPreset.rainSpeed - state.rainSpeed) * blend;
    state.exposure += (targetPreset.exposure - state.exposure) * blend;

    if (state.wavePower > 0.005) {
      state.waveRadius += dt * 38.0;
      state.wavePower = Math.max(0.0, state.wavePower - dt * 0.72);
    }
    if (state.decryptPower > 0.005) {
      state.decryptSweepZ += dt * 48.0;
      if (state.decryptSweepZ > 28.0) {
        state.decryptPower = Math.max(0.0, state.decryptPower - dt * 2.2);
      }
    }

    // Project cursor smoothly into the monolith field for local luminance waves
    targetCursor.set(pointer.smoothX * 18.0, 3.5, -10.0 - pointer.smoothY * 18.0);
    state.cursorWorld.lerp(targetCursor, 1.0 - Math.exp(-dt * 6.0));

    renderer.toneMappingExposure = state.exposure;
    scene.background.copy(state.bgSky);
    bloom.strength = 0.42 + state.wavePower * 0.14 + state.decryptPower * 0.12;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uSpeed.value = state.rainSpeed;
    sharedUniforms.uFogColor.value.copy(state.fogColor);
    sharedUniforms.uFogDensity.value = state.fogDensity;
    sharedUniforms.uGlyphCore.value.copy(state.glyphCore);
    sharedUniforms.uGlyphHead.value.copy(state.glyphHead);
    sharedUniforms.uWaveAccent.value.copy(state.waveAccent);
    sharedUniforms.uGlassTint.value.copy(state.glassTint);
    sharedUniforms.uCursorWorld.value.copy(state.cursorWorld);
    sharedUniforms.uWaveOrigin.value.copy(state.waveOrigin);
    sharedUniforms.uWaveRadius.value = state.waveRadius;
    sharedUniforms.uWavePower.value = state.wavePower;
    sharedUniforms.uDecryptZ.value = state.decryptSweepZ;
    sharedUniforms.uDecryptPower.value = state.decryptPower;

    skyMat.uniforms.uTop.value.copy(state.bgSky);
    skyMat.uniforms.uHorizon.value.copy(state.fogColor);
    mistUniforms.uMistColor.value.copy(state.mistColor);

    // Update monolith levitation matrices (keeps raycasting 100% accurate!)
    for (let i = 0; i < monolithCount; i++) {
      const m = monolithSpecs[i];
      const bob = Math.sin(elapsed * 0.85 + m.phase) * 0.32;
      const decryptLift =
        Math.exp(-Math.pow((m.baseZ - state.decryptSweepZ) * 0.18, 2.0)) *
        state.decryptPower *
        0.55;
      dummy.position.set(m.baseX, m.baseY + bob + decryptLift, m.baseZ);
      dummy.rotation.set(0.0, m.rotY, 0.0);
      dummy.scale.set(m.wScale, m.hScale, 1.0);
      dummy.updateMatrix();
      monolithInst.setMatrixAt(i, dummy.matrix);
    }
    monolithInst.instanceMatrix.needsUpdate = true;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
