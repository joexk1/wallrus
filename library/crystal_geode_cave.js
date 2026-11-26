import * as THREE from 'three';

export const meta = {
  title: 'Crystal Geode Cavern',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Subterranean volcanic geode cavern filled with glowing hexagonal crystal clusters, a mirror-still mineral pool, and drifting luminescent cave spores.',
  controls: [
    { key: '1', label: 'Royal Amethyst' },
    { key: '2', label: 'Columbian Emerald' },
    { key: '3', label: 'Frozen Aquamarine' },
    { key: '4', label: 'Sunfire Citrine' },
    { key: 'Space', label: 'Harmonic Crystal Resonance!' },
  ],
};

const PRESETS = [
  {
    name: 'Royal Amethyst',
    crystalDeep: new THREE.Color(0x28084d),
    crystalMid: new THREE.Color(0x9b3dff),
    crystalRim: new THREE.Color(0xf3b8ff),
    chimeAccent: new THREE.Color(0x64f0ff),
    rockBase: new THREE.Color(0x0b0914),
    rockBounce: new THREE.Color(0x3a1863),
    fogColor: new THREE.Color(0x0f081d),
    sporeColor: new THREE.Color(0xe69eff),
    poolTint: new THREE.Color(0x090515),
  },
  {
    name: 'Columbian Emerald',
    crystalDeep: new THREE.Color(0x043322),
    crystalMid: new THREE.Color(0x14d47c),
    crystalRim: new THREE.Color(0xb5ffe1),
    chimeAccent: new THREE.Color(0xffe17d),
    rockBase: new THREE.Color(0x07100e),
    rockBounce: new THREE.Color(0x0e4732),
    fogColor: new THREE.Color(0x061612),
    sporeColor: new THREE.Color(0x7effc6),
    poolTint: new THREE.Color(0x04100d),
  },
  {
    name: 'Frozen Aquamarine',
    crystalDeep: new THREE.Color(0x06284a),
    crystalMid: new THREE.Color(0x22b8ff),
    crystalRim: new THREE.Color(0xdaf8ff),
    chimeAccent: new THREE.Color(0xb18cff),
    rockBase: new THREE.Color(0x070e18),
    rockBounce: new THREE.Color(0x133e63),
    fogColor: new THREE.Color(0x071424),
    sporeColor: new THREE.Color(0x8ee8ff),
    poolTint: new THREE.Color(0x050c17),
  },
  {
    name: 'Sunfire Citrine',
    crystalDeep: new THREE.Color(0x4a1904),
    crystalMid: new THREE.Color(0xff8c1a),
    crystalRim: new THREE.Color(0xfff0a8),
    chimeAccent: new THREE.Color(0xff477e),
    rockBase: new THREE.Color(0x140b08),
    rockBounce: new THREE.Color(0x59260c),
    fogColor: new THREE.Color(0x1a0d07),
    sporeColor: new THREE.Color(0xffcf70),
    poolTint: new THREE.Color(0x110805),
  },
];

