import * as THREE from 'three';

export const meta = {
  title: 'Alpine Summit',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description: 'Sculpted Matterhorn peaks above a frozen mirror tarn, cozy warm-lit refuge cabin, 4,000 wind-driven snowflakes, and multi-curtain GLSL aurora borealis.',
  controls: [
    { key: '1', label: 'Alpenglow' },
    { key: '2', label: 'Midnight Aurora' },
    { key: '3', label: 'Crisp Morning' },
    { key: '4', label: 'Blizzard' },
    { key: 'Space', label: 'Aurora Surge' },
  ],
};

const PRESETS = {
  alpenglow: {
    name: 'Alpenglow Dusk',
    skyZenith: new THREE.Color(0x0b1536),
    skyHorizon: new THREE.Color(0x6d3b6e),
    skyGlow: new THREE.Color(0xff7b3a),
    fogColor: new THREE.Color(0x2b2244),
    fogDensity: 0.0062,
    // Side-front raking golden light across the snowy peaks!
    sunColor: new THREE.Color(0xff9a62),
    sunIntensity: 3.4,
    sunPos: new THREE.Vector3(-46, 21, 24),
    fillColor: new THREE.Color(0x6488ea),
    fillIntensity: 1.15,
    hemiSky: new THREE.Color(0x7c93ff),
    hemiGround: new THREE.Color(0x231d36),
    hemiIntensity: 1.25,
    auroraOpacity: 0.58,
    starsOpacity: 0.72,
    moonOpacity: 0.75,
    cabinWarmth: 3.2,
    snowSpeed: 0.95,
    exposure: 1.12,
  },
  aurora: {
    name: 'Midnight Aurora',
    skyZenith: new THREE.Color(0x030817),
    skyHorizon: new THREE.Color(0x0f2c47),
    skyGlow: new THREE.Color(0x14b8a6),
    fogColor: new THREE.Color(0x0a1c32),
    fogDensity: 0.0058,
    // Cool moonlight raking across the snow ridges from upper-right front
    sunColor: new THREE.Color(0x9be7ff),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(38, 28, 28),
    fillColor: new THREE.Color(0x2dd4bf),
    fillIntensity: 1.05,
    hemiSky: new THREE.Color(0x38bdf8),
    hemiGround: new THREE.Color(0x0c1629),
    hemiIntensity: 1.15,
    auroraOpacity: 1.0,
    starsOpacity: 1.0,
    moonOpacity: 1.0,
    cabinWarmth: 4.0,
    snowSpeed: 0.78,
    exposure: 1.18,
  },
  morning: {
    name: 'Crisp Alpine Morning',
    skyZenith: new THREE.Color(0x1d4ed8),
    skyHorizon: new THREE.Color(0xbae6fd),
    skyGlow: new THREE.Color(0xfef08a),
    fogColor: new THREE.Color(0x9dd5ff),
    fogDensity: 0.0052,
    sunColor: new THREE.Color(0xfff5e6),
    sunIntensity: 3.5,
    sunPos: new THREE.Vector3(44, 30, 26),
    fillColor: new THREE.Color(0x93c5fd),
    fillIntensity: 1.1,
    hemiSky: new THREE.Color(0xbae6fd),
    hemiGround: new THREE.Color(0x3b4d66),
    hemiIntensity: 1.35,
    auroraOpacity: 0.0,
    starsOpacity: 0.0,
    moonOpacity: 0.0,
    cabinWarmth: 0.5,
    snowSpeed: 0.6,
    exposure: 1.0,
  },
  blizzard: {
    name: 'Whiteout Storm',
    skyZenith: new THREE.Color(0x111c2d),
    skyHorizon: new THREE.Color(0x475569),
    skyGlow: new THREE.Color(0x94a3b8),
    fogColor: new THREE.Color(0x334155),
    fogDensity: 0.0155,
    sunColor: new THREE.Color(0xcbd5e1),
    sunIntensity: 2.1,
    sunPos: new THREE.Vector3(-30, 26, 24),
    fillColor: new THREE.Color(0x64748b),
    fillIntensity: 1.0,
    hemiSky: new THREE.Color(0x94a3b8),
    hemiGround: new THREE.Color(0x1e293b),
    hemiIntensity: 1.25,
    auroraOpacity: 0.22,
    starsOpacity: 0.05,
    moonOpacity: 0.15,
    cabinWarmth: 4.5,
    snowSpeed: 2.9,
    exposure: 1.06,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  // Cinematic low-angle wide framing: frozen lake in foreground, cabin on left shore,
  // sculpted twin-spire Matterhorn range across middle, sweeping aurora sky across upper 45%!
  camera.fov = 50;
  camera.near = 0.25;
  camera.far = 480;
  camera.position.set(2.4, 5.4, 31.5);
  camera.updateProjectionMatrix();

  controls.target.set(-1.5, 9.2, -16.0);
  controls.minDistance = 7.0;
  controls.maxDistance = 75.0;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.36,
    radius: 0.48,
    threshold: 0.76,
  });

  const hour = new Date().getHours();
  let targetPreset = (hour >= 21 || hour < 5) ? PRESETS.aurora : PRESETS.alpenglow;
  const liveState = {
    skyZenith: targetPreset.skyZenith.clone(),
    skyHorizon: targetPreset.skyHorizon.clone(),
    skyGlow: targetPreset.skyGlow.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    sunColor: targetPreset.sunColor.clone(),
    sunIntensity: targetPreset.sunIntensity,
    sunPos: targetPreset.sunPos.clone(),
    fillColor: targetPreset.fillColor.clone(),
    fillIntensity: targetPreset.fillIntensity,
    hemiSky: targetPreset.hemiSky.clone(),
    hemiGround: targetPreset.hemiGround.clone(),
    hemiIntensity: targetPreset.hemiIntensity,
    auroraOpacity: targetPreset.auroraOpacity,
    starsOpacity: targetPreset.starsOpacity,
    moonOpacity: targetPreset.moonOpacity,
    cabinWarmth: targetPreset.cabinWarmth,
    snowSpeed: targetPreset.snowSpeed,
    exposure: targetPreset.exposure,
    auroraSurge: 0.0,
  };

  scene.background = liveState.fogColor.clone();
  scene.fog = new THREE.FogExp2(liveState.fogColor.getHex(), liveState.fogDensity);

  // --- Sculpted Alpine Range Height Function (Clean Horizon Silhouette!) ---
  function peakBell(x, z, cx, cz, rx, rz, height) {
    const dx = (x - cx) / rx;
    const dz = (z - cz) / rz;
    return Math.exp(-(dx * dx + dz * dz)) * height;
  }

  function terrainHeight(x, z) {
    // Carve glacial tarn basin in foreground (centered around x: 2.5, z: 9.5)
    const lakeBasin = peakBell(x, z, 2.5, 9.5, 13.5, 9.5, 4.2);

    // Gentle snow-covered foreground meadows & cabin knoll
    const cabinKnoll = peakBell(x, z, -7.8, 9.0, 7.5, 6.5, 2.3);
    const eastShore = peakBell(x, z, 14.5, 11.0, 9.5, 8.0, 2.6);

    // Distinct dramatic alpine peaks along z = -22 .. -38 (summit framed cleanly beneath aurora!)
    const matterhornMain = peakBell(x, z, -5.5, -26.0, 14.0, 12.0, 17.8);
    const matterhornShoulder = peakBell(x, z, 4.5, -29.0, 11.5, 10.5, 14.2);
    const eastSpire = peakBell(x, z, 22.5, -22.0, 14.0, 12.0, 16.2);
    const westMassif = peakBell(x, z, -26.5, -20.0, 15.0, 12.5, 15.2);
    const farDistantPeak = peakBell(x, z, 11.0, -44.0, 22.0, 14.0, 16.8);
    const farWestPeak = peakBell(x, z, -19.0, -42.0, 20.0, 14.0, 15.5);

    // Ridged multifractal crags & glacial couloirs
    const ridgePrimary = noise.ridged2D(x * 0.052 + 2.4, z * 0.052 - 1.3, 5, 2.15, 0.52);
    const ridgeCrags = noise.ridged2D(x * 0.14 - 5.1, z * 0.14 + 3.7, 4, 2.05, 0.48);
    const driftUndulation = noise.fbm2D(x * 0.065, z * 0.065, 4) * 1.45;

    const mountainEnvelope =
      matterhornMain +
      matterhornShoulder +
      eastSpire +
      westMassif +
      farDistantPeak +
      farWestPeak;

    let h =
      0.85 +
      cabinKnoll +
      eastShore +
      driftUndulation +
      mountainEnvelope * (0.46 + ridgePrimary * 0.78) +
      ridgeCrags * (0.35 + mountainEnvelope * 0.085) -
      lakeBasin;

    if (h < 0.2) {
      h = 0.2 - (0.2 - h) * 0.25;
    }
    return h;
  }

  // --- High-Resolution Alpine Terrain Mesh ---
  const terrainW = 150;
  const terrainD = 135;
  const segs = 230;
  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -10);

  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, terrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const normAttr = terrainGeo.attributes.normal;
  const colors = new Float32Array(posAttr.count * 3);
  const cSnowSunlit = new THREE.Color(0xf8fbff);
  const cSnowPowder = new THREE.Color(0xdbeafe);
  const cGraniteDark = new THREE.Color(0x1e293b);
  const cGraniteBlue = new THREE.Color(0x475569);
  const tmpCol = new THREE.Color();
  const tmpSnow = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const ny = normAttr.getY(i);

    const strata = noise.fbm2D(x * 0.28, y * 0.45 + z * 0.18, 3) * 0.1;
    // Exposed granite crags on steep alpine faces, crisp snow on ridges/valleys
    const snowMask = THREE.MathUtils.smoothstep(ny + strata + (y < 3.0 ? 0.14 : 0.0), 0.54, 0.78);

    const altRatio = THREE.MathUtils.clamp(y / 24.0, 0, 1);
    tmpCol.copy(cGraniteDark).lerp(cGraniteBlue, altRatio * 0.85);
    tmpSnow.copy(cSnowPowder).lerp(cSnowSunlit, altRatio);
    tmpCol.lerp(tmpSnow, snowMask);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.05,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  scene.add(terrainMesh);

  // --- Frozen Glacial Mirror Tarn (Custom Ice Reflection + Cabin Shimmer Shader) ---
  const lakeGeo = new THREE.PlaneGeometry(34, 24, 48, 48);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeUniforms = {
    uSkyZenith: { value: liveState.skyZenith.clone() },
    uSkyHorizon: { value: liveState.skyHorizon.clone() },
    uAuroraOpacity: { value: liveState.auroraOpacity },
    uCabinWarmth: { value: liveState.cabinWarmth },
    uTime: { value: 0 },
  };
  const lakeMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: lakeUniforms,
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
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform float uAuroraOpacity;
      uniform float uCabinWarmth;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.0);

        // Ice crystal striations & frost cracks
        float frost = vnoise(vWorldPos.xz * 0.65);
        float scratch = vnoise(vec2(vWorldPos.x * 2.8, vWorldPos.z * 0.5));

        vec3 deepIce = vec3(0.04, 0.14, 0.26);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, 0.35);

        // Reflected aurora shimmer across the ice
        float aurWave = sin(vWorldPos.x * 0.22 + uTime * 0.55 + frost * 2.0) * 0.5 + 0.5;
        skyRefl += vec3(0.06, 0.55, 0.44) * aurWave * uAuroraOpacity * 0.55;

        // Warm golden reflection streak from cabin windows on the left shore
        float cabinDx = (vWorldPos.x - (-6.2)) * 0.22;
        float cabinDz = (vWorldPos.z - 10.5) * 0.14;
        float warmRefl = exp(-(cabinDx * cabinDx * 2.4 + cabinDz * cabinDz)) * min(1.2, uCabinWarmth * 0.28);
        skyRefl += vec3(1.0, 0.62, 0.22) * warmRefl * (0.75 + 0.25 * scratch);

        vec3 col = mix(deepIce, skyRefl, 0.38 + fresnel * 0.52);
        // Frosted snow rim near shore
        col = mix(col, vec3(0.78, 0.88, 0.98), smoothstep(0.68, 0.95, frost) * 0.26);

        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(2.5, 0.44, 9.5);
  scene.add(lakeMesh);

  // --- Custom GLSL Sky Dome with Moon & Twinkling Starfield ---
  const skyGeo = new THREE.SphereGeometry(235, 48, 32);
  const skyUniforms = {
    uZenith: { value: liveState.skyZenith.clone() },
    uHorizon: { value: liveState.skyHorizon.clone() },
    uGlow: { value: liveState.skyGlow.clone() },
    uSunDir: { value: new THREE.Vector3(-0.55, 0.22, -0.8).normalize() },
    uStarsOpacity: { value: liveState.starsOpacity },
    uMoonOpacity: { value: liveState.moonOpacity },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      uniform float uStarsOpacity;
      uniform float uMoonOpacity;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));

        // Horizon atmospheric glow behind the peaks
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uGlow * pow(sunAmt, 4.0) * 0.52 * (1.0 - h * 0.6);
        col += uGlow * exp(-h * 6.5) * 0.28;

        // Crisp crescent/full alpine moon in upper-right sky
        if (uMoonOpacity > 0.01) {
          vec3 moonDir = normalize(vec3(0.32, 0.41, -0.85));
          float mDot = dot(dir, moonDir);
          float disc = smoothstep(0.99915, 0.99945, mDot);
          float halo = pow(max(mDot, 0.0), 180.0) * 0.42;
          col += vec3(0.88, 0.95, 1.0) * (disc * 1.65 + halo) * uMoonOpacity;
        }

        // Starfield
        if (uStarsOpacity > 0.01 && h > 0.04) {
          vec3 grid = floor(dir * 290.0);
          float r = hash31(grid);
          if (r > 0.9935) {
            float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + r * 5.5) + r * 110.0);
            float starMask = smoothstep(0.04, 0.26, h) * uStarsOpacity;
            col += vec3(0.86, 0.94, 1.0) * twinkle * starMask * 1.3;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // --- Sweeping Multi-Curtain GLSL Aurora Borealis (Framed Right Above the Peaks!) ---
  const auroraGroup = new THREE.Group();
  const auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: liveState.auroraOpacity },
    uSurge: { value: 0 },
    uPointerX: { value: 0 },
  };

  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: auroraUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSurge;
      uniform float uPointerX;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        // Curve gently around the sky dome
        p.z += (p.x * p.x) * 0.0045;
        float wave = sin(p.x * 0.07 + uTime * 0.52 + uPointerX * 1.5) * 4.2
                   + cos(p.x * 0.13 - uTime * 0.36) * 2.4;
        p.z += wave * (1.0 + uSurge * 0.45);
        p.y += sin(p.x * 0.055 + uTime * 0.28) * 1.8;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSurge;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
        if (uOpacity <= 0.005) discard;
        float curtain = vnoise(vec2(vUv.x * 34.0 + uTime * 0.25, vUv.y * 2.0 - uTime * 0.14));
        curtain += 0.55 * vnoise(vec2(vUv.x * 72.0 - uTime * 0.38, vUv.y * 3.4));
        curtain = pow(clamp(curtain / 1.42, 0.0, 1.0), 1.55);

        float vertFade = smoothstep(0.02, 0.26, vUv.y) * (1.0 - smoothstep(0.45, 0.98, vUv.y));
        float horizFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

        vec3 emerald = vec3(0.08, 0.96, 0.64);
        vec3 cyan    = vec3(0.18, 0.80, 0.98);
        vec3 magenta = vec3(0.72, 0.28, 0.96);

        vec3 col = mix(emerald, cyan, smoothstep(0.14, 0.52, vUv.y));
        col = mix(col, magenta, smoothstep(0.46, 0.86, vUv.y + sin(vUv.x * 5.0 + uTime * 0.35) * 0.08));

        float alpha = curtain * vertFade * horizFade * uOpacity * (0.72 + uSurge * 0.65);
        gl_FragColor = vec4(col * (1.1 + uSurge * 0.55), alpha);
      }
    `,
  });

  for (let i = 0; i < 3; i++) {
    const ribbonGeo = new THREE.PlaneGeometry(150, 26, 110, 14);
    const ribbon = new THREE.Mesh(ribbonGeo, auroraMat);
    ribbon.position.set(-6 + i * 9, 25.5 + i * 4.2, -52 - i * 11);
    ribbon.rotation.y = (i - 1) * 0.11;
    ribbon.rotation.x = 0.14;
    auroraGroup.add(ribbon);
  }
  scene.add(auroraGroup);

  // --- Cozy Warm-Lit Alpine Refuge Cabin ---
  const cabinGroup = new THREE.Group();
  const cabinX = -7.6;
  const cabinZ = 9.2;
  const cabinY = terrainHeight(cabinX, cabinZ);
  cabinGroup.position.set(cabinX, cabinY - 0.1, cabinZ);
  cabinGroup.rotation.y = 0.52;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2e22, roughness: 0.86 });
  const roofSnowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 });
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffbe55 });

  const walls = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.6), woodMat);
  walls.position.y = 0.7;
  walls.castShadow = true;
  cabinGroup.add(walls);

  const roofGeo = new THREE.ConeGeometry(2.05, 1.4, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofSnowMat);
  roof.position.y = 1.98;
  roof.scale.set(1.0, 1.0, 1.18);
  roof.castShadow = true;
  cabinGroup.add(roof);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.98, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
  );
  chimney.position.set(0.5, 2.3, -0.45);
  cabinGroup.add(chimney);

  const winFront = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), windowGlowMat);
  winFront.position.set(0, 0.78, 1.31);
  const winSide = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.4), windowGlowMat);
  winSide.position.set(1.11, 0.78, 0.15);
  winSide.rotation.y = Math.PI / 2;
  cabinGroup.add(winFront, winSide);

  const cabinLight = new THREE.PointLight(0xff9d3b, liveState.cabinWarmth, 16, 1.5);
  cabinLight.position.set(0.5, 1.45, 2.0);
  cabinGroup.add(cabinLight);

  const cabinHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  cabinHitbox.position.y = 1.2;
  cabinGroup.add(cabinHitbox);
  scene.add(cabinGroup);

  // Chimney smoke puffs
  const smokePuffs = [];
  const smokeGeo = new THREE.SphereGeometry(0.2, 8, 8);
  const smokeBaseMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.25,
    roughness: 1.0,
    depthWrite: false,
  });
  for (let i = 0; i < 14; i++) {
    const puff = new THREE.Mesh(smokeGeo, smokeBaseMat.clone());
    scene.add(puff);
    smokePuffs.push({ mesh: puff, phase: i / 14 });
  }

  // --- Natural Three-Tiered Snow-Dusted Pine Forest (InstancedMesh) ---
  function tintConeSnow(geo, snowStartRatio) {
    const p = geo.attributes.position;
    const c = new Float32Array(p.count * 3);
    const spruce = new THREE.Color(0x163a32);
    const snow = new THREE.Color(0xe6f1ff);
    const col = new THREE.Color();
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < p.count; i++) {
      minY = Math.min(minY, p.getY(i));
      maxY = Math.max(maxY, p.getY(i));
    }
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - minY) / Math.max(0.001, maxY - minY);
      // Snow rests naturally on upper tips & outer rims
      const mixAmt = THREE.MathUtils.smoothstep(t, snowStartRatio, 0.95) * 0.85;
      col.copy(spruce).lerp(snow, mixAmt);
      c[i * 3] = col.r;
      c[i * 3 + 1] = col.g;
      c[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return geo;
  }

  const treeCount = 540;
  const trunkGeo = new THREE.CylinderGeometry(0.07, 0.13, 0.65, 6);
  trunkGeo.translate(0, 0.32, 0);
  const bough1Geo = tintConeSnow(new THREE.ConeGeometry(0.76, 1.25, 7), 0.35);
  bough1Geo.translate(0, 1.05, 0);
  const bough2Geo = tintConeSnow(new THREE.ConeGeometry(0.60, 1.15, 7), 0.25);
  bough2Geo.translate(0, 1.68, 0);
  const bough3Geo = tintConeSnow(new THREE.ConeGeometry(0.42, 0.98, 7), 0.12);
  bough3Geo.translate(0, 2.28, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b261d, roughness: 0.95 });
  const boughMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });

  const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const bough1Inst = new THREE.InstancedMesh(bough1Geo, boughMat, treeCount);
  const bough2Inst = new THREE.InstancedMesh(bough2Geo, boughMat, treeCount);
  const bough3Inst = new THREE.InstancedMesh(bough3Geo, boughMat, treeCount);
  bough1Inst.castShadow = true;
  bough2Inst.castShadow = true;
  bough3Inst.castShadow = true;

  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < 6000) {
    attempts++;
    const tx = (Math.random() - 0.5) * 105;
    const tz = (Math.random() - 0.5) * 74 - 1;
    const ty = terrainHeight(tx, tz);

    // Keep frozen lake open, keep clear sightline corridor in front of camera, stay below alpine treeline
    if (ty < 0.72 || ty > 8.6) continue;
    if (Math.hypot(tx - cabinX, tz - cabinZ) < 3.6) continue;
    if (Math.hypot((tx - 2.5) * 0.8, (tz - 9.5) * 1.0) < 9.5 && ty < 1.3) continue;
    if (Math.abs(tx - 2.2) < 4.5 && tz > 16.0) continue;

    const dyX = Math.abs(terrainHeight(tx + 0.8, tz) - ty);
    const dyZ = Math.abs(terrainHeight(tx, tz + 0.8) - ty);
    if (dyX > 0.68 || dyZ > 0.68) continue;

    const s = 0.58 + Math.random() * 0.78;
    dummy.position.set(tx, ty - 0.06, tz);
    dummy.rotation.set(
      (Math.random() - 0.5) * 0.07,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.07
    );
    dummy.scale.set(s, s * (0.88 + Math.random() * 0.36), s);
    dummy.updateMatrix();

    trunksInst.setMatrixAt(placed, dummy.matrix);
    bough1Inst.setMatrixAt(placed, dummy.matrix);
    bough2Inst.setMatrixAt(placed, dummy.matrix);
    bough3Inst.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunksInst.count = placed;
  bough1Inst.count = placed;
  bough2Inst.count = placed;
  bough3Inst.count = placed;
  scene.add(trunksInst, bough1Inst, bough2Inst, bough3Inst);

  // --- Key Raking Sun/Moon Light + Cool Skylight Fill ---
  const sunLight = new THREE.DirectionalLight(liveState.sunColor.getHex(), liveState.sunIntensity);
  sunLight.position.copy(liveState.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 160;
  const d = 56;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(liveState.fillColor.getHex(), liveState.fillIntensity);
  fillLight.position.set(-28, 18, 30);
  scene.add(fillLight);

  const hemiLight = new THREE.HemisphereLight(
    liveState.hemiSky.getHex(),
    liveState.hemiGround.getHex(),
    liveState.hemiIntensity
  );
  scene.add(hemiLight);

  // --- Soft Snowflake Sprite ---
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 32;
  flakeCanvas.height = 32;
  const fctx = flakeCanvas.getContext('2d');
  const grad = fctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(226, 242, 255, 0.72)');
  grad.addColorStop(1, 'rgba(226, 242, 255, 0.0)');
  fctx.fillStyle = grad;
  fctx.fillRect(0, 0, 32, 32);
  const flakeTex = new THREE.CanvasTexture(flakeCanvas);

  // --- 4,000 Wind-Driven 3D Snowflakes ---
  const snowCount = 4000;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeeds = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 96;
    snowPos[i * 3 + 1] = Math.random() * 38;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    snowSeeds[i * 3] = 0.65 + Math.random() * 0.85;
    snowSeeds[i * 3 + 1] = Math.random() * Math.PI * 2;
    snowSeeds[i * 3 + 2] = 0.35 + Math.random() * 0.75;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));

  const snowMat = new THREE.PointsMaterial({
    size: 0.28,
    map: flakeTex,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(snowGeo, snowMat));

  // --- Interactive Click Snow-Burst / Shockwave System ---
  const burstParticles = [];
  const burstMax = 380;
  const burstGeo = new THREE.BufferGeometry();
  const burstPos = new Float32Array(burstMax * 3);
  const burstCol = new Float32Array(burstMax * 3);
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));

  const burstMat = new THREE.PointsMaterial({
    size: 0.55,
    map: flakeTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  const shockRings = [];
  function spawnPeakBurst(point, normal) {
    liveState.auroraSurge = Math.min(2.2, liveState.auroraSurge + 0.95);

    const ringGeo = new THREE.RingGeometry(0.25, 0.58, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(point).addScaledVector(normal, 0.18);
    scene.add(ring);
    shockRings.push({ mesh: ring, age: 0 });

    for (let i = 0; i < 85; i++) {
      const theta = Math.random() * Math.PI * 2;
      const upSpread = 2.5 + Math.random() * 7.5;
      const outSpread = 1.2 + Math.random() * 5.2;
      const cyanMix = Math.random();
      burstParticles.push({
        x: point.x,
        y: point.y + 0.25,
        z: point.z,
        vx: Math.cos(theta) * outSpread + normal.x * 3.0,
        vy: upSpread + normal.y * 2.5,
        vz: Math.sin(theta) * outSpread + normal.z * 3.0,
        life: 1.0,
        decay: 0.55 + Math.random() * 0.45,
        r: THREE.MathUtils.lerp(0.65, 1.0, cyanMix),
        g: THREE.MathUtils.lerp(0.92, 1.0, cyanMix),
        b: 1.0,
      });
      if (burstParticles.length > burstMax) burstParticles.shift();
    }
  }

  let cozyHearthBoost = 0;

  ctx.onClick(({ raycaster }) => {
    const cabinHits = raycaster.intersectObject(cabinHitbox, false);
    if (cabinHits.length > 0) {
      cozyHearthBoost = cozyHearthBoost > 1.0 ? 0.0 : 4.5;
      spawnPeakBurst(
        new THREE.Vector3(cabinX, cabinY + 2.4, cabinZ),
        new THREE.Vector3(0, 1, 0)
      );
      ctx.toast(cozyHearthBoost > 0 ? 'Alpine Refuge: Hearth Stoked!' : 'Alpine Refuge: Cozy Glow');
      return;
    }

    const hits = raycaster.intersectObjects([terrainMesh, lakeMesh], false);
    if (hits.length > 0) {
      const hit = hits[0];
      const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
      spawnPeakBurst(hit.point, n);
      ctx.toast('Snow Plume & Aurora Ripple!');
    }
  });

  function applyPreset(key) {
    if (PRESETS[key]) {
      targetPreset = PRESETS[key];
      ctx.toast(`Atmosphere: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1') applyPreset('alpenglow');
    if (key === '2') applyPreset('aurora');
    if (key === '3') applyPreset('morning');
    if (key === '4') applyPreset('blizzard');
    if (key === ' ') {
      liveState.auroraSurge = 2.0;
      if (targetPreset.auroraOpacity < 0.3) targetPreset = PRESETS.aurora;
      ctx.toast('Aurora Borealis Surge!');
    }
  });

  ctx.onEvent((name, payload) => {
    if (name === 'preset' && payload?.mode) {
      applyPreset(payload.mode);
    } else if (name === 'surge') {
      liveState.auroraSurge = 2.2;
    }
  });

  const parkedCamPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedCamPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 2.4);
    liveState.skyZenith.lerp(targetPreset.skyZenith, blend);
    liveState.skyHorizon.lerp(targetPreset.skyHorizon, blend);
    liveState.skyGlow.lerp(targetPreset.skyGlow, blend);
    liveState.fogColor.lerp(targetPreset.fogColor, blend);
    liveState.fogDensity += (targetPreset.fogDensity - liveState.fogDensity) * blend;
    liveState.sunColor.lerp(targetPreset.sunColor, blend);
    liveState.sunIntensity += (targetPreset.sunIntensity - liveState.sunIntensity) * blend;
    liveState.sunPos.lerp(targetPreset.sunPos, blend);
    liveState.fillColor.lerp(targetPreset.fillColor, blend);
    liveState.fillIntensity += (targetPreset.fillIntensity - liveState.fillIntensity) * blend;
    liveState.hemiSky.lerp(targetPreset.hemiSky, blend);
    liveState.hemiGround.lerp(targetPreset.hemiGround, blend);
    liveState.hemiIntensity += (targetPreset.hemiIntensity - liveState.hemiIntensity) * blend;
    liveState.auroraOpacity += (targetPreset.auroraOpacity - liveState.auroraOpacity) * blend;
    liveState.starsOpacity += (targetPreset.starsOpacity - liveState.starsOpacity) * blend;
    liveState.moonOpacity += (targetPreset.moonOpacity - liveState.moonOpacity) * blend;
    liveState.cabinWarmth += (targetPreset.cabinWarmth - liveState.cabinWarmth) * blend;
    liveState.snowSpeed += (targetPreset.snowSpeed - liveState.snowSpeed) * blend;
    liveState.exposure += (targetPreset.exposure - liveState.exposure) * blend;
    liveState.auroraSurge = Math.max(0, liveState.auroraSurge - dt * 0.65);

    renderer.toneMappingExposure = liveState.exposure;
    scene.background.copy(liveState.fogColor);
    scene.fog.color.copy(liveState.fogColor);
    scene.fog.density = liveState.fogDensity;

    sunLight.color.copy(liveState.sunColor);
    sunLight.intensity = liveState.sunIntensity;
    sunLight.position.copy(liveState.sunPos);

    fillLight.color.copy(liveState.fillColor);
    fillLight.intensity = liveState.fillIntensity;

    hemiLight.color.copy(liveState.hemiSky);
    hemiLight.groundColor.copy(liveState.hemiGround);
    hemiLight.intensity = liveState.hemiIntensity;

    skyUniforms.uZenith.value.copy(liveState.skyZenith);
    skyUniforms.uHorizon.value.copy(liveState.skyHorizon);
    skyUniforms.uGlow.value.copy(liveState.skyGlow);
    skyUniforms.uStarsOpacity.value = liveState.starsOpacity;
    skyUniforms.uMoonOpacity.value = liveState.moonOpacity;
    skyUniforms.uTime.value = elapsed;

    auroraUniforms.uTime.value = elapsed;
    auroraUniforms.uOpacity.value = Math.min(1.0, liveState.auroraOpacity + liveState.auroraSurge * 0.35);
    auroraUniforms.uSurge.value = liveState.auroraSurge;
    auroraUniforms.uPointerX.value = pointer.smoothX;

    lakeUniforms.uSkyZenith.value.copy(liveState.skyZenith);
    lakeUniforms.uSkyHorizon.value.copy(liveState.skyHorizon);
    lakeUniforms.uAuroraOpacity.value = auroraUniforms.uOpacity.value;
    lakeUniforms.uCabinWarmth.value = liveState.cabinWarmth + cozyHearthBoost;
    lakeUniforms.uTime.value = elapsed;

    bloom.strength = 0.32 + liveState.auroraOpacity * 0.18 + liveState.auroraSurge * 0.16;

    const flicker = Math.sin(elapsed * 9.3) * 0.12 + Math.cos(elapsed * 14.7) * 0.08;
    cabinLight.intensity = Math.max(0.2, liveState.cabinWarmth + cozyHearthBoost + flicker);

    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i];
      const t = (elapsed * 0.24 + p.phase) % 1.0;
      p.mesh.position.set(
        cabinX + 0.38 + t * (1.7 + pointer.smoothX * 1.3) + Math.sin(elapsed * 1.4 + i) * 0.16,
        cabinY + 2.6 + t * 4.0,
        cabinZ - 0.5 - t * 0.7
      );
      p.mesh.scale.setScalar(0.42 + t * 2.1);
      p.mesh.material.opacity = (1.0 - t) * 0.24 * Math.min(1.0, liveState.cabinWarmth * 0.5);
    }

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    const sp = snowGeo.attributes.position.array;
    const windX = pointer.smoothX * 3.2 + Math.sin(elapsed * 0.45) * 1.1;
    const windZ = -pointer.smoothY * 1.5 + Math.cos(elapsed * 0.35) * 0.75;
    const speedMul = liveState.snowSpeed;

    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      const fall = snowSeeds[idx] * 2.4 * speedMul;
      const phase = snowSeeds[idx + 1];
      const sway = snowSeeds[idx + 2];

      sp[idx] += (windX + Math.sin(elapsed * 1.3 + phase) * sway) * dt;
      sp[idx + 1] -= fall * dt;
      sp[idx + 2] += (windZ + Math.cos(elapsed * 1.1 + phase) * sway) * dt;

      if (sp[idx + 1] < 0.1) {
        sp[idx + 1] = 36.0 + Math.random() * 4.0;
        sp[idx] = (Math.random() - 0.5) * 96;
        sp[idx + 2] = (Math.random() - 0.5) * 90;
      }
      if (sp[idx] > 48) sp[idx] = -48;
      if (sp[idx] < -48) sp[idx] = 48;
    }
    snowGeo.attributes.position.needsUpdate = true;

    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const b = burstParticles[i];
      b.life -= dt * b.decay;
      if (b.life <= 0) {
        burstParticles.splice(i, 1);
        continue;
      }
      b.vy -= 9.2 * dt;
      b.x += (b.vx + windX * 0.35) * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
    }
    for (let i = 0; i < burstMax; i++) {
      const idx = i * 3;
      if (i < burstParticles.length) {
        const b = burstParticles[i];
        burstPos[idx] = b.x;
        burstPos[idx + 1] = b.y;
        burstPos[idx + 2] = b.z;
        burstCol[idx] = b.r * b.life;
        burstCol[idx + 1] = b.g * b.life;
        burstCol[idx + 2] = b.b * b.life;
      } else {
        burstPos[idx + 1] = -9999;
      }
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.color.needsUpdate = true;

    for (let i = shockRings.length - 1; i >= 0; i--) {
      const sr = shockRings[i];
      sr.age += dt * 1.6;
      if (sr.age >= 1.0) {
        scene.remove(sr.mesh);
        sr.mesh.geometry.dispose();
        sr.mesh.material.dispose();
        shockRings.splice(i, 1);
      } else {
        const s = 1.0 + sr.age * 14.0;
        sr.mesh.scale.setScalar(s);
        sr.mesh.material.opacity = (1.0 - sr.age) * 0.85;
      }
    }
  });
}
