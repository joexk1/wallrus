import * as THREE from 'three';

export const meta = {
  title: 'Sakura Torii Shrine',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Iconic vermilion floating Torii gate rising from misty mirror-reflective shrine waters, framed by blossoming cherry trees, flickering stone lanterns, and 3,500 wind-tumbled 3D sakura petals.',
  controls: [
    { key: '1', label: 'Golden Blossom Dusk' },
    { key: '2', label: 'Pale Dawn Mist' },
    { key: '3', label: 'Moonlit Shrine' },
    { key: '4', label: 'Festival Lanterns' },
    { key: 'Space', label: 'Blossom Wind Gust' },
  ],
};

const PRESETS = {
  dusk: {
    name: 'Golden Blossom Dusk',
    skyZenith: new THREE.Color(0x1b1a3a),
    skyHorizon: new THREE.Color(0xc96272),
    skyGlow: new THREE.Color(0xffb469),
    fogColor: new THREE.Color(0x52344c),
    fogDensity: 0.0085,
    waterDeep: new THREE.Color(0x1a172e),
    sunColor: new THREE.Color(0xffae70),
    sunIntensity: 2.6,
    sunDir: new THREE.Vector3(0.08, 0.22, -0.97).normalize(),
    hemiSky: new THREE.Color(0xf4a5ae),
    hemiGround: new THREE.Color(0x281d2c),
    hemiIntensity: 1.15,
    lanternWarmth: 2.3,
    windStrength: 1.0,
    moonMode: 0.0,
    exposure: 1.06,
  },
  dawn: {
    name: 'Pale Dawn Mist',
    skyZenith: new THREE.Color(0x4a6b94),
    skyHorizon: new THREE.Color(0xf5cbd9),
    skyGlow: new THREE.Color(0xffe8d6),
    fogColor: new THREE.Color(0xb89fb5),
    fogDensity: 0.0115,
    waterDeep: new THREE.Color(0x3a4d6b),
    sunColor: new THREE.Color(0xfff1e6),
    sunIntensity: 2.3,
    sunDir: new THREE.Vector3(-0.18, 0.28, -0.94).normalize(),
    hemiSky: new THREE.Color(0xfce7f3),
    hemiGround: new THREE.Color(0x4b4453),
    hemiIntensity: 1.35,
    lanternWarmth: 0.65,
    windStrength: 0.75,
    moonMode: 0.0,
    exposure: 1.0,
  },
  moonlit: {
    name: 'Moonlit Shrine',
    skyZenith: new THREE.Color(0x060b1c),
    skyHorizon: new THREE.Color(0x1b2d4f),
    skyGlow: new THREE.Color(0x8ec5ff),
    fogColor: new THREE.Color(0x101c36),
    fogDensity: 0.009,
    waterDeep: new THREE.Color(0x071022),
    sunColor: new THREE.Color(0xa8d1ff),
    sunIntensity: 1.75,
    sunDir: new THREE.Vector3(0.14, 0.34, -0.93).normalize(),
    hemiSky: new THREE.Color(0x6088bd),
    hemiGround: new THREE.Color(0x0d1324),
    hemiIntensity: 0.95,
    lanternWarmth: 2.8,
    windStrength: 0.85,
    moonMode: 1.0,
    exposure: 1.1,
  },
  festival: {
    name: 'Festival Lanterns',
    skyZenith: new THREE.Color(0x110c24),
    skyHorizon: new THREE.Color(0x4a2242),
    skyGlow: new THREE.Color(0xff7b54),
    fogColor: new THREE.Color(0x271529),
    fogDensity: 0.0082,
    waterDeep: new THREE.Color(0x130d21),
    sunColor: new THREE.Color(0xff926b),
    sunIntensity: 1.9,
    sunDir: new THREE.Vector3(0.0, 0.19, -0.98).normalize(),
    hemiSky: new THREE.Color(0xc07294),
    hemiGround: new THREE.Color(0x21131d),
    hemiIntensity: 1.05,
    lanternWarmth: 4.2,
    windStrength: 1.25,
    moonMode: 0.65,
    exposure: 1.08,
  },
};

