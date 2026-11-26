import * as THREE from 'three';

export const meta = {
  title: 'Starling Murmuration',
  category: 'Particles & Simulation',
  author: 'Wallrus Core',
  description:
    'Fifteen hundred 3D starlings wheel and ribbon in spatial-hashed murmurations above silhouetted estuary hills and a reflective tidal marsh.',
  controls: [
    { key: '1', label: 'Golden Estuary Dusk' },
    { key: '2', label: 'Rose Twilight' },
    { key: '3', label: 'Misty Dawn Blue' },
    { key: '4', label: 'Bioluminescent Night Flock' },
    { key: 'Space', label: 'Falcon Dive Scatter!' },
  ],
};

const PRESETS = [
  {
    name: 'Golden Estuary Dusk',
    skyZenith: new THREE.Color(0x16223b),
    skyMid: new THREE.Color(0x7c435a),
    skyHorizon: new THREE.Color(0xf49342),
    sunColor: new THREE.Color(0xffd27d),
    sunDir: new THREE.Vector3(-0.32, 0.13, -0.94).normalize(),
    hillNear: new THREE.Color(0x111522),
    hillFar: new THREE.Color(0x3a2a3d),
    fogColor: new THREE.Color(0xc96f46),
    birdDark: new THREE.Color(0x0c0f18),
    birdRim: new THREE.Color(0xffbe73),
    birdGlow: new THREE.Color(0x000000),
    waterDeep: new THREE.Color(0x12192b),
    starMix: 0.12,
    bioGlow: 0.0,
  },
  {
    name: 'Rose Twilight',
    skyZenith: new THREE.Color(0x13132e),
    skyMid: new THREE.Color(0x6c2f68),
    skyHorizon: new THREE.Color(0xf26b8a),
    sunColor: new THREE.Color(0xffa8c5),
    sunDir: new THREE.Vector3(0.26, 0.1, -0.96).normalize(),
    hillNear: new THREE.Color(0x100d1c),
    hillFar: new THREE.Color(0x392147),
    fogColor: new THREE.Color(0xb84c78),
    birdDark: new THREE.Color(0x0d0917),
    birdRim: new THREE.Color(0xff94b8),
    birdGlow: new THREE.Color(0x140418),
    waterDeep: new THREE.Color(0x130f29),
    starMix: 0.35,
    bioGlow: 0.06,
  },
  {
    name: 'Misty Dawn Blue',
    skyZenith: new THREE.Color(0x18304c),
    skyMid: new THREE.Color(0x4b7496),
    skyHorizon: new THREE.Color(0xd7e6ec),
    sunColor: new THREE.Color(0xfff1cf),
    sunDir: new THREE.Vector3(-0.48, 0.19, -0.86).normalize(),
    hillNear: new THREE.Color(0x13202d),
    hillFar: new THREE.Color(0x3c5870),
    fogColor: new THREE.Color(0x9fbcc9),
    birdDark: new THREE.Color(0x111c26),
    birdRim: new THREE.Color(0xd8f0ff),
    birdGlow: new THREE.Color(0x000000),
    waterDeep: new THREE.Color(0x182b3d),
    starMix: 0.04,
    bioGlow: 0.0,
  },
  {
    name: 'Bioluminescent Night Flock',
    skyZenith: new THREE.Color(0x040915),
    skyMid: new THREE.Color(0x0b1c36),
    skyHorizon: new THREE.Color(0x173e5c),
    sunColor: new THREE.Color(0x7be0ff),
    sunDir: new THREE.Vector3(0.12, 0.32, -0.94).normalize(),
    hillNear: new THREE.Color(0x050a12),
    hillFar: new THREE.Color(0x0e2235),
    fogColor: new THREE.Color(0x11334d),
    birdDark: new THREE.Color(0x071321),
    birdRim: new THREE.Color(0x64f5ff),
    birdGlow: new THREE.Color(0x28d7ff),
    waterDeep: new THREE.Color(0x040d1a),
    starMix: 0.95,
    bioGlow: 1.0,
  },
];

