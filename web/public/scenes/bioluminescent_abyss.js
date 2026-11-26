import * as THREE from 'three';

export const meta = {
  title: 'Bioluminescent Abyss',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Deep-ocean sanctuary where nine translucent pulsing GLSL jellyfish drift through volumetric god-rays, volcanic abyssal sea-mounts, and 2,800 cursor-reactive bioluminescent plankton.',
  controls: [
    { key: '1', label: 'Mariana Cyan-Violet' },
    { key: '2', label: 'Comb-Jelly Rainbow' },
    { key: '3', label: 'Midnight Sapphire' },
    { key: '4', label: 'Crimson Pelagic' },
    { key: 'Space', label: 'Bioluminescent Shockwave' },
  ],
};

const PRESETS = {
  mariana: {
    name: 'Mariana Cyan-Violet',
    abyssTop: new THREE.Color(0x06203d),
    abyssBottom: new THREE.Color(0x020612),
    fogColor: new THREE.Color(0x030c1f),
    fogDensity: 0.016,
    jellyPrimary: new THREE.Color(0x22d3ee),
    jellySecondary: new THREE.Color(0xa855f7),
    rayColor: new THREE.Color(0x187795),
    planktonA: new THREE.Color(0x38bdf8),
    planktonB: new THREE.Color(0xc084fc),
    iridescence: 0.15,
    exposure: 1.08,
  },
  comb: {
    name: 'Comb-Jelly Rainbow',
    abyssTop: new THREE.Color(0x071930),
    abyssBottom: new THREE.Color(0x02050d),
    fogColor: new THREE.Color(0x040b1a),
    fogDensity: 0.015,
    jellyPrimary: new THREE.Color(0x34d399),
    jellySecondary: new THREE.Color(0xf472b6),
    rayColor: new THREE.Color(0x1e6b7b),
    planktonA: new THREE.Color(0x5eead4),
    planktonB: new THREE.Color(0xf9a8d4),
    iridescence: 1.0,
    exposure: 1.06,
  },
  sapphire: {
    name: 'Midnight Sapphire',
    abyssTop: new THREE.Color(0x082a54),
    abyssBottom: new THREE.Color(0x010714),
    fogColor: new THREE.Color(0x03132b),
    fogDensity: 0.015,
    jellyPrimary: new THREE.Color(0x60a5fa),
    jellySecondary: new THREE.Color(0x2dd4bf),
    rayColor: new THREE.Color(0x2563eb),
    planktonA: new THREE.Color(0x93c5fd),
    planktonB: new THREE.Color(0x2dd4bf),
    iridescence: 0.05,
    exposure: 1.05,
  },
  crimson: {
    name: 'Crimson Pelagic',
    abyssTop: new THREE.Color(0x1f0c29),
    abyssBottom: new THREE.Color(0x05020a),
    fogColor: new THREE.Color(0x0e0517),
    fogDensity: 0.017,
    jellyPrimary: new THREE.Color(0xfb7185),
    jellySecondary: new THREE.Color(0xf59e0b),
    rayColor: new THREE.Color(0x6d285c),
    planktonA: new THREE.Color(0xf43f5e),
    planktonB: new THREE.Color(0xfbbf24),
    iridescence: 0.25,
    exposure: 1.08,
  },
};

