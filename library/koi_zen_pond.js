import * as THREE from 'three';

export const meta = {
  title: 'Koi Zen Pond',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Tranquil Japanese Zen pond with smooth river pebbles, mossy stepping stones, lotus blossoms, warm floating lanterns, and twenty procedural Koi swimming beneath an interactive ripple surface.',
  controls: [
    { key: '1', label: 'Lantern Dusk' },
    { key: '2', label: 'Sunlit Jade' },
    { key: '3', label: 'Moonlit Silver' },
    { key: '4', label: 'Autumn Maple' },
    { key: 'Space', label: 'Feed Koi & Ripple' },
  ],
};

const PRESETS = {
  dusk: {
    name: 'Lantern Dusk',
    bgColor: new THREE.Color(0x0c1622),
    fogColor: new THREE.Color(0x101d2b),
    fogDensity: 0.018,
    waterDeep: new THREE.Color(0x09242c),
    waterShallow: new THREE.Color(0x164a52),
    skyReflect: new THREE.Color(0x3b5878),
    sunColor: new THREE.Color(0xffb273),
    sunIntensity: 1.85,
    sunPos: new THREE.Vector3(-14, 16, -10),
    hemiSky: new THREE.Color(0x6c8cb5),
    hemiGround: new THREE.Color(0x1a2621),
    hemiIntensity: 1.05,
    lanternGlow: 2.8,
    lanternColor: new THREE.Color(0xff9e44),
    particleColor: new THREE.Color(0xffcf6e),
    exposure: 1.06,
  },
  jade: {
    name: 'Sunlit Jade',
    bgColor: new THREE.Color(0x132826),
    fogColor: new THREE.Color(0x1c3834),
    fogDensity: 0.014,
    waterDeep: new THREE.Color(0x0d3b38),
    waterShallow: new THREE.Color(0x1f7268),
    skyReflect: new THREE.Color(0x88c9d4),
    sunColor: new THREE.Color(0xfff4d8),
    sunIntensity: 2.85,
    sunPos: new THREE.Vector3(12, 22, 10),
    hemiSky: new THREE.Color(0xa7e2eb),
    hemiGround: new THREE.Color(0x243b2c),
    hemiIntensity: 1.35,
    lanternGlow: 0.45,
    lanternColor: new THREE.Color(0xffd296),
    particleColor: new THREE.Color(0xd9f99d),
    exposure: 1.0,
  },
  moonlit: {
    name: 'Moonlit Silver',
    bgColor: new THREE.Color(0x060d1a),
    fogColor: new THREE.Color(0x091426),
    fogDensity: 0.019,
    waterDeep: new THREE.Color(0x061528),
    waterShallow: new THREE.Color(0x123252),
    skyReflect: new THREE.Color(0x6488b8),
    sunColor: new THREE.Color(0xb4d4ff),
    sunIntensity: 1.65,
    sunPos: new THREE.Vector3(10, 19, -12),
    hemiSky: new THREE.Color(0x5276a8),
    hemiGround: new THREE.Color(0x0b1522),
    hemiIntensity: 0.95,
    lanternGlow: 2.35,
    lanternColor: new THREE.Color(0xffb36b),
    particleColor: new THREE.Color(0x93c5fd),
    exposure: 1.08,
  },
  autumn: {
    name: 'Autumn Maple',
    bgColor: new THREE.Color(0x1a1216),
    fogColor: new THREE.Color(0x26191e),
    fogDensity: 0.016,
    waterDeep: new THREE.Color(0x162426),
    waterShallow: new THREE.Color(0x2b4d49),
    skyReflect: new THREE.Color(0xc27b66),
    sunColor: new THREE.Color(0xff985a),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(-16, 15, 8),
    hemiSky: new THREE.Color(0xe09f7d),
    hemiGround: new THREE.Color(0x2b1d19),
    hemiIntensity: 1.15,
    lanternGlow: 2.2,
    lanternColor: new THREE.Color(0xff8c38),
    particleColor: new THREE.Color(0xf97316),
    exposure: 1.04,
  },
};

