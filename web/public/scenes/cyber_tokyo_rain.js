import * as THREE from 'three';

export const meta = {
  title: 'Neo-Tokyo Rain Avenue',
  category: 'Cyber & Sci-Fi',
  author: 'Wallrus Core',
  description:
    'Neon-drenched cyberpunk megacity canyon in pouring night rain, featuring procedural lit skyscraper facades, flying spinner lanes, and mirror-wet asphalt reflections.',
  controls: [
    { key: '1', label: 'Neo-Tokyo Neon' },
    { key: '2', label: 'Blade Runner Amber' },
    { key: '3', label: 'Ghost Emerald' },
    { key: '4', label: 'Blood Moon Protocol' },
    { key: 'Space', label: 'Thunder & Lightning' },
  ],
};

const PRESETS = {
  '1': {
    name: 'Neo-Tokyo Magenta / Cyan',
    skyTop: new THREE.Color(0x040613),
    skyGlow: new THREE.Color(0x1f103b),
    fogColor: new THREE.Color(0x090b1c),
    fogDensity: 0.0125,
    neonPrimary: new THREE.Color(0xff2a85),
    neonSecondary: new THREE.Color(0x00e5ff),
    windowWarm: new THREE.Color(0xffd28a),
    windowCool: new THREE.Color(0x6be8ff),
    rainTint: new THREE.Color(0x8be0ff),
    rainSlant: 0.14,
    rainSpeed: 1.0,
    exposure: 1.08,
  },
  '2': {
    name: 'Blade Runner Amber',
    skyTop: new THREE.Color(0x090604),
    skyGlow: new THREE.Color(0x3d2009),
    fogColor: new THREE.Color(0x1c1108),
    fogDensity: 0.0155,
    neonPrimary: new THREE.Color(0xff8c1a),
    neonSecondary: new THREE.Color(0x2dd4bf),
    windowWarm: new THREE.Color(0xffb454),
    windowCool: new THREE.Color(0x7dd3fc),
    rainTint: new THREE.Color(0xfcd392),
    rainSlant: 0.22,
    rainSpeed: 1.15,
    exposure: 1.06,
  },
  '3': {
    name: 'Ghost Emerald',
    skyTop: new THREE.Color(0x020b09),
    skyGlow: new THREE.Color(0x092c26),
    fogColor: new THREE.Color(0x051614),
    fogDensity: 0.013,
    neonPrimary: new THREE.Color(0x10f59a),
    neonSecondary: new THREE.Color(0x38bdf8),
    windowWarm: new THREE.Color(0xa7f3d0),
    windowCool: new THREE.Color(0x34d399),
    rainTint: new THREE.Color(0x86efac),
    rainSlant: 0.11,
    rainSpeed: 0.95,
    exposure: 1.05,
  },
  '4': {
    name: 'Blood Moon Protocol',
    skyTop: new THREE.Color(0x0b0206),
    skyGlow: new THREE.Color(0x3b0819),
    fogColor: new THREE.Color(0x17050c),
    fogDensity: 0.014,
    neonPrimary: new THREE.Color(0xff1e42),
    neonSecondary: new THREE.Color(0xa855f7),
    windowWarm: new THREE.Color(0xff8fa3),
    windowCool: new THREE.Color(0xc084fc),
    rainTint: new THREE.Color(0xfda4af),
    rainSlant: 0.26,
    rainSpeed: 1.32,
    exposure: 1.1,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 52;
  camera.near = 0.3;
  camera.far = 260;
  camera.position.set(0.0, 6.2, 34.0);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 9.5, -26.0);
  controls.minDistance = 8.0;
  controls.maxDistance = 68.0;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.46,
    radius: 0.45,
    threshold: 0.72,
  });

  let targetPreset = PRESETS['1'];
  const state = {
    skyTop: targetPreset.skyTop.clone(),
    skyGlow: targetPreset.skyGlow.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    neonPrimary: targetPreset.neonPrimary.clone(),
    neonSecondary: targetPreset.neonSecondary.clone(),
    windowWarm: targetPreset.windowWarm.clone(),
    windowCool: targetPreset.windowCool.clone(),
    rainTint: targetPreset.rainTint.clone(),
    rainSlant: targetPreset.rainSlant,
    rainSpeed: targetPreset.rainSpeed,
    exposure: targetPreset.exposure,
    lightning: 0.0,
    thunderTimer: 0.0,
    surgeOrigin: new THREE.Vector3(0, 4, -18),
    surgeRadius: 999.0,
    surgePower: 0.0,
  };

  renderer.toneMappingExposure = state.exposure;
  scene.background = state.fogColor.clone();
  scene.fog = new THREE.FogExp2(state.fogColor.getHex(), state.fogDensity);

  // --- Stormy Neon Sky Dome ---
  const skyUniforms = {
    uTop: { value: state.skyTop.clone() },
    uGlow: { value: state.skyGlow.clone() },
    uNeonA: { value: state.neonPrimary.clone() },
    uNeonB: { value: state.neonSecondary.clone() },
    uLightning: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uGlow;
      uniform vec3 uNeonA;
      uniform vec3 uNeonB;
      uniform float uLightning;
      uniform float uTime;
      varying vec3 vDir;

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
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uGlow, uTop, pow(h, 0.55));

        vec2 cloudUv = vDir.xz / (h + 0.22) * 1.4 + vec2(uTime * 0.02, -uTime * 0.015);
        float clouds = vnoise(cloudUv * 2.5) * 0.65 + vnoise(cloudUv * 5.8) * 0.35;
        vec3 neonBounce = mix(uNeonA, uNeonB, clamp(vDir.x * 0.5 + 0.5, 0.0, 1.0));
        col += neonBounce * clouds * (1.0 - smoothstep(0.0, 0.65, h)) * 0.22;

        float boltZone = exp(-pow((vDir.x - 0.12) * 3.5, 2.0)) * smoothstep(0.05, 0.55, h);
        col += vec3(0.78, 0.9, 1.0) * uLightning * (0.35 + clouds * 0.85 * boltZone);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(220, 40, 24), skyMat));

  // --- Procedural Skyscrapers (InstancedMesh + Lit Window & EMP Shader) ---
  const towerCount = 116;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  towerGeo.translate(0, 0.5, 0);

  const towerSeedData = new Float32Array(towerCount * 4);
  const towerDummy = new THREE.Object3D();

  const sharedUniforms = {
    uTime: { value: 0.0 },
    uFogColor: { value: state.fogColor.clone() },
    uFogDensity: { value: state.fogDensity },
    uNeonA: { value: state.neonPrimary.clone() },
    uNeonB: { value: state.neonSecondary.clone() },
    uWinWarm: { value: state.windowWarm.clone() },
    uWinCool: { value: state.windowCool.clone() },
    uLightning: { value: 0.0 },
    uSurgeOrigin: { value: state.surgeOrigin.clone() },
    uSurgeRadius: { value: 999.0 },
    uSurgePower: { value: 0.0 },
  };

  const towerMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aTowerSeed;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vSeed;
      varying vec3 vScale;

      void main() {
        vUv = uv;
        vSeed = aTowerSeed;
        #ifdef USE_INSTANCING
          mat4 instMat = instanceMatrix;
        #else
          mat4 instMat = mat4(1.0);
        #endif
        vScale = vec3(
          length(instMat[0].xyz),
          length(instMat[1].xyz),
          length(instMat[2].xyz)
        );
        vec4 wp = modelMatrix * instMat * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * mat3(instMat) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uNeonA;
      uniform vec3 uNeonB;
      uniform vec3 uWinWarm;
      uniform vec3 uWinCool;
      uniform float uLightning;
      uniform vec3 uSurgeOrigin;
      uniform float uSurgeRadius;
      uniform float uSurgePower;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec4 vSeed;
      varying vec3 vScale;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        float isRoof = step(0.65, abs(n.y));
        vec3 baseConcrete = vec3(0.025, 0.03, 0.048) + vec3(0.04, 0.05, 0.07) * uLightning;

        vec3 col = baseConcrete;
        if (isRoof < 0.5) {
          float horizSpan = abs(n.x) > 0.5 ? vScale.z : vScale.x;
          vec2 gridScale = vec2(max(3.0, floor(horizSpan * 1.45)), max(6.0, floor(vScale.y * 1.35)));
          vec2 cellUv = vUv * gridScale;
          vec2 cellId = floor(cellUv);
          vec2 f = fract(cellUv);

          // Mullion frames & mechanical floor bands every 12 floors
          float mechBand = step(0.91, fract((cellId.y + vSeed.x * 7.0) / 12.0));
          float frame = smoothstep(0.12, 0.17, f.x) * (1.0 - smoothstep(0.83, 0.88, f.x))
                      * smoothstep(0.16, 0.22, f.y) * (1.0 - smoothstep(0.82, 0.88, f.y));

          float rnd = hash21(cellId + vec2(vSeed.x * 37.0, vSeed.y * 19.0));
          float rowRnd = hash21(vec2(cellId.y, vSeed.x * 53.0));
          float flicker = 0.92 + 0.08 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 40.0);

          float litProb = vSeed.y * (0.45 + 0.55 * step(0.28, rowRnd));
          float isLit = step(1.0 - litProb, rnd) * (1.0 - mechBand);

          // Interior blinds / gradient
          float blinds = 0.65 + 0.35 * sin(f.y * 18.0 + rnd * 6.0);
          vec3 winCol = mix(uWinWarm, uWinCool, smoothstep(0.25, 0.85, hash21(cellId * 1.7 + vSeed.z)));
          if (rnd > 0.93) {
            winCol = mix(uNeonA, uNeonB, step(0.5, vSeed.z)) * 1.35;
          }

          // Vertical neon architectural edge trim on select towers
          float edgeTrim = (1.0 - smoothstep(0.0, 0.035, vUv.x)) + smoothstep(0.965, 1.0, vUv.x);
          vec3 trimNeon = mix(uNeonA, uNeonB, vSeed.z) * edgeTrim * step(0.45, vSeed.w) * 0.85;

          // EMP / Click Surge Ring sweeping across building facades
          float dSurge = length(vWorldPos - uSurgeOrigin);
          float surgeBand = exp(-pow((dSurge - uSurgeRadius) * 0.32, 2.0)) * uSurgePower;
          vec3 surgeGlow = mix(uNeonB, uNeonA, 0.35) * surgeBand * (0.45 + frame * 1.8);

          col += winCol * frame * isLit * blinds * flicker * 1.15;
          col += trimNeon + surgeGlow;

          // Street-level neon bounce near base of buildings
          float streetGlow = exp(-vWorldPos.y * 0.14) * 0.22;
          col += mix(uNeonA, uNeonB, clamp(vWorldPos.x * 0.04 + 0.5, 0.0, 1.0)) * streetGlow;
        } else {
          // Rooftop aviation beacon rim
          float rim = max(
            max(1.0 - smoothstep(0.0, 0.05, vUv.x), smoothstep(0.95, 1.0, vUv.x)),
            max(1.0 - smoothstep(0.0, 0.05, vUv.y), smoothstep(0.95, 1.0, vUv.y))
          );
          float pulse = 0.5 + 0.5 * sin(uTime * 3.4 + vSeed.x * 12.0);
          col += uNeonA * rim * pulse * 0.55;
        }

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor + vec3(0.18, 0.22, 0.32) * uLightning, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const towersInst = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  const signAnchors = [];
  let idx = 0;

  // Flanking avenue towers (left & right rows, inner + outer blocks)
  for (let row = 0; row < 24 && idx < towerCount; row++) {
    const z = 28.0 - row * 6.2;
    for (let side = -1; side <= 1; side += 2) {
      if (idx >= towerCount) break;
      const w = 4.6 + Math.abs(noise.noise2D(row * 0.7, side * 2.1)) * 4.2;
      const d = 4.8 + Math.abs(noise.noise2D(side * 1.3, row * 0.9)) * 3.8;
      const h = 18.0 + Math.pow(Math.abs(noise.fbm2D(row * 0.35, side * 1.7, 3)), 0.75) * 44.0 + (row > 14 ? 14.0 : 0.0);
      const x = side * (9.2 + w * 0.5 + Math.abs(noise.noise2D(row * 1.9, side)) * 1.4);

      towerDummy.position.set(x, 0.0, z);
      towerDummy.rotation.set(0, 0, 0);
      towerDummy.scale.set(w, h, d);
      towerDummy.updateMatrix();
      towersInst.setMatrixAt(idx, towerDummy.matrix);

      const sRand = (idx * 0.6180339) % 1.0;
      towerSeedData[idx * 4 + 0] = idx * 0.17 + 0.1;
      towerSeedData[idx * 4 + 1] = 0.38 + (idx % 5) * 0.09;
      towerSeedData[idx * 4 + 2] = sRand;
      towerSeedData[idx * 4 + 3] = (idx % 3 === 0) ? 0.85 : 0.2;

      if (row < 20) {
        signAnchors.push({
          x: x - side * (w * 0.5 + 0.35),
          y: 4.2 + (idx % 4) * 2.6,
          z,
          side,
          maxH: h,
          seed: sRand,
        });
      }
      idx++;

      // Second-tier outer depth skyscrapers
      if (idx < towerCount && row % 2 === 0) {
        const w2 = 7.0 + (idx % 4) * 2.5;
        const h2 = 30.0 + ((idx * 7) % 38);
        towerDummy.position.set(side * (21.0 + (row % 3) * 3.5), 0.0, z - 2.5);
        towerDummy.scale.set(w2, h2, 7.5);
        towerDummy.updateMatrix();
        towersInst.setMatrixAt(idx, towerDummy.matrix);
        towerSeedData[idx * 4 + 0] = idx * 0.23;
        towerSeedData[idx * 4 + 1] = 0.34;
        towerSeedData[idx * 4 + 2] = ((idx * 0.37) % 1.0);
        towerSeedData[idx * 4 + 3] = 0.65;
        idx++;
      }
    }
  }

  // Far megastructure skyline backdrop at end of canyon
  while (idx < towerCount) {
    const t = idx - 72;
    const spreadX = ((t % 9) - 4.0) * 8.5 + (noise.noise2D(t * 1.3, 4.2) * 2.5);
    const z = -118.0 - Math.floor(t / 9) * 12.0;
    const h = 42.0 + (t % 5) * 14.0;
    // Leave subtle vista notch or towering monoliths
    towerDummy.position.set(spreadX, 0.0, z);
    towerDummy.scale.set(7.5, h, 7.5);
    towerDummy.updateMatrix();
    towersInst.setMatrixAt(idx, towerDummy.matrix);
    towerSeedData[idx * 4 + 0] = idx * 0.31;
    towerSeedData[idx * 4 + 1] = 0.42;
    towerSeedData[idx * 4 + 2] = (idx * 0.29) % 1.0;
    towerSeedData[idx * 4 + 3] = 0.8;
    idx++;
  }

  towerGeo.setAttribute('aTowerSeed', new THREE.InstancedBufferAttribute(towerSeedData, 4));
  towersInst.instanceMatrix.needsUpdate = true;
  scene.add(towersInst);

  // --- Vertical Neon Signage & Holographic Billboards (InstancedMesh) ---
  const signCount = Math.min(56, signAnchors.length * 2);
  const signGeo = new THREE.PlaneGeometry(1, 1);
  const signSeeds = new Float32Array(signCount * 4);
  const signMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSignSeed;
      varying vec2 vUv;
      varying vec4 vSeed;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vSeed = aSignSeed;
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 wp = modelMatrix * vec4(position, 1.0);
        #endif
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uNeonA;
      uniform vec3 uNeonB;
      uniform vec3 uWinWarm;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec4 vSeed;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 baseCol = vSeed.y < 0.45 ? uNeonA : (vSeed.y < 0.82 ? uNeonB : uWinWarm);

        // Glowing outer neon tube frame
        float bx = min(vUv.x, 1.0 - vUv.x);
        float by = min(vUv.y, 1.0 - vUv.y);
        float border = smoothstep(0.09, 0.02, min(bx, by)) * smoothstep(0.0, 0.015, min(bx, by));

        // Procedural vertical cyber-glyph character cells
        float rows = floor(3.0 + vSeed.z * 5.0);
        vec2 gUv = vec2(vUv.x * 1.4 - 0.2, vUv.y * rows);
        vec2 gId = floor(gUv);
        vec2 f = fract(gUv);

        float inside = step(0.18, vUv.x) * step(vUv.x, 0.82) * step(0.08, vUv.y) * step(vUv.y, 0.92);
        // Multi-bar procedural kanji/katakana stroke look
        float hBar1 = smoothstep(0.12, 0.04, abs(f.y - 0.28)) * step(0.15, f.x) * step(f.x, 0.85);
        float hBar2 = smoothstep(0.11, 0.04, abs(f.y - 0.68)) * step(0.2, f.x) * step(f.x, 0.8) * step(0.3, hash21(gId + vSeed.x));
        float vBar  = smoothstep(0.13, 0.04, abs(f.x - (0.35 + 0.3 * step(0.5, hash21(gId * 2.1 + vSeed.x))))) * step(0.15, f.y) * step(f.y, 0.85);
        float diag  = smoothstep(0.11, 0.03, abs((f.x - 0.5) - (f.y - 0.5) * 0.8)) * step(0.45, hash21(gId + 9.2)) * step(0.2, f.y) * step(f.y, 0.8);

        float glyph = clamp(hBar1 + hBar2 + vBar + diag, 0.0, 1.0) * inside;
        float scan = 0.82 + 0.18 * sin(vUv.y * 50.0 - uTime * 6.0 + vSeed.x * 10.0);
        float buzz = step(0.03, fract(sin(floor(uTime * 9.0 + vSeed.x * 31.0)) * 437.5)) * 0.35 + 0.65;

        float intensity = (border * 1.15 + glyph * 1.35 + inside * 0.16) * scan * buzz;
        float dist = length(cameraPosition - vWorldPos);
        float fogFade = exp(-pow(dist * uFogDensity * 0.88, 2.0));

        gl_FragColor = vec4(baseCol * intensity * 1.25, clamp(intensity * 0.92, 0.0, 1.0) * fogFade);
      }
    `,
  });

  const signsInst = new THREE.InstancedMesh(signGeo, signMat, signCount);
  for (let i = 0; i < signCount; i++) {
    const anchor = signAnchors[i % signAnchors.length];
    const isBillboard = i >= signAnchors.length;
    const yOff = isBillboard ? Math.min(anchor.maxH - 4.0, anchor.y + 8.5) : anchor.y;
    const sw = isBillboard ? 3.4 : 1.15 + (i % 3) * 0.35;
    const sh = isBillboard ? 2.2 : 4.2 + (i % 4) * 1.6;

    towerDummy.position.set(
      anchor.x - anchor.side * (isBillboard ? 0.55 : 0.15),
      yOff,
      anchor.z + (isBillboard ? 1.4 : -0.8)
    );
    towerDummy.rotation.set(0, isBillboard ? anchor.side * -0.18 : (anchor.side > 0 ? -Math.PI * 0.5 + 0.32 : Math.PI * 0.5 - 0.32), 0);
    towerDummy.scale.set(sw, sh, 1.0);
    towerDummy.updateMatrix();
    signsInst.setMatrixAt(i, towerDummy.matrix);

    signSeeds[i * 4 + 0] = i * 1.37;
    signSeeds[i * 4 + 1] = ((i * 0.39) % 1.0);
    signSeeds[i * 4 + 2] = ((i * 0.61) % 1.0);
    signSeeds[i * 4 + 3] = isBillboard ? 1.0 : 0.0;
  }
  signGeo.setAttribute('aSignSeed', new THREE.InstancedBufferAttribute(signSeeds, 4));
  signsInst.instanceMatrix.needsUpdate = true;
  scene.add(signsInst);

  // --- Wet Rain-Rippled Asphalt Avenue (Mirror Neon Reflection + Raindrop Splash Shader) ---
  const roadGeo = new THREE.PlaneGeometry(24.0, 185.0, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);
  roadGeo.translate(0, 0.02, -52.0);

  const roadMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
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
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uNeonA;
      uniform vec3 uNeonB;
      uniform vec3 uWinWarm;
      uniform float uLightning;
      uniform vec3 uSurgeOrigin;
      uniform float uSurgeRadius;
      uniform float uSurgePower;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float rainRipples(vec2 p, float t) {
        vec2 cell = floor(p);
        vec2 f = fract(p) - 0.5;
        float rnd = hash21(cell);
        float life = fract(t * 1.45 + rnd);
        vec2 offset = (vec2(hash21(cell + 4.1), hash21(cell + 8.7)) - 0.5) * 0.45;
        float d = length(f - offset);
        float ring = sin((d - life * 0.42) * 36.0) * exp(-d * 7.5) * (1.0 - life);
        return ring * step(0.35, rnd);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float grain = vnoise(xz * 8.5) * 0.5 + vnoise(xz * 22.0) * 0.5;
        float puddle = smoothstep(0.36, 0.66, vnoise(xz * 0.24 + vec2(1.7, 3.1)));

        // Concentric raindrop splash rings on wet puddles
        float rip = rainRipples(xz * 1.6, uTime) + 0.6 * rainRipples(xz * 2.5 + 11.3, uTime * 1.18);

        // Perturbed reflection lookup across canyon neon signs
        float rx = xz.x + rip * 0.45 + (grain - 0.5) * (1.0 - puddle) * 0.85;
        float rz = xz.y + rip * 1.1;

        // Vertical stretched neon sign columns reflected along left & right curbs
        float sideBandL = exp(-pow((rx + 7.2) * 0.36, 2.0));
        float sideBandR = exp(-pow((rx - 7.2) * 0.36, 2.0));
        float zStripes = 0.55 + 0.45 * sin(rz * 0.42 + sin(rx * 2.0) * 0.5);
        float shimmer = 0.72 + 0.28 * sin(rz * 2.8 - uTime * 5.0 + rip * 6.0);

        vec3 refl = uNeonA * sideBandL * zStripes * shimmer * 1.35
                  + uNeonB * sideBandR * (0.6 + 0.4 * cos(rz * 0.37)) * shimmer * 1.35
                  + uWinWarm * exp(-pow(rx * 0.18, 2.0)) * 0.22;

        // Subtle glowing lane dividers & crosswalk bars
        float centerDouble = smoothstep(0.11, 0.04, abs(abs(xz.x) - 0.22));
        float dashLane = smoothstep(0.09, 0.03, abs(abs(xz.x) - 4.4)) * step(0.45, fract(xz.y * 0.16));
        float curb = smoothstep(0.35, 0.05, abs(abs(xz.x) - 9.1));

        vec3 asphalt = vec3(0.018, 0.021, 0.032) * (0.75 + 0.5 * grain);
        asphalt += uWinWarm * centerDouble * 0.28 + uNeonB * dashLane * 0.22 + vec3(0.08, 0.1, 0.14) * curb;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.8);
        float reflectivity = mix(0.22, 0.86, puddle) * (0.35 + 0.65 * fresnel);

        vec3 col = mix(asphalt, refl, clamp(reflectivity, 0.0, 0.92));
        col += vec3(0.35, 0.5, 0.7) * max(rip, 0.0) * puddle * 0.28;
        col += vec3(0.28, 0.34, 0.48) * uLightning * reflectivity;

        // EMP shockwave ring across the wet street
        float dSurge = length(vWorldPos - uSurgeOrigin);
        float sRing = exp(-pow((dSurge - uSurgeRadius) * 0.45, 2.0)) * uSurgePower;
        col += mix(uNeonB, vec3(1.0), 0.45) * sRing * 1.6;

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor + vec3(0.16, 0.2, 0.3) * uLightning, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  scene.add(roadMesh);

  // Sidewalk curbs
  const sidewalkGeo = new THREE.BoxGeometry(4.0, 0.35, 185.0);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x0d121d,
    roughness: 0.35,
    metalness: 0.4,
  });
  const walkL = new THREE.Mesh(sidewalkGeo, sidewalkMat);
  walkL.position.set(-11.1, 0.17, -52.0);
  const walkR = new THREE.Mesh(sidewalkGeo, sidewalkMat);
  walkR.position.set(11.1, 0.17, -52.0);
  scene.add(walkL, walkR);

  // Lighting for standard curb meshes
  const ambient = new THREE.HemisphereLight(0x38bdf8, 0x090b1a, 0.9);
  scene.add(ambient);

  // --- Multi-Lane Flying Spinner Traffic Streaks (InstancedMesh) ---
  const spinnerCount = 128;
  const spinnerGeo = new THREE.BoxGeometry(0.24, 0.12, 2.8);
  const spinnerColors = new Float32Array(spinnerCount * 3);
  const spinnerMeta = [];
  const spinnerMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spinnersInst = new THREE.InstancedMesh(spinnerGeo, spinnerMat, spinnerCount);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < spinnerCount; i++) {
    const dir = i % 2 === 0 ? 1.0 : -1.0; // +1 toward camera (headlights), -1 away (tail-lights)
    const laneTier = Math.floor((i % 16) / 2);
    const xBase = dir > 0 ? -2.2 - (laneTier % 3) * 2.1 : 2.2 + (laneTier % 3) * 2.1;
    const yBase = 4.5 + laneTier * 3.1 + (i % 3) * 0.45;
    const speed = 22.0 + (i % 7) * 5.5;
    const zStart = -135.0 + ((i * 13.7) % 175.0);
    const stretch = 0.8 + (speed / 35.0) * 1.4;

    spinnerMeta.push({ x: xBase, y: yBase, z: zStart, dir, speed, stretch });
    if (dir > 0) {
      tmpColor.setHex(i % 4 === 0 ? 0x7dd3fc : 0xfff3d6);
    } else {
      tmpColor.setHex(i % 6 === 0 ? 0xff9e2c : 0xff1e56);
    }
    spinnersInst.setColorAt(i, tmpColor);
    spinnerColors[i * 3] = tmpColor.r;
  }
  spinnersInst.instanceColor.needsUpdate = true;
  spinnersInst.frustumCulled = false;
  scene.add(spinnersInst);

  // --- 3,500 Slanted Falling Rain Streaks (1-Draw-Call GPU LineSegments!) ---
  const rainCount = 3500;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainAttribs = new Float32Array(rainCount * 6); // (seed, speed, isTail) per vertex

  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 58.0;
    const ry = Math.random() * 44.0;
    const rz = 38.0 - Math.random() * 145.0;
    const seed = Math.random();
    const spd = 0.75 + Math.random() * 0.65;

    const base = i * 6;
    rainPositions[base + 0] = rx;
    rainPositions[base + 1] = ry;
    rainPositions[base + 2] = rz;
    rainPositions[base + 3] = rx;
    rainPositions[base + 4] = ry;
    rainPositions[base + 5] = rz;

    rainAttribs[base + 0] = seed;
    rainAttribs[base + 1] = spd;
    rainAttribs[base + 2] = 0.0; // bottom tip of raindrop streak
    rainAttribs[base + 3] = seed;
    rainAttribs[base + 4] = spd;
    rainAttribs[base + 5] = 1.0; // upper trailing tail
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeo.setAttribute('aRain', new THREE.BufferAttribute(rainAttribs, 3));

  const rainUniforms = {
    uTime: { value: 0.0 },
    uSlantX: { value: state.rainSlant },
    uSpeed: { value: state.rainSpeed },
    uTint: { value: state.rainTint.clone() },
    uLightning: { value: 0.0 },
  };

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: rainUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aRain;
      uniform float uTime;
      uniform float uSlantX;
      uniform float uSpeed;
      varying float vTail;
      varying float vDistFade;

      void main() {
        vTail = aRain.z;
        float fallSpeed = 34.0 * aRain.y * uSpeed;
        float cycle = fract((position.y - uTime * fallSpeed) / 44.0);
        float y = cycle * 44.0;
        float x = position.x + (44.0 - y) * uSlantX;

        float streakLen = (1.35 + aRain.y * 0.95) * uSpeed;
        vec3 p = vec3(x + vTail * streakLen * uSlantX, y + vTail * streakLen, position.z);

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vDistFade = clamp(1.0 - (-mvPos.z / 135.0), 0.0, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uLightning;
      varying float vTail;
      varying float vDistFade;

      void main() {
        float alpha = (1.0 - vTail * 0.85) * vDistFade * (0.28 + uLightning * 0.35);
        vec3 col = mix(uTint, vec3(1.0), uLightning * 0.6);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  // --- Thunder & Localized EMP Surge Helpers ---
  function triggerThunder(msg) {
    state.lightning = 1.35;
    state.thunderTimer = 0.42;
    if (msg) ctx.toast(msg);
  }

  function triggerSurge(point, label) {
    state.surgeOrigin.copy(point);
    state.surgeRadius = 0.5;
    state.surgePower = 1.65;
    state.lightning = Math.max(state.lightning, 0.85);
    ctx.toast(label);
  }

  function selectPreset(k) {
    if (PRESETS[k]) {
      targetPreset = PRESETS[k];
      ctx.toast(`Preset: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      selectPreset(key);
    } else if (key === ' ' || key === 'Space') {
      triggerSurge(new THREE.Vector3(0, 8, -24), 'Thunder & Neon Grid Surge!');
      triggerThunder(null);
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects([towersInst, roadMesh, walkL, walkR], false);
    if (hits.length > 0) {
      triggerSurge(hits[0].point, 'EMP Neon Surge & Lightning!');
    } else {
      const fallback = new THREE.Vector3();
      raycaster.ray.at(36.0, fallback);
      fallback.y = Math.max(1.0, fallback.y);
      triggerSurge(fallback, 'Atmospheric Lightning Discharge!');
    }
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  const desiredCam = new THREE.Vector3();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 2.8);
    state.skyTop.lerp(targetPreset.skyTop, blend);
    state.skyGlow.lerp(targetPreset.skyGlow, blend);
    state.fogColor.lerp(targetPreset.fogColor, blend);
    state.fogDensity += (targetPreset.fogDensity - state.fogDensity) * blend;
    state.neonPrimary.lerp(targetPreset.neonPrimary, blend);
    state.neonSecondary.lerp(targetPreset.neonSecondary, blend);
    state.windowWarm.lerp(targetPreset.windowWarm, blend);
    state.windowCool.lerp(targetPreset.windowCool, blend);
    state.rainTint.lerp(targetPreset.rainTint, blend);
    state.rainSlant += (targetPreset.rainSlant - state.rainSlant) * blend;
    state.rainSpeed += (targetPreset.rainSpeed - state.rainSpeed) * blend;
    state.exposure += (targetPreset.exposure - state.exposure) * blend;

    // Multi-flicker lightning decay
    if (state.thunderTimer > 0.0) {
      state.thunderTimer -= dt;
      if (state.thunderTimer > 0.16 && state.thunderTimer < 0.22) {
        state.lightning = Math.max(state.lightning, 1.15);
      }
    }
    state.lightning = Math.max(0.0, state.lightning - dt * 3.4);

    if (state.surgePower > 0.005) {
      state.surgeRadius += dt * 46.0;
      state.surgePower = Math.max(0.0, state.surgePower - dt * 0.95);
    }

    renderer.toneMappingExposure = state.exposure;
    scene.background.copy(state.fogColor);
    scene.fog.color.copy(state.fogColor);
    scene.fog.density = state.fogDensity;
    bloom.strength = 0.44 + state.lightning * 0.16 + state.surgePower * 0.12;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uFogColor.value.copy(state.fogColor);
    sharedUniforms.uFogDensity.value = state.fogDensity;
    sharedUniforms.uNeonA.value.copy(state.neonPrimary);
    sharedUniforms.uNeonB.value.copy(state.neonSecondary);
    sharedUniforms.uWinWarm.value.copy(state.windowWarm);
    sharedUniforms.uWinCool.value.copy(state.windowCool);
    sharedUniforms.uLightning.value = state.lightning;
    sharedUniforms.uSurgeOrigin.value.copy(state.surgeOrigin);
    sharedUniforms.uSurgeRadius.value = state.surgeRadius;
    sharedUniforms.uSurgePower.value = state.surgePower;

    skyUniforms.uTop.value.copy(state.skyTop);
    skyUniforms.uGlow.value.copy(state.skyGlow);
    skyUniforms.uNeonA.value.copy(state.neonPrimary);
    skyUniforms.uNeonB.value.copy(state.neonSecondary);
    skyUniforms.uLightning.value = state.lightning;
    skyUniforms.uTime.value = elapsed;

    rainUniforms.uTime.value = elapsed;
    rainUniforms.uSlantX.value = state.rainSlant + pointer.smoothX * 0.08;
    rainUniforms.uSpeed.value = state.rainSpeed;
    rainUniforms.uTint.value.copy(state.rainTint);
    rainUniforms.uLightning.value = state.lightning;

    // Update flying spinner lanes
    for (let i = 0; i < spinnerCount; i++) {
      const sp = spinnerMeta[i];
      sp.z += sp.dir * sp.speed * dt;
      if (sp.dir > 0 && sp.z > 42.0) sp.z = -135.0;
      if (sp.dir < 0 && sp.z < -135.0) sp.z = 42.0;

      const bob = Math.sin(elapsed * 2.1 + i) * 0.18;
      towerDummy.position.set(sp.x, sp.y + bob, sp.z);
      towerDummy.rotation.set(0, 0, 0);
      towerDummy.scale.set(1.0, 1.0, sp.stretch);
      towerDummy.updateMatrix();
      spinnersInst.setMatrixAt(i, towerDummy.matrix);
    }
    spinnersInst.instanceMatrix.needsUpdate = true;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
