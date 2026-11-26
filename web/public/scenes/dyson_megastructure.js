import * as THREE from 'three';

export const meta = {
  title: 'Dyson Swarm Megastructure',
  category: 'Space & Shaders',
  author: 'Wallrus Core',
  description:
    'Colossal counter-rotating Dyson Ringworld encircling a blazing O-type shader star with instanced hexagonal solar mirrors, glowing city-vein superstructures, polar energy beams, and cargo light-ships.',
  controls: [
    { key: '1', label: 'O-Type Blue Star' },
    { key: '2', label: 'Red Dwarf Harvest' },
    { key: '3', label: 'Golden Singularity' },
    { key: '4', label: 'Kardashev Overdrive' },
    { key: 'Space', label: 'Collector Beam Firing' },
  ],
};

const PRESETS = [
  {
    name: 'O-Type Blue Star',
    starCore: new THREE.Color('#f0f9ff'),
    starMid: new THREE.Color('#38bdf8'),
    corona: new THREE.Color('#0284c7'),
    beamColor: new THREE.Color('#67e8f9'),
    circuitColor: new THREE.Color('#38bdf8'),
    cityColor: new THREE.Color('#fbbf24'),
    mirrorTint: new THREE.Color('#bae6fd'),
    spinSpeed: 1.0,
    beamIdle: 0.42,
  },
  {
    name: 'Red Dwarf Harvest',
    starCore: new THREE.Color('#ffedd5'),
    starMid: new THREE.Color('#ea580c'),
    corona: new THREE.Color('#991b1b'),
    beamColor: new THREE.Color('#fb923c'),
    circuitColor: new THREE.Color('#f97316'),
    cityColor: new THREE.Color('#fde047'),
    mirrorTint: new THREE.Color('#fed7aa'),
    spinSpeed: 0.78,
    beamIdle: 0.38,
  },
  {
    name: 'Golden Singularity',
    starCore: new THREE.Color('#fefce8'),
    starMid: new THREE.Color('#eab308'),
    corona: new THREE.Color('#b45309'),
    beamColor: new THREE.Color('#fde047'),
    circuitColor: new THREE.Color('#34d399'),
    cityColor: new THREE.Color('#fef08a'),
    mirrorTint: new THREE.Color('#fef08a'),
    spinSpeed: 1.08,
    beamIdle: 0.48,
  },
  {
    name: 'Kardashev Overdrive',
    starCore: new THREE.Color('#fdf4ff'),
    starMid: new THREE.Color('#c026d3'),
    corona: new THREE.Color('#4f46e5'),
    beamColor: new THREE.Color('#e879f9'),
    circuitColor: new THREE.Color('#22d3ee'),
    cityColor: new THREE.Color('#f472b6'),
    mirrorTint: new THREE.Color('#f5d0fe'),
    spinSpeed: 1.85,
    beamIdle: 0.88,
  },
];