function createHexCrystalGeometry() {
  // Unindexed 6-sided hexagonal prism + pointed 6-facet termination apex for razor-sharp facet normals
  const sides = 6;
  const radius = 0.34;
  const shaftH = 1.55;
  const totalH = 2.08;

  const positions = [];
  const uvs = [];
  const ringBot = [];
  const ringTop = [];

  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2.0;
    // Slight natural mineral asymmetry per facet
    const asym = 1.0 + (i % 2 === 0 ? 0.06 : -0.04);
    const x = Math.cos(ang) * radius * asym;
    const z = Math.sin(ang) * radius * asym;
    ringBot.push([x * 0.92, 0.0, z * 0.92]);
    ringTop.push([x, shaftH, z]);
  }

  const pushTri = (a, b, c, ua, va, ub, vb, uc, vc) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua, va, ub, vb, uc, vc);
  };

  const apex = [0.02, totalH, -0.01];
  const baseCenter = [0.0, 0.0, 0.0];

  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const b0 = ringBot[i];
    const b1 = ringBot[next];
    const t0 = ringTop[i];
    const t1 = ringTop[next];
    const u0 = i / sides;
    const u1 = (i + 1) / sides;

    // Prism shaft quad (CCW outward)
    pushTri(b0, b1, t1, u0, 0.0, u1, 0.0, u1, 0.74);
    pushTri(b0, t1, t0, u0, 0.0, u1, 0.74, u0, 0.74);

    // Pointed pyramid termination facet
    pushTri(t0, t1, apex, u0, 0.74, u1, 0.74, (u0 + u1) * 0.5, 1.0);

    // Base cap
    pushTri(baseCenter, b1, b0, 0.5, 0.0, u1, 0.0, u0, 0.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.02;
  const bloom = ctx.enableBloom({ strength: 0.44, radius: 0.48, threshold: 0.72 });

  camera.fov = 54;
  camera.near = 0.15;
  camera.far = 220;
  camera.position.set(0.0, 2.2, 16.5);
  camera.updateProjectionMatrix();
  controls.target.set(0.0, 1.1, -4.5);
  controls.minDistance = 4.5;
  controls.maxDistance = 26.0;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.update();

  const active = {
    crystalDeep: PRESETS[0].crystalDeep.clone(),
    crystalMid: PRESETS[0].crystalMid.clone(),
    crystalRim: PRESETS[0].crystalRim.clone(),
    chimeAccent: PRESETS[0].chimeAccent.clone(),
    rockBase: PRESETS[0].rockBase.clone(),
    rockBounce: PRESETS[0].rockBounce.clone(),
    fogColor: PRESETS[0].fogColor.clone(),
    sporeColor: PRESETS[0].sporeColor.clone(),
    poolTint: PRESETS[0].poolTint.clone(),
  };
  let targetPreset = PRESETS[0];
  scene.background = active.fogColor;

  // Chime / Resonance wave state
  const waveOrigin = new THREE.Vector3(0.0, 0.5, -5.0);
  let waveRadius = 999.0;
  let waveStrength = 0.0;
  let resonancePulse = 0.0;

  // --- 1. Sculpted Subterranean Volcanic Geode Cavern Shell ---
  const caveGeo = new THREE.SphereGeometry(28.0, 96, 64);
  const cPos = caveGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i);
    let y = cPos.getY(i);
    let z = cPos.getZ(i);

    // Elongate cavern deeper along -Z and flatten vertical dome into an arched grotto
    x *= 0.88;
    y *= 0.56;
    z = z * 1.25 - 5.5;

    const n1 = noise.noise3D(x * 0.09, y * 0.12, z * 0.09) * 3.8;
    const crag = noise.ridged2D(x * 0.14 + 2.1, z * 0.14 - 1.3, 4, 2.1, 0.52) * 3.4;

    // Hanging ceiling stalactite ribs
    let stalactite = 0.0;
    if (y > 2.5) {
      const sField = noise.ridged2D(x * 0.28 - 4.0, z * 0.28 + 3.0, 3, 2.2, 0.55);
      stalactite = -Math.pow(sField, 2.2) * 5.2 * THREE.MathUtils.smoothstep(y, 2.5, 11.0);
    }

    const radialPush = 1.0 - (crag * 0.08 + n1 * 0.05);
    x *= radialPush;
    z *= radialPush;
    y += n1 * 0.45 + stalactite;

    cPos.setXYZ(i, x, y, z);
  }
  // Flip faces inward to render interior cavern shell
  const cIdx = caveGeo.index.array;
  for (let i = 0; i < cIdx.length; i += 3) {
    const tmp = cIdx[i + 1];
    cIdx[i + 1] = cIdx[i + 2];
    cIdx[i + 2] = tmp;
  }
  caveGeo.computeVertexNormals();

  // Also build rocky islands / ledges emerging out of the mineral pool
  const ledgeGeo = new THREE.PlaneGeometry(46, 54, 110, 120);
  ledgeGeo.rotateX(-Math.PI * 0.5);
  const lPos = ledgeGeo.attributes.position;
  function sampleCaveFloor(x, z) {
    // Central mirror pool channel stays below water (-2.0), ringed by rocky crystal banks & central island
    const poolDist = Math.hypot(x * 1.1, (z + 4.5) * 0.78);
    const island1 = Math.exp(-((x + 4.8) * (x + 4.8) + (z + 5.5) * (z + 5.5)) / 11.0) * 2.9;
    const island2 = Math.exp(-((x - 5.4) * (x - 5.4) + (z + 3.2) * (z + 3.2)) / 10.5) * 2.7;
    const backAltar = Math.exp(-(x * x) / 22.0 - ((z + 13.5) * (z + 13.5)) / 14.0) * 3.8;
    const rimRise = THREE.MathUtils.smoothstep(poolDist, 7.5, 18.5) * 4.8;
    const crags = noise.ridged2D(x * 0.22 + 1.7, z * 0.22 - 2.4, 4, 2.05, 0.5) * 1.65;
    return -3.25 + island1 + island2 + backAltar + rimRise + crags * 0.75;
  }
  for (let i = 0; i < lPos.count; i++) {
    const x = lPos.getX(i);
    const z = lPos.getZ(i) - 5.5;
    lPos.setZ(i, z);
    lPos.setY(i, sampleCaveFloor(x, z));
  }
  ledgeGeo.computeVertexNormals();

  const rockUniforms = {
    uTime: { value: 0 },
    uRockBase: { value: active.rockBase },
    uRockBounce: { value: active.rockBounce },
    uCrystalMid: { value: active.crystalMid },
    uChimeAccent: { value: active.chimeAccent },
    uFogColor: { value: active.fogColor },
    uWaveOrigin: { value: waveOrigin },
    uWaveRadius: { value: 999.0 },
    uWaveStrength: { value: 0.0 },
    uResonance: { value: 0.0 },
  };

  const rockMaterial = new THREE.ShaderMaterial({
    uniforms: rockUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uRockBase;
      uniform vec3 uRockBounce;
      uniform vec3 uCrystalMid;
      uniform vec3 uChimeAccent;
      uniform vec3 uFogColor;
      uniform vec3 uWaveOrigin;
      uniform float uWaveRadius;
      uniform float uWaveStrength;
      uniform float uResonance;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 n = normalize(vNormalW);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Micro-faceted wet basalt mineral sparkle
        float grain = hash31(floor(vWorldPos * 14.0));
        vec3 col = uRockBase * (0.78 + 0.35 * grain);

        // Warm/cool ambient crystal bounce from cavern center & ledges
        vec3 lightPos1 = vec3(-4.8, 0.8, -5.5);
        vec3 lightPos2 = vec3(5.4, 0.8, -3.2);
        vec3 lightPos3 = vec3(0.0, 2.2, -13.5);

        vec3 d1 = lightPos1 - vWorldPos;
        vec3 d2 = lightPos2 - vWorldPos;
        vec3 d3 = lightPos3 - vWorldPos;
        float att1 = 1.0 / (1.0 + dot(d1, d1) * 0.045);
        float att2 = 1.0 / (1.0 + dot(d2, d2) * 0.045);
        float att3 = 1.0 / (1.0 + dot(d3, d3) * 0.032);

        float diff = max(dot(n, normalize(d1)), 0.0) * att1
                   + max(dot(n, normalize(d2)), 0.0) * att2
                   + max(dot(n, normalize(d3)), 0.0) * att3;

        // Wet mineral specular rim
        vec3 hVec = normalize(normalize(d3) + viewDir);
        float wetSpec = pow(max(dot(n, hVec), 0.0), 28.0) * att3;

        col += uRockBounce * diff * (1.25 + uResonance * 0.65);
        col += uCrystalMid * wetSpec * 0.42;

        // Cascading harmonic chime ring across cavern walls
        float wDist = length(vWorldPos - uWaveOrigin);
        float ring = exp(-pow((wDist - uWaveRadius) * 0.55, 2.0)) * uWaveStrength;
        col += uChimeAccent * ring * 0.55;

        float camDist = length(cameraPosition - vWorldPos);
        col = mix(col, uFogColor, smoothstep(14.0, 38.0, camDist) * 0.88);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const caveShellMesh = new THREE.Mesh(caveGeo, rockMaterial);
  const caveFloorMesh = new THREE.Mesh(ledgeGeo, rockMaterial);
  scene.add(caveShellMesh, caveFloorMesh);

  // --- 2. Clusters of Glowing Hexagonal Crystal Prisms (InstancedMesh) ---
  const clusterHubs = [
    // Main left & right island rosettes
    { pos: [-4.9, -0.35, -5.6], count: 22, scale: 1.35, spread: 0.72, upBias: 1.0 },
    { pos: [5.3, -0.45, -3.3], count: 22, scale: 1.32, spread: 0.72, upBias: 1.0 },
    // Grand rear cathedral geode altar
    { pos: [0.0, 0.35, -13.6], count: 32, scale: 1.85, spread: 0.68, upBias: 1.0 },
    { pos: [-3.4, -0.1, -12.2], count: 18, scale: 1.35, spread: 0.65, upBias: 0.9 },
    { pos: [3.6, -0.05, -12.0], count: 18, scale: 1.38, spread: 0.65, upBias: 0.9 },
    // Foreground framing clusters
    { pos: [-7.8, -0.6, 3.2], count: 16, scale: 1.25, spread: 0.62, upBias: 0.85 },
    { pos: [8.1, -0.5, 2.8], count: 16, scale: 1.22, spread: 0.62, upBias: 0.85 },
    // Mid-wall crystal veins
    { pos: [-9.8, 1.4, -4.5], count: 18, scale: 1.45, spread: 0.75, upBias: 0.45, tiltX: 0.55 },
    { pos: [10.0, 1.5, -5.2], count: 18, scale: 1.45, spread: 0.75, upBias: 0.45, tiltX: -0.55 },
    { pos: [-8.2, 2.2, -10.8], count: 16, scale: 1.4, spread: 0.7, upBias: 0.5, tiltX: 0.45 },
    { pos: [8.4, 2.1, -10.5], count: 16, scale: 1.4, spread: 0.7, upBias: 0.5, tiltX: -0.45 },
    // Ceiling hanging crystal chandeliers
    { pos: [-3.2, 8.2, -6.5], count: 16, scale: 1.25, spread: 0.58, upBias: -1.0 },
    { pos: [3.5, 8.4, -7.8], count: 16, scale: 1.28, spread: 0.58, upBias: -1.0 },
    { pos: [0.2, 9.0, -11.5], count: 18, scale: 1.4, spread: 0.6, upBias: -1.0 },
  ];

  let totalCrystals = 0;
  for (const h of clusterHubs) totalCrystals += h.count;

  const crystalGeo = createHexCrystalGeometry();
  const cSeedAttr = new Float32Array(totalCrystals);
  const cHeightScaleAttr = new Float32Array(totalCrystals);
  const crystalCenters = new Float32Array(totalCrystals * 3);

  const crystalUniforms = {
    uTime: { value: 0 },
    uDeep: { value: active.crystalDeep },
    uMid: { value: active.crystalMid },
    uRim: { value: active.crystalRim },
    uChimeAccent: { value: active.chimeAccent },
    uFogColor: { value: active.fogColor },
    uWaveOrigin: { value: waveOrigin },
    uWaveRadius: { value: 999.0 },
    uWaveStrength: { value: 0.0 },
    uResonance: { value: 0.0 },
  };

  const crystalMaterial = new THREE.ShaderMaterial({
    uniforms: crystalUniforms,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aHeightScale;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      varying float vSeed;
      varying float vLocalY;

      void main() {
        vUv = uv;
        vSeed = aSeed;
        vLocalY = clamp(position.y / 2.08, 0.0, 1.0);

        vec4 instPos = instanceMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * instPos;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uRim;
      uniform vec3 uChimeAccent;
      uniform vec3 uFogColor;
      uniform vec3 uWaveOrigin;
      uniform float uWaveRadius;
      uniform float uWaveStrength;
      uniform float uResonance;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      varying float vSeed;
      varying float vLocalY;

      void main() {
        vec3 n = normalize(vNormalW);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Crisp Fresnel facet rim + internal subsurface core glow
        float ndv = max(dot(n, viewDir), 0.0);
        float fresnel = pow(1.0 - ndv, 2.8);

        // Internal mineral striation & caustic bands
        float striation = 0.5 + 0.5 * sin(vLocalY * 26.0 + vSeed * 18.0);
        float corePulse = 0.78 + 0.22 * sin(uTime * 1.65 + vSeed * 12.56);
        float innerGlow = smoothstep(0.05, 0.88, vLocalY) * (0.42 + 0.58 * ndv) * corePulse;

        vec3 col = mix(uDeep, uMid, innerGlow * 0.85 + striation * 0.14);

        // Sharp crystalline specular highlight from virtual cavern bounce lights
        vec3 keyDir = normalize(vec3(0.25, 0.82, 0.52));
        vec3 hVec = normalize(keyDir + viewDir);
        float facetSpec = pow(max(dot(n, hVec), 0.0), 42.0);

        // Glowing tip & Fresnel rim kept refined so bloom stays clean
        float tipGlow = smoothstep(0.58, 1.0, vLocalY);
        col += uRim * (fresnel * 0.62 + facetSpec * 0.55 + tipGlow * 0.28);

        // Harmonic resonance & cascading click chime wave
        float wDist = length(vWorldPos - uWaveOrigin);
        float chimeWave = exp(-pow((wDist - uWaveRadius) * 0.62, 2.0)) * uWaveStrength;
        float harmonicShimmer = sin(uTime * 9.5 + vSeed * 25.0) * 0.5 + 0.5;
        col += mix(uRim, uChimeAccent, 0.65) * (chimeWave * 0.95 + uResonance * harmonicShimmer * 0.45);

        float camDist = length(cameraPosition - vWorldPos);
        col = mix(col, uFogColor, smoothstep(16.0, 38.0, camDist) * 0.82);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMaterial, totalCrystals);
  const dummy = new THREE.Object3D();
  const baseDir = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  let idx = 0;
  for (let hIdx = 0; hIdx < clusterHubs.length; hIdx++) {
    const hub = clusterHubs[hIdx];
    for (let j = 0; j < hub.count; j++) {
      const frac = j / hub.count;
      const goldenAngle = j * 2.3999632;
      const ringR = Math.sqrt(frac) * hub.spread;

      const splayX = Math.cos(goldenAngle) * ringR + (hub.tiltX || 0.0);
      const splayZ = Math.sin(goldenAngle) * ringR;
      const splayY = hub.upBias * (1.0 - ringR * 0.35);

      baseDir.set(splayX, splayY, splayZ).normalize();
      quat.setFromUnitVectors(upAxis, baseDir);

      // Tall central king prism tapering to shorter outer rosettes
      const heightMul = hub.scale * (1.32 - frac * 0.72) * (0.85 + ((j * 7) % 5) * 0.08);
      const widthMul = hub.scale * (0.95 - frac * 0.35) * (0.82 + ((j * 11) % 5) * 0.07);

      const ox = hub.pos[0] + Math.cos(goldenAngle) * ringR * 1.15;
      const oy = hub.pos[1] - (hub.upBias > 0 ? 0.25 : -0.25);
      const oz = hub.pos[2] + Math.sin(goldenAngle) * ringR * 1.15;

      dummy.position.set(ox, oy, oz);
      dummy.quaternion.copy(quat);
      dummy.rotateY((j * 1.047) % (Math.PI * 2.0));
      dummy.scale.set(widthMul, heightMul, widthMul);
      dummy.updateMatrix();

      crystalMesh.setMatrixAt(idx, dummy.matrix);
      cSeedAttr[idx] = ((idx * 0.6180339) % 1.0);
      cHeightScaleAttr[idx] = heightMul;
      crystalCenters[idx * 3] = ox;
      crystalCenters[idx * 3 + 1] = oy + hub.upBias * heightMul;
      crystalCenters[idx * 3 + 2] = oz;
      idx++;
    }
  }
  crystalGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(cSeedAttr, 1));
  crystalGeo.setAttribute('aHeightScale', new THREE.InstancedBufferAttribute(cHeightScaleAttr, 1));
  crystalMesh.instanceMatrix.needsUpdate = true;
  scene.add(crystalMesh);

  // --- 3. Mirror-Like Underground Mineral Pool ---
  const WATER_Y = -1.85;
  const poolUniforms = {
    uTime: { value: 0 },
    uPoolTint: { value: active.poolTint },
    uCrystalDeep: { value: active.crystalDeep },
    uCrystalMid: { value: active.crystalMid },
    uCrystalRim: { value: active.crystalRim },
    uChimeAccent: { value: active.chimeAccent },
    uFogColor: { value: active.fogColor },
    uWaveOrigin: { value: waveOrigin },
    uWaveRadius: { value: 999.0 },
    uWaveStrength: { value: 0.0 },
    uResonance: { value: 0.0 },
  };

  const poolGeo = new THREE.PlaneGeometry(42, 48, 1, 1);
  poolGeo.rotateX(-Math.PI * 0.5);
  const poolMesh = new THREE.Mesh(
    poolGeo,
    new THREE.ShaderMaterial({
      uniforms: poolUniforms,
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
        uniform vec3 uPoolTint;
        uniform vec3 uCrystalDeep;
        uniform vec3 uCrystalMid;
        uniform vec3 uCrystalRim;
        uniform vec3 uChimeAccent;
        uniform vec3 uFogColor;
        uniform vec3 uWaveOrigin;
        uniform float uWaveRadius;
        uniform float uWaveStrength;
        uniform float uResonance;

        varying vec3 vWorldPos;

        vec3 pillarGlow(vec3 reflOrigin, vec3 reflDir, vec3 hubPos, float radius, float intensity) {
          // Analytic ray-to-point closest approach for crisp mirrored crystal cluster columns!
          vec3 mirHub = vec3(hubPos.x, -3.7 - hubPos.y, hubPos.z);
          vec3 toHub = hubPos - reflOrigin;
          // Reflect virtual hub above water along reflected view ray
          float t = max(dot(toHub, reflDir), 0.0);
          vec3 closest = reflOrigin + reflDir * t;
          vec2 dXZ = (closest.xz - hubPos.xz) / radius;
          float dy = (closest.y - hubPos.y) / (radius * 2.1);
          float falloff = exp(-(dot(dXZ, dXZ) * 1.4 + dy * dy));
          return mix(uCrystalMid, uCrystalRim, falloff * 0.55) * falloff * intensity;
        }

        void main() {
          vec2 p = vWorldPos.xz;

          // Subtle subterranean mineral ripples + concentric click wave
          float r1 = sin(p.x * 2.1 + p.y * 1.6 + uTime * 1.2) * 0.008;
          float r2 = cos(p.x * 1.5 - p.y * 2.3 - uTime * 0.95) * 0.008;

          float clickDist = length(p - uWaveOrigin.xz);
          float clickRipple = sin((clickDist - uWaveRadius) * 5.0)
                            * exp(-pow((clickDist - uWaveRadius) * 0.55, 2.0))
                            * uWaveStrength * 0.045;

          vec3 n = normalize(vec3(r1 + clickRipple, 1.0, r2 + clickRipple));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 reflDir = normalize(reflect(-viewDir, n));

          // Mirror reflections of the glowing crystal islands & cathedral altar
          vec3 reflCol = uPoolTint * 1.25;
          float boost = 1.0 + uResonance * 0.55;
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(-4.9, 0.9, -5.6), 1.65, 0.68 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(5.3, 0.85, -3.3), 1.65, 0.68 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(0.0, 2.1, -13.6), 2.35, 0.88 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(-3.4, 1.1, -12.2), 1.4, 0.45 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(3.6, 1.1, -12.0), 1.4, 0.45 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(-3.2, 6.8, -6.5), 1.5, 0.36 * boost);
          reflCol += pillarGlow(vWorldPos, reflDir, vec3(3.5, 7.0, -7.8), 1.5, 0.36 * boost);

          // Expanding chime ripple glow on the mineral surface
          float surfaceRing = exp(-pow((clickDist - uWaveRadius) * 0.65, 2.0)) * uWaveStrength;
          reflCol += uChimeAccent * surfaceRing * 0.58;

          float fresnel = 0.22 + 0.78 * pow(1.0 - max(dot(viewDir, n), 0.0), 3.6);
          vec3 col = mix(uPoolTint, reflCol, fresnel);

          float camDist = length(cameraPosition - vWorldPos);
          col = mix(col, uFogColor, smoothstep(14.0, 36.0, camDist) * 0.88);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  poolMesh.position.set(0.0, WATER_Y, -5.5);
  scene.add(poolMesh);

  // --- 4. 800 Luminescent Cave-Spore Fireflies ---
  const SPORE_COUNT = 800;
  const sporePos = new Float32Array(SPORE_COUNT * 3);
  const sporeBase = new Float32Array(SPORE_COUNT * 3);
  const sporePhase = new Float32Array(SPORE_COUNT);
  const sporeScale = new Float32Array(SPORE_COUNT);

  for (let i = 0; i < SPORE_COUNT; i++) {
    const ang = (i * 2.3999632) % (Math.PI * 2.0);
    const rad = 1.5 + Math.sqrt((i + 0.5) / SPORE_COUNT) * 13.5;
    const sx = Math.cos(ang) * rad;
    const sy = -1.1 + ((i * 37) % 100) / 100.0 * 8.6;
    const sz = -5.5 + Math.sin(ang) * rad * 1.15;

    sporePos[i * 3] = sx;
    sporePos[i * 3 + 1] = sy;
    sporePos[i * 3 + 2] = sz;
    sporeBase[i * 3] = sx;
    sporeBase[i * 3 + 1] = sy;
    sporeBase[i * 3 + 2] = sz;
    sporePhase[i] = ((i * 0.6180339) % 1.0) * Math.PI * 2.0;
    sporeScale[i] = 0.55 + ((i * 19) % 17) / 17.0 * 0.95;
  }

  const sporeGeo = new THREE.BufferGeometry();
  const sporePosAttr = new THREE.BufferAttribute(sporePos, 3);
  sporePosAttr.setUsage(THREE.DynamicDrawUsage);
  sporeGeo.setAttribute('position', sporePosAttr);
  sporeGeo.setAttribute('aPhase', new THREE.BufferAttribute(sporePhase, 1));
  sporeGeo.setAttribute('aScale', new THREE.BufferAttribute(sporeScale, 1));

  const sporeUniforms = {
    uTime: { value: 0 },
    uSporeColor: { value: active.sporeColor },
    uChimeAccent: { value: active.chimeAccent },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uResonance: { value: 0.0 },
  };

  const sporePoints = new THREE.Points(
    sporeGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: sporeUniforms,
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aScale;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uResonance;

        varying float vTwinkle;
        varying float vMix;

        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float pulse = 0.45 + 0.55 * sin(uTime * 2.3 + aPhase);
          vTwinkle = pulse * (0.8 + uResonance * 0.55);
          vMix = fract(aPhase * 0.3183);

          float size = aScale * (26.0 + uResonance * 10.0) * uPixelRatio / max(-mvPos.z, 1.2);
          gl_PointSize = clamp(size, 1.5, 18.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSporeColor;
        uniform vec3 uChimeAccent;
        varying float vTwinkle;
        varying float vMix;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          float halo = exp(-d * d * 16.0);
          float core = smoothstep(0.18, 0.0, d);
          vec3 col = mix(uSporeColor, uChimeAccent, vMix * 0.45);
          float alpha = (halo * 0.55 + core * 0.75) * vTwinkle;
          gl_FragColor = vec4(col * (0.85 + core * 0.6), alpha);
        }
      `,
    })
  );
  scene.add(sporePoints);

  function triggerChimeWave(origin, toastMsg) {
    if (origin) {
      waveOrigin.copy(origin);
    } else {
      waveOrigin.set(0.0, 1.2, -7.5);
    }
    waveRadius = 0.0;
    waveStrength = 1.0;
    resonancePulse = 1.0;
    ctx.toast(toastMsg);
  }

  ctx.onKey((key) => {
    if (key === '1') {
      targetPreset = PRESETS[0];
      ctx.toast('Preset 1: Royal Amethyst');
    } else if (key === '2') {
      targetPreset = PRESETS[1];
      ctx.toast('Preset 2: Columbian Emerald');
    } else if (key === '3') {
      targetPreset = PRESETS[2];
      ctx.toast('Preset 3: Frozen Aquamarine');
    } else if (key === '4') {
      targetPreset = PRESETS[3];
      ctx.toast('Preset 4: Sunfire Citrine');
    } else if (key === ' ' || key === 'Space') {
      triggerChimeWave(new THREE.Vector3(0.0, 1.4, -10.5), 'Harmonic Crystal Resonance!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects([crystalMesh, poolMesh, caveFloorMesh], false);
    if (hits.length > 0) {
      triggerChimeWave(hits[0].point, 'Crystal chime wave cascading across cavern!');
    } else {
      const fallback = new THREE.Vector3();
      raycaster.ray.at(16.0, fallback);
      triggerChimeWave(fallback, 'Crystal chime wave cascading across cavern!');
    }
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    // Smoothly blend crystal & cavern colors
    const blend = 1.0 - Math.exp(-dt * 3.0);
    active.crystalDeep.lerp(targetPreset.crystalDeep, blend);
    active.crystalMid.lerp(targetPreset.crystalMid, blend);
    active.crystalRim.lerp(targetPreset.crystalRim, blend);
    active.chimeAccent.lerp(targetPreset.chimeAccent, blend);
    active.rockBase.lerp(targetPreset.rockBase, blend);
    active.rockBounce.lerp(targetPreset.rockBounce, blend);
    active.fogColor.lerp(targetPreset.fogColor, blend);
    active.sporeColor.lerp(targetPreset.sporeColor, blend);
    active.poolTint.lerp(targetPreset.poolTint, blend);

    // Advance harmonic chime wave
    if (waveStrength > 0.001) {
      waveRadius += dt * 15.5;
      waveStrength = Math.max(0.0, waveStrength - dt * 0.48);
    }
    resonancePulse = Math.max(0.0, resonancePulse - dt * 0.62);
    bloom.strength = 0.44 + resonancePulse * 0.16;

    rockUniforms.uTime.value = elapsed;
    rockUniforms.uWaveRadius.value = waveRadius;
    rockUniforms.uWaveStrength.value = waveStrength;
    rockUniforms.uResonance.value = resonancePulse;

    crystalUniforms.uTime.value = elapsed;
    crystalUniforms.uWaveRadius.value = waveRadius;
    crystalUniforms.uWaveStrength.value = waveStrength;
    crystalUniforms.uResonance.value = resonancePulse;

    poolUniforms.uTime.value = elapsed;
    poolUniforms.uWaveRadius.value = waveRadius;
    poolUniforms.uWaveStrength.value = waveStrength;
    poolUniforms.uResonance.value = resonancePulse;

    sporeUniforms.uTime.value = elapsed;
    sporeUniforms.uResonance.value = resonancePulse;

    // Buoyant cave-spore firefly drift + gentle cursor attraction
    const cursorWorldX = pointer.smoothX * 9.5;
    const cursorWorldY = 1.5 + pointer.smoothY * 4.2;
    const cursorWorldZ = -4.5;

    for (let i = 0; i < SPORE_COUNT; i++) {
      const i3 = i * 3;
      const ph = sporePhase[i];
      let tx = sporeBase[i3] + Math.sin(elapsed * 0.42 + ph) * 1.15;
      let ty = sporeBase[i3 + 1] + Math.cos(elapsed * 0.55 + ph * 1.3) * 0.85;
      let tz = sporeBase[i3 + 2] + Math.sin(elapsed * 0.36 + ph * 0.7) * 1.15;

      const dx = cursorWorldX - sporePos[i3];
      const dy = cursorWorldY - sporePos[i3 + 1];
      const dz = cursorWorldZ - sporePos[i3 + 2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 42.0) {
        const pull = (1.0 - dSq / 42.0) * 2.2;
        tx += dx * pull * 0.35 - dz * pull * 0.25;
        ty += dy * pull * 0.35 + resonancePulse * 0.9;
        tz += dz * pull * 0.35 + dx * pull * 0.25;
      }

      const follow = 1.0 - Math.exp(-dt * 2.4);
      sporePos[i3] += (tx - sporePos[i3]) * follow;
      sporePos[i3 + 1] += (ty - sporePos[i3 + 1]) * follow;
      sporePos[i3 + 2] += (tz - sporePos[i3 + 2]) * follow;
    }
    sporePosAttr.needsUpdate = true;
  });
}