function createJellyBellGeometry() {
  const segU = 36;
  const segV = 22;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let v = 0; v <= segV; v++) {
    const tv = v / segV; // 0 = apex dome, 1 = scalloped margin rim
    const phi = tv * Math.PI * 0.56;
    const baseR = Math.sin(phi) * 1.15;
    const baseY = Math.cos(phi) * 0.95 - 0.15;

    for (let u = 0; u <= segU; u++) {
      const tu = u / segU;
      const theta = tu * Math.PI * 2.0;
      const lappet = 1.0 + Math.sin(theta * 16.0) * 0.035 * Math.pow(tv, 2.2);
      const r = baseR * lappet;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = baseY - Math.cos(theta * 16.0) * 0.028 * Math.pow(tv, 3.0);

      positions.push(x, y, z);
      const nx = Math.cos(theta) * Math.sin(phi);
      const ny = Math.cos(phi);
      const nz = Math.sin(theta) * Math.sin(phi);
      normals.push(nx, ny, nz);
      uvs.push(tu, tv);
    }
  }

  const stride = segU + 1;
  for (let v = 0; v < segV; v++) {
    for (let u = 0; u < segU; u++) {
      const a = v * stride + u;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createTentaclePackGeometry(numStrands, segs, maxLen, radiusSpread, isOralArm) {
  const positions = [];
  const uvs = [];
  const seeds = [];
  const indices = [];

  for (let s = 0; s < numStrands; s++) {
    const ang = (s / numStrands) * Math.PI * 2.0 + (isOralArm ? 0.35 : 0.0);
    const rad = isOralArm ? 0.24 : radiusSpread;
    const ax = Math.cos(ang) * rad;
    const az = Math.sin(ang) * rad;
    const width = isOralArm ? 0.13 : 0.024;
    const tx = -Math.sin(ang);
    const tz = Math.cos(ang);
    const baseVert = positions.length / 3;

    for (let j = 0; j <= segs; j++) {
      const t = j / segs;
      const taper = (1.0 - t * 0.82) * (isOralArm ? 1.0 + Math.sin(t * 18.0) * 0.32 : 1.0);
      const hw = width * taper;
      const y = -t * maxLen * (0.82 + (s % 3) * 0.11);

      positions.push(ax - tx * hw, y, az - tz * hw);
      positions.push(ax + tx * hw, y, az + tz * hw);
      uvs.push(0.0, t, 1.0, t);
      seeds.push(s * 1.7 + (isOralArm ? 0.5 : 2.1), t);
      seeds.push(s * 1.7 + (isOralArm ? 0.5 : 2.1), t);
    }

    for (let j = 0; j < segs; j++) {
      const i0 = baseVert + j * 2;
      indices.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aStrand', new THREE.Float32BufferAttribute(seeds, 2));
  geo.setIndex(indices);
  return geo;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 50;
  camera.near = 0.25;
  camera.far = 260;
  camera.position.set(0.0, 1.2, 16.5);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 0.6, -2.0);
  controls.minDistance = 6.0;
  controls.maxDistance = 38.0;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.44,
    radius: 0.48,
    threshold: 0.68,
  });

  let targetPreset = PRESETS.mariana;
  const live = {
    abyssTop: targetPreset.abyssTop.clone(),
    abyssBottom: targetPreset.abyssBottom.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    jellyPrimary: targetPreset.jellyPrimary.clone(),
    jellySecondary: targetPreset.jellySecondary.clone(),
    rayColor: targetPreset.rayColor.clone(),
    planktonA: targetPreset.planktonA.clone(),
    planktonB: targetPreset.planktonB.clone(),
    iridescence: targetPreset.iridescence,
    exposure: targetPreset.exposure,
  };

  scene.background = live.fogColor.clone();
  scene.fog = new THREE.FogExp2(live.fogColor.getHex(), live.fogDensity);
  renderer.toneMappingExposure = live.exposure;

  // --- Deep Pelagic Dome ---
  const domeUniforms = {
    uTop: { value: live.abyssTop.clone() },
    uBottom: { value: live.abyssBottom.clone() },
    uTime: { value: 0 },
  };
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: domeUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBottom, uTop, pow(h, 1.35));
        float surfaceCaustic = pow(max(0.0, vDir.y), 5.0) * (0.85 + 0.15 * sin(vDir.x * 12.0 + uTime * 0.8));
        col += uTop * surfaceCaustic * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(160, 32, 24), domeMat));

  // --- Distant Volcanic Abyssal Sea-Mounts ---
  const seaFloorGeo = new THREE.PlaneGeometry(180, 140, 100, 80);
  seaFloorGeo.rotateX(-Math.PI / 2);
  seaFloorGeo.translate(0, -14.5, -24);
  const sfp = seaFloorGeo.attributes.position;
  const sfc = new Float32Array(sfp.count * 3);
  const rockAb = new THREE.Color(0x060d1c);
  const ventGlow = new THREE.Color(0x164e63);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < sfp.count; i++) {
    const x = sfp.getX(i);
    const z = sfp.getZ(i);
    const ridge = noise.ridged2D(x * 0.045 + 1.2, z * 0.045 - 2.4, 4);
    const distMount = smoothstepJS(Math.abs(z + 32.0), 45.0, 6.0) * 9.5 * ridge;
    const sideMount = smoothstepJS(Math.abs(x), 12.0, 48.0) * 6.5 * ridge;
    const h = -14.5 + distMount + sideMount;
    sfp.setY(i, h);
    tmpCol.copy(rockAb).lerp(ventGlow, ridge * 0.35);
    sfc[i * 3] = tmpCol.r;
    sfc[i * 3 + 1] = tmpCol.g;
    sfc[i * 3 + 2] = tmpCol.b;
  }
  function smoothstepJS(val, e0, e1) {
    const t = THREE.MathUtils.clamp((val - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  seaFloorGeo.setAttribute('color', new THREE.BufferAttribute(sfc, 3));
  seaFloorGeo.computeVertexNormals();
  scene.add(
    new THREE.Mesh(
      seaFloorGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
    )
  );

  const hemi = new THREE.HemisphereLight(0x22d3ee, 0x050816, 0.9);
  scene.add(hemi);

  // --- Angled Volumetric Underwater God-Ray Shafts ---
  const rayUniforms = {
    uTime: { value: 0 },
    uColor: { value: live.rayColor.clone() },
  };
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: rayUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float beam = sin(vUv.x * 16.0 + uTime * 0.45) * 0.5 + 0.5;
        beam *= sin(vUv.x * 29.0 - uTime * 0.32) * 0.5 + 0.5;
        float horiz = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
        float vert = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
        float alpha = pow(beam, 1.4) * horiz * vert * 0.16;
        gl_FragColor = vec4(uColor * 1.4, alpha);
      }
    `,
  });

  for (let i = 0; i < 5; i++) {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(12.0 + i * 2.5, 38.0), rayMat);
    shaft.position.set(-14.0 + i * 7.2, 8.5, -14.0 - (i % 3) * 6.5);
    shaft.rotation.z = -0.24;
    shaft.rotation.y = (i - 2) * 0.28;
    scene.add(shaft);
  }

  // --- 9 Translucent Pulsing GLSL Bioluminescent Jellyfish ---
  const bellGeo = createJellyBellGeometry();
  const oralGeo = createTentaclePackGeometry(4, 18, 2.35, 0.24, true);
  const filamentGeo = createTentaclePackGeometry(16, 22, 4.1, 0.96, false);

  const bellVert = /* glsl */ `
    uniform float uPhase;
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec3 p = position;
      float contract = sin(uPhase);
      float rimFlex = pow(uv.y, 1.45);
      p.xz *= 1.0 + contract * 0.22 * rimFlex;
      p.y += -contract * 0.14 * (1.0 - rimFlex * 0.55);

      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const bellFrag = /* glsl */ `
    uniform float uTime;
    uniform float uPhase;
    uniform float uExcite;
    uniform float uIridescence;
    uniform vec3 uPrimary;
    uniform vec3 uSecondary;
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;

    vec3 spectral(float t) {
      return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
    }

    void main() {
      vec3 N = normalize(vWorldNormal);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(cameraPosition - vWorldPos);
      float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.3);

      // 8 radial bioluminescent canals
      float ribAngle = vUv.x * 6.2831853 * 8.0;
      float ribs = pow(max(0.0, cos(ribAngle)), 10.0);
      float pulseWave = 0.65 + 0.35 * sin(uPhase - vUv.y * 4.0);

      vec3 bioCol = mix(uPrimary, uSecondary, clamp(vUv.y * 1.15, 0.0, 1.0));
      if (uIridescence > 0.02) {
        vec3 comb = spectral(vUv.y * 2.4 - uTime * 0.85 + vUv.x * 2.0);
        bioCol = mix(bioCol, comb * 1.2, ribs * uIridescence * 0.85);
      }

      float rimBand = smoothstep(0.82, 0.99, vUv.y);
      float apexGlow = (1.0 - smoothstep(0.0, 0.45, vUv.y)) * 0.45;
      float glow = (fresnel * 1.15 + ribs * 0.52 + rimBand * 0.55 + apexGlow) * pulseWave * (1.0 + uExcite * 0.95);

      float alpha = clamp(0.14 + fresnel * 0.62 + ribs * 0.25 + rimBand * 0.28, 0.0, 0.92);
      gl_FragColor = vec4(bioCol * glow * 1.15, alpha);
    }
  `;

  const tentacleVert = /* glsl */ `
    uniform float uTime;
    uniform float uPhase;
    attribute vec2 aStrand;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      float t = aStrand.y;
      float seed = aStrand.x;
      // Follow bell rim contraction at top (t=0) and trail in sinusoidal waves below
      float bellPinch = 1.0 + sin(uPhase) * 0.20 * (1.0 - smoothstep(0.0, 0.35, t));
      p.xz *= bellPinch;
      float swayX = sin(uPhase - t * 5.2 + seed) * (0.28 * pow(t, 1.25));
      float swayZ = cos(uPhase * 0.85 - t * 4.6 + seed * 1.4) * (0.24 * pow(t, 1.25));
      p.x += swayX;
      p.z += swayZ;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;

  const tentacleFrag = /* glsl */ `
    uniform float uExcite;
    uniform vec3 uPrimary;
    uniform vec3 uSecondary;
    varying vec2 vUv;
    void main() {
      float centerLine = 1.0 - abs(vUv.x * 2.0 - 1.0);
      float tipFade = 1.0 - smoothstep(0.55, 1.0, vUv.y);
      vec3 col = mix(uSecondary, uPrimary, vUv.y) * (0.85 + uExcite * 0.85);
      float alpha = pow(centerLine, 0.8) * tipFade * 0.58;
      gl_FragColor = vec4(col, alpha);
    }
  `;

  const jellies = [];
  const jellyLayouts = [
    { x: -1.4, y: 1.4, z: 2.8, sc: 1.28, tiltZ: -0.18, tiltX: 0.1 },
    { x: 3.1, y: -0.4, z: 0.5, sc: 1.05, tiltZ: 0.22, tiltX: -0.08 },
    { x: -4.8, y: -1.2, z: -2.2, sc: 0.92, tiltZ: -0.25, tiltX: 0.12 },
    { x: 0.8, y: 3.8, z: -4.5, sc: 1.15, tiltZ: 0.12, tiltX: 0.16 },
    { x: 6.2, y: 2.1, z: -5.8, sc: 0.85, tiltZ: -0.2, tiltX: -0.12 },
    { x: -6.8, y: 3.2, z: -6.5, sc: 0.88, tiltZ: 0.28, tiltX: 0.08 },
    { x: -2.2, y: -3.5, z: -5.2, sc: 0.76, tiltZ: -0.14, tiltX: -0.15 },
    { x: 4.5, y: -3.1, z: -7.5, sc: 0.95, tiltZ: 0.18, tiltX: 0.14 },
    { x: 0.2, y: 0.5, z: -10.5, sc: 1.35, tiltZ: -0.09, tiltX: 0.06 },
  ];

  for (let i = 0; i < jellyLayouts.length; i++) {
    const cfg = jellyLayouts[i];
    const grp = new THREE.Group();
    grp.position.set(cfg.x, cfg.y, cfg.z);
    grp.rotation.set(cfg.tiltX, i * 0.7, cfg.tiltZ);
    grp.scale.setScalar(cfg.sc);

    const bMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: i * 1.1 },
        uExcite: { value: 0 },
        uIridescence: { value: live.iridescence },
        uPrimary: { value: live.jellyPrimary.clone() },
        uSecondary: { value: live.jellySecondary.clone() },
      },
      vertexShader: bellVert,
      fragmentShader: bellFrag,
    });

    const tMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: i * 1.1 },
        uExcite: { value: 0 },
        uPrimary: { value: live.jellyPrimary.clone() },
        uSecondary: { value: live.jellySecondary.clone() },
      },
      vertexShader: tentacleVert,
      fragmentShader: tentacleFrag,
    });

    const bellMesh = new THREE.Mesh(bellGeo, bMat);
    const oralMesh = new THREE.Mesh(oralGeo, tMat);
    oralMesh.position.y = -0.05;
    const filMesh = new THREE.Mesh(filamentGeo, tMat);
    filMesh.position.y = -0.22;

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.position.y = -0.4;

    grp.add(bellMesh, oralMesh, filMesh, hitSphere);
    scene.add(grp);

    jellies.push({
      grp,
      hitSphere,
      bMat,
      tMat,
      basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
      phase: i * 1.35,
      freq: 2.1 + (i % 4) * 0.25,
      excite: 0.0,
    });
  }

  // --- 2,800 Cursor-Reactive Glowing Plankton Particles ---
  const planktonCount = 2800;
  const plankGeo = new THREE.BufferGeometry();
  const plankPos = new Float32Array(planktonCount * 3);
  const plankHome = new Float32Array(planktonCount * 3);
  const plankSeed = new Float32Array(planktonCount * 2);

  for (let i = 0; i < planktonCount; i++) {
    const px = (Math.random() - 0.5) * 38.0;
    const py = (Math.random() - 0.5) * 24.0;
    const pz = -18.0 + Math.random() * 30.0;
    plankPos[i * 3] = px;
    plankPos[i * 3 + 1] = py;
    plankPos[i * 3 + 2] = pz;
    plankHome[i * 3] = px;
    plankHome[i * 3 + 1] = py;
    plankHome[i * 3 + 2] = pz;
    plankSeed[i * 2] = Math.random();
    plankSeed[i * 2 + 1] = 0.55 + Math.random() * 1.15;
  }

  const pPosAttr = new THREE.BufferAttribute(plankPos, 3);
  pPosAttr.setUsage(THREE.DynamicDrawUsage);
  plankGeo.setAttribute('position', pPosAttr);
  plankGeo.setAttribute('aSeed', new THREE.BufferAttribute(plankSeed, 2));

  const plankUniforms = {
    uTime: { value: 0 },
    uColA: { value: live.planktonA.clone() },
    uColB: { value: live.planktonB.clone() },
    uShockOrigin: { value: new THREE.Vector3(0, 0, 0) },
    uShockRadius: { value: -10.0 },
  };

  const plankMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: plankUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShockOrigin;
      uniform float uShockRadius;
      attribute vec2 aSeed;
      varying float vMix;
      varying float vBright;
      void main() {
        vMix = aSeed.x;
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aSeed.x * 40.0);
        float shockBoost = 0.0;
        if (uShockRadius > 0.0) {
          float d = length(position - uShockOrigin);
          shockBoost = exp(-abs(d - uShockRadius) * 0.65) * 1.6;
        }
        vBright = twinkle + shockBoost;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((28.0 * aSeed.y + shockBoost * 16.0) / max(1.0, -mv.z), 1.5, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying float vMix;
      varying float vBright;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.0);
        vec3 col = mix(uColA, uColB, vMix) * vBright * 1.25;
        gl_FragColor = vec4(col, glow * 0.88);
      }
    `,
  });
  scene.add(new THREE.Points(plankGeo, plankMat));

  // --- Expanding Bioluminescent Shockwave Sphere ---
  const shockState = { active: false, age: 0.0, origin: new THREE.Vector3(0, 0.5, -2.0) };
  const shockMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 28, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    })
  );
  scene.add(shockMesh);

  function triggerBioFlash(originVec) {
    shockState.active = true;
    shockState.age = 0.0;
    shockState.origin.copy(originVec);
    shockMesh.position.copy(originVec);
    for (let i = 0; i < jellies.length; i++) {
      const d = jellies[i].grp.position.distanceTo(originVec);
      if (d < 16.0) {
        jellies[i].excite = Math.max(jellies[i].excite, (1.0 - d / 16.0) * 1.85);
      }
    }
  }

  ctx.onClick(({ raycaster }) => {
    const hitTargets = jellies.map((j) => j.hitSphere);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (hits.length > 0) {
      const wp = new THREE.Vector3();
      hits[0].object.getWorldPosition(wp);
      triggerBioFlash(wp);
      ctx.toast('Jellyfish Bioluminescent Pulse!');
    } else {
      const pt = new THREE.Vector3();
      raycaster.ray.at(15.0, pt);
      triggerBioFlash(pt);
      ctx.toast('Radial Bioluminescent Flash');
    }
  });

  function selectPreset(k) {
    targetPreset = PRESETS[k];
    ctx.toast(`Depth Zone: ${targetPreset.name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') selectPreset('mariana');
    else if (key === '2') selectPreset('comb');
    else if (key === '3') selectPreset('sapphire');
    else if (key === '4') selectPreset('crimson');
    else if (key === ' ' || key === 'Space') {
      triggerBioFlash(new THREE.Vector3(0, 0.8, -2.0));
      ctx.toast('Bioluminescent Shockwave!');
    }
  });

  // --- Parked Camera & Animation Loop ---
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;
  const desiredCam = new THREE.Vector3();
  const cursorWorld = new THREE.Vector3();

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    const blend = 1.0 - Math.exp(-dt * 2.3);
    live.abyssTop.lerp(targetPreset.abyssTop, blend);
    live.abyssBottom.lerp(targetPreset.abyssBottom, blend);
    live.fogColor.lerp(targetPreset.fogColor, blend);
    live.fogDensity += (targetPreset.fogDensity - live.fogDensity) * blend;
    live.jellyPrimary.lerp(targetPreset.jellyPrimary, blend);
    live.jellySecondary.lerp(targetPreset.jellySecondary, blend);
    live.rayColor.lerp(targetPreset.rayColor, blend);
    live.planktonA.lerp(targetPreset.planktonA, blend);
    live.planktonB.lerp(targetPreset.planktonB, blend);
    live.iridescence += (targetPreset.iridescence - live.iridescence) * blend;
    live.exposure += (targetPreset.exposure - live.exposure) * blend;

    renderer.toneMappingExposure = live.exposure;
    scene.background.copy(live.fogColor);
    scene.fog.color.copy(live.fogColor);
    scene.fog.density = live.fogDensity;

    domeUniforms.uTop.value.copy(live.abyssTop);
    domeUniforms.uBottom.value.copy(live.abyssBottom);
    domeUniforms.uTime.value = elapsed;

    rayUniforms.uTime.value = elapsed;
    rayUniforms.uColor.value.copy(live.rayColor);

    // Shockwave expansion
    if (shockState.active) {
      shockState.age += dt * 0.95;
      if (shockState.age >= 1.0) {
        shockState.active = false;
        shockMesh.material.opacity = 0.0;
        plankUniforms.uShockRadius.value = -10.0;
      } else {
        const rad = 0.6 + shockState.age * 20.0;
        shockMesh.scale.setScalar(rad);
        shockMesh.material.color.copy(live.jellyPrimary);
        shockMesh.material.opacity = (1.0 - shockState.age) * 0.34;
        plankUniforms.uShockOrigin.value.copy(shockState.origin);
        plankUniforms.uShockRadius.value = rad;
      }
    }
    bloom.strength = 0.42 + (shockState.active ? (1.0 - shockState.age) * 0.18 : 0.0);

    // Animate 9 pulsing jellyfish (propulsion surge synced with contraction phase!)
    for (let i = 0; i < jellies.length; i++) {
      const j = jellies[i];
      j.excite = Math.max(0.0, j.excite - dt * 0.65);
      j.phase += dt * (j.freq + j.excite * 2.2);

      const thrust = Math.cos(j.phase) * 0.24;
      const driftX = Math.sin(elapsed * 0.28 + i * 1.9) * 0.55;
      const driftY = Math.sin(elapsed * 0.35 + i * 1.3) * 0.65 + thrust;
      j.grp.position.set(
        j.basePos.x + driftX,
        j.basePos.y + driftY,
        j.basePos.z + Math.cos(elapsed * 0.22 + i) * 0.4
      );
      j.grp.rotation.y += dt * 0.18;

      j.bMat.uniforms.uTime.value = elapsed;
      j.bMat.uniforms.uPhase.value = j.phase;
      j.bMat.uniforms.uExcite.value = j.excite;
      j.bMat.uniforms.uIridescence.value = live.iridescence;
      j.bMat.uniforms.uPrimary.value.copy(live.jellyPrimary);
      j.bMat.uniforms.uSecondary.value.copy(live.jellySecondary);

      j.tMat.uniforms.uTime.value = elapsed;
      j.tMat.uniforms.uPhase.value = j.phase;
      j.tMat.uniforms.uExcite.value = j.excite;
      j.tMat.uniforms.uPrimary.value.copy(live.jellyPrimary);
      j.tMat.uniforms.uSecondary.value.copy(live.jellySecondary);
    }

    // Cursor-reactive swirling plankton
    plankUniforms.uTime.value = elapsed;
    plankUniforms.uColA.value.copy(live.planktonA);
    plankUniforms.uColB.value.copy(live.planktonB);

    cursorWorld.set(pointer.smoothX * 10.5, pointer.smoothY * 6.5 + 0.8, 2.0);
    const spring = 1.0 - Math.exp(-dt * 2.2);

    for (let i = 0; i < planktonCount; i++) {
      const idx = i * 3;
      const hx = plankHome[idx] + Math.sin(elapsed * 0.35 + i * 0.1) * 0.45;
      const hy = plankHome[idx + 1] + Math.cos(elapsed * 0.42 + i * 0.13) * 0.45;
      const hz = plankHome[idx + 2];

      let px = plankPos[idx];
      let py = plankPos[idx + 1];
      let pz = plankPos[idx + 2];

      const dx = px - cursorWorld.x;
      const dy = py - cursorWorld.y;
      const dz = pz - cursorWorld.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 20.0 && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (1.0 - d / 4.47) * 5.2 * dt;
        px += (dx / d - dy / d * 0.45) * push;
        py += (dy / d + dx / d * 0.45) * push;
      }

      plankPos[idx] = px + (hx - px) * spring;
      plankPos[idx + 1] = py + (hy - py) * spring;
      plankPos[idx + 2] = pz + (hz - pz) * spring;
    }
    pPosAttr.needsUpdate = true;
  });
}