const RING_CONFIGS = [
  { radius: 9.4, height: 1.05, tiltX: 0.32, tiltZ: -0.22, speed: 0.24, hexCount: 140 },
  { radius: 13.2, height: 1.35, tiltX: -0.44, tiltZ: 0.28, speed: -0.17, hexCount: 180 },
  { radius: 17.2, height: 1.65, tiltX: 0.21, tiltZ: 0.48, speed: 0.12, hexCount: 220 },
  { radius: 21.6, height: 1.95, tiltX: -0.16, tiltZ: -0.35, speed: -0.085, hexCount: 260 },
];

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.05;
  camera.position.set(0.0, 9.8, 33.5);
  controls.target.set(0.0, 0.0, 0.0);
  controls.minDistance = 10.0;
  controls.maxDistance = 62.0;

  const bloom = ctx.enableBloom({
    strength: 0.46,
    radius: 0.46,
    threshold: 0.71,
  });

  const shared = {
    uTime: { value: 0.0 },
    uStarCore: { value: PRESETS[0].starCore.clone() },
    uStarMid: { value: PRESETS[0].starMid.clone() },
    uCorona: { value: PRESETS[0].corona.clone() },
    uBeamColor: { value: PRESETS[0].beamColor.clone() },
    uCircuitColor: { value: PRESETS[0].circuitColor.clone() },
    uCityColor: { value: PRESETS[0].cityColor.clone() },
    uBeamPower: { value: PRESETS[0].beamIdle },
    uDischargePhase: { value: -2.0 },
    uDischargeAmp: { value: 0.0 },
  };

  // --- 1. Deep Cosmic Backdrop & Starfield ---
  const skyGeo = new THREE.SphereGeometry(135.0, 40, 28);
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
      uniform vec3 uCorona;

      void main() {
        vec3 d = normalize(vDir);
        float band = exp(-abs(d.y * 2.2 - d.x * 0.6) * 3.0);
        vec3 bg = vec3(0.01, 0.015, 0.03) + uCorona * band * 0.12;
        gl_FragColor = vec4(bg, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const STAR_COUNT = 2500;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const r = 68.0 + Math.random() * 55.0;
    const th = Math.random() * Math.PI * 2.0;
    const ph = Math.acos(2.0 * Math.random() - 1.0);
    starPos[i * 3 + 0] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: '#dbeafe',
        size: 0.36,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    )
  );

  // Central Star Lighting for Instanced Mirrors & Relays
  const starLight = new THREE.PointLight('#bae6fd', 4.5, 85.0, 1.15);
  scene.add(starLight);
  scene.add(new THREE.HemisphereLight('#38bdf8', '#0f172a', 0.42));

  const clickableMeshes = [];

  // --- 2. Blinding O-Type Shader Star & Corona ---
  const starSphereGeo = new THREE.SphereGeometry(3.35, 64, 48);
  const starSphereMat = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vObj;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vObj = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vObj;
      varying vec3 vN;
      varying vec3 vV;

      uniform float uTime;
      uniform vec3 uStarCore;
      uniform vec3 uStarMid;
      uniform vec3 uCorona;
      uniform float uBeamPower;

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
        for (int i = 0; i < 5; i++) {
          s += a * vnoise(p);
          p = p * 2.07 + vec3(6.1, 3.4, 9.2);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        float plasma = fbm(vObj * 5.8 + vec3(uTime * 0.18, -uTime * 0.14, uTime * 0.11));
        float arcs = fbm(vObj * 12.5 - vec3(uTime * 0.32));
        float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 2.4);

        vec3 col = mix(uStarMid, uStarCore, smoothstep(0.22, 0.78, plasma * 0.7 + arcs * 0.35));
        col += uCorona * rim * 1.15;
        col *= (1.12 + uBeamPower * 0.32);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const starMesh = new THREE.Mesh(starSphereGeo, starSphereMat);
  scene.add(starMesh);
  clickableMeshes.push(starMesh);

  const coronaShell = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: shared,
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        void main() {
          vP = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        uniform float uTime;
        uniform vec3 uStarMid;
        uniform vec3 uCorona;
        uniform float uBeamPower;

        void main() {
          float rim = clamp(dot(-normalize(vN), normalize(vV)), 0.0, 1.0);
          float flares = 0.7 + 0.3 * sin(atan(vP.z, vP.x) * 8.0 - uTime * 1.4) * cos(vP.y * 7.0 + uTime);
          float glow = pow(rim, 3.0) * flares * (0.65 + uBeamPower * 0.55);
          vec3 col = mix(uCorona, uStarMid, rim * 0.65);
          gl_FragColor = vec4(col * glow, glow);
        }
      `,
    })
  );
  scene.add(coronaShell);

  // --- 3. 4 Tilted Gimbaled Megastructure Rings + Hexagonal Collector Mirrors ---
  const ringHullMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;

      uniform float uTime;
      uniform vec3 uStarMid;
      uniform vec3 uCircuitColor;
      uniform vec3 uCityColor;
      uniform float uBeamPower;
      uniform float uDischargePhase;
      uniform float uDischargeAmp;

      float hash2(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 toStar = normalize(-vWorldPos);
        float innerFace = clamp(dot(n, toStar), 0.0, 1.0);
        float outerFace = clamp(dot(n, -toStar), 0.0, 1.0);

        // Segmented megastructure armour gaps
        float sector = fract(vUv.x * 24.0);
        float gap = smoothstep(0.03, 0.06, sector) * (1.0 - smoothstep(0.94, 0.97, sector));
        if (gap < 0.15 && abs(vUv.y - 0.5) < 0.28) discard;

        // Dark titanium-obsidian hull
        vec3 hull = vec3(0.045, 0.055, 0.078) + uStarMid * innerFace * 0.42;

        // Procedural city-light districts & glowing power circuit veins on outer/edge faces
        vec2 gridUv = vec2(vUv.x * 220.0, vUv.y * 16.0);
        vec2 cell = floor(gridUv);
        vec2 local = fract(gridUv);
        float rnd = hash2(cell);

        float circuitLineX = smoothstep(0.88, 0.98, abs(sin(vUv.y * 25.1327)));
        float circuitLineY = smoothstep(0.92, 0.99, abs(sin(vUv.x * 150.796))) * step(0.4, rnd);
        float pulseFlow = 0.55 + 0.45 * sin(vUv.x * 37.699 - uTime * 3.2);
        float circuits = clamp(circuitLineX * 0.65 + circuitLineY, 0.0, 1.0) * pulseFlow;

        float cityMask = step(0.58, rnd) * step(0.18, local.x) * step(0.22, local.y);
        float habitatBand = smoothstep(0.15, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 0.85, vUv.y));

        // Ring-wide click/flare discharge wave
        float ringR = length(vWorldPos.xz);
        float discharge = exp(-pow((ringR - uDischargePhase) * 0.45, 2.0)) * uDischargeAmp;

        vec3 emissive = uCircuitColor * circuits * (0.45 + uBeamPower * 0.65);
        emissive += uCityColor * cityMask * habitatBand * (0.45 + 0.55 * outerFace) * 0.85;
        emissive += mix(uCircuitColor, vec3(1.0), 0.5) * discharge * 1.35;

        // Inner collector glow facing star
        emissive += uStarMid * innerFace * step(0.5, sin(vUv.x * 300.0)) * 0.22;

        gl_FragColor = vec4(hull + emissive, 1.0);
      }
    `,
  });

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: PRESETS[0].mirrorTint.clone(),
    emissive: new THREE.Color('#0c4a6e'),
    emissiveIntensity: 0.45,
    metalness: 0.92,
    roughness: 0.14,
  });

  // Beveled hexagonal solar collector mirror tile
  const hexGeo = new THREE.CylinderGeometry(0.44, 0.48, 0.07, 6);
  hexGeo.rotateX(Math.PI * 0.5);

  const ringGroups = [];
  const beamEmitterNodes = [];

  for (let rIdx = 0; rIdx < RING_CONFIGS.length; rIdx++) {
    const cfg = RING_CONFIGS[rIdx];
    const gimbal = new THREE.Group();
    gimbal.rotation.x = cfg.tiltX;
    gimbal.rotation.z = cfg.tiltZ;
    scene.add(gimbal);

    const spinner = new THREE.Group();
    gimbal.add(spinner);

    // Primary open-ended superstructure cylinder band + structural rims
    const bandGeo = new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.height, 128, 1, true);
    const bandMesh = new THREE.Mesh(bandGeo, ringHullMat);
    spinner.add(bandMesh);
    clickableMeshes.push(bandMesh);

    const upperTruss = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius + 0.08, 0.06, 8, 128),
      mirrorMat
    );
    upperTruss.rotation.x = Math.PI * 0.5;
    upperTruss.position.y = cfg.height * 0.52;
    spinner.add(upperTruss);

    const lowerTruss = upperTruss.clone();
    lowerTruss.position.y = -cfg.height * 0.52;
    spinner.add(lowerTruss);

    // InstancedMesh Hexagonal Solar Collector Mirrors lining the inner ring
    const hexInst = new THREE.InstancedMesh(hexGeo, mirrorMat, cfg.hexCount);
    const dummy = new THREE.Object3D();
    const cTemp = new THREE.Color();

    for (let h = 0; h < cfg.hexCount; h++) {
      const ang = (h / cfg.hexCount) * Math.PI * 2.0;
      // Stagger into two honeycomb rows along the inner face of the ring
      const rowOffset = (h % 2 === 0 ? -0.26 : 0.26) * cfg.height;
      const rInner = cfg.radius - 0.18;
      dummy.position.set(Math.cos(ang) * rInner, rowOffset, Math.sin(ang) * rInner);
      dummy.lookAt(0.0, 0.0, 0.0);
      dummy.updateMatrix();
      hexInst.setMatrixAt(h, dummy.matrix);

      const glint = 0.72 + 0.28 * Math.abs(noise.noise2D(h * 0.35, rIdx * 2.1));
      cTemp.setRGB(glint * 0.85, glint * 0.95, glint);
      hexInst.setColorAt(h, cTemp);
    }
    hexInst.instanceMatrix.needsUpdate = true;
    if (hexInst.instanceColor) hexInst.instanceColor.needsUpdate = true;
    spinner.add(hexInst);

    // Attach 4 dynamic collector emitter anchors per ring for volumetric power beams
    for (let b = 0; b < 4; b++) {
      const anchor = new THREE.Object3D();
      const bAng = (b / 4) * Math.PI * 2.0 + rIdx * 0.4;
      anchor.position.set(Math.cos(bAng) * cfg.radius, 0.0, Math.sin(bAng) * cfg.radius);
      spinner.add(anchor);
      beamEmitterNodes.push({ anchor, poleSign: b % 2 === 0 ? 1 : -1, phase: b * 1.57 + rIdx });
    }

    ringGroups.push({ spinner, speed: cfg.speed });
  }

  // --- 4. Twin Polar Dyson Relays & Volumetric Energy Transfer Beams ---
  const RELAY_Y = 12.2;
  const relayPositions = [
    new THREE.Vector3(0.0, RELAY_Y, 0.0),
    new THREE.Vector3(0.0, -RELAY_Y, 0.0),
  ];

  const relayRings = [];
  for (let p = 0; p < 2; p++) {
    const signY = p === 0 ? 1.0 : -1.0;
    const relayGroup = new THREE.Group();
    relayGroup.position.copy(relayPositions[p]);
    scene.add(relayGroup);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.2, 6), mirrorMat);
    spire.rotation.x = signY > 0.0 ? Math.PI : 0.0;
    relayGroup.add(spire);

    const containment = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.08, 10, 48), mirrorMat);
    containment.rotation.x = Math.PI * 0.5;
    relayGroup.add(containment);
    relayRings.push(containment);
  }

  // Unit-height beam geometry oriented from Y=0 to Y=1 for fast endpoint stretching
  const unitBeamGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.0, 14, 1, true);
  unitBeamGeo.translate(0.0, 0.5, 0.0);

  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;

      uniform float uTime;
      uniform vec3 uBeamColor;
      uniform vec3 uStarCore;
      uniform float uBeamPower;

      void main() {
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.55);
        float packet = 0.55 + 0.45 * sin(vUv.y * 22.0 - uTime * 9.5);
        float ends = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float intensity = core * packet * ends * uBeamPower * 1.15;
        vec3 col = mix(uBeamColor, uStarCore, core * 0.6);
        gl_FragColor = vec4(col * intensity, intensity);
      }
    `,
  });

  const transferBeams = beamEmitterNodes.map((node) => {
    const mesh = new THREE.Mesh(unitBeamGeo, beamMat);
    scene.add(mesh);
    return { mesh, node };
  });

  // Axial Interstellar Super-Beams shooting out from the North & South Polar Relays
  const axialGeo = new THREE.CylinderGeometry(0.55, 0.18, 26.0, 20, 1, true);
  axialGeo.translate(0.0, 13.0, 0.0);
  const northAxial = new THREE.Mesh(axialGeo, beamMat);
  northAxial.position.y = RELAY_Y;
  const southAxial = new THREE.Mesh(axialGeo, beamMat);
  southAxial.position.y = -RELAY_Y;
  southAxial.rotation.z = Math.PI;
  scene.add(northAxial, southAxial);

  // --- 5. Passing Cargo Light-Ships Fleet (InstancedMesh) ---
  const SHIP_COUNT = 64;
  const shipGeo = new THREE.OctahedronGeometry(0.16, 0);
  shipGeo.scale(0.65, 0.45, 2.8);
  const shipMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
  const shipFleet = new THREE.InstancedMesh(shipGeo, shipMat, SHIP_COUNT);
  const shipData = [];
  for (let s = 0; s < SHIP_COUNT; s++) {
    shipData.push({
      radius: 7.4 + Math.random() * 16.5,
      angle: Math.random() * Math.PI * 2.0,
      speed: (0.22 + Math.random() * 0.35) * (s % 2 === 0 ? 1.0 : -1.0),
      inclination: (Math.random() - 0.5) * 0.75,
      ascNode: Math.random() * Math.PI * 2.0,
    });
  }
  scene.add(shipFleet);

  // --- Controls, Clicks & Tick ---
  let activePreset = 0;
  let currentSpinMult = 1.0;
  let firingSurge = 0.0;
  let dischargeProgress = -2.0;
  let dischargeAmp = 0.0;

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
      firingSurge = 1.0;
      dischargeProgress = 4.0;
      dischargeAmp = 0.85;
      ctx.toast('Collector Beam Array Firing!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects(clickableMeshes, false);
    dischargeProgress = 3.5;
    dischargeAmp = 1.0;
    firingSurge = Math.max(firingSurge, 0.75);
    if (hits.length > 0) {
      ctx.toast('Megastructure Ring Discharge Pulse!');
    } else {
      ctx.toast('Dyson Swarm Harmonic Surge!');
    }
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;

  const tmpStart = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0.0, 1.0, 0.0);
  const shipDummy = new THREE.Object3D();
  const shipNextPos = new THREE.Vector3();

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    const safeDt = Math.min(dt, 0.05);

    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    const p = PRESETS[activePreset];
    const blend = 1.0 - Math.exp(-safeDt * 2.8);
    shared.uStarCore.value.lerp(p.starCore, blend);
    shared.uStarMid.value.lerp(p.starMid, blend);
    shared.uCorona.value.lerp(p.corona, blend);
    shared.uBeamColor.value.lerp(p.beamColor, blend);
    shared.uCircuitColor.value.lerp(p.circuitColor, blend);
    shared.uCityColor.value.lerp(p.cityColor, blend);
    mirrorMat.color.lerp(p.mirrorTint, blend);
    starLight.color.lerp(p.starCore, blend);
    currentSpinMult += (p.spinSpeed - currentSpinMult) * blend;

    firingSurge = Math.max(0.0, firingSurge - safeDt * 0.52);
    shared.uBeamPower.value = Math.min(1.35, p.beamIdle + firingSurge * 0.9);

    if (dischargeAmp > 0.001) {
      dischargeProgress += safeDt * 16.5;
      dischargeAmp = Math.max(0.0, 1.0 - (dischargeProgress - 3.5) / 23.0);
      shared.uDischargePhase.value = dischargeProgress;
      shared.uDischargeAmp.value = dischargeAmp;
    }

    // Counter-rotate the 4 Dyson megastructure rings
    for (let i = 0; i < ringGroups.length; i++) {
      ringGroups[i].spinner.rotation.y += safeDt * ringGroups[i].speed * currentSpinMult;
    }
    relayRings[0].rotation.z += safeDt * 1.4;
    relayRings[1].rotation.z -= safeDt * 1.4;

    // Update volumetric energy transfer beams from rotating ring collectors to polar relays
    scene.updateMatrixWorld(false);
    for (let i = 0; i < transferBeams.length; i++) {
      const { mesh, node } = transferBeams[i];
      node.anchor.getWorldPosition(tmpStart);
      const targetPole = node.poleSign > 0 ? relayPositions[0] : relayPositions[1];
      tmpDir.subVectors(targetPole, tmpStart);
      const dist = tmpDir.length();
      mesh.position.copy(tmpStart);
      mesh.quaternion.setFromUnitVectors(upVec, tmpDir.normalize());
      const pulseWidth = 0.75 + 0.35 * Math.sin(elapsed * 3.2 + node.phase) + firingSurge * 0.65;
      mesh.scale.set(pulseWidth, dist, pulseWidth);
    }

    // Update orbital cargo light-ships
    for (let s = 0; s < SHIP_COUNT; s++) {
      const sd = shipData[s];
      sd.angle += safeDt * sd.speed * currentSpinMult;
      evalShipOrbit(sd, sd.angle, shipDummy.position);
      evalShipOrbit(sd, sd.angle + 0.04 * Math.sign(sd.speed), shipNextPos);
      shipDummy.lookAt(shipNextPos);
      shipDummy.updateMatrix();
      shipFleet.setMatrixAt(s, shipDummy.matrix);
    }
    shipFleet.instanceMatrix.needsUpdate = true;

    bloom.strength = 0.46 + firingSurge * 0.22 + dischargeAmp * 0.1;
    shared.uTime.value = elapsed;
  });
}

function evalShipOrbit(sd, ang, out) {
  const x = Math.cos(ang) * sd.radius;
  const z = Math.sin(ang) * sd.radius;
  const y = Math.sin(ang + sd.ascNode) * sd.radius * sd.inclination;
  out.set(x, y, z);
}
