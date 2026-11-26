import * as THREE from 'three';

export const meta = {
  title: 'Ocean Lighthouse',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Striped coastal lighthouse atop craggy dark basalt cliffs surrounded by a multi-wave Gerstner ocean shader with turquoise subsurface scatter, sea spray, and twin sweeping volumetric fog beams.',
  controls: [
    { key: '1', label: 'Stormy North Sea' },
    { key: '2', label: 'Golden Cape Sunset' },
    { key: '3', label: 'Starry Midnight Watch' },
    { key: '4', label: 'Foggy Beacon' },
    { key: 'Space', label: 'Foghorn Flash & Rogue Swell' },
  ],
};

const PRESETS = {
  storm: {
    name: 'Stormy North Sea',
    skyZenith: new THREE.Color(0x0b1626),
    skyHorizon: new THREE.Color(0x283e54),
    skyGlow: new THREE.Color(0x527a9a),
    fogColor: new THREE.Color(0x1b2d3e),
    fogDensity: 0.0068,
    oceanDeep: new THREE.Color(0x051824),
    oceanScatter: new THREE.Color(0x0d7a78),
    sunColor: new THREE.Color(0x9fc2de),
    sunIntensity: 1.75,
    sunDir: new THREE.Vector3(-0.45, 0.32, -0.83).normalize(),
    hemiSky: new THREE.Color(0x5b7c99),
    hemiGround: new THREE.Color(0x111a24),
    hemiIntensity: 1.0,
    swellHeight: 1.35,
    beamOpacity: 0.58,
    beamColor: new THREE.Color(0xffdfa0),
    starsAmt: 0.1,
    exposure: 1.06,
  },
  sunset: {
    name: 'Golden Cape Sunset',
    skyZenith: new THREE.Color(0x171b3d),
    skyHorizon: new THREE.Color(0xd96b43),
    skyGlow: new THREE.Color(0xffbe5c),
    fogColor: new THREE.Color(0x57373c),
    fogDensity: 0.0055,
    oceanDeep: new THREE.Color(0x091f32),
    oceanScatter: new THREE.Color(0x188c86),
    sunColor: new THREE.Color(0xffa95e),
    sunIntensity: 2.85,
    sunDir: new THREE.Vector3(-0.35, 0.16, -0.92).normalize(),
    hemiSky: new THREE.Color(0xf59e72),
    hemiGround: new THREE.Color(0x241a24),
    hemiIntensity: 1.2,
    swellHeight: 0.92,
    beamOpacity: 0.36,
    beamColor: new THREE.Color(0xffe4ad),
    starsAmt: 0.25,
    exposure: 1.02,
  },
  midnight: {
    name: 'Starry Midnight Watch',
    skyZenith: new THREE.Color(0x030712),
    skyHorizon: new THREE.Color(0x0f213d),
    skyGlow: new THREE.Color(0x38bdf8),
    fogColor: new THREE.Color(0x091528),
    fogDensity: 0.0058,
    oceanDeep: new THREE.Color(0x030e1c),
    oceanScatter: new THREE.Color(0x0e5e73),
    sunColor: new THREE.Color(0x93c5fd),
    sunIntensity: 1.45,
    sunDir: new THREE.Vector3(0.32, 0.38, -0.87).normalize(),
    hemiSky: new THREE.Color(0x3b6291),
    hemiGround: new THREE.Color(0x080e1a),
    hemiIntensity: 0.88,
    swellHeight: 0.98,
    beamOpacity: 0.72,
    beamColor: new THREE.Color(0xffe6a8),
    starsAmt: 1.0,
    exposure: 1.1,
  },
  foggy: {
    name: 'Foggy Beacon',
    skyZenith: new THREE.Color(0x1f2d3a),
    skyHorizon: new THREE.Color(0x526778),
    skyGlow: new THREE.Color(0x94adb8),
    fogColor: new THREE.Color(0x3b4d5c),
    fogDensity: 0.0135,
    oceanDeep: new THREE.Color(0x0e222e),
    oceanScatter: new THREE.Color(0x1e6b6e),
    sunColor: new THREE.Color(0xcbd5e1),
    sunIntensity: 1.4,
    sunDir: new THREE.Vector3(-0.2, 0.45, -0.87).normalize(),
    hemiSky: new THREE.Color(0x7c93a6),
    hemiGround: new THREE.Color(0x1d2630),
    hemiIntensity: 1.1,
    swellHeight: 1.08,
    beamOpacity: 0.85,
    beamColor: new THREE.Color(0xffd982),
    starsAmt: 0.0,
    exposure: 1.04,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 48;
  camera.near = 0.3;
  camera.far = 420;
  camera.position.set(16.5, 9.2, 27.0);
  camera.updateProjectionMatrix();

  controls.target.set(-3.5, 5.8, -4.0);
  controls.minDistance = 10.0;
  controls.maxDistance = 68.0;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.42,
    radius: 0.45,
    threshold: 0.72,
  });

  let targetPreset = PRESETS.storm;
  const live = {
    skyZenith: targetPreset.skyZenith.clone(),
    skyHorizon: targetPreset.skyHorizon.clone(),
    skyGlow: targetPreset.skyGlow.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    oceanDeep: targetPreset.oceanDeep.clone(),
    oceanScatter: targetPreset.oceanScatter.clone(),
    sunColor: targetPreset.sunColor.clone(),
    sunIntensity: targetPreset.sunIntensity,
    sunDir: targetPreset.sunDir.clone(),
    hemiSky: targetPreset.hemiSky.clone(),
    hemiGround: targetPreset.hemiGround.clone(),
    hemiIntensity: targetPreset.hemiIntensity,
    swellHeight: targetPreset.swellHeight,
    beamOpacity: targetPreset.beamOpacity,
    beamColor: targetPreset.beamColor.clone(),
    starsAmt: targetPreset.starsAmt,
    exposure: targetPreset.exposure,
    rogueSurge: 0.0,
    beaconFlash: 0.0,
  };

  scene.background = live.fogColor.clone();
  scene.fog = new THREE.FogExp2(live.fogColor.getHex(), live.fogDensity);
  renderer.toneMappingExposure = live.exposure;

  // --- Coastal Sky Dome with Storm Clouds, Horizon Glow & Stars ---
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: live.skyZenith.clone() },
    uHorizon: { value: live.skyHorizon.clone() },
    uGlow: { value: live.skyGlow.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uStars: { value: live.starsAmt },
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
      uniform float uStars;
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
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));

        float sunCos = max(0.0, dot(d, normalize(uSunDir)));
        col += uGlow * pow(sunCos, 5.0) * 0.55;
        col += uGlow * smoothstep(0.996, 0.999, sunCos) * 1.15;

        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.18) * 1.15 + vec2(uTime * 0.018, -uTime * 0.008);
          float fbm = vnoise(cuv * 1.8) * 0.6 + vnoise(cuv * 4.1) * 0.3 + vnoise(cuv * 8.3) * 0.1;
          float cloud = smoothstep(0.45, 0.78, fbm) * smoothstep(0.015, 0.22, d.y) * (1.0 - smoothstep(0.55, 0.92, d.y));
          vec3 cloudCol = mix(uZenith * 0.75, uHorizon * 1.25 + uGlow * 0.25, sunCos * 0.65 + 0.25);
          col = mix(col, cloudCol, cloud * 0.58);
        }

        if (uStars > 0.02 && h > 0.08) {
          vec2 sg = floor(d.xz / (d.y + 0.15) * 110.0);
          float r = hash21(sg);
          if (r > 0.9925) {
            float tw = 0.55 + 0.45 * sin(uTime * 3.0 + r * 90.0);
            col += vec3(0.86, 0.93, 1.0) * tw * uStars * smoothstep(0.08, 0.32, h) * 1.25;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 40, 28), skyMat));

  // --- Lighting ---
  const sunLight = new THREE.DirectionalLight(live.sunColor.getHex(), live.sunIntensity);
  sunLight.position.copy(live.sunDir).multiplyScalar(70);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    live.hemiSky.getHex(),
    live.hemiGround.getHex(),
    live.hemiIntensity
  );
  scene.add(hemiLight);

  // --- Craggy Dark Basalt Headland & Hexagonal Basalt Columns ---
  const cliffX = -6.0;
  const cliffZ = -3.5;

  function headlandHeight(x, z) {
    const dx = (x - cliffX) / 9.2;
    const dz = (z - cliffZ) / 8.0;
    const r2 = dx * dx + dz * dz;
    const ridge = noise.ridged2D(x * 0.16 + 2.1, z * 0.16 - 1.4, 4);
    const crag = noise.fbm2D(x * 0.32, z * 0.32, 3) * 0.65;
    let h = Math.exp(-r2 * 1.15) * (6.2 + ridge * 2.8) + crag - 1.4;
    // Flattened rocky plateau at summit for lighthouse & cottage
    if (h > 4.6) h = 4.6 + (h - 4.6) * 0.18;
    return h;
  }

  const cliffGeo = new THREE.PlaneGeometry(34, 32, 84, 84);
  cliffGeo.rotateX(-Math.PI / 2);
  cliffGeo.translate(cliffX, 0, cliffZ);
  const cp = cliffGeo.attributes.position;
  const cc = new Float32Array(cp.count * 3);
  const basaltDark = new THREE.Color(0x161c24);
  const basaltWet = new THREE.Color(0x0c1117);
  const turfTop = new THREE.Color(0x2d4430);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    const z = cp.getZ(i);
    const y = headlandHeight(x, z);
    cp.setY(i, y);
  }
  cliffGeo.computeVertexNormals();
  const cn = cliffGeo.attributes.normal;
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i);
    const ny = cn.getY(i);
    tmpCol.copy(y < 1.2 ? basaltWet : basaltDark);
    if (y > 3.8 && ny > 0.72) {
      tmpCol.lerp(turfTop, THREE.MathUtils.smoothstep(ny, 0.72, 0.92) * 0.75);
    }
    cc[i * 3] = tmpCol.r;
    cc[i * 3 + 1] = tmpCol.g;
    cc[i * 3 + 2] = tmpCol.b;
  }
  cliffGeo.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  const cliffMesh = new THREE.Mesh(
    cliffGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.08 })
  );
  scene.add(cliffMesh);

  // Hexagonal basalt sea-stack columns ringing the windward cliff base
  const colGeo = new THREE.CylinderGeometry(0.55, 0.6, 1.0, 6);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.76, metalness: 0.12 });
  const colCount = 72;
  const basaltCols = new THREE.InstancedMesh(colGeo, colMat, colCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < colCount; i++) {
    const ang = (i / colCount) * Math.PI * 2.0;
    const rad = 5.2 + (i % 4) * 1.1 + noise.noise2D(i * 0.8, 1.1) * 1.2;
    const bx = cliffX + Math.cos(ang) * rad;
    const bz = cliffZ + Math.sin(ang) * rad * 0.88;
    const bh = 1.4 + Math.max(0, headlandHeight(bx, bz)) * 0.85 + (i % 5) * 0.42;
    dummy.position.set(bx, bh * 0.5 - 0.8, bz);
    dummy.scale.set(0.8 + (i % 3) * 0.25, bh, 0.8 + (i % 3) * 0.25);
    dummy.rotation.set(0, (i % 6) * (Math.PI / 3), 0);
    dummy.updateMatrix();
    basaltCols.setMatrixAt(i, dummy.matrix);
  }
  basaltCols.instanceMatrix.needsUpdate = true;
  scene.add(basaltCols);

  // --- Striped Cylindrical Lighthouse, Keeper's Cottage & Rotating Volumetric Beams ---
  const lhGroup = new THREE.Group();
  const baseH = headlandHeight(cliffX + 0.6, cliffZ + 0.4);
  lhGroup.position.set(cliffX + 0.6, baseH - 0.15, cliffZ + 0.4);
  scene.add(lhGroup);

  const stonePlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 2.15, 1.5, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.88 })
  );
  stonePlinth.position.y = 0.75;
  lhGroup.add(stonePlinth);

  // Classic red & white horizontal striped tapered tower
  const towerH = 10.2;
  const towerGeo = new THREE.CylinderGeometry(1.08, 1.68, towerH, 28, 30);
  const tp = towerGeo.attributes.position;
  const tc = new Float32Array(tp.count * 3);
  const stripeRed = new THREE.Color(0xc82822);
  const stripeWhite = new THREE.Color(0xf1f5f9);
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + towerH * 0.5;
    const band = Math.floor((y / towerH) * 5.0);
    const col = band % 2 === 0 ? stripeWhite : stripeRed;
    tc[i * 3] = col.r;
    tc[i * 3 + 1] = col.g;
    tc[i * 3 + 2] = col.b;
  }
  towerGeo.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  const towerMesh = new THREE.Mesh(
    towerGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.06 })
  );
  towerMesh.position.y = 1.5 + towerH * 0.5;
  lhGroup.add(towerMesh);

  // Cantilevered iron gallery deck, railing & glass lantern room
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x181f28, roughness: 0.5, metalness: 0.55 });
  const galleryY = 1.5 + towerH;
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.15, 0.36, 24), ironMat);
  galleryDeck.position.y = galleryY;
  lhGroup.add(galleryDeck);

  const railRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.035, 8, 28), ironMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = galleryY + 0.46;
  lhGroup.add(railRing);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 1.55, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffe8a3,
      emissive: 0xffb84d,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
    })
  );
  lanternGlass.position.y = galleryY + 0.92;
  lhGroup.add(lanternGlass);

  const cupola = new THREE.Mesh(
    new THREE.SphereGeometry(1.04, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0x243b35, roughness: 0.45, metalness: 0.45 })
  );
  cupola.position.y = galleryY + 1.66;
  lhGroup.add(cupola);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 1.15, 8), ironMat);
  spire.position.y = galleryY + 2.65;
  lhGroup.add(spire);

  // Cozy Keeper's Cottage nestled beside tower
  const cottage = new THREE.Group();
  cottage.position.set(-2.55, 0.55, 1.15);
  cottage.rotation.y = 0.28;
  const cWall = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 1.45, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 })
  );
  cWall.position.y = 0.72;
  const cRoofGeo = new THREE.ConeGeometry(1.85, 1.1, 4);
  cRoofGeo.rotateY(Math.PI / 4);
  const cRoof = new THREE.Mesh(
    cRoofGeo,
    new THREE.MeshStandardMaterial({ color: 0x7f2622, roughness: 0.75 })
  );
  cRoof.position.y = 1.95;
  cRoof.scale.set(1.12, 1.0, 0.92);
  const winGlow = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.44), winGlow);
  w1.position.set(-0.48, 0.78, 1.01);
  const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.44), winGlow);
  w2.position.set(0.48, 0.78, 1.01);
  cottage.add(cWall, cRoof, w1, w2);
  lhGroup.add(cottage);

  const cottageLight = new THREE.PointLight(0xffa447, 2.2, 12, 1.6);
  cottageLight.position.set(-2.5, 1.6, 2.8);
  lhGroup.add(cottageLight);

  // Rotating Fresnel Lens Core + Twin Volumetric Fog Spotlight Cones
  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(0, galleryY + 0.92, 0);
  lhGroup.add(beaconPivot);

  const lensCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
  );
  beaconPivot.add(lensCore);

  const beaconPointLight = new THREE.PointLight(0xffdf8e, 4.2, 34, 1.4);
  beaconPivot.add(beaconPointLight);

  const beamUniforms = {
    uTime: { value: 0 },
    uColor: { value: live.beamColor.clone() },
    uOpacity: { value: live.beamOpacity },
  };

  const beamLength = 48.0;
  const beamGeo = new THREE.ConeGeometry(7.2, beamLength, 32, 1, true);
  beamGeo.translate(0, -beamLength * 0.5, 0);
  beamGeo.rotateX(-Math.PI / 2); // Apex at (0,0,0), extends along +Z

  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: beamUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        float dist = clamp(vLocalPos.z / 48.0, 0.0, 1.0);
        float axialFade = smoothstep(0.0, 0.06, dist) * pow(1.0 - dist, 1.55);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Soft grazing fade so cone silhouette never shows hard edges
        float rimSoft = pow(abs(dot(normalize(vWorldNormal), V)), 1.35);
        float mistWave = 0.82 + 0.18 * sin(vLocalPos.z * 0.45 - uTime * 2.2);
        float alpha = axialFade * rimSoft * mistWave * uOpacity * 0.34;
        gl_FragColor = vec4(uColor * 1.15, alpha);
      }
    `,
  });

  const beamFront = new THREE.Mesh(beamGeo, beamMat);
  beamFront.rotation.x = 0.055; // Slight downward sweep toward ocean swells
  const beamBack = new THREE.Mesh(beamGeo, beamMat);
  beamBack.rotation.y = Math.PI;
  beamBack.rotation.x = -0.055;
  beaconPivot.add(beamFront, beamBack);

  // --- Multi-Wave Gerstner Ocean GLSL Shader ---
  const oceanUniforms = {
    uTime: { value: 0 },
    uSwell: { value: live.swellHeight },
    uDeepColor: { value: live.oceanDeep.clone() },
    uScatterColor: { value: live.oceanScatter.clone() },
    uSkyZenith: { value: live.skyZenith.clone() },
    uSkyHorizon: { value: live.skyHorizon.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uSunColor: { value: live.sunColor.clone() },
    uCliffCenter: { value: new THREE.Vector2(cliffX, cliffZ) },
    uBeamDir: { value: new THREE.Vector2(1.0, 0.0) },
    uBeamColor: { value: live.beamColor.clone() },
    uBeamStrength: { value: live.beamOpacity },
    uRipple: { value: new THREE.Vector4(0, 0, -99.0, 0) },
  };

  const oceanGeo = new THREE.PlaneGeometry(240, 240, 190, 190);
  oceanGeo.rotateX(-Math.PI / 2);
  oceanGeo.translate(0, 0, -24);

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwell;
      uniform vec4 uRipple;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;

      vec3 gerstner(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
        float k = 6.2831853 / wavelength;
        float f = k * (dot(dir, pos) - speed * uTime);
        float a = (steepness / k) * uSwell;
        float sf = sin(f);
        float cf = cos(f);

        tangent += vec3(
          -dir.x * dir.x * steepness * uSwell * sf,
          dir.x * steepness * uSwell * cf,
          -dir.x * dir.y * steepness * uSwell * sf
        );
        binormal += vec3(
          -dir.x * dir.y * steepness * uSwell * sf,
          dir.y * steepness * uSwell * cf,
          -dir.y * dir.y * steepness * uSwell * sf
        );
        return vec3(dir.x * a * cf, a * sf, dir.y * a * cf);
      }

      void main() {
        vec4 wp0 = modelMatrix * vec4(position, 1.0);
        vec2 p = wp0.xz;

        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 disp = vec3(0.0);

        disp += gerstner(p, normalize(vec2(0.82, 0.57)), 0.22, 22.0, 4.6, tangent, binormal);
        disp += gerstner(p, normalize(vec2(0.95, -0.31)), 0.18, 13.5, 3.7, tangent, binormal);
        disp += gerstner(p, normalize(vec2(0.45, 0.89)), 0.15, 8.2, 2.9, tangent, binormal);
        disp += gerstner(p, normalize(vec2(-0.38, 0.92)), 0.11, 4.9, 2.2, tangent, binormal);
        disp += gerstner(p, normalize(vec2(0.71, 0.70)), 0.08, 2.8, 1.7, tangent, binormal);

        // Click / Rogue ring wave
        float rAge = uTime - uRipple.z;
        if (rAge > 0.0 && rAge < 6.0 && uRipple.w > 0.01) {
          float d = length(p - uRipple.xy) + 0.01;
          float rad = rAge * 6.5;
          float env = exp(-abs(d - rad) * 0.45) * exp(-rAge * 0.45) * uRipple.w;
          disp.y += sin((d - rad) * 1.8) * env * 0.85;
        }

        vec3 finalPos = wp0.xyz + disp;
        vWorldPos = finalPos;
        vNormal = normalize(cross(binormal, tangent));
        vCrest = disp.y / max(0.5, uSwell);

        gl_Position = projectionMatrix * viewMatrix * vec4(finalPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uScatterColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec2 uCliffCenter;
      uniform vec2 uBeamDir;
      uniform vec3 uBeamColor;
      uniform float uBeamStrength;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;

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
        // Micro-ripple normal detail
        float n1 = vnoise(vWorldPos.xz * 1.6 + vec2(uTime * 0.9, -uTime * 0.7));
        float n2 = vnoise(vWorldPos.xz * 3.8 - vec2(uTime * 1.2, uTime * 0.8));
        vec3 N = normalize(vNormal + vec3((n1 - 0.5) * 0.16, 0.0, (n2 - 0.5) * 0.16));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(abs(R.y), 0.0, 1.0));

        // Subsurface turquoise scattering in thin sunlit wave crests
        float sss = pow(clamp(vCrest * 0.65 + 0.35, 0.0, 1.0), 2.4) * (0.4 + 0.6 * max(0.0, dot(-V, normalize(uSunDir + vec3(0.0, 0.4, 0.0)))));
        vec3 waterBody = mix(uDeepColor, uScatterColor, clamp(sss * 0.85, 0.0, 0.9));
        vec3 col = mix(waterBody, skyRefl, clamp(0.16 + fresnel * 0.82, 0.0, 0.94));

        // Specular sun/moon glitter path
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(0.0, dot(N, H)), 110.0) * 1.35;
        col += uSunColor * spec;

        // Sweeping lighthouse beam reflection on wave crests
        vec2 fromCliff = vWorldPos.xz - uCliffCenter;
        float distCliff = length(fromCliff) + 0.01;
        vec2 dirCliff = fromCliff / distCliff;
        float beamAlign = abs(dot(dirCliff, normalize(uBeamDir)));
        float beamSpot = pow(beamAlign, 22.0) * smoothstep(3.0, 12.0, distCliff) * (1.0 - smoothstep(35.0, 80.0, distCliff));
        col += uBeamColor * beamSpot * uBeamStrength * (0.28 + max(0.0, vCrest) * 0.45);

        // Breaker foam around basalt cliff & whitecaps on steep open-sea crests
        float foamTex = vnoise(vWorldPos.xz * 2.1 + uTime * 0.4) * 0.65 + n2 * 0.35;
        float cliffDist = length((vWorldPos.xz - uCliffCenter) * vec2(0.88, 1.0));
        float shoreBreaker = smoothstep(10.8, 6.2, cliffDist) * smoothstep(0.28, 0.65, foamTex + sin(cliffDist * 2.4 - uTime * 3.2) * 0.25);
        float whitecap = smoothstep(0.68, 1.15, vCrest + foamTex * 0.38);
        float foam = clamp(shoreBreaker + whitecap * 0.78, 0.0, 1.0);
        col = mix(col, vec3(0.88, 0.94, 0.98), foam * 0.82);

        // Distance horizon fog
        float fogAmt = smoothstep(35.0, 145.0, length(vWorldPos - cameraPosition));
        col = mix(col, uSkyHorizon * 0.82, fogAmt * 0.88);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  scene.add(oceanMesh);

  // --- Windward Sea Spray Mist Particles ---
  const sprayCount = 420;
  const sprayGeo = new THREE.BufferGeometry();
  const sprayPos = new Float32Array(sprayCount * 3);
  const sprayVel = new Float32Array(sprayCount * 4);

  function resetSprayParticle(i) {
    const ang = Math.random() * Math.PI * 2.0;
    const rad = 5.5 + Math.random() * 3.2;
    sprayPos[i * 3] = cliffX + Math.cos(ang) * rad;
    sprayPos[i * 3 + 1] = 0.2 + Math.random() * 1.1;
    sprayPos[i * 3 + 2] = cliffZ + Math.sin(ang) * rad * 0.88;
    sprayVel[i * 4] = (Math.cos(ang) * 1.4 + 1.2) * (0.6 + Math.random() * 0.8);
    sprayVel[i * 4 + 1] = 2.4 + Math.random() * 2.8;
    sprayVel[i * 4 + 2] = Math.sin(ang) * 1.2;
    sprayVel[i * 4 + 3] = Math.random();
  }
  for (let i = 0; i < sprayCount; i++) resetSprayParticle(i);

  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: 0xdbeafe,
    size: 0.22,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  scene.add(new THREE.Points(sprayGeo, sprayMat));

  // --- Controls & Click Interaction ---
  let elapsedRef = 0;

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObjects([towerMesh, cliffMesh, oceanMesh], false);
    if (hits.length > 0) {
      const h = hits[0];
      if (h.object === towerMesh || h.object === cliffMesh) {
        live.beaconFlash = 1.8;
        ctx.toast('Lighthouse Beacon Signal Flare!');
      } else {
        oceanUniforms.uRipple.value.set(h.point.x, h.point.z, elapsedRef, 1.5);
        ctx.toast('Ocean Rogue Swell Triggered');
      }
    }
  });

  function applyPreset(k) {
    targetPreset = PRESETS[k];
    ctx.toast(`Weather: ${targetPreset.name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') applyPreset('storm');
    else if (key === '2') applyPreset('sunset');
    else if (key === '3') applyPreset('midnight');
    else if (key === '4') applyPreset('foggy');
    else if (key === ' ' || key === 'Space') {
      live.rogueSurge = 1.6;
      live.beaconFlash = 2.0;
      oceanUniforms.uRipple.value.set(cliffX + 8.0, cliffZ + 6.0, elapsedRef, 1.8);
      ctx.toast('Foghorn Beacon Flash & Rogue Swell!');
    }
  });

  // --- Parked Camera & Animation Loop ---
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;
  let beamAngle = 0.0;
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
    live.oceanDeep.lerp(targetPreset.oceanDeep, blend);
    live.oceanScatter.lerp(targetPreset.oceanScatter, blend);
    live.sunColor.lerp(targetPreset.sunColor, blend);
    live.sunIntensity += (targetPreset.sunIntensity - live.sunIntensity) * blend;
    live.sunDir.lerp(targetPreset.sunDir, blend).normalize();
    live.hemiSky.lerp(targetPreset.hemiSky, blend);
    live.hemiGround.lerp(targetPreset.hemiGround, blend);
    live.hemiIntensity += (targetPreset.hemiIntensity - live.hemiIntensity) * blend;
    live.swellHeight += (targetPreset.swellHeight - live.swellHeight) * blend;
    live.beamOpacity += (targetPreset.beamOpacity - live.beamOpacity) * blend;
    live.beamColor.lerp(targetPreset.beamColor, blend);
    live.starsAmt += (targetPreset.starsAmt - live.starsAmt) * blend;
    live.exposure += (targetPreset.exposure - live.exposure) * blend;
    live.rogueSurge = Math.max(0.0, live.rogueSurge - dt * 0.55);
    live.beaconFlash = Math.max(0.0, live.beaconFlash - dt * 1.15);

    renderer.toneMappingExposure = live.exposure;
    scene.background.copy(live.fogColor);
    scene.fog.color.copy(live.fogColor);
    scene.fog.density = live.fogDensity;

    sunLight.color.copy(live.sunColor);
    sunLight.intensity = live.sunIntensity;
    sunLight.position.copy(live.sunDir).multiplyScalar(70);

    hemiLight.color.copy(live.hemiSky);
    hemiLight.groundColor.copy(live.hemiGround);
    hemiLight.intensity = live.hemiIntensity;

    // Rotate twin lighthouse beams smoothly + subtle cursor direction bias
    beamAngle += dt * 0.58;
    const totalBeamYaw = beamAngle + pointer.smoothX * 0.42;
    beaconPivot.rotation.y = totalBeamYaw;

    const effBeamOpacity = Math.min(1.15, live.beamOpacity + live.beaconFlash * 0.35);
    beamUniforms.uTime.value = elapsed;
    beamUniforms.uColor.value.copy(live.beamColor);
    beamUniforms.uOpacity.value = effBeamOpacity;
    beaconPointLight.intensity = 3.6 + effBeamOpacity * 3.2 + live.beaconFlash * 2.5;
    bloom.strength = 0.38 + live.beaconFlash * 0.14;

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uZenith.value.copy(live.skyZenith);
    skyUniforms.uHorizon.value.copy(live.skyHorizon);
    skyUniforms.uGlow.value.copy(live.skyGlow);
    skyUniforms.uSunDir.value.copy(live.sunDir);
    skyUniforms.uStars.value = live.starsAmt;

    const activeSwell = live.swellHeight + live.rogueSurge * 0.65;
    oceanUniforms.uTime.value = elapsed;
    oceanUniforms.uSwell.value = activeSwell;
    oceanUniforms.uDeepColor.value.copy(live.oceanDeep);
    oceanUniforms.uScatterColor.value.copy(live.oceanScatter);
    oceanUniforms.uSkyZenith.value.copy(live.skyZenith);
    oceanUniforms.uSkyHorizon.value.copy(live.skyHorizon);
    oceanUniforms.uSunDir.value.copy(live.sunDir);
    oceanUniforms.uSunColor.value.copy(live.sunColor);
    oceanUniforms.uBeamDir.value.set(Math.sin(totalBeamYaw), Math.cos(totalBeamYaw));
    oceanUniforms.uBeamColor.value.copy(live.beamColor);
    oceanUniforms.uBeamStrength.value = effBeamOpacity;

    // Sea spray physics around basalt cliffs
    const sp = sprayGeo.attributes.position.array;
    for (let i = 0; i < sprayCount; i++) {
      const idx = i * 3;
      const vIdx = i * 4;
      sprayVel[vIdx + 3] += dt * (0.65 + activeSwell * 0.25);
      if (sprayVel[vIdx + 3] > 1.0) {
        resetSprayParticle(i);
        sprayVel[vIdx + 3] = 0.0;
      } else {
        sprayVel[vIdx + 1] -= 5.8 * dt;
        sp[idx] += (sprayVel[vIdx] + pointer.smoothX * 1.1) * dt;
        sp[idx + 1] += sprayVel[vIdx + 1] * dt;
        sp[idx + 2] += sprayVel[vIdx + 2] * dt;
      }
    }
    sprayGeo.attributes.position.needsUpdate = true;
  });
}