function buildToriiGate() {
  const group = new THREE.Group();
  const vermilionMat = new THREE.MeshStandardMaterial({
    color: 0xd62d20,
    roughness: 0.44,
    metalness: 0.08,
  });
  const darkCapMat = new THREE.MeshStandardMaterial({
    color: 0x1a181b,
    roughness: 0.72,
    metalness: 0.12,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    emissive: 0x6b4c00,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.8,
  });

  // Twin main pillars (hashira) with dark submerged base sleeves (nemaki)
  for (const sx of [-1, 1]) {
    const px = sx * 3.15;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.43, 8.2, 20), vermilionMat);
    pillar.position.set(px, 3.9, 0);
    pillar.rotation.z = -sx * 0.025;
    group.add(pillar);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.51, 1.35, 18), darkCapMat);
    sleeve.position.set(px, 0.45, 0);
    group.add(sleeve);

    // Itsukushima outrigger pillars (hikaebashira) fore & aft
    for (const sz of [-1, 1]) {
      const outPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 5.1, 14), vermilionMat);
      outPillar.position.set(px, 2.35, sz * 1.65);
      group.add(outPillar);

      const outSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 1.1, 14), darkCapMat);
      outSleeve.position.set(px, 0.35, sz * 1.65);
      group.add(outSleeve);
    }

    const crossTie = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 3.85), vermilionMat);
    crossTie.position.set(px, 3.8, 0);
    group.add(crossTie);

    const lowTie = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 3.7), vermilionMat);
    lowTie.position.set(px, 1.65, 0);
    group.add(lowTie);
  }

  // Lower horizontal tie beam (nuki) + wedges (kusabi)
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.44, 0.32), vermilionMat);
  nuki.position.set(0, 6.25, 0);
  group.add(nuki);

  for (const sx of [-1, 1]) {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.54, 0.38), darkCapMat);
    wedge.position.set(sx * 3.15, 6.25, 0);
    group.add(wedge);
  }

  // Central strut (gakuzuka) & gold-framed shrine tablet
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.4, 0.3), vermilionMat);
  strut.position.set(0, 7.05, 0);
  group.add(strut);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.16, 0.38), darkCapMat);
  plaque.position.set(0, 7.05, 0);
  group.add(plaque);

  const plaqueTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.41), goldTrimMat);
  plaqueTrim.position.set(0, 7.05, 0);
  group.add(plaqueTrim);

  // Curved top lintel (kasagi + shimaki) with graceful upward-swept tips
  const segs = 28;
  const span = 11.4;
  const kasagiGeo = new THREE.BoxGeometry(span, 0.44, 0.68, segs, 1, 1);
  const shimakiGeo = new THREE.BoxGeometry(span * 0.94, 0.36, 0.52, segs, 1, 1);
  for (const g of [kasagiGeo, shimakiGeo]) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const u = Math.abs(x) / (span * 0.5);
      const lift = Math.pow(u, 2.55) * 0.78;
      pos.setY(i, pos.getY(i) + lift);
    }
    g.computeVertexNormals();
  }

  const shimaki = new THREE.Mesh(shimakiGeo, vermilionMat);
  shimaki.position.set(0, 7.82, 0);
  group.add(shimaki);

  const kasagi = new THREE.Mesh(kasagiGeo, darkCapMat);
  kasagi.position.set(0, 8.18, 0);
  group.add(kasagi);

  // Hanging shrine lantern beneath center beam
  const hangLantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.15, 0.38, 10),
    new THREE.MeshBasicMaterial({ color: 0xffc875 })
  );
  hangLantern.position.set(0, 5.78, 0);
  group.add(hangLantern);

  return group;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 48;
  camera.near = 0.25;
  camera.far = 360;
  camera.position.set(0.0, 2.85, 16.5);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 3.6, -4.5);
  controls.minDistance = 7.0;
  controls.maxDistance = 42.0;
  controls.maxPolarAngle = Math.PI * 0.488;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.42,
    radius: 0.46,
    threshold: 0.72,
  });

  let targetPreset = PRESETS.dusk;
  const live = {
    skyZenith: targetPreset.skyZenith.clone(),
    skyHorizon: targetPreset.skyHorizon.clone(),
    skyGlow: targetPreset.skyGlow.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    waterDeep: targetPreset.waterDeep.clone(),
    sunColor: targetPreset.sunColor.clone(),
    sunIntensity: targetPreset.sunIntensity,
    sunDir: targetPreset.sunDir.clone(),
    hemiSky: targetPreset.hemiSky.clone(),
    hemiGround: targetPreset.hemiGround.clone(),
    hemiIntensity: targetPreset.hemiIntensity,
    lanternWarmth: targetPreset.lanternWarmth,
    windStrength: targetPreset.windStrength,
    moonMode: targetPreset.moonMode,
    exposure: targetPreset.exposure,
    windGust: 0.0,
  };

  scene.background = live.fogColor.clone();
  scene.fog = new THREE.FogExp2(live.fogColor.getHex(), live.fogDensity);
  renderer.toneMappingExposure = live.exposure;

  // --- Sky Dome with Sunset / Moonrise Disc & Soft Clouds ---
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: live.skyZenith.clone() },
    uHorizon: { value: live.skyHorizon.clone() },
    uGlow: { value: live.skyGlow.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uMoonMode: { value: live.moonMode },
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
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      uniform float uMoonMode;
      varying vec3 vDir;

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
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.56));

        float sunCos = max(0.0, dot(d, normalize(uSunDir)));
        col += uGlow * pow(sunCos, 6.0) * 0.52;
        float disc = smoothstep(0.9972, 0.9988, sunCos);
        col += mix(vec3(1.0, 0.86, 0.65), vec3(0.92, 0.96, 1.0), uMoonMode) * disc * 1.45;

        // Soft stratified twilight clouds
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.16) * 1.4 + vec2(uTime * 0.012, 0.0);
          float c = vnoise(cuv * 2.2) * 0.65 + vnoise(cuv * 5.0) * 0.35;
          float cloudMask = smoothstep(0.52, 0.78, c) * smoothstep(0.02, 0.18, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));
          col = mix(col, mix(uHorizon, uGlow, 0.55) * 1.15, cloudMask * 0.38);
        }

        // Crisp evening stars in moonlit/festival presets
        if (uMoonMode > 0.15 && h > 0.1) {
          vec2 sg = floor(d.xz / (d.y + 0.2) * 95.0);
          float sr = hash21(sg);
          if (sr > 0.992) {
            float tw = 0.6 + 0.4 * sin(uTime * 2.5 + sr * 80.0);
            col += vec3(0.88, 0.94, 1.0) * tw * uMoonMode * smoothstep(0.1, 0.35, h);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(240, 40, 28), skyMat));

  // --- Lights ---
  const sunLight = new THREE.DirectionalLight(live.sunColor.getHex(), live.sunIntensity);
  sunLight.position.copy(live.sunDir).multiplyScalar(60);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    live.hemiSky.getHex(),
    live.hemiGround.getHex(),
    live.hemiIntensity
  );
  scene.add(hemiLight);

  // --- Layered Misty Mountain Silhouettes ---
  const ridgeConfigs = [
    { z: -46, h: 11.5, w: 150, col: 0x2a233d },
    { z: -72, h: 17.5, w: 190, col: 0x382c4c },
    { z: -102, h: 24.0, w: 230, col: 0x48385c },
  ];
  for (let r = 0; r < ridgeConfigs.length; r++) {
    const cfg = ridgeConfigs[r];
    const rGeo = new THREE.PlaneGeometry(cfg.w, cfg.h * 1.6, 110, 12);
    const rp = rGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i);
      const y = rp.getY(i);
      const u = (y + cfg.h * 0.8) / (cfg.h * 1.6);
      const gapForTorii = 1.0 - Math.exp(-Math.pow(x / 18.0, 2.0)) * 0.42;
      const mountain =
        (0.45 + noise.ridged2D(x * 0.028 + r * 5.2, r * 3.1, 4) * 0.85) * cfg.h * gapForTorii;
      rp.setY(i, u * mountain - 0.5);
    }
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(
      rGeo,
      new THREE.MeshStandardMaterial({ color: cfg.col, roughness: 0.96, metalness: 0.0 })
    );
    rMesh.position.set(0, 0, cfg.z);
    scene.add(rMesh);
  }

  // --- Floating Vermilion Torii Gate ---
  const torii = buildToriiGate();
  torii.position.set(0.0, 0.0, -5.5);
  scene.add(torii);

  const toriiLight = new THREE.PointLight(0xff9e44, live.lanternWarmth * 0.9, 14, 1.5);
  toriiLight.position.set(0.0, 5.4, -4.8);
  scene.add(toriiLight);

  // --- Mirror-Reflective Misty Tidal Shrine Water ---
  const MAX_RIPPLES = 6;
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99.0, 0));
  let rippleIdx = 0;

  function triggerRipple(x, z, strength, now) {
    ripples[rippleIdx].set(x, z, now, strength);
    rippleIdx = (rippleIdx + 1) % MAX_RIPPLES;
  }

  const waterUniforms = {
    uTime: { value: 0 },
    uZenith: { value: live.skyZenith.clone() },
    uHorizon: { value: live.skyHorizon.clone() },
    uGlow: { value: live.skyGlow.clone() },
    uWaterDeep: { value: live.waterDeep.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uLanternWarmth: { value: live.lanternWarmth },
    uRipples: { value: ripples },
  };

  const waterGeo = new THREE.PlaneGeometry(190, 170, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(0, 0, -35);

  const waterMat = new THREE.ShaderMaterial({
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
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uWaterDeep;
      uniform vec3 uSunDir;
      uniform float uLanternWarmth;
      uniform vec4 uRipples[6];
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float nx = sin(p.x * 1.6 + uTime * 0.9) * 0.012 + cos(p.y * 2.3 - uTime * 1.1) * 0.014;
        float nz = cos(p.y * 1.9 + uTime * 0.8) * 0.015 + sin((p.x + p.y) * 1.4 - uTime * 0.7) * 0.01;
        float ringFoam = 0.0;

        for (int i = 0; i < 6; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 5.0 && rp.w > 0.001) {
            vec2 diff = p - rp.xy;
            float dist = length(diff) + 0.001;
            float rad = age * 3.1;
            float env = exp(-abs(dist - rad) * 1.6) * exp(-age * 0.62) * rp.w;
            float dWave = cos((dist - rad) * 11.0) * env;
            nx += (diff.x / dist) * dWave * 0.06;
            nz += (diff.y / dist) * dWave * 0.06;
            ringFoam += max(0.0, sin((dist - rad) * 11.0)) * env;
          }
        }

        vec3 N = normalize(vec3(-nx, 1.0, -nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.8);

        float rh = clamp(abs(R.y), 0.0, 1.0);
        vec3 skyRefl = mix(uHorizon, uZenith, pow(rh, 0.55));
        float sunRefl = pow(max(0.0, dot(normalize(vec3(R.x, abs(R.y), R.z)), normalize(uSunDir))), 24.0);
        skyRefl += uGlow * sunRefl * 0.85;

        // Crisp undulating vermilion Torii reflection on tidal water in front of z = -5.5
        float dz = p.y - (-5.5);
        if (dz > -1.0 && dz < 16.0) {
          float rx = p.x + nx * 16.0;
          float pillarMask = exp(-pow((abs(rx) - 3.15) * 2.1, 2.0)) * smoothstep(14.5, 1.5, dz);
          float lintelMask = smoothstep(5.2, 4.4, abs(rx)) * exp(-pow((dz - 8.2) * 0.45, 2.0));
          float vermilionAmt = clamp(pillarMask * 0.75 + lintelMask * 0.55, 0.0, 0.85) * smoothstep(-1.0, 0.4, dz);
          skyRefl = mix(skyRefl, vec3(0.82, 0.16, 0.12), vermilionAmt * 0.68);
        }

        // Warm stone lantern reflections near left & right rocky banks
        float lBank = exp(-length(p - vec2(-5.4, 5.2)) * 0.55) + exp(-length(p - vec2(5.6, 4.6)) * 0.55)
                    + exp(-length(p - vec2(0.0, -5.2)) * 0.42);
        skyRefl += vec3(1.0, 0.62, 0.24) * lBank * uLanternWarmth * 0.12;

        vec3 col = mix(uWaterDeep, skyRefl, clamp(0.28 + fresnel * 0.72, 0.0, 0.96));
        col += vec3(0.95, 0.85, 0.92) * ringFoam * 0.24;

        // Low drifting tidal mist & distance fog blend
        float mist = smoothstep(22.0, 95.0, length(vWorldPos - cameraPosition));
        col = mix(col, uHorizon * 0.82, mist * 0.72);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  scene.add(waterMesh);

  // --- Mossy Rocky Banks, Stone Lanterns & Gnarled Blossoming Sakura Trees ---
  const bankMossMat = new THREE.MeshStandardMaterial({ color: 0x263529, roughness: 0.9 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x2c1d1e, roughness: 0.88 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x646870, roughness: 0.85 });
  const blossomMatA = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    emissive: 0x521936,
    emissiveIntensity: 0.24,
    roughness: 0.65,
  });
  const blossomMatB = new THREE.MeshStandardMaterial({
    color: 0xfce7f3,
    emissive: 0x4a1832,
    emissiveIntensity: 0.2,
    roughness: 0.6,
  });

  const stoneLanternLights = [];

  function buildShoreBank(side) {
    const bankGrp = new THREE.Group();
    const bx = side * 7.8;
    const bz = 5.4;

    // Sculpted mossy shore rocks
    for (let i = 0; i < 6; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6 + (i % 3) * 0.65, 1), bankMossMat);
      rock.position.set(
        bx + side * (i * 0.75 - 1.2),
        -0.35 + (i % 2) * 0.25,
        bz + (i - 2.5) * 1.55
      );
      rock.scale.set(1.35, 0.52, 1.25);
      rock.rotation.y = i * 1.1;
      bankGrp.add(rock);
    }

    // Carved granite Tōrō stone lantern
    const lGrp = new THREE.Group();
    lGrp.position.set(bx - side * 2.1, 0.32, bz - 0.3);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.95, 8), graniteMat);
    ped.position.y = 0.45;
    const fireBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.36),
      new THREE.MeshBasicMaterial({ color: 0xffbe66 })
    );
    fireBox.position.y = 1.12;
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.32, 6), graniteMat);
    umbrella.position.y = 1.44;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), graniteMat);
    finial.position.y = 1.65;
    lGrp.add(ped, fireBox, umbrella, finial);

    const sLight = new THREE.PointLight(0xff9d42, live.lanternWarmth, 11.0, 1.5);
    sLight.position.set(0, 1.15, 0);
    lGrp.add(sLight);
    stoneLanternLights.push(sLight);
    bankGrp.add(lGrp);

    // Gnarled Sakura Cherry Tree leaning gracefully over the shrine water
    const treeGrp = new THREE.Group();
    treeGrp.position.set(bx + side * 0.4, 0.25, bz + 0.8);

    const trunkSegs = [
      { pos: [0, 0.85, 0], rot: [0.06, 0, -side * 0.32], rTop: 0.32, rBot: 0.48, len: 2.1 },
      { pos: [-side * 0.65, 2.35, -0.2], rot: [-0.14, 0, -side * 0.56], rTop: 0.22, rBot: 0.33, len: 2.2 },
      { pos: [-side * 1.85, 3.65, -0.55], rot: [-0.18, 0, -side * 0.82], rTop: 0.13, rBot: 0.22, len: 2.1 },
      { pos: [-side * 0.55, 2.75, 0.55], rot: [0.35, 0, -side * 0.44], rTop: 0.14, rBot: 0.22, len: 1.9 },
    ];

    for (const seg of trunkSegs) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(seg.rTop, seg.rBot, seg.len, 10),
        barkMat
      );
      m.position.set(seg.pos[0], seg.pos[1], seg.pos[2]);
      m.rotation.set(seg.rot[0], seg.rot[1], seg.rot[2]);
      treeGrp.add(m);
    }

    // Lush sakura blossom canopy puffs
    const canopyCenters = [
      [-side * 1.4, 4.1, -0.3, 1.25],
      [-side * 2.5, 4.4, -0.8, 1.35],
      [-side * 3.3, 4.2, -0.5, 1.05],
      [-side * 1.9, 4.8, 0.4, 1.15],
      [-side * 0.9, 3.8, 1.0, 1.1],
      [-side * 0.4, 4.5, -0.7, 1.05],
      [-side * 2.2, 3.7, -1.4, 0.95],
    ];
    const puffGeo = new THREE.IcosahedronGeometry(1.0, 2);
    for (let c = 0; c < canopyCenters.length; c++) {
      const [cx, cy, cz, cr] = canopyCenters[c];
      const puff = new THREE.Mesh(puffGeo, c % 2 === 0 ? blossomMatA : blossomMatB);
      puff.position.set(cx, cy, cz);
      puff.scale.set(cr * 1.25, cr * 0.78, cr * 1.15);
      puff.rotation.set(c * 0.5, c * 1.1, 0);
      treeGrp.add(puff);
    }

    bankGrp.add(treeGrp);
    scene.add(bankGrp);
  }

  buildShoreBank(-1);
  buildShoreBank(1);

  // --- 3,500 Tumbling 3D Sakura Petals (InstancedBufferGeometry + Custom GLSL Tumble) ---
  const petalCount = 3500;
  const basePetal = new THREE.BufferGeometry();
  // Delicate 3D cupped sakura petal (4 triangles with heart-notch tip)
  const pVerts = new Float32Array([
    0.0, 0.0, -0.09,
    -0.065, 0.015, 0.01,
    0.0, 0.008, 0.045,
    0.0, 0.0, -0.09,
    0.0, 0.008, 0.045,
    0.065, 0.015, 0.01,
    -0.065, 0.015, 0.01,
    -0.032, 0.005, 0.085,
    0.0, 0.008, 0.045,
    0.0, 0.008, 0.045,
    0.032, 0.005, 0.085,
    0.065, 0.015, 0.01,
  ]);
  basePetal.setAttribute('position', new THREE.BufferAttribute(pVerts, 3));
  basePetal.computeVertexNormals();

  const instPetalGeo = new THREE.InstancedBufferGeometry();
  instPetalGeo.index = basePetal.index;
  instPetalGeo.attributes.position = basePetal.attributes.position;
  instPetalGeo.attributes.normal = basePetal.attributes.normal;

  const petalOffsets = new Float32Array(petalCount * 3);
  const petalSeeds = new Float32Array(petalCount * 4);
  for (let i = 0; i < petalCount; i++) {
    petalOffsets[i * 3] = (Math.random() - 0.5) * 34.0;
    petalOffsets[i * 3 + 1] = Math.random() * 11.5;
    petalOffsets[i * 3 + 2] = -12.0 + Math.random() * 28.0;

    petalSeeds[i * 4] = Math.random() * Math.PI * 2.0; // tumble phase
    petalSeeds[i * 4 + 1] = 1.6 + Math.random() * 2.6; // tumble speed
    petalSeeds[i * 4 + 2] = 0.65 + Math.random() * 0.75; // scale
    petalSeeds[i * 4 + 3] = Math.random(); // tint variation
  }

  const offsetAttr = new THREE.InstancedBufferAttribute(petalOffsets, 3);
  offsetAttr.setUsage(THREE.DynamicDrawUsage);
  instPetalGeo.setAttribute('aOffset', offsetAttr);
  instPetalGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(petalSeeds, 4));

  const petalUniforms = {
    uTime: { value: 0 },
    uSunColor: { value: live.sunColor.clone() },
  };

  const petalMat = new THREE.ShaderMaterial({
    uniforms: petalUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec3 aOffset;
      attribute vec4 aSeed;
      varying float vTint;
      varying float vShade;

      mat3 rotAxis(vec3 axis, float a) {
        float s = sin(a);
        float c = cos(a);
        float oc = 1.0 - c;
        return mat3(
          oc * axis.x * axis.x + c,           oc * axis.x * axis.y - axis.z * s,  oc * axis.z * axis.x + axis.y * s,
          oc * axis.x * axis.y + axis.z * s,  oc * axis.y * axis.y + c,           oc * axis.y * axis.z - axis.x * s,
          oc * axis.z * axis.x - axis.y * s,  oc * axis.y * axis.z + axis.x * s,  oc * axis.z * axis.z + c
        );
      }

      void main() {
        vec3 axis = normalize(vec3(sin(aSeed.x), cos(aSeed.x * 1.7), sin(aSeed.x * 2.3)));
        mat3 rMat = rotAxis(axis, uTime * aSeed.y + aSeed.x * 6.0);
        vec3 localP = rMat * (position * aSeed.z);
        vec3 n = normalize(rMat * normal);
        vShade = 0.62 + 0.38 * abs(n.y);
        vTint = aSeed.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aOffset + localP, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      varying float vTint;
      varying float vShade;
      void main() {
        vec3 blush = mix(vec3(0.99, 0.72, 0.84), vec3(1.0, 0.91, 0.95), vTint);
        vec3 col = blush * vShade * (vec3(0.55) + uSunColor * 0.52);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const petalCloud = new THREE.Mesh(instPetalGeo, petalMat);
  petalCloud.frustumCulled = false;
  scene.add(petalCloud);

  // --- Petal Swirl Vortex State (Triggered on Click) ---
  const swirl = { active: 0.0, x: 0.0, z: 2.0 };
  let elapsedRef = 0;

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObject(waterMesh, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      const cx = THREE.MathUtils.clamp(pt.x, -14.0, 14.0);
      const cz = THREE.MathUtils.clamp(pt.z, -10.0, 12.0);
      triggerRipple(cx, cz, 1.25, elapsedRef);
      swirl.x = cx;
      swirl.z = cz;
      swirl.active = 1.8;
      ctx.toast('Tidal Ripple & Sakura Petal Swirl');
    } else {
      live.windGust = 2.0;
      ctx.toast('Sakura Blossom Gust');
    }
  });

  function selectPreset(k) {
    targetPreset = PRESETS[k];
    ctx.toast(`Atmosphere: ${targetPreset.name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') selectPreset('dusk');
    else if (key === '2') selectPreset('dawn');
    else if (key === '3') selectPreset('moonlit');
    else if (key === '4') selectPreset('festival');
    else if (key === ' ' || key === 'Space') {
      live.windGust = 2.4;
      triggerRipple(0.0, -3.5, 1.1, elapsedRef);
      ctx.toast('Blossom Wind Gust!');
    }
  });

  // --- Parked Camera & Tick Loop ---
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;
  const desiredCam = new THREE.Vector3();

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    elapsedRef = elapsed;

    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    const blend = 1.0 - Math.exp(-dt * 2.2);
    live.skyZenith.lerp(targetPreset.skyZenith, blend);
    live.skyHorizon.lerp(targetPreset.skyHorizon, blend);
    live.skyGlow.lerp(targetPreset.skyGlow, blend);
    live.fogColor.lerp(targetPreset.fogColor, blend);
    live.fogDensity += (targetPreset.fogDensity - live.fogDensity) * blend;
    live.waterDeep.lerp(targetPreset.waterDeep, blend);
    live.sunColor.lerp(targetPreset.sunColor, blend);
    live.sunIntensity += (targetPreset.sunIntensity - live.sunIntensity) * blend;
    live.sunDir.lerp(targetPreset.sunDir, blend).normalize();
    live.hemiSky.lerp(targetPreset.hemiSky, blend);
    live.hemiGround.lerp(targetPreset.hemiGround, blend);
    live.hemiIntensity += (targetPreset.hemiIntensity - live.hemiIntensity) * blend;
    live.lanternWarmth += (targetPreset.lanternWarmth - live.lanternWarmth) * blend;
    live.windStrength += (targetPreset.windStrength - live.windStrength) * blend;
    live.moonMode += (targetPreset.moonMode - live.moonMode) * blend;
    live.exposure += (targetPreset.exposure - live.exposure) * blend;
    live.windGust = Math.max(0.0, live.windGust - dt * 0.85);
    swirl.active = Math.max(0.0, swirl.active - dt * 0.75);

    renderer.toneMappingExposure = live.exposure;
    scene.background.copy(live.fogColor);
    scene.fog.color.copy(live.fogColor);
    scene.fog.density = live.fogDensity;

    sunLight.color.copy(live.sunColor);
    sunLight.intensity = live.sunIntensity;
    sunLight.position.copy(live.sunDir).multiplyScalar(60);

    hemiLight.color.copy(live.hemiSky);
    hemiLight.groundColor.copy(live.hemiGround);
    hemiLight.intensity = live.hemiIntensity;

    const flicker = Math.sin(elapsed * 9.2) * 0.16 + Math.cos(elapsed * 14.5) * 0.1;
    toriiLight.intensity = Math.max(0.1, live.lanternWarmth * 0.9 + flicker);
    for (let i = 0; i < stoneLanternLights.length; i++) {
      stoneLanternLights[i].intensity = Math.max(
        0.1,
        live.lanternWarmth + Math.sin(elapsed * 8.4 + i * 2.1) * 0.22
      );
    }

    bloom.strength = 0.36 + Math.min(0.16, live.lanternWarmth * 0.035) + live.windGust * 0.04;

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uZenith.value.copy(live.skyZenith);
    skyUniforms.uHorizon.value.copy(live.skyHorizon);
    skyUniforms.uGlow.value.copy(live.skyGlow);
    skyUniforms.uSunDir.value.copy(live.sunDir);
    skyUniforms.uMoonMode.value = live.moonMode;

    waterUniforms.uTime.value = elapsed;
    waterUniforms.uZenith.value.copy(live.skyZenith);
    waterUniforms.uHorizon.value.copy(live.skyHorizon);
    waterUniforms.uGlow.value.copy(live.skyGlow);
    waterUniforms.uWaterDeep.value.copy(live.waterDeep);
    waterUniforms.uSunDir.value.copy(live.sunDir);
    waterUniforms.uLanternWarmth.value = live.lanternWarmth;

    petalUniforms.uTime.value = elapsed;
    petalUniforms.uSunColor.value.copy(live.sunColor);

    // Dynamic cursor wind + gust + click vortex on all 3,500 sakura petals
    const gustMul = 1.0 + live.windGust * 2.2;
    const windX = (1.35 * live.windStrength + pointer.smoothX * 2.8) * gustMul;
    const windZ = (0.45 - pointer.smoothY * 1.4) * gustMul;

    for (let i = 0; i < petalCount; i++) {
      const idx = i * 3;
      const ph = petalSeeds[i * 4];
      let px = petalOffsets[idx];
      let py = petalOffsets[idx + 1];
      let pz = petalOffsets[idx + 2];

      const flutterX = Math.sin(elapsed * 1.8 + ph) * 0.65;
      const flutterZ = Math.cos(elapsed * 1.5 + ph * 1.3) * 0.55;
      px += (windX + flutterX) * dt;
      py -= (0.68 + (i % 5) * 0.1 - live.windGust * 0.22) * dt;
      pz += (windZ + flutterZ) * dt;

      if (swirl.active > 0.01) {
        const dx = px - swirl.x;
        const dz = pz - swirl.z;
        const d = Math.hypot(dx, dz) + 0.1;
        if (d < 6.5) {
          const pull = (1.0 - d / 6.5) * swirl.active * 5.2;
          px += (-dz / d) * pull * dt;
          pz += (dx / d) * pull * dt;
          py += pull * 0.45 * dt;
        }
      }

      if (py < 0.04) {
        py = 9.5 + Math.random() * 2.5;
        px = (Math.random() - 0.5) * 34.0;
        pz = -12.0 + Math.random() * 28.0;
      }
      if (px > 17.5) px = -17.5;
      if (px < -17.5) px = 17.5;
      if (pz > 16.5) pz = -12.0;
      if (pz < -12.5) pz = 16.0;

      petalOffsets[idx] = px;
      petalOffsets[idx + 1] = py;
      petalOffsets[idx + 2] = pz;
    }
    offsetAttr.needsUpdate = true;
  });
}
