import * as THREE from 'three';

export const meta = {
  title: 'Celestial Solar Orrery',
  category: 'Space & Shaders',
  author: 'Wallrus Core',
  description:
    'Mechanical brass and cosmic Solar System Orrery featuring a convective GLSL shader Sun, 8 procedural planets with Saturn rings and moons, 900 instanced asteroids, and engraved orbital rings.',
  controls: [
    { key: '1', label: 'Celestial Brass' },
    { key: '2', label: 'Astral Hologram' },
    { key: '3', label: 'Eclipse Corona' },
    { key: '4', label: 'Time-Lapse Warp' },
    { key: 'Space', label: 'Solar Flare' },
  ],
};

const PRESETS = [
  {
    name: 'Celestial Brass',
    sunCore: new THREE.Color('#fff4cc'),
    sunMid: new THREE.Color('#ff8c1a'),
    coronaColor: new THREE.Color('#ffb84d'),
    ringGold: new THREE.Color('#d4a853'),
    ringCyan: new THREE.Color('#4fd1c5'),
    brassMetal: new THREE.Color('#b0843a'),
    holoMix: 0.0,
    eclipseMix: 0.0,
    speedMult: 1.0,
    wakeBoost: 0.35,
  },
  {
    name: 'Astral Hologram',
    sunCore: new THREE.Color('#e0faff'),
    sunMid: new THREE.Color('#22d3ee'),
    coronaColor: new THREE.Color('#38bdf8'),
    ringGold: new THREE.Color('#38bdf8'),
    ringCyan: new THREE.Color('#a855f7'),
    brassMetal: new THREE.Color('#1d4ed8'),
    holoMix: 0.72,
    eclipseMix: 0.0,
    speedMult: 1.25,
    wakeBoost: 0.65,
  },
  {
    name: 'Eclipse Corona',
    sunCore: new THREE.Color('#1e1b2e'),
    sunMid: new THREE.Color('#6d28d9'),
    coronaColor: new THREE.Color('#f5d0fe'),
    ringGold: new THREE.Color('#94a3b8'),
    ringCyan: new THREE.Color('#c084fc'),
    brassMetal: new THREE.Color('#475569'),
    holoMix: 0.15,
    eclipseMix: 0.92,
    speedMult: 0.75,
    wakeBoost: 0.4,
  },
  {
    name: 'Time-Lapse Warp',
    sunCore: new THREE.Color('#fffbeb'),
    sunMid: new THREE.Color('#f97316'),
    coronaColor: new THREE.Color('#fde047'),
    ringGold: new THREE.Color('#fbbf24'),
    ringCyan: new THREE.Color('#2dd4bf'),
    brassMetal: new THREE.Color('#ca8a04'),
    holoMix: 0.18,
    eclipseMix: 0.0,
    speedMult: 4.4,
    wakeBoost: 1.0,
  },
];