function createStarlingGeometry() {
  // Sculpted low-poly 3D starling oriented along +Z (forward), +X/-X wings, +Y dorsal
  const positions = [];
  const uvs = [];

  function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, ua, va, ub, vb, uc, vc) {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(ua, va, ub, vb, uc, vc);
  }

  // Head & beak (+Z tip at 0.52)
  pushTri(0.0, 0.01, 0.52, -0.07, 0.03, 0.22, 0.07, 0.03, 0.22, 0.5, 1.0, 0.45, 0.75, 0.55, 0.75);
  pushTri(0.0, 0.01, 0.52, 0.07, 0.03, 0.22, 0.0, -0.05, 0.2, 0.5, 1.0, 0.55, 0.75, 0.5, 0.72);
  pushTri(0.0, 0.01, 0.52, 0.0, -0.05, 0.2, -0.07, 0.03, 0.22, 0.5, 1.0, 0.5, 0.72, 0.45, 0.75);

  // Torso dorsal & ventral
  pushTri(-0.07, 0.03, 0.22, -0.09, 0.04, -0.18, 0.07, 0.03, 0.22, 0.44, 0.75, 0.43, 0.38, 0.56, 0.75);
  pushTri(0.07, 0.03, 0.22, -0.09, 0.04, -0.18, 0.09, 0.04, -0.18, 0.56, 0.75, 0.43, 0.38, 0.57, 0.38);
  pushTri(-0.07, 0.03, 0.22, 0.0, -0.05, 0.2, 0.0, -0.04, -0.18, 0.44, 0.75, 0.5, 0.72, 0.5, 0.38);
  pushTri(-0.07, 0.03, 0.22, 0.0, -0.04, -0.18, -0.09, 0.04, -0.18, 0.44, 0.75, 0.5, 0.38, 0.43, 0.38);
  pushTri(0.07, 0.03, 0.22, 0.09, 0.04, -0.18, 0.0, -0.04, -0.18, 0.56, 0.75, 0.57, 0.38, 0.5, 0.38);
  pushTri(0.07, 0.03, 0.22, 0.0, -0.04, -0.18, 0.0, -0.05, 0.2, 0.56, 0.75, 0.5, 0.38, 0.5, 0.72);

  // Forked tail (-Z)
  pushTri(-0.09, 0.04, -0.18, -0.14, 0.02, -0.48, 0.0, 0.02, -0.38, 0.43, 0.38, 0.38, 0.0, 0.5, 0.1);
  pushTri(0.09, 0.04, -0.18, 0.0, 0.02, -0.38, 0.14, 0.02, -0.48, 0.57, 0.38, 0.5, 0.1, 0.62, 0.0);
  pushTri(-0.09, 0.04, -0.18, 0.0, 0.02, -0.38, 0.09, 0.04, -0.18, 0.43, 0.38, 0.5, 0.1, 0.57, 0.38);
  // Bottom tail faces
  pushTri(-0.09, 0.04, -0.18, 0.0, -0.04, -0.18, -0.14, 0.02, -0.48, 0.43, 0.38, 0.5, 0.38, 0.38, 0.0);
  pushTri(0.09, 0.04, -0.18, 0.14, 0.02, -0.48, 0.0, -0.04, -0.18, 0.57, 0.38, 0.62, 0.0, 0.5, 0.38);

  // Inner & outer swept wings (double-sided geometry for crisp silhouettes from all angles)
  for (const s of [-1, 1]) {
    const flip = s > 0;
    const addDoubleTri = (x1, y1, z1, x2, y2, z2, x3, y3, z3, u1, v1, u2, v2, u3, v3) => {
      if (flip) {
        pushTri(x1, y1, z1, x2, y2, z2, x3, y3, z3, u1, v1, u2, v2, u3, v3);
        pushTri(x1, y1 - 0.012, z1, x3, y3 - 0.008, z3, x2, y2 - 0.01, z2, u1, v1, u3, v3, u2, v2);
      } else {
        pushTri(x1, y1, z1, x3, y3, z3, x2, y2, z2, u1, v1, u3, v3, u2, v2);
        pushTri(x1, y1 - 0.012, z1, x2, y2 - 0.01, z2, x3, y3 - 0.008, z3, u1, v1, u2, v2, u3, v3);
      }
    };

    // Inner wing (shoulder to wrist)
    addDoubleTri(
      s * 0.07, 0.035, 0.16,
      s * 0.44, 0.05, 0.06,
      s * 0.08, 0.03, -0.14,
      0.5, 0.65,
      0.5 + s * 0.25, 0.6,
      0.5, 0.4
    );
    addDoubleTri(
      s * 0.08, 0.03, -0.14,
      s * 0.44, 0.05, 0.06,
      s * 0.38, 0.025, -0.19,
      0.5, 0.4,
      0.5 + s * 0.25, 0.6,
      0.5 + s * 0.22, 0.35
    );
    // Outer swept primary feathers (wrist to wingtip)
    addDoubleTri(
      s * 0.44, 0.05, 0.06,
      s * 0.92, 0.02, -0.22,
      s * 0.38, 0.025, -0.19,
      0.5 + s * 0.25, 0.6,
      0.5 + s * 0.5, 0.3,
      0.5 + s * 0.22, 0.35
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.04;
  const bloom = ctx.enableBloom({ strength: 0.42, radius: 0.45, threshold: 0.72 });

  camera.fov = 52;
  camera.near = 0.2;
  camera.far = 900;
  camera.position.set(0.0, 8.5, 42.0);
  camera.updateProjectionMatrix();
  controls.target.set(0.0, 13.5, -12.0);
  controls.maxDistance = 120;
  controls.minDistance = 8;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.update();

  // Live blended palette uniforms
  const active = {
    skyZenith: PRESETS[0].skyZenith.clone(),
    skyMid: PRESETS[0].skyMid.clone(),
    skyHorizon: PRESETS[0].skyHorizon.clone(),
    sunColor: PRESETS[0].sunColor.clone(),
    sunDir: PRESETS[0].sunDir.clone(),
    hillNear: PRESETS[0].hillNear.clone(),
    hillFar: PRESETS[0].hillFar.clone(),
    fogColor: PRESETS[0].fogColor.clone(),
    birdDark: PRESETS[0].birdDark.clone(),
    birdRim: PRESETS[0].birdRim.clone(),
    birdGlow: PRESETS[0].birdGlow.clone(),
    waterDeep: PRESETS[0].waterDeep.clone(),
    starMix: PRESETS[0].starMix,
    bioGlow: PRESETS[0].bioGlow,
  };
  let targetPreset = PRESETS[0];

  // --- 1. Gradient Sunset / Twilight Sky Dome ---
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: active.skyZenith },
    uMid: { value: active.skyMid },
    uHorizon: { value: active.skyHorizon },
    uSunColor: { value: active.sunColor },
    uSunDir: { value: active.sunDir },
    uStarMix: { value: active.starMix },
  };

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(420, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uStarMix;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 1.15 + 0.04, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uZenith, smoothstep(0.24, 0.88, h));

          // Solar glow & warm horizon scatter
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 7.0) * 0.34;
          col += uSunColor * pow(sunDot, 96.0) * 0.55;
          col += uSunColor * smoothstep(0.9991, 0.99985, sunDot) * 1.05;

          // High-altitude wispy dusk cirrus bands
          if (dir.y > 0.01) {
            vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.4 + vec2(uTime * 0.012, -uTime * 0.005);
            float c1 = vnoise(cloudUv * 2.4);
            float c2 = vnoise(cloudUv * 5.8 + vec2(c1 * 1.4, 3.1));
            float wisp = smoothstep(0.52, 0.86, c1 * 0.62 + c2 * 0.38);
            wisp *= smoothstep(0.01, 0.16, dir.y) * smoothstep(0.75, 0.18, dir.y);
            vec3 cloudTint = mix(uMid * 1.15, uSunColor * 0.95, pow(sunDot, 2.5) * 0.75 + 0.15);
            col = mix(col, cloudTint, wisp * 0.38);
          }

          // Stars at twilight / night
          if (uStarMix > 0.01 && dir.y > 0.05) {
            vec2 suv = dir.xz / (dir.y + 0.35) * 95.0;
            vec2 cell = floor(suv);
            vec2 f = fract(suv) - 0.5;
            float rnd = hash21(cell);
            if (rnd > 0.965) {
              float d = length(f);
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + rnd * 40.0);
              float star = smoothstep(0.18, 0.01, d) * twinkle * smoothstep(0.06, 0.38, dir.y);
              col += vec3(0.82, 0.91, 1.0) * star * uStarMix * 0.85;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // --- 2. Silhouetted Rolling Estuary Hills ---
  function sampleTerrainHeight(x, z) {
    // Winding estuary river channel carving through the valley center
    const meander = Math.sin(z * 0.022 + 0.6) * 16.0 + Math.cos(z * 0.051) * 5.5;
    const channelDist = Math.abs(x - meander);
    const channelMask = THREE.MathUtils.smoothstep(channelDist, 9.0, 34.0);

    const roll = noise.fbm2D(x * 0.014 + 3.1, z * 0.014 - 1.7, 4, 2.05, 0.52) * 18.0;
    const ridge = noise.ridged2D(x * 0.011 - 4.0, z * 0.011 + 2.2, 4, 2.1, 0.5) * 16.5;
    const distantLift = THREE.MathUtils.smoothstep(Math.hypot(x * 0.75, z + 20.0), 28.0, 145.0) * 15.0;

    const rawH = -2.2 + (roll * 0.55 + ridge * 0.65 + distantLift) * channelMask;
    const marshBed = -1.6 + noise.fbm2D(x * 0.08, z * 0.08, 2, 2.0, 0.5) * 0.45;
    return THREE.MathUtils.lerp(marshBed, rawH, channelMask);
  }

  const terrainGeo = new THREE.PlaneGeometry(340, 300, 170, 150);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) - 35.0;
    tPos.setZ(i, z);
    tPos.setY(i, sampleTerrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const hillUniforms = {
    uHillNear: { value: active.hillNear },
    uHillFar: { value: active.hillFar },
    uFogColor: { value: active.fogColor },
    uSunColor: { value: active.sunColor },
    uSunDir: { value: active.sunDir },
  };

  const hillsMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.ShaderMaterial({
      uniforms: hillUniforms,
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
        uniform vec3 uHillNear;
        uniform vec3 uHillFar;
        uniform vec3 uFogColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;

        void main() {
          vec3 n = normalize(vNormalW);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float dist = length(cameraPosition - vWorldPos);

          float sunDiffuse = max(dot(n, normalize(uSunDir)), 0.0);
          float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2);

          float layerMix = smoothstep(32.0, 155.0, dist);
          vec3 base = mix(uHillNear, uHillFar, layerMix);
          base += uSunColor * (sunDiffuse * 0.14 + rim * 0.09);

          // Low-lying valley mist in the estuary hollows
          float valleyMist = smoothstep(5.5, -1.2, vWorldPos.y) * smoothstep(18.0, 110.0, dist) * 0.48;
          float aerialHaze = smoothstep(45.0, 195.0, dist) * 0.72;
          vec3 col = mix(base, uFogColor, clamp(valleyMist + aerialHaze, 0.0, 0.88));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(hillsMesh);

  // --- 3. Reflective Tidal Marsh Water ---
  const flockCenterUniform = new THREE.Vector3(0.0, 16.0, -18.0);
  const waterUniforms = {
    uTime: { value: 0 },
    uZenith: { value: active.skyZenith },
    uMid: { value: active.skyMid },
    uHorizon: { value: active.skyHorizon },
    uSunColor: { value: active.sunColor },
    uSunDir: { value: active.sunDir },
    uWaterDeep: { value: active.waterDeep },
    uFogColor: { value: active.fogColor },
    uFlockCenter: { value: flockCenterUniform },
    uBioGlow: { value: active.bioGlow },
  };

  const waterGeo = new THREE.PlaneGeometry(320, 290, 1, 1);
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new THREE.Mesh(
    waterGeo,
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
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
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uWaterDeep;
        uniform vec3 uFogColor;
        uniform vec3 uFlockCenter;
        uniform float uBioGlow;
        varying vec3 vWorldPos;

        void main() {
          vec2 p = vWorldPos.xz;
          float w1 = sin(p.x * 0.85 + p.y * 0.35 + uTime * 1.45);
          float w2 = cos(p.x * 0.42 - p.y * 1.15 - uTime * 1.1);
          float w3 = sin((p.x + p.y) * 1.9 + uTime * 2.1);
          vec3 n = normalize(vec3((w1 * 0.5 + w3 * 0.25) * 0.032, 1.0, (w2 * 0.5 + w3 * 0.25) * 0.042));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 refl = reflect(-viewDir, n);
          float rh = clamp(refl.y * 1.25 + 0.05, 0.0, 1.0);

          vec3 skyRefl = mix(uHorizon, uMid, smoothstep(0.0, 0.3, rh));
          skyRefl = mix(skyRefl, uZenith, smoothstep(0.25, 0.85, rh));

          float sunSpec = pow(max(dot(refl, normalize(uSunDir)), 0.0), 64.0);
          float sunGlitter = pow(max(dot(refl, normalize(uSunDir)), 0.0), 8.0);
          skyRefl += uSunColor * (sunGlitter * 0.28 + sunSpec * 0.85);

          // Subtle mirrored flock shadow/shimmer on tidal flats
          float flockDist = length(vWorldPos.xz - uFlockCenter.xz);
          float flockShadow = smoothstep(22.0, 3.0, flockDist) * 0.28;
          skyRefl *= (1.0 - flockShadow * (1.0 - uBioGlow));
          skyRefl += vec3(0.18, 0.82, 1.0) * smoothstep(20.0, 2.0, flockDist) * uBioGlow * 0.24;

          float fresnel = 0.14 + 0.86 * pow(1.0 - max(dot(viewDir, n), 0.0), 4.0);
          vec3 col = mix(uWaterDeep, skyRefl, fresnel);

          float dist = length(cameraPosition - vWorldPos);
          col = mix(col, uFogColor, smoothstep(55.0, 195.0, dist) * 0.78);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  waterMesh.position.set(0.0, -0.35, -35.0);
  scene.add(waterMesh);

  // --- 4. 1,500 Spatial-Hashed Boids Starling Flock ---
  const BIRD_COUNT = 1500;
  const birdGeo = createStarlingGeometry();
  const phaseAttr = new Float32Array(BIRD_COUNT);
  const wingRateAttr = new Float32Array(BIRD_COUNT);
  const tintAttr = new Float32Array(BIRD_COUNT);

  const bx = new Float32Array(BIRD_COUNT);
  const by = new Float32Array(BIRD_COUNT);
  const bz = new Float32Array(BIRD_COUNT);
  const bvx = new Float32Array(BIRD_COUNT);
  const bvy = new Float32Array(BIRD_COUNT);
  const bvz = new Float32Array(BIRD_COUNT);

  for (let i = 0; i < BIRD_COUNT; i++) {
    const theta = (i / BIRD_COUNT) * Math.PI * 14.0;
    const rad = 4.0 + (i % 37) * 0.52;
    bx[i] = Math.cos(theta) * rad * 1.35;
    by[i] = 13.5 + Math.sin(theta * 0.7) * 5.5 + ((i * 17) % 11) * 0.35;
    bz[i] = -14.0 + Math.sin(theta) * rad * 0.95;

    const tangentSpeed = 10.5 + (i % 9) * 0.45;
    bvx[i] = -Math.sin(theta) * tangentSpeed;
    bvy[i] = Math.cos(theta * 1.7) * 1.4;
    bvz[i] = Math.cos(theta) * tangentSpeed;

    phaseAttr[i] = (i * 0.6180339) % 1.0 * Math.PI * 2.0;
    wingRateAttr[i] = 11.5 + (i % 13) * 0.38;
    tintAttr[i] = (i % 19) / 19.0;
  }

  birdGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseAttr, 1));
  birdGeo.setAttribute('aWingRate', new THREE.InstancedBufferAttribute(wingRateAttr, 1));
  birdGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintAttr, 1));

  const birdUniforms = {
    uTime: { value: 0 },
    uBirdDark: { value: active.birdDark },
    uBirdRim: { value: active.birdRim },
    uBirdGlow: { value: active.birdGlow },
    uFogColor: { value: active.fogColor },
    uSunDir: { value: active.sunDir },
    uBioGlow: { value: active.bioGlow },
  };

  const birdMaterial = new THREE.ShaderMaterial({
    uniforms: birdUniforms,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aWingRate;
      attribute float aTint;

      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWingSpan;
      varying float vTint;

      void main() {
        vec3 p = position;
        vec3 n = normal;

        float span = abs(p.x);
        vWingSpan = span;
        vTint = aTint;

        // Organic two-joint wing flap with primary-feather phase lag
        if (span > 0.065) {
          float cyc = uTime * aWingRate + aPhase;
          float inner = clamp((span - 0.065) / 0.38, 0.0, 1.0);
          float outer = clamp((span - 0.42) / 0.52, 0.0, 1.0);
          float stroke = sin(cyc);
          float tipStroke = sin(cyc - 0.75);
          float glideMask = 0.72 + 0.28 * sin(uTime * 1.35 + aPhase * 2.1);

          float lift = (inner * stroke * 0.26 + outer * outer * tipStroke * 0.34) * glideMask;
          p.y += lift;
          p.x *= 1.0 - abs(stroke) * outer * 0.1;
          p.z -= outer * abs(stroke) * 0.06;

          float tilt = stroke * 0.45 * sign(p.x);
          n = normalize(vec3(n.x - tilt * 0.5, n.y, n.z));
        }

        vec4 instPos = instanceMatrix * vec4(p, 1.0);
        vec4 wp = modelMatrix * instPos;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBirdDark;
      uniform vec3 uBirdRim;
      uniform vec3 uBirdGlow;
      uniform vec3 uFogColor;
      uniform vec3 uSunDir;
      uniform float uBioGlow;

      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWingSpan;
      varying float vTint;

      void main() {
        vec3 n = normalize(vNormalW);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - abs(dot(n, viewDir)), 2.2);
        float sunForward = pow(max(dot(-viewDir, normalize(uSunDir)), 0.0), 2.4);
        float dorsalLight = max(dot(n, normalize(uSunDir + vec3(0.0, 0.45, 0.0))), 0.0);

        vec3 col = uBirdDark * (0.85 + 0.3 * vTint);
        // Translucent golden-hour wing-edge rim & sun backlight
        float featherTrans = smoothstep(0.18, 0.85, vWingSpan);
        col += uBirdRim * (rim * 0.55 + dorsalLight * 0.22 + featherTrans * sunForward * 0.52);

        // Bioluminescent mode feather iridescence
        if (uBioGlow > 0.01) {
          vec3 bio = mix(uBirdGlow, vec3(0.58, 0.36, 1.0), vTint);
          col += bio * (0.32 + featherTrans * 0.78 + rim * 0.55) * uBioGlow;
        }

        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, uFogColor, smoothstep(52.0, 165.0, dist) * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const flockMesh = new THREE.InstancedMesh(birdGeo, birdMaterial, BIRD_COUNT);
  flockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flockMesh.frustumCulled = false;
  scene.add(flockMesh);

  // Sleek diving peregrine falcon mesh visible during scatter dives
  const falconGeo = createStarlingGeometry();
  falconGeo.scale(2.15, 1.75, 2.35);
  const falconMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.45,
    metalness: 0.2,
    emissive: 0x24150c,
    emissiveIntensity: 0.4,
  });
  const falconMesh = new THREE.Mesh(falconGeo, falconMat);
  falconMesh.visible = false;
  scene.add(falconMesh);

  // --- Spatial Hash Grid (Zero-GC Typed Arrays) ---
  const GX = 18;
  const GY = 12;
  const GZ = 18;
  const CELL_COUNT = GX * GY * GZ;
  const CELL_SIZE = 4.2;
  const cellHead = new Int32Array(CELL_COUNT);
  const birdNext = new Int32Array(BIRD_COUNT);

  const dummyMat = new THREE.Matrix4();
  const upVec = new THREE.Vector3(0, 1, 0);
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const trueUpVec = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();

  // Dive / Predator state
  const falconState = {
    active: 0.0,
    origin: new THREE.Vector3(0, 32, -14),
    target: new THREE.Vector3(0, 14, -14),
    pos: new THREE.Vector3(0, 32, -14),
    vel: new THREE.Vector3(0, -1, 0),
  };

  function triggerFalconDive(hitPoint, label) {
    falconState.active = 1.0;
    if (hitPoint) {
      falconState.target.copy(hitPoint);
    } else {
      falconState.target.copy(flockCenterUniform);
    }
    falconState.origin.set(
      falconState.target.x + (Math.sin(ctx.elapsed * 3.7) * 14.0),
      falconState.target.y + 18.0,
      falconState.target.z + 10.0
    );
    falconState.pos.copy(falconState.origin);
    ctx.toast(label || 'Peregrine falcon dive — flock scattering!');
  }

  ctx.onKey((key) => {
    if (key === '1') {
      targetPreset = PRESETS[0];
      ctx.toast('Preset 1: Golden Estuary Dusk');
    } else if (key === '2') {
      targetPreset = PRESETS[1];
      ctx.toast('Preset 2: Rose Twilight');
    } else if (key === '3') {
      targetPreset = PRESETS[2];
      ctx.toast('Preset 3: Misty Dawn Blue');
    } else if (key === '4') {
      targetPreset = PRESETS[3];
      ctx.toast('Preset 4: Bioluminescent Night Flock');
    } else if (key === ' ' || key === 'Space') {
      triggerFalconDive(null, 'Falcon Dive Scatter!');
    }
  });

  const clickPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 14.0);
  const clickHit = new THREE.Vector3();
  ctx.onClick(({ raycaster }) => {
    clickPlane.constant = -flockCenterUniform.z;
    if (raycaster.ray.intersectPlane(clickPlane, clickHit)) {
      clickHit.x = THREE.MathUtils.clamp(clickHit.x, -32.0, 32.0);
      clickHit.y = THREE.MathUtils.clamp(clickHit.y, 5.0, 28.0);
      clickHit.z = THREE.MathUtils.clamp(clickHit.z, -42.0, 12.0);
      triggerFalconDive(clickHit, 'Falcon strike — murmuration ribboning!');
    } else {
      triggerFalconDive(null, 'Falcon strike — murmuration ribboning!');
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

    // Smoothly blend palette & bloom
    const blend = 1.0 - Math.exp(-dt * 3.2);
    active.skyZenith.lerp(targetPreset.skyZenith, blend);
    active.skyMid.lerp(targetPreset.skyMid, blend);
    active.skyHorizon.lerp(targetPreset.skyHorizon, blend);
    active.sunColor.lerp(targetPreset.sunColor, blend);
    active.sunDir.lerp(targetPreset.sunDir, blend).normalize();
    active.hillNear.lerp(targetPreset.hillNear, blend);
    active.hillFar.lerp(targetPreset.hillFar, blend);
    active.fogColor.lerp(targetPreset.fogColor, blend);
    active.birdDark.lerp(targetPreset.birdDark, blend);
    active.birdRim.lerp(targetPreset.birdRim, blend);
    active.birdGlow.lerp(targetPreset.birdGlow, blend);
    active.waterDeep.lerp(targetPreset.waterDeep, blend);
    active.starMix += (targetPreset.starMix - active.starMix) * blend;
    active.bioGlow += (targetPreset.bioGlow - active.bioGlow) * blend;

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uStarMix.value = active.starMix;
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uBioGlow.value = active.bioGlow;
    birdUniforms.uTime.value = elapsed;
    birdUniforms.uBioGlow.value = active.bioGlow;
    bloom.strength = 0.42 + active.bioGlow * 0.16;

    // Twin Lissajous murmuration attractors + cursor air current
    const a1x = Math.sin(elapsed * 0.37) * 19.5 + Math.cos(elapsed * 0.81) * 5.5;
    const a1y = 15.0 + Math.sin(elapsed * 0.53) * 4.8;
    const a1z = -15.0 + Math.cos(elapsed * 0.31) * 12.5;

    const a2x = Math.cos(elapsed * 0.43 + 1.4) * 17.0 + pointer.smoothX * 14.0;
    const a2y = 14.2 + Math.cos(elapsed * 0.67) * 4.4 + pointer.smoothY * 6.5;
    const a2z = -13.0 + Math.sin(elapsed * 0.49) * 11.0;

    // Update falcon dive arc
    if (falconState.active > 0.001) {
      falconState.active = Math.max(0.0, falconState.active - dt * 0.52);
      const t = 1.0 - falconState.active;
      const prevX = falconState.pos.x;
      const prevY = falconState.pos.y;
      const prevZ = falconState.pos.z;
      // Swooping dive down through target and climbing peel-off
      falconState.pos.x = THREE.MathUtils.lerp(falconState.origin.x, falconState.target.x - (falconState.origin.x - falconState.target.x) * 1.15, t);
      falconState.pos.y = falconState.target.y + Math.pow(t - 0.46, 2.0) * 56.0 - 2.2;
      falconState.pos.z = THREE.MathUtils.lerp(falconState.origin.z, falconState.target.z - 16.0, t);

      falconState.vel.set(
        falconState.pos.x - prevX,
        falconState.pos.y - prevY,
        falconState.pos.z - prevZ
      );
      if (falconState.vel.lengthSq() > 0.0001) {
        falconMesh.visible = true;
        falconMesh.position.copy(falconState.pos);
        tmpPos.copy(falconState.pos).add(falconState.vel);
        falconMesh.lookAt(tmpPos);
      }
    } else {
      falconMesh.visible = false;
    }

    // Populate spatial hash grid
    cellHead.fill(-1);
    const minX = -38.0;
    const minY = 0.0;
    const minZ = -52.0;

    for (let i = 0; i < BIRD_COUNT; i++) {
      let cx = ((bx[i] - minX) / CELL_SIZE) | 0;
      let cy = ((by[i] - minY) / CELL_SIZE) | 0;
      let cz = ((bz[i] - minZ) / CELL_SIZE) | 0;
      if (cx < 0) cx = 0; else if (cx >= GX) cx = GX - 1;
      if (cy < 0) cy = 0; else if (cy >= GY) cy = GY - 1;
      if (cz < 0) cz = 0; else if (cz >= GZ) cz = GZ - 1;
      const cellIdx = cx + GX * (cy + GY * cz);
      birdNext[i] = cellHead[cellIdx];
      cellHead[cellIdx] = i;
    }

    // Simulate Boids with neighbor cap for silky 60fps
    const simDt = Math.min(dt, 0.033);
    let sumFx = 0.0;
    let sumFy = 0.0;
    let sumFz = 0.0;

    const sepDistSq = 3.1 * 3.1;
    const neiDistSq = 6.8 * 6.8;

    for (let i = 0; i < BIRD_COUNT; i++) {
      const px = bx[i];
      const py = by[i];
      const pz = bz[i];
      let vx = bvx[i];
      let vy = bvy[i];
      let vz = bvz[i];

      let cx = ((px - minX) / CELL_SIZE) | 0;
      let cy = ((py - minY) / CELL_SIZE) | 0;
      let cz = ((pz - minZ) / CELL_SIZE) | 0;
      if (cx < 1) cx = 1; else if (cx >= GX - 1) cx = GX - 2;
      if (cy < 1) cy = 1; else if (cy >= GY - 1) cy = GY - 2;
      if (cz < 1) cz = 1; else if (cz >= GZ - 1) cz = GZ - 2;

      let sepX = 0.0, sepY = 0.0, sepZ = 0.0;
      let aliX = 0.0, aliY = 0.0, aliZ = 0.0;
      let cohX = 0.0, cohY = 0.0, cohZ = 0.0;
      let count = 0;

      for (let dz = -1; dz <= 1 && count < 18; dz++) {
        for (let dy = -1; dy <= 1 && count < 18; dy++) {
          const baseIdx = GX * (cy + dy + GY * (cz + dz));
          for (let dx = -1; dx <= 1; dx++) {
            let j = cellHead[baseIdx + cx + dx];
            while (j !== -1) {
              if (j !== i) {
                const rx = px - bx[j];
                const ry = py - by[j];
                const rz = pz - bz[j];
                const dSq = rx * rx + ry * ry + rz * rz;
                if (dSq < neiDistSq && dSq > 0.0001) {
                  aliX += bvx[j];
                  aliY += bvy[j];
                  aliZ += bvz[j];
                  cohX += bx[j];
                  cohY += by[j];
                  cohZ += bz[j];
                  if (dSq < sepDistSq) {
                    const inv = 1.0 / (Math.sqrt(dSq) + 0.08);
                    sepX += rx * inv;
                    sepY += ry * inv;
                    sepZ += rz * inv;
                  }
                  count++;
                  if (count >= 18) break;
                }
              }
              j = birdNext[j];
            }
          }
        }
      }

      let ax = sepX * 14.5;
      let ay = sepY * 14.5;
      let az = sepZ * 14.5;

      if (count > 0) {
        const invC = 1.0 / count;
        ax += (aliX * invC - vx) * 2.5 + (cohX * invC - px) * 1.45;
        ay += (aliY * invC - vy) * 2.5 + (cohY * invC - py) * 1.45;
        az += (aliZ * invC - vz) * 2.5 + (cohZ * invC - pz) * 1.45;
      }

      // Blend between the two aerial ribbon attractors per bird cohort + swirling curl
      const groupBlend = (i & 1) === 0 ? 0.72 : 0.28;
      const tx = a1x * groupBlend + a2x * (1.0 - groupBlend);
      const ty = a1y * groupBlend + a2y * (1.0 - groupBlend);
      const tz = a1z * groupBlend + a2z * (1.0 - groupBlend);

      const dtx = tx - px;
      const dty = ty - py;
      const dtz = tz - pz;
      // Tangential swirl around attractor creates ribboning sheets
      ax += dtx * 0.58 - dtz * 0.42;
      ay += dty * 0.78 + Math.sin(elapsed * 1.8 + px * 0.12) * 1.3;
      az += dtz * 0.58 + dtx * 0.42;

      // Falcon predator shockwave scatter
      if (falconState.active > 0.001) {
        const fx = px - falconState.pos.x;
        const fy = py - falconState.pos.y;
        const fz = pz - falconState.pos.z;
        const fdSq = fx * fx + fy * fy + fz * fz;
        if (fdSq < 256.0) {
          const fd = Math.sqrt(fdSq) + 0.35;
          const panic = ((16.0 - fd) / 16.0) * 68.0 * Math.min(1.0, falconState.active * 1.8);
          ax += (fx / fd) * panic;
          ay += (fy / fd + 0.25) * panic;
          az += (fz / fd) * panic;
        }
      }

      // Soft marsh / hill floor & sky ceiling containment
      if (py < 5.5) ay += (5.5 - py) * 6.5;
      if (py > 27.0) ay -= (py - 27.0) * 4.5;
      if (pz > 8.0) az -= (pz - 8.0) * 3.5;
      if (pz < -44.0) az += (-44.0 - pz) * 3.5;

      vx += ax * simDt;
      vy += ay * simDt;
      vz += az * simDt;

      // Clamp flight speed (faster burst during falcon scatter)
      const maxSpd = falconState.active > 0.15 ? 21.5 : 14.2;
      const minSpd = 7.8;
      const spd = Math.sqrt(vx * vx + vy * vy + vz * vz) + 0.0001;
      if (spd > maxSpd) {
        const s = maxSpd / spd;
        vx *= s; vy *= s; vz *= s;
      } else if (spd < minSpd) {
        const s = minSpd / spd;
        vx *= s; vy *= s; vz *= s;
      }

      const nx = px + vx * simDt;
      const ny = py + vy * simDt;
      const nz = pz + vz * simDt;

      bx[i] = nx;
      by[i] = ny;
      bz[i] = nz;
      bvx[i] = vx;
      bvy[i] = vy;
      bvz[i] = vz;

      sumFx += nx;
      sumFy += ny;
      sumFz += nz;

      // Build oriented banking instance matrix (+Z forward)
      forwardVec.set(vx, vy, vz).normalize();
      // Subtle aerodynamic roll into turns
      const bank = THREE.MathUtils.clamp(-ax * 0.024, -0.68, 0.68);
      upVec.set(Math.sin(bank), Math.cos(bank), 0.0).normalize();
      rightVec.crossVectors(upVec, forwardVec);
      if (rightVec.lengthSq() < 0.0001) rightVec.set(1, 0, 0);
      else rightVec.normalize();
      trueUpVec.crossVectors(forwardVec, rightVec).normalize();

      const scale = 0.62 + tintAttr[i] * 0.24;
      const te = dummyMat.elements;
      te[0] = rightVec.x * scale;  te[4] = trueUpVec.x * scale;  te[8] = forwardVec.x * scale;   te[12] = nx;
      te[1] = rightVec.y * scale;  te[5] = trueUpVec.y * scale;  te[9] = forwardVec.y * scale;   te[13] = ny;
      te[2] = rightVec.z * scale;  te[6] = trueUpVec.z * scale;  te[10] = forwardVec.z * scale;  te[14] = nz;
      te[3] = 0.0;                 te[7] = 0.0;                  te[11] = 0.0;                   te[15] = 1.0;

      flockMesh.setMatrixAt(i, dummyMat);
    }

    flockMesh.instanceMatrix.needsUpdate = true;
    flockCenterUniform.set(sumFx / BIRD_COUNT, sumFy / BIRD_COUNT, sumFz / BIRD_COUNT);
  });
}