function createKoiGeometry() {
  const segLen = 26;
  const segRad = 14;
  const positions = [];
  const normals = [];
  const uvs = [];
  const bodyT = [];
  const indices = [];

  for (let i = 0; i <= segLen; i++) {
    const t = i / segLen; // 0 = snout, 1 = tail tip
    const z = (0.5 - t) * 1.55;
    let rx = 0.0;
    let ry = 0.0;
    if (t < 0.75) {
      const bt = t / 0.75;
      const profile = Math.sin(Math.pow(bt, 0.58) * Math.PI);
      rx = 0.21 * profile + 0.024 * (1.0 - bt);
      ry = 0.24 * profile + 0.028 * (1.0 - bt);
    } else {
      // Bilobed graceful caudal tail fin
      const ft = (t - 0.75) / 0.25;
      rx = 0.022 * (1.0 - ft * 0.7);
      ry = 0.045 + Math.sin(ft * Math.PI * 0.92) * 0.26;
    }

    for (let j = 0; j <= segRad; j++) {
      const u = j / segRad;
      const ang = u * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      let x = ca * rx;
      let y = sa * ry;
      if (t >= 0.75) {
        const ft = (t - 0.75) / 0.25;
        const notch = Math.exp(-Math.pow(sa * 3.2, 2.0)) * ft * 0.14;
        positions.push(x, y, z + notch);
      } else {
        // Dorsal ridge subtly taller
        if (sa > 0.2) y += Math.pow(sa - 0.2, 2.0) * 0.06 * Math.sin(t * Math.PI);
        positions.push(x, y, z);
      }
      const nx = ca / Math.max(0.02, rx);
      const ny = sa / Math.max(0.02, ry);
      const nl = Math.hypot(nx, ny) || 1.0;
      normals.push(nx / nl, ny / nl, 0.0);
      uvs.push(u, t);
      bodyT.push(t);
    }
  }

  const ring = segRad + 1;
  for (let i = 0; i < segLen; i++) {
    for (let j = 0; j < segRad; j++) {
      const a = i * ring + j;
      const b = a + ring;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }

  // Swept pectoral fins (left & right)
  for (const side of [-1, 1]) {
    const baseIdx = positions.length / 3;
    const finPts = [
      [side * 0.14, -0.06, 0.36, 0.26],
      [side * 0.44, -0.11, 0.16, 0.38],
      [side * 0.36, -0.10, -0.04, 0.46],
      [side * 0.12, -0.07, 0.14, 0.35],
    ];
    for (let k = 0; k < finPts.length; k++) {
      positions.push(finPts[k][0], finPts[k][1], finPts[k][2]);
      normals.push(0.0, 1.0, 0.0);
      uvs.push(k < 2 ? 0.0 : 1.0, finPts[k][3]);
      bodyT.push(finPts[k][3]);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
    indices.push(baseIdx, baseIdx + 2, baseIdx + 1, baseIdx, baseIdx + 3, baseIdx + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aBodyT', new THREE.Float32BufferAttribute(bodyT, 1));
  geo.setIndex(indices);
  return geo;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 46;
  camera.near = 0.2;
  camera.far = 180;
  camera.position.set(0.0, 12.8, 12.6);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, -0.35, -0.6);
  controls.minDistance = 6.0;
  controls.maxDistance = 30.0;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.38,
    radius: 0.45,
    threshold: 0.72,
  });

  let targetPreset = PRESETS.dusk;
  const live = {
    bgColor: targetPreset.bgColor.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    waterDeep: targetPreset.waterDeep.clone(),
    waterShallow: targetPreset.waterShallow.clone(),
    skyReflect: targetPreset.skyReflect.clone(),
    sunColor: targetPreset.sunColor.clone(),
    sunIntensity: targetPreset.sunIntensity,
    sunPos: targetPreset.sunPos.clone(),
    hemiSky: targetPreset.hemiSky.clone(),
    hemiGround: targetPreset.hemiGround.clone(),
    hemiIntensity: targetPreset.hemiIntensity,
    lanternGlow: targetPreset.lanternGlow,
    lanternColor: targetPreset.lanternColor.clone(),
    particleColor: targetPreset.particleColor.clone(),
    exposure: targetPreset.exposure,
  };

  scene.background = live.bgColor.clone();
  scene.fog = new THREE.FogExp2(live.fogColor.getHex(), live.fogDensity);
  renderer.toneMappingExposure = live.exposure;

  // --- Lighting ---
  const sunLight = new THREE.DirectionalLight(live.sunColor.getHex(), live.sunIntensity);
  sunLight.position.copy(live.sunPos);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    live.hemiSky.getHex(),
    live.hemiGround.getHex(),
    live.hemiIntensity
  );
  scene.add(hemiLight);

  // --- Sculpted Pond Basin ---
  const basinGeo = new THREE.PlaneGeometry(42, 42, 110, 110);
  basinGeo.rotateX(-Math.PI / 2);
  const bPos = basinGeo.attributes.position;
  const bCol = new Float32Array(bPos.count * 3);
  const cSand = new THREE.Color(0x28302c);
  const cDeepMud = new THREE.Color(0x121b1d);
  const cMossRim = new THREE.Color(0x2a452d);
  const tmpCol = new THREE.Color();

  function basinHeight(x, z) {
    const r = Math.hypot(x * 0.88, z * 1.04);
    const rimNoise = noise.fbm2D(x * 0.14, z * 0.14, 4) * 1.65;
    const d = r + rimNoise;
    const rim = THREE.MathUtils.smoothstep(d, 7.6, 12.2);
    const bedRipple = noise.fbm2D(x * 0.35 + 4.1, z * 0.35 - 2.3, 3) * 0.24;
    return -1.75 + rim * 2.55 + bedRipple;
  }

  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const z = bPos.getZ(i);
    const y = basinHeight(x, z);
    bPos.setY(i, y);
    const t = THREE.MathUtils.clamp((y + 1.8) / 2.4, 0, 1);
    tmpCol.copy(cDeepMud).lerp(cSand, Math.min(1, t * 1.6));
    if (y > -0.15) tmpCol.lerp(cMossRim, THREE.MathUtils.smoothstep(y, -0.15, 0.55));
    bCol[i * 3] = tmpCol.r;
    bCol[i * 3 + 1] = tmpCol.g;
    bCol[i * 3 + 2] = tmpCol.b;
  }
  basinGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  basinGeo.computeVertexNormals();
  const basinMesh = new THREE.Mesh(
    basinGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 })
  );
  scene.add(basinMesh);

  // --- Smooth River Pebbles (InstancedMesh) ---
  const pebbleCount = 240;
  const pebbleGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const pebbleMat = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.08 });
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const dummy = new THREE.Object3D();
  const pebblePalette = [
    new THREE.Color(0x3a4448),
    new THREE.Color(0x525b56),
    new THREE.Color(0x6b5c4c),
    new THREE.Color(0x2d3c38),
    new THREE.Color(0x7c7b74),
  ];
  for (let i = 0; i < pebbleCount; i++) {
    const ang = i * 2.39996;
    const rad = Math.sqrt((i + 0.5) / pebbleCount) * 9.2;
    const px = Math.cos(ang) * rad + noise.noise2D(i * 0.7, 1.3) * 0.8;
    const pz = Math.sin(ang) * rad * 0.88 + noise.noise2D(2.1, i * 0.7) * 0.8;
    const py = basinHeight(px, pz) + 0.05;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(
      noise.noise2D(i, 0.2) * 0.35,
      ang,
      noise.noise2D(0.4, i) * 0.35
    );
    const sx = 0.65 + (i % 7) * 0.14;
    const sz = 0.6 + ((i * 3) % 5) * 0.15;
    dummy.scale.set(sx, 0.34 + (i % 4) * 0.06, sz);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    pebbles.setColorAt(i, pebblePalette[i % pebblePalette.length]);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
  scene.add(pebbles);

  // --- Mossy Stepping Stones & Garden Boulders (Obstacles for Koi) ---
  const rockObstacles = [
    { x: -3.2, z: -1.8, r: 1.35, h: 0.38 },
    { x: -1.2, z: -3.1, r: 1.05, h: 0.28 },
    { x: 3.6, z: 1.9, r: 1.45, h: 0.42 },
    { x: -5.8, z: 2.8, r: 1.65, h: 0.65 },
    { x: 5.6, z: -2.9, r: 1.75, h: 0.72 },
  ];

  for (let rIdx = 0; rIdx < rockObstacles.length; rIdx++) {
    const rk = rockObstacles[rIdx];
    const rGeo = new THREE.DodecahedronGeometry(rk.r, 2);
    const rp = rGeo.attributes.position;
    const rc = new Float32Array(rp.count * 3);
    const stoneDark = new THREE.Color(0x2d3538);
    const mossGreen = new THREE.Color(0x3f6a38);
    for (let i = 0; i < rp.count; i++) {
      let vx = rp.getX(i);
      let vy = rp.getY(i);
      let vz = rp.getZ(i);
      const n = noise.fbm2D(vx * 1.2 + rIdx * 3.1, vz * 1.2 - rIdx * 1.7, 3);
      vx *= 1.0 + n * 0.25;
      vz *= 1.0 + n * 0.25;
      vy *= 0.46;
      if (vy > 0.12) vy = 0.12 + (vy - 0.12) * 0.45; // Flat stepping-stone top
      rp.setXYZ(i, vx, vy, vz);
      const mossAmt = THREE.MathUtils.smoothstep(vy + n * 0.15, 0.04, 0.22);
      tmpCol.copy(stoneDark).lerp(mossGreen, mossAmt * 0.85);
      rc[i * 3] = tmpCol.r;
      rc[i * 3 + 1] = tmpCol.g;
      rc[i * 3 + 2] = tmpCol.b;
    }
    rGeo.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    rGeo.computeVertexNormals();
    const rockMesh = new THREE.Mesh(
      rGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.05 })
    );
    rockMesh.position.set(rk.x, rk.h - 0.18, rk.z);
    scene.add(rockMesh);
  }

  // --- Notched Lily Pads & Pink Lotus Blossoms ---
  const padShape = new THREE.Shape();
  const notchAngle = 0.22;
  padShape.moveTo(0, 0);
  padShape.absarc(0, 0, 0.68, notchAngle, Math.PI * 2.0 - notchAngle, false);
  padShape.closePath();
  const padGeo = new THREE.ShapeGeometry(padShape, 28);
  padGeo.rotateX(-Math.PI / 2);

  const lilyPads = [];
  const padSpots = [
    [-4.2, -0.4, 1.05, true],
    [-3.3, 0.5, 0.82, false],
    [-4.8, 0.6, 0.74, false],
    [2.1, 3.1, 1.12, true],
    [3.1, 3.6, 0.85, false],
    [1.4, 3.8, 0.76, false],
    [2.6, -3.4, 1.0, true],
    [3.5, -2.6, 0.78, false],
    [-1.9, 3.5, 0.92, true],
    [-2.7, 4.1, 0.72, false],
    [4.6, 0.3, 0.88, false],
    [-0.4, -4.2, 0.95, false],
  ];

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x2d6e3e,
    roughness: 0.58,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const petalOuterMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0x4a102a,
    emissiveIntensity: 0.25,
    roughness: 0.42,
  });
  const petalInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfbcfe8,
    emissive: 0x591836,
    emissiveIntensity: 0.22,
    roughness: 0.36,
  });
  const stamenMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });

  for (let i = 0; i < padSpots.length; i++) {
    const [lx, lz, sc, hasLotus] = padSpots[i];
    const grp = new THREE.Group();
    grp.position.set(lx, 0.018, lz);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.scale.setScalar(sc);
    pad.rotation.y = i * 1.85;
    grp.add(pad);

    if (hasLotus) {
      const lotus = new THREE.Group();
      lotus.position.set(0.05, 0.03, 0.02);
      const petalGeo = new THREE.ConeGeometry(0.11, 0.34, 6);
      petalGeo.translate(0, 0.15, 0);
      for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
        const count = ringIdx === 0 ? 8 : 6;
        const tilt = ringIdx === 0 ? 0.88 : 0.48;
        for (let p = 0; p < count; p++) {
          const ang = (p / count) * Math.PI * 2.0 + ringIdx * 0.4;
          const petal = new THREE.Mesh(petalGeo, ringIdx === 0 ? petalOuterMat : petalInnerMat);
          petal.rotation.order = 'YXZ';
          petal.rotation.y = ang;
          petal.rotation.x = tilt;
          petal.scale.set(1.0, 1.0, 0.55);
          lotus.add(petal);
        }
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), stamenMat);
      center.position.y = 0.08;
      lotus.add(center);
      grp.add(lotus);
    }
    scene.add(grp);
    lilyPads.push({ grp, x: lx, z: lz, phase: i * 1.3 });
  }

  // --- Floating Wooden & Washi Paper Lanterns (Tōrō) ---
  const lanterns = [];
  const lanternCoords = [
    [-2.8, 1.9],
    [2.7, -1.1],
    [-0.3, -1.9],
    [1.1, 2.2],
  ];
  const woodFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.82 });
  const washiMat = new THREE.MeshBasicMaterial({ color: 0xffcf86 });

  for (let i = 0; i < lanternCoords.length; i++) {
    const [tx, tz] = lanternCoords[i];
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, 0.02, tz);

    const floatBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.68), woodFrameMat);
    floatBase.position.y = 0.03;
    tGrp.add(floatBase);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.42), washiMat);
    core.position.y = 0.33;
    tGrp.add(core);

    const roofGeo = new THREE.ConeGeometry(0.46, 0.22, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roof = new THREE.Mesh(roofGeo, woodFrameMat);
    roof.position.y = 0.68;
    tGrp.add(roof);

    const ptLight = new THREE.PointLight(0xff9e44, live.lanternGlow, 8.5, 1.6);
    ptLight.position.set(0, 0.38, 0);
    tGrp.add(ptLight);

    scene.add(tGrp);
    lanterns.push({ grp: tGrp, light: ptLight, x: tx, z: tz, phase: i * 1.9 });
  }

  // --- 20 Procedural Swimming Koi Fish with Custom GLSL Pattern & Undulation ---
  const koiBaseGeo = createKoiGeometry();
  const koiList = [];
  const koiCount = 20;

  const koiVertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uSwimPhase;
    uniform float uSwimFreq;
    uniform float uBend;
    attribute float aBodyT;
    varying vec2 vUv;
    varying float vBodyT;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;

    void main() {
      vUv = uv;
      vBodyT = aBodyT;
      vec3 p = position;
      float flex = pow(clamp(aBodyT, 0.0, 1.0), 1.35);
      float wave = sin(uSwimPhase - aBodyT * 5.8) * (0.16 * flex);
      float turnCurve = uBend * (aBodyT - 0.32) * (aBodyT - 0.32) * 0.55;
      p.x += wave + turnCurve;

      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const koiFragmentShader = /* glsl */ `
    uniform float uSeed;
    uniform float uVariant;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uWaterTint;
    varying vec2 vUv;
    varying float vBodyT;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;

    float hash21(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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

    void main() {
      vec3 N = normalize(vWorldNormal);
      vec2 patCoord = vec2(vBodyT * 4.2 + uSeed * 7.3, sin(vUv.x * 6.28318) * 1.4 + uSeed * 3.1);
      float n1 = vnoise(patCoord);
      float n2 = vnoise(patCoord * 2.3 + 4.7);
      float blotch = n1 * 0.7 + n2 * 0.3;

      vec3 ivory = vec3(0.96, 0.94, 0.90);
      vec3 vermilion = vec3(0.92, 0.22, 0.09);
      vec3 sumiBlack = vec3(0.09, 0.10, 0.12);
      vec3 gold = vec3(0.96, 0.72, 0.16);

      vec3 baseCol = ivory;
      if (uVariant < 0.5) {
        // Kohaku (ivory + crisp vermilion patches)
        float redMask = smoothstep(0.46, 0.54, blotch) * (1.0 - smoothstep(0.76, 0.86, vBodyT));
        baseCol = mix(ivory, vermilion, redMask);
      } else if (uVariant < 1.5) {
        // Yamabuki Ogon (lustrous gold-amber)
        baseCol = mix(gold, vec3(1.0, 0.86, 0.42), n2 * 0.55);
      } else {
        // Showa Sanshoku (calico ivory, hi red & sumi ink)
        float redMask = smoothstep(0.44, 0.51, blotch);
        float blkMask = smoothstep(0.62, 0.68, vnoise(patCoord * 1.6 - 2.2));
        baseCol = mix(ivory, vermilion, redMask);
        baseCol = mix(baseCol, sumiBlack, blkMask * (1.0 - smoothstep(0.78, 0.90, vBodyT)));
      }

      // Translucent fins toward tail & tips
      float finMask = smoothstep(0.73, 0.85, vBodyT);
      baseCol = mix(baseCol, ivory, finMask * 0.55);

      float ndl = max(0.0, dot(N, normalize(uSunDir)));
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 H = normalize(normalize(uSunDir) + V);
      float spec = pow(max(0.0, dot(N, H)), 28.0) * 0.35;

      vec3 lit = baseCol * (0.42 + ndl * 0.68) * (vec3(0.55) + uSunColor * 0.55) + uSunColor * spec;
      // Subtle underwater absorption based on depth below y=0
      float submerge = clamp(-vWorldPos.y * 0.55, 0.0, 0.65);
      lit = mix(lit, uWaterTint * 1.35, submerge * 0.42);

      gl_FragColor = vec4(lit, 1.0);
    }
  `;

  for (let i = 0; i < koiCount; i++) {
    const variant = i % 5 === 0 ? 1.0 : i % 3 === 0 ? 2.0 : 0.0;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSwimPhase: { value: i * 1.7 },
        uSwimFreq: { value: 4.8 },
        uBend: { value: 0 },
        uSeed: { value: i * 1.37 + 0.5 },
        uVariant: { value: variant },
        uSunDir: { value: new THREE.Vector3(-0.4, 0.85, -0.3) },
        uSunColor: { value: live.sunColor.clone() },
        uWaterTint: { value: live.waterShallow.clone() },
      },
      vertexShader: koiVertexShader,
      fragmentShader: koiFragmentShader,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(koiBaseGeo, mat);
    const scale = 0.62 + (i % 5) * 0.11;
    mesh.scale.setScalar(scale);

    const ang = (i / koiCount) * Math.PI * 2.0;
    const rad = 2.0 + (i % 6) * 0.85;
    const kx = Math.cos(ang) * rad;
    const kz = Math.sin(ang) * rad * 0.82;
    const depth = -0.32 - (i % 4) * 0.16;
    mesh.position.set(kx, depth, kz);

    scene.add(mesh);
    koiList.push({
      mesh,
      mat,
      x: kx,
      z: kz,
      depth,
      heading: ang + Math.PI * 0.5,
      speed: 0.95 + (i % 4) * 0.16,
      swimPhase: i * 2.1,
      wanderPhase: i * 4.3,
      bend: 0,
    });
  }

  // --- Interactive Water Surface with 8 Analytical Ring-Ripple Uniforms ---
  const MAX_RIPPLES = 8;
  const rippleArray = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99.0, 0));
  let nextRippleIdx = 0;

  function spawnRipple(x, z, strength = 1.0, now = 0.0) {
    rippleArray[nextRippleIdx].set(x, z, now, strength);
    nextRippleIdx = (nextRippleIdx + 1) % MAX_RIPPLES;
  }

  const waterUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: live.waterDeep.clone() },
    uShallowColor: { value: live.waterShallow.clone() },
    uSkyColor: { value: live.skyReflect.clone() },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.8, -0.3).normalize() },
    uSunColor: { value: live.sunColor.clone() },
    uLanternColor: { value: live.lanternColor.clone() },
    uLanternGlow: { value: live.lanternGlow },
    uRipples: { value: rippleArray },
  };

  const waterGeo = new THREE.CircleGeometry(11.6, 96);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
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
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uLanternColor;
      uniform float uLanternGlow;
      uniform vec4 uRipples[8];
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        // Subtle ambient Zen breeze micro-ripples
        float gx = cos(p.x * 3.1 + uTime * 1.4) * 0.018 + cos((p.x + p.y) * 2.2 - uTime * 1.1) * 0.014;
        float gz = sin(p.y * 3.3 - uTime * 1.3) * 0.018 + cos((p.x - p.y) * 2.4 + uTime * 0.9) * 0.014;
        float ringCrest = 0.0;

        for (int i = 0; i < 8; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
            vec2 diff = p - rp.xy;
            float dist = length(diff) + 0.001;
            float radius = age * 2.45;
            float env = exp(-abs(dist - radius) * 2.2) * exp(-age * 0.72) * rp.w;
            float wave = sin((dist - radius) * 14.0);
            float dWave = cos((dist - radius) * 14.0) * 14.0 * env;
            vec2 dir = diff / dist;
            gx += dir.x * dWave * 0.045;
            gz += dir.y * dWave * 0.045;
            ringCrest += max(0.0, wave) * env;
          }
        }

        vec3 N = normalize(vec3(-gx, 1.0, -gz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.4);

        float radial = clamp(length(p) / 10.5, 0.0, 1.0);
        vec3 baseWater = mix(uDeepColor, uShallowColor, 0.35 + 0.45 * (1.0 - radial));
        vec3 refl = mix(baseWater, uSkyColor, clamp(fresnel * 0.88 + 0.12, 0.0, 0.92));

        // Sun / Moon specular glints
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(0.0, dot(N, H)), 90.0) * 0.95;
        refl += uSunColor * spec;

        // Warm shimmering reflections near the 4 floating lanterns
        vec2 l0 = vec2(-2.8, 1.9);
        vec2 l1 = vec2(2.7, -1.1);
        vec2 l2 = vec2(-0.3, -1.9);
        vec2 l3 = vec2(1.1, 2.2);
        float lGlow = exp(-length(p - l0) * 1.15) + exp(-length(p - l1) * 1.15)
                    + exp(-length(p - l2) * 1.15) + exp(-length(p - l3) * 1.15);
        refl += uLanternColor * lGlow * uLanternGlow * (0.11 + length(vec2(gx, gz)) * 1.2);
        refl += vec3(0.75, 0.90, 1.0) * ringCrest * 0.22;

        float edgeFade = 1.0 - smoothstep(9.2, 11.4, length(p));
        float alpha = clamp(0.46 + fresnel * 0.42 + ringCrest * 0.16, 0.0, 0.88) * edgeFade;
        gl_FragColor = vec4(refl, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  scene.add(waterMesh);

  // --- Food Pellets (Spawned on Click & Space) ---
  const pellets = [];
  const pelletGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const pelletMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  function dropFoodCluster(wx, wz, now) {
    spawnRipple(wx, wz, 1.15, now);
    for (let i = 0; i < 6; i++) {
      const ox = wx + (Math.random() - 0.5) * 0.75;
      const oz = wz + (Math.random() - 0.5) * 0.75;
      const m = new THREE.Mesh(pelletGeo, pelletMat);
      m.position.set(ox, 0.02, oz);
      scene.add(m);
      pellets.push({ mesh: m, x: ox, z: oz, life: 7.5 });
    }
  }

  // --- Drifting Fireflies / Blossom Motes ---
  const moteCount = 90;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 18.0;
    motePos[i * 3 + 1] = 0.3 + Math.random() * 4.2;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 18.0;
    moteSeeds[i * 3] = Math.random() * Math.PI * 2.0;
    moteSeeds[i * 3 + 1] = 0.35 + Math.random() * 0.65;
    moteSeeds[i * 3 + 2] = 0.4 + Math.random() * 0.7;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: live.particleColor.getHex(),
    size: 0.13,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // --- Controls & Click Interaction ---
  let elapsedRef = 0;

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObject(waterMesh, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      if (Math.hypot(pt.x, pt.z) < 8.4) {
        dropFoodCluster(pt.x, pt.z, elapsedRef);
        ctx.toast('Dropped Koi Food & Water Ripple');
        return;
      }
    }
    dropFoodCluster((Math.random() - 0.5) * 3.0, (Math.random() - 0.5) * 3.0, elapsedRef);
    ctx.toast('Koi Gathering to Feed');
  });

  function selectPreset(key) {
    targetPreset = PRESETS[key];
    ctx.toast(`Preset: ${targetPreset.name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') selectPreset('dusk');
    else if (key === '2') selectPreset('jade');
    else if (key === '3') selectPreset('moonlit');
    else if (key === '4') selectPreset('autumn');
    else if (key === ' ' || key === 'Space') {
      const rx = (Math.random() - 0.5) * 4.6;
      const rz = (Math.random() - 0.5) * 4.0;
      dropFoodCluster(rx, rz, elapsedRef);
      spawnRipple(-rx * 0.6, -rz * 0.6, 0.85, elapsedRef);
      ctx.toast('Feed Koi & Zen Ripple');
    }
  });

  // --- Parked Camera & Animation Loop ---
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;
  let cursorRippleTimer = 0;
  const cursorRaycaster = new THREE.Raycaster();
  const cursorNdc = new THREE.Vector2();
  const desiredCam = new THREE.Vector3();
  const sunDirNorm = new THREE.Vector3();

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    elapsedRef = elapsed;

    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    // Subtle cursor wake ripples when pointer glides across pond
    cursorRippleTimer -= dt;
    const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
    if (pointerSpeed > 0.016 && cursorRippleTimer <= 0) {
      cursorNdc.set(pointer.nx, pointer.ny);
      cursorRaycaster.setFromCamera(cursorNdc, camera);
      const hits = cursorRaycaster.intersectObject(waterMesh, false);
      if (hits.length > 0 && Math.hypot(hits[0].point.x, hits[0].point.z) < 9.0) {
        spawnRipple(hits[0].point.x, hits[0].point.z, 0.48, elapsed);
        cursorRippleTimer = 0.26;
      }
    }

    // Smooth preset blending
    const blend = 1.0 - Math.exp(-dt * 2.5);
    live.bgColor.lerp(targetPreset.bgColor, blend);
    live.fogColor.lerp(targetPreset.fogColor, blend);
    live.fogDensity += (targetPreset.fogDensity - live.fogDensity) * blend;
    live.waterDeep.lerp(targetPreset.waterDeep, blend);
    live.waterShallow.lerp(targetPreset.waterShallow, blend);
    live.skyReflect.lerp(targetPreset.skyReflect, blend);
    live.sunColor.lerp(targetPreset.sunColor, blend);
    live.sunIntensity += (targetPreset.sunIntensity - live.sunIntensity) * blend;
    live.sunPos.lerp(targetPreset.sunPos, blend);
    live.hemiSky.lerp(targetPreset.hemiSky, blend);
    live.hemiGround.lerp(targetPreset.hemiGround, blend);
    live.hemiIntensity += (targetPreset.hemiIntensity - live.hemiIntensity) * blend;
    live.lanternGlow += (targetPreset.lanternGlow - live.lanternGlow) * blend;
    live.lanternColor.lerp(targetPreset.lanternColor, blend);
    live.particleColor.lerp(targetPreset.particleColor, blend);
    live.exposure += (targetPreset.exposure - live.exposure) * blend;

    renderer.toneMappingExposure = live.exposure;
    scene.background.copy(live.bgColor);
    scene.fog.color.copy(live.fogColor);
    scene.fog.density = live.fogDensity;

    sunLight.color.copy(live.sunColor);
    sunLight.intensity = live.sunIntensity;
    sunLight.position.copy(live.sunPos);
    sunDirNorm.copy(live.sunPos).normalize();

    hemiLight.color.copy(live.hemiSky);
    hemiLight.groundColor.copy(live.hemiGround);
    hemiLight.intensity = live.hemiIntensity;
    moteMat.color.copy(live.particleColor);
    bloom.strength = 0.34 + Math.min(0.14, live.lanternGlow * 0.04);

    waterUniforms.uTime.value = elapsed;
    waterUniforms.uDeepColor.value.copy(live.waterDeep);
    waterUniforms.uShallowColor.value.copy(live.waterShallow);
    waterUniforms.uSkyColor.value.copy(live.skyReflect);
    waterUniforms.uSunDir.value.copy(sunDirNorm);
    waterUniforms.uSunColor.value.copy(live.sunColor);
    waterUniforms.uLanternColor.value.copy(live.lanternColor);
    waterUniforms.uLanternGlow.value = live.lanternGlow;

    // Update food pellets
    for (let i = pellets.length - 1; i >= 0; i--) {
      const p = pellets[i];
      p.life -= dt;
      p.mesh.position.y = 0.015 + Math.sin(elapsed * 4.5 + i) * 0.012;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        pellets.splice(i, 1);
      }
    }

    // Update 20 Koi steering, rock avoidance, food attraction & GLSL undulation
    for (let i = 0; i < koiList.length; i++) {
      const k = koiList[i];
      let steer = noise.noise2D(elapsed * 0.35 + k.wanderPhase, i * 1.7) * 1.35;
      let speedMul = 1.0;

      // Seek nearest food pellet
      let bestDist = 999.0;
      let bestPelletIdx = -1;
      for (let p = 0; p < pellets.length; p++) {
        const d = Math.hypot(pellets[p].x - k.x, pellets[p].z - k.z);
        if (d < bestDist) {
          bestDist = d;
          bestPelletIdx = p;
        }
      }
      if (bestPelletIdx >= 0 && bestDist < 7.5) {
        const target = pellets[bestPelletIdx];
        const desiredAng = Math.atan2(target.x - k.x, target.z - k.z);
        let diff = desiredAng - k.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        steer += diff * 3.1;
        speedMul = 1.55;
        if (bestDist < 0.38) {
          spawnRipple(target.x, target.z, 0.55, elapsed);
          scene.remove(target.mesh);
          pellets.splice(bestPelletIdx, 1);
        }
      }

      // Soft boundary turn back inside pond basin
      const distCenter = Math.hypot(k.x * 0.9, k.z * 1.05);
      if (distCenter > 6.6) {
        const toCenter = Math.atan2(-k.x, -k.z);
        let diff = toCenter - k.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        steer += diff * (distCenter - 6.6) * 2.4;
      }

      // Smooth obstacle avoidance around stepping stones
      for (let r = 0; r < rockObstacles.length; r++) {
        const rk = rockObstacles[r];
        const dx = k.x - rk.x;
        const dz = k.z - rk.z;
        const d = Math.hypot(dx, dz);
        const safeR = rk.r + 0.95;
        if (d < safeR) {
          const awayAng = Math.atan2(dx, dz);
          let diff = awayAng - k.heading;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          steer += diff * ((safeR - d) / safeR) * 5.2;
        }
      }

      steer = THREE.MathUtils.clamp(steer, -2.8, 2.8);
      k.heading += steer * dt;
      k.bend += (steer * 0.28 - k.bend) * (1.0 - Math.exp(-dt * 6.0));

      const spd = k.speed * speedMul;
      k.x += Math.sin(k.heading) * spd * dt;
      k.z += Math.cos(k.heading) * spd * dt;
      k.swimPhase += dt * (4.6 + spd * 2.8);

      const targetDepth = bestPelletIdx >= 0 && bestDist < 2.5 ? -0.14 : k.depth;
      k.mesh.position.x = k.x;
      k.mesh.position.z = k.z;
      k.mesh.position.y += (targetDepth - k.mesh.position.y) * (1.0 - Math.exp(-dt * 3.0));
      k.mesh.rotation.y = k.heading;

      k.mat.uniforms.uTime.value = elapsed;
      k.mat.uniforms.uSwimPhase.value = k.swimPhase;
      k.mat.uniforms.uBend.value = k.bend;
      k.mat.uniforms.uSunDir.value.copy(sunDirNorm);
      k.mat.uniforms.uSunColor.value.copy(live.sunColor);
      k.mat.uniforms.uWaterTint.value.copy(live.waterShallow);
    }

    // Gentle bobbing for lily pads & floating lanterns
    for (let i = 0; i < lilyPads.length; i++) {
      const lp = lilyPads[i];
      lp.grp.position.y = 0.016 + Math.sin(elapsed * 1.4 + lp.phase) * 0.01;
      lp.grp.rotation.z = Math.sin(elapsed * 1.1 + lp.phase) * 0.022;
    }

    for (let i = 0; i < lanterns.length; i++) {
      const ln = lanterns[i];
      ln.grp.position.y = 0.02 + Math.sin(elapsed * 1.3 + ln.phase) * 0.018;
      ln.grp.rotation.z = Math.cos(elapsed * 0.9 + ln.phase) * 0.03;
      const flicker = Math.sin(elapsed * 8.5 + ln.phase) * 0.14 + Math.cos(elapsed * 13.2 + i) * 0.08;
      ln.light.color.copy(live.lanternColor);
      ln.light.intensity = Math.max(0.0, live.lanternGlow + flicker);
    }

    // Floating atmospheric motes
    const mp = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      const idx = i * 3;
      const ph = moteSeeds[idx];
      const sp = moteSeeds[idx + 1];
      mp[idx] += Math.sin(elapsed * 0.6 + ph) * sp * 0.35 * dt;
      mp[idx + 1] += Math.cos(elapsed * 0.8 + ph) * 0.18 * dt;
      mp[idx + 2] += Math.cos(elapsed * 0.5 + ph) * sp * 0.35 * dt;
      if (mp[idx + 1] > 4.8) mp[idx + 1] = 0.35;
      if (mp[idx + 1] < 0.25) mp[idx + 1] = 4.5;
    }
    moteGeo.attributes.position.needsUpdate = true;
  });
}