const PLANET_DEFS = [
  { name: 'Mercury', type: 0.0, orbitR: 5.6, radius: 0.36, speed: 1.65, tilt: 0.03, colA: '#9ca3af', colB: '#57534e', atmo: '#fde68a', moons: [] },
  { name: 'Venus', type: 1.0, orbitR: 7.6, radius: 0.56, speed: 1.22, tilt: 0.06, colA: '#fde68a', colB: '#d97706', atmo: '#fbbf24', moons: [] },
  { name: 'Earth', type: 2.0, orbitR: 10.2, radius: 0.62, speed: 0.95, tilt: 0.41, colA: '#1d4ed8', colB: '#15803d', atmo: '#60a5fa', moons: [{ r: 1.18, size: 0.16, speed: 3.8, col: '#d6d3d1' }] },
  { name: 'Mars', type: 3.0, orbitR: 12.8, radius: 0.46, speed: 0.76, tilt: 0.44, colA: '#c2410c', colB: '#7c2d12', atmo: '#fdba74', moons: [] },
  { name: 'Jupiter', type: 4.0, orbitR: 19.6, radius: 1.48, speed: 0.44, tilt: 0.06, colA: '#eab308', colB: '#9a3412', atmo: '#fed7aa', moons: [{ r: 2.2, size: 0.17, speed: 3.2, col: '#fde047' }, { r: 2.85, size: 0.15, speed: 2.3, col: '#e0f2fe' }] },
  { name: 'Saturn', type: 5.0, orbitR: 25.2, radius: 1.24, speed: 0.32, tilt: 0.46, colA: '#fde68a', colB: '#b45309', atmo: '#fef08a', hasRings: true, moons: [{ r: 3.35, size: 0.2, speed: 1.9, col: '#fbbf24' }] },
  { name: 'Uranus', type: 6.0, orbitR: 30.4, radius: 0.88, speed: 0.23, tilt: 1.45, colA: '#67e8f9', colB: '#0891b2', atmo: '#a5f3fc', hasThinRing: true, moons: [] },
  { name: 'Neptune', type: 7.0, orbitR: 34.8, radius: 0.85, speed: 0.17, tilt: 0.49, colA: '#2563eb', colB: '#1e1b4b', atmo: '#60a5fa', moons: [{ r: 1.65, size: 0.15, speed: -2.5, col: '#cbd5e1' }] },
];

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.05;
  camera.position.set(0.0, 21.5, 42.0);
  controls.target.set(0.0, -0.8, 0.0);
  controls.minDistance = 11.0;
  controls.maxDistance = 78.0;

  const bloom = ctx.enableBloom({
    strength: 0.44,
    radius: 0.45,
    threshold: 0.72,
  });

  const shared = {
    uTime: { value: 0.0 },
    uSunCore: { value: PRESETS[0].sunCore.clone() },
    uSunMid: { value: PRESETS[0].sunMid.clone() },
    uCoronaColor: { value: PRESETS[0].coronaColor.clone() },
    uRingGold: { value: PRESETS[0].ringGold.clone() },
    uRingCyan: { value: PRESETS[0].ringCyan.clone() },
    uHoloMix: { value: 0.0 },
    uEclipseMix: { value: 0.0 },
    uWakeBoost: { value: PRESETS[0].wakeBoost },
    uFlareWave: { value: -10.0 },
    uFlareStrength: { value: 0.0 },
  };

  // --- 1. Celestial Coordinate Sky & Starfield ---
  const skyGeo = new THREE.SphereGeometry(140.0, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uRingGold;
      uniform vec3 uRingCyan;
      uniform float uHoloMix;

      void main() {
        vec3 d = normalize(vDir);
        float lat = asin(clamp(d.y, -1.0, 1.0));
        float lon = atan(d.z, d.x);

        // Faint astronomical armillary lines on celestial vault
        float latLine = smoothstep(0.985, 0.999, cos(lat * 12.0));
        float lonLine = smoothstep(0.992, 0.9995, cos(lon * 12.0)) * (1.0 - abs(d.y));
        float ecliptic = exp(-abs(d.y) * 48.0);

        vec3 base = mix(vec3(0.015, 0.022, 0.042), vec3(0.008, 0.028, 0.055), uHoloMix);
        vec3 gridCol = mix(uRingGold, uRingCyan, 0.45 + 0.45 * uHoloMix);
        base += gridCol * (latLine * 0.045 + lonLine * 0.04 + ecliptic * 0.08);

        gl_FragColor = vec4(base, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp background stars
  const STAR_COUNT = 2600;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starCol = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const r = 75.0 + Math.random() * 55.0;
    const th = Math.random() * Math.PI * 2.0;
    const ph = Math.acos(2.0 * Math.random() - 1.0);
    starPos[i * 3 + 0] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const warm = Math.random();
    starCol[i * 3 + 0] = 0.75 + warm * 0.25;
    starCol[i * 3 + 1] = 0.82 + warm * 0.12;
    starCol[i * 3 + 2] = 1.0 - warm * 0.22;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  scene.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.42,
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    )
  );

  // Lighting for mechanical brass armature & asteroids
  const sunLight = new THREE.PointLight('#ffdca8', 3.4, 95.0, 1.25);
  scene.add(sunLight);
  const fillLight = new THREE.HemisphereLight('#7dd3fc', '#1e1b4b', 0.48);
  scene.add(fillLight);

  const clickableTargets = [];

  // --- 2. Convective-Granulation GLSL Sun & Corona ---
  const sunGeo = new THREE.SphereGeometry(3.05, 64, 48);
  const sunMat = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vObjPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      uniform float uTime;
      uniform vec3 uSunCore;
      uniform vec3 uSunMid;
      uniform vec3 uCoronaColor;
      uniform float uEclipseMix;
      uniform float uFlareStrength;

      float hash3(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
              mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          s += a * noise3(p);
          p = p * 2.08 + vec3(4.3, 7.9, 2.1);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 nPos = normalize(vObjPos);
        float cells = fbm(nPos * 5.5 + vec3(uTime * 0.14, -uTime * 0.11, uTime * 0.09));
        float fine = fbm(nPos * 14.0 - vec3(uTime * 0.25));
        float spots = smoothstep(0.68, 0.82, fbm(nPos * 2.8 + 5.0));

        float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndv, 0.55);
        float rim = pow(1.0 - ndv, 2.6);

        float gran = clamp(cells * 0.72 + fine * 0.38 - spots * 0.45, 0.0, 1.0);
        vec3 photosphere = mix(uSunMid * 0.72, uSunCore, smoothstep(0.25, 0.82, gran));
        photosphere *= (0.55 + 0.75 * limb);
        photosphere += uCoronaColor * rim * (0.95 + uFlareStrength * 1.1);

        // In Eclipse mode, moon-occluded dark disk with blazing diamond-ring rim
        vec3 eclipseDisk = vec3(0.02, 0.015, 0.04) + uCoronaColor * pow(1.0 - ndv, 3.2) * 2.4;
        vec3 col = mix(photosphere * (1.15 + uFlareStrength * 0.45), eclipseDisk, uEclipseMix);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.userData = { label: 'The Sun' };
  scene.add(sunMesh);
  clickableTargets.push(sunMesh);

  // Volumetric Solar Corona Shell
  const coronaGeo = new THREE.SphereGeometry(4.85, 48, 32);
  const coronaMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vPos;
      uniform float uTime;
      uniform vec3 uCoronaColor;
      uniform float uEclipseMix;
      uniform float uFlareStrength;

      void main() {
        float rim = clamp(dot(-normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float streamers = 0.72 + 0.28 * sin(atan(vPos.y, vPos.x) * 9.0 + uTime * 0.9) * sin(vPos.z * 6.0 - uTime * 0.7);
        float glow = pow(rim, 2.8) * streamers * (0.68 + uEclipseMix * 0.55 + uFlareStrength * 0.85);
        gl_FragColor = vec4(uCoronaColor * glow, glow);
      }
    `,
  });
  scene.add(new THREE.Mesh(coronaGeo, coronaMat));

  // --- 3. Mechanical Celestial Brass Clockwork Hub & Armature ---
  const brassMat = new THREE.MeshStandardMaterial({
    color: PRESETS[0].brassMetal.clone(),
    metalness: 0.86,
    roughness: 0.28,
    transparent: true,
    opacity: 0.92,
  });

  const clockworkGroup = new THREE.Group();
  clockworkGroup.position.y = -2.35;
  scene.add(clockworkGroup);

  const hubSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 2.8, 24), brassMat);
  hubSpindle.position.y = -0.5;
  clockworkGroup.add(hubSpindle);

  const gearRings = [];
  const gearRadii = [2.6, 4.1, 5.8];
  for (let g = 0; g < gearRadii.length; g++) {
    const gr = gearRadii[g];
    const gearGroup = new THREE.Group();
    gearGroup.position.y = -g * 0.42;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.09, 12, 64), brassMat);
    rim.rotation.x = Math.PI * 0.5;
    gearGroup.add(rim);

    // Spokes
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, gr * 2.0, 8), brassMat);
      spoke.rotation.z = Math.PI * 0.5;
      spoke.rotation.y = (s / 6) * Math.PI;
      gearGroup.add(spoke);
    }

    // Instanced brass gear teeth
    const toothCount = 28 + g * 12;
    const toothMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.14, 0.26), brassMat, toothCount);
    const dummy = new THREE.Object3D();
    for (let t = 0; t < toothCount; t++) {
      const ang = (t / toothCount) * Math.PI * 2.0;
      dummy.position.set(Math.cos(ang) * (gr + 0.14), 0.0, Math.sin(ang) * (gr + 0.14));
      dummy.rotation.set(0.0, -ang, 0.0);
      dummy.updateMatrix();
      toothMesh.setMatrixAt(t, dummy.matrix);
    }
    gearGroup.add(toothMesh);
    clockworkGroup.add(gearGroup);
    gearRings.push(gearGroup);
  }

  // --- 4. Procedural Planet Shader Factory, Engraved Orbits & Moons ---
  const planetVert = /* glsl */ `
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vLocalPos = normalize(position);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const planetFrag = /* glsl */ `
    precision highp float;
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    uniform float uTime;
    uniform float uPlanetType;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform vec3 uAtmo;
    uniform float uHoloMix;
    uniform float uResonance;

    float hash3(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }

    float vnoise(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
        mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
        f.z
      );
    }

    float fbm(vec3 p) {
      float s = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        s += a * vnoise(p);
        p = p * 2.05 + vec3(3.7, 8.2, 5.1);
        a *= 0.5;
      }
      return s;
    }

    void main() {
      vec3 p = normalize(vLocalPos);
      vec3 sunDir = normalize(-vWorldPos);
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      vec3 n = normalize(vWorldNormal);

      float ndl = dot(n, sunDir);
      float day = smoothstep(-0.14, 0.25, ndl);
      float night = 1.0 - smoothstep(-0.22, 0.06, ndl);
      float rim = pow(clamp(1.0 - max(dot(n, viewDir), 0.0), 0.0, 1.0), 2.8);

      vec3 surf = uColA;
      vec3 nightGlow = vec3(0.0);
      float spec = 0.0;

      if (uPlanetType < 0.5) {
        // Mercury craters
        float c = fbm(p * 7.5);
        float pits = smoothstep(0.42, 0.65, abs(vnoise(p * 16.0) - 0.5) * 2.0);
        surf = mix(uColB, uColA, c * 0.75 + pits * 0.25);
      } else if (uPlanetType < 1.5) {
        // Venus sulfuric chevrons
        float swirl = fbm(vec3(p.x * 3.2 + uTime * 0.08, p.y * 5.5, p.z * 3.2));
        surf = mix(uColB, uColA, smoothstep(0.28, 0.75, swirl));
      } else if (uPlanetType < 2.5) {
        // Earth continents, specular ocean, clouds & golden night city lights!
        float cont = fbm(p * 3.8 + vec3(1.4, 2.2, 0.7));
        float land = smoothstep(0.49, 0.55, cont);
        float polar = smoothstep(0.74, 0.88, abs(p.y) + cont * 0.12);
        vec3 landCol = mix(uColB, vec3(0.68, 0.56, 0.34), smoothstep(0.58, 0.78, cont));
        surf = mix(uColA, landCol, land);
        surf = mix(surf, vec3(0.95, 0.98, 1.0), polar);

        // Swirling cloud layer
        float clouds = smoothstep(0.52, 0.78, fbm(p * 4.8 + vec3(uTime * 0.06, 0.0, -uTime * 0.04)));
        surf = mix(surf, vec3(0.96, 0.98, 1.0), clouds * 0.75);

        // Ocean sun glint
        vec3 halfV = normalize(sunDir + viewDir);
        spec = pow(max(dot(n, halfV), 0.0), 28.0) * (1.0 - land) * (1.0 - clouds) * day * 0.55;

        // Night-side city light clusters on continents
        float cities = smoothstep(0.64, 0.82, vnoise(p * 26.0)) * land * (1.0 - polar) * (1.0 - clouds * 0.6);
        nightGlow = vec3(1.0, 0.74, 0.32) * cities * night * 1.15;
      } else if (uPlanetType < 3.5) {
        // Mars rust basalt & polar ice caps
        float m = fbm(p * 4.5 + 3.1);
        float ice = smoothstep(0.82, 0.92, abs(p.y) + m * 0.08);
        surf = mix(uColB, uColA, smoothstep(0.32, 0.72, m));
        surf = mix(surf, vec3(0.95, 0.94, 0.92), ice);
      } else if (uPlanetType < 4.5) {
        // Jupiter zonal bands & Great Red Spot
        float turb = fbm(vec3(p.x * 3.0, p.y * 9.0, p.z * 3.0) + uTime * 0.04);
        float bands = 0.5 + 0.5 * sin(p.y * 22.0 + turb * 3.6);
        surf = mix(uColB, uColA, bands);
        surf = mix(surf, vec3(0.96, 0.92, 0.84), smoothstep(0.65, 0.95, bands) * 0.65);
        float spotDist = length(vec2((p.x - 0.55) * 1.4, (p.y + 0.28) * 2.8));
        float spot = exp(-spotDist * spotDist * 9.5) * step(0.0, p.z + 0.3);
        surf = mix(surf, vec3(0.82, 0.24, 0.12), spot * 0.85);
      } else if (uPlanetType < 5.5) {
        // Saturn creamy golden bands
        float turb = fbm(vec3(p.x * 2.5, p.y * 7.5, p.z * 2.5));
        float bands = 0.5 + 0.5 * sin(p.y * 18.0 + turb * 2.1);
        surf = mix(uColB, uColA, smoothstep(0.15, 0.85, bands));
      } else if (uPlanetType < 6.5) {
        // Uranus smooth cyan methane haze
        float haze = 0.5 + 0.5 * sin(p.y * 8.0 + fbm(p * 3.0));
        surf = mix(uColB, uColA, 0.35 + 0.55 * haze);
      } else {
        // Neptune deep cobalt storm bands & white cirrus
        float storm = fbm(vec3(p.x * 4.0 - uTime * 0.07, p.y * 8.5, p.z * 4.0));
        float bands = 0.5 + 0.5 * sin(p.y * 15.0 + storm * 3.2);
        surf = mix(uColB, uColA, bands);
        float cirrus = smoothstep(0.73, 0.88, storm);
        surf = mix(surf, vec3(0.85, 0.95, 1.0), cirrus * 0.65);
      }

      vec3 lit = surf * (0.07 + 0.98 * day) + spec + nightGlow;
      lit += uAtmo * rim * (0.35 + 0.65 * day + uResonance * 1.2);

      // Astral Hologram scanlines overlay
      float holoScan = 0.65 + 0.35 * sin(vWorldPos.y * 24.0 - uTime * 5.0);
      vec3 holoCol = uAtmo * (rim * 1.6 + 0.28 * holoScan);
      vec3 finalCol = mix(lit, holoCol, uHoloMix * 0.72);

      gl_FragColor = vec4(finalCol, 1.0);
    }
  `;

  const planetEntries = [];

  for (let i = 0; i < PLANET_DEFS.length; i++) {
    const def = PLANET_DEFS[i];
    const startAngle = i * 1.95 + 0.6;

    // Engraved Orbital Path Ring with Vernier Ticks & Motion Wake
    const orbitRingGeo = new THREE.RingGeometry(def.orbitR - 0.085, def.orbitR + 0.085, 160);
    orbitRingGeo.rotateX(-Math.PI * 0.5);

    const orbitUniforms = {
      uTime: shared.uTime,
      uRingGold: shared.uRingGold,
      uRingCyan: shared.uRingCyan,
      uWakeBoost: shared.uWakeBoost,
      uPlanetAngle: { value: startAngle },
      uOrbitR: { value: def.orbitR },
      uFlareWave: shared.uFlareWave,
      uFlareStrength: shared.uFlareStrength,
      uResonance: { value: 0.0 },
    };

    const orbitRingMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: orbitUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vPos;
        uniform vec3 uRingGold;
        uniform vec3 uRingCyan;
        uniform float uWakeBoost;
        uniform float uPlanetAngle;
        uniform float uOrbitR;
        uniform float uFlareWave;
        uniform float uFlareStrength;
        uniform float uResonance;

        void main() {
          float ang = atan(-vPos.z, vPos.x);
          float delta = mod(uPlanetAngle - ang + 6.2831853, 6.2831853);
          float wake = exp(-delta * 1.35) * uWakeBoost;
          float ticks = smoothstep(0.92, 0.995, cos(ang * floor(uOrbitR * 3.0)));
          float flareHit = exp(-pow((uOrbitR - uFlareWave) * 0.55, 2.0)) * uFlareStrength;

          vec3 col = mix(uRingGold, uRingCyan, wake * 0.8 + flareHit * 0.5 + uResonance * 0.6);
          float alpha = 0.22 + ticks * 0.22 + wake * 0.65 + flareHit * 0.75 + uResonance * 0.65;
          gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 0.95));
        }
      `,
    });
    scene.add(new THREE.Mesh(orbitRingGeo, orbitRingMat));

    // Rotating Orrery Arm Pivot
    const orbitPivot = new THREE.Group();
    orbitPivot.rotation.y = startAngle;
    scene.add(orbitPivot);

    // Delicate mechanical brass carrier strut below the ecliptic
    const armY = -1.65 - (i % 3) * 0.28;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, def.orbitR, 8), brassMat);
    strut.rotation.z = Math.PI * 0.5;
    strut.position.set(def.orbitR * 0.5, armY, 0.0);
    orbitPivot.add(strut);

    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, Math.abs(armY), 8), brassMat);
    riser.position.set(def.orbitR, armY * 0.5, 0.0);
    orbitPivot.add(riser);

    const cradle = new THREE.Mesh(new THREE.TorusGeometry(def.radius * 1.25, 0.028, 8, 32), brassMat);
    cradle.position.set(def.orbitR, 0.0, 0.0);
    cradle.rotation.x = Math.PI * 0.5;
    orbitPivot.add(cradle);

    // Planet Anchor & Axial Tilt
    const planetHolder = new THREE.Group();
    planetHolder.position.set(def.orbitR, 0.0, 0.0);
    planetHolder.rotation.z = def.tilt;
    orbitPivot.add(planetHolder);

    const pMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uPlanetType: { value: def.type },
        uColA: { value: new THREE.Color(def.colA) },
        uColB: { value: new THREE.Color(def.colB) },
        uAtmo: { value: new THREE.Color(def.atmo) },
        uHoloMix: shared.uHoloMix,
        uResonance: orbitUniforms.uResonance,
      },
      vertexShader: planetVert,
      fragmentShader: planetFrag,
    });

    const pMesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 40, 32), pMat);
    pMesh.userData = { label: def.name, planetIndex: i };
    planetHolder.add(pMesh);
    clickableTargets.push(pMesh);

    // Saturn multi-band translucent shader rings (+ planet shadow!)
    if (def.hasRings) {
      const satRingGeo = new THREE.RingGeometry(def.radius * 1.38, def.radius * 2.55, 96);
      satRingGeo.rotateX(-Math.PI * 0.5);
      const satRingMat = new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uInner: { value: def.radius * 1.38 },
          uOuter: { value: def.radius * 2.55 },
          uPlanetR: { value: def.radius },
          uHoloMix: shared.uHoloMix,
        },
        vertexShader: /* glsl */ `
          varying vec3 vLocal;
          varying vec3 vWorld;
          varying vec3 vPlanetCenter;
          void main() {
            vLocal = position;
            vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            vPlanetCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec3 vLocal;
          varying vec3 vWorld;
          varying vec3 vPlanetCenter;
          uniform float uInner;
          uniform float uOuter;
          uniform float uPlanetR;
          uniform float uHoloMix;

          void main() {
            float r = length(vLocal.xz);
            float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);

            // Multi-band ring structure + Cassini Division around t = 0.62
            float bands = 0.62 + 0.38 * sin(t * 58.0) * cos(t * 23.0);
            float cassini = 1.0 - 0.88 * exp(-pow((t - 0.62) * 24.0, 2.0));
            float encke = 1.0 - 0.55 * exp(-pow((t - 0.88) * 42.0, 2.0));
            float edge = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));

            // Real shadow cast by Saturn onto its own rings away from Sun at (0,0,0)
            vec3 sunToPlanet = normalize(vPlanetCenter);
            vec3 rel = vWorld - vPlanetCenter;
            float behind = dot(rel, sunToPlanet);
            float perp = length(rel - sunToPlanet * behind);
            float shadow = behind > 0.0 ? smoothstep(uPlanetR * 0.86, uPlanetR * 1.04, perp) : 1.0;

            vec3 ringCol = mix(vec3(0.86, 0.75, 0.56), vec3(0.96, 0.90, 0.76), bands);
            ringCol = mix(ringCol, vec3(0.38, 0.85, 1.0), uHoloMix * 0.65);
            ringCol *= (0.12 + 0.88 * shadow);

            float alpha = bands * cassini * encke * edge * 0.78;
            gl_FragColor = vec4(ringCol, alpha);
          }
        `,
      });
      planetHolder.add(new THREE.Mesh(satRingGeo, satRingMat));
    }

    if (def.hasThinRing) {
      const thinRing = new THREE.Mesh(
        new THREE.RingGeometry(def.radius * 1.45, def.radius * 1.56, 64),
        new THREE.MeshBasicMaterial({ color: '#a5f3fc', transparent: true, opacity: 0.32, side: THREE.DoubleSide })
      );
      thinRing.rotation.x = Math.PI * 0.5;
      planetHolder.add(thinRing);
    }

    // Orbiting Moons
    const moonPivots = [];
    for (let m = 0; m < def.moons.length; m++) {
      const mDef = def.moons[m];
      const mPivot = new THREE.Group();
      mPivot.rotation.y = m * 2.1;
      const mMesh = new THREE.Mesh(
        new THREE.SphereGeometry(mDef.size, 16, 12),
        new THREE.MeshStandardMaterial({ color: mDef.col, roughness: 0.8, metalness: 0.1 })
      );
      mMesh.position.x = mDef.r;
      mPivot.add(mMesh);
      planetHolder.add(mPivot);
      moonPivots.push({ pivot: mPivot, speed: mDef.speed });
    }

    planetEntries.push({
      def,
      orbitPivot,
      pMesh,
      orbitUniforms,
      moonPivots,
      angle: startAngle,
      resonance: 0.0,
    });
  }

  // --- 5. InstancedMesh Rocky Asteroid Belt (900 Asteroids) ---
  const ASTEROID_COUNT = 900;
  const rockGeo = new THREE.IcosahedronGeometry(0.14, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#a8a29e',
    roughness: 0.85,
    metalness: 0.22,
  });
  const asteroidBelt = new THREE.InstancedMesh(rockGeo, rockMat, ASTEROID_COUNT);
  const astDummy = new THREE.Object3D();
  const astColor = new THREE.Color();

  for (let i = 0; i < ASTEROID_COUNT; i++) {
    const r = 15.2 + Math.random() * 2.6 + noise.noise2D(i * 0.3, 1.7) * 0.35;
    const ang = Math.random() * Math.PI * 2.0;
    const y = (Math.random() - 0.5) * 0.85;
    astDummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    astDummy.rotation.set(Math.random() * 3.14, Math.random() * 3.14, Math.random() * 3.14);
    const sx = 0.55 + Math.random() * 1.25;
    astDummy.scale.set(sx, sx * (0.6 + Math.random() * 0.6), sx * (0.7 + Math.random() * 0.6));
    astDummy.updateMatrix();
    asteroidBelt.setMatrixAt(i, astDummy.matrix);

    const shade = 0.52 + Math.random() * 0.42;
    astColor.setRGB(shade * 1.05, shade * 0.96, shade * 0.86);
    asteroidBelt.setColorAt(i, astColor);
  }
  asteroidBelt.instanceMatrix.needsUpdate = true;
  if (asteroidBelt.instanceColor) asteroidBelt.instanceColor.needsUpdate = true;
  scene.add(asteroidBelt);

  // --- Controls, Raycast Clicks & Animation Loop ---
  let activePreset = 0;
  let currentSpeedMult = 1.0;
  let flareProgress = -10.0;
  let flareStrength = 0.0;

  function triggerSolarFlare(toastMsg) {
    flareProgress = 2.8;
    flareStrength = 1.0;
    ctx.toast(toastMsg);
  }

  ctx.onKey((key) => {
    if (key === '1') {
      activePreset = 0;
      ctx.toast(`Preset: ${PRESETS[0].name}`);
    } else if (key === '2') {
      activePreset = 1;
      ctx.toast(`Preset: ${PRESETS[1].name}`);
    } else if (key === '3') {
      activePreset = 2;
      ctx.toast(`Preset: ${PRESETS[2].name}`);
    } else if (key === '4') {
      activePreset = 3;
      ctx.toast(`Preset: ${PRESETS[3].name}`);
    } else if (key === ' ' || key === 'Space') {
      triggerSolarFlare('Coronal Mass Ejection Flare!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects(clickableTargets, false);
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj.userData.planetIndex !== undefined) {
        const entry = planetEntries[obj.userData.planetIndex];
        entry.resonance = 1.0;
        ctx.toast(`Orbital Harmonic Pulse: ${entry.def.name}`);
        return;
      }
    }
    triggerSolarFlare('Solar Corona Flare Triggered!');
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    const safeDt = Math.min(dt, 0.05);

    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    const p = PRESETS[activePreset];
    const blend = 1.0 - Math.exp(-safeDt * 3.0);
    shared.uSunCore.value.lerp(p.sunCore, blend);
    shared.uSunMid.value.lerp(p.sunMid, blend);
    shared.uCoronaColor.value.lerp(p.coronaColor, blend);
    shared.uRingGold.value.lerp(p.ringGold, blend);
    shared.uRingCyan.value.lerp(p.ringCyan, blend);
    shared.uHoloMix.value += (p.holoMix - shared.uHoloMix.value) * blend;
    shared.uEclipseMix.value += (p.eclipseMix - shared.uEclipseMix.value) * blend;
    shared.uWakeBoost.value += (p.wakeBoost - shared.uWakeBoost.value) * blend;
    currentSpeedMult += (p.speedMult - currentSpeedMult) * blend;

    brassMat.color.lerp(p.brassMetal, blend);
    brassMat.opacity += ((1.0 - p.holoMix * 0.72) - brassMat.opacity) * blend;

    // Advance solar flare shockwave outward across all 8 orbits
    if (flareStrength > 0.001) {
      flareProgress += safeDt * 18.5;
      flareStrength = Math.max(0.0, 1.0 - (flareProgress - 2.8) / 38.0);
      shared.uFlareWave.value = flareProgress;
      shared.uFlareStrength.value = flareStrength;
    }

    // Update planetary orbits, axial spins, moons & harmonic resonances
    const orbitDt = safeDt * 0.34 * currentSpeedMult;
    for (let i = 0; i < planetEntries.length; i++) {
      const entry = planetEntries[i];
      entry.angle = (entry.angle + orbitDt * entry.def.speed) % (Math.PI * 2.0);
      entry.orbitPivot.rotation.y = entry.angle;
      entry.orbitUniforms.uPlanetAngle.value = entry.angle;
      entry.pMesh.rotation.y += safeDt * 0.85;

      if (flareStrength > 0.1 && Math.abs(entry.def.orbitR - flareProgress) < 1.1) {
        entry.resonance = Math.max(entry.resonance, flareStrength * 0.75);
      }
      entry.resonance = Math.max(0.0, entry.resonance - safeDt * 0.9);
      entry.orbitUniforms.uResonance.value = entry.resonance;

      for (let m = 0; m < entry.moonPivots.length; m++) {
        entry.moonPivots[m].pivot.rotation.y += safeDt * entry.moonPivots[m].speed * currentSpeedMult;
      }
    }

    // Rotate asteroid belt & counter-rotate brass clockwork gears
    asteroidBelt.rotation.y += orbitDt * 0.52;
    gearRings[0].rotation.y += orbitDt * 0.9;
    gearRings[1].rotation.y -= orbitDt * 0.6;
    gearRings[2].rotation.y += orbitDt * 0.35;

    bloom.strength = 0.44 + flareStrength * 0.22 + shared.uEclipseMix.value * 0.08;
    shared.uTime.value = elapsed;
  });
}
