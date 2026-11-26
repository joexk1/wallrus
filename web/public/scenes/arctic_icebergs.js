import * as THREE from 'three';

export const meta = {
  title: 'Arctic Icebergs',
  category: 'Nature & Water',
  author: 'Wallrus Core',
  description:
    'Sculpted cathedral and tabular glacial icebergs with cyan subsurface translucency bobbing in dark reflective Arctic swell beneath sweeping northern lights and drifting pancake-ice floes.',
  controls: [
    { key: '1', label: 'Polar Twilight' },
    { key: '2', label: 'Emerald Borealis' },
    { key: '3', label: 'Midnight Sun Gold' },
    { key: '4', label: 'Deep Glacial Blue' },
    { key: 'Space', label: 'Aurora & Swell Surge' },
  ],
};

const PRESETS = {
  twilight: {
    name: 'Polar Twilight',
    skyZenith: new THREE.Color(0x09162e),
    skyHorizon: new THREE.Color(0x3b5882),
    skyGlow: new THREE.Color(0xfbbf94),
    fogColor: new THREE.Color(0x1f3352),
    fogDensity: 0.0062,
    waterDeep: new THREE.Color(0x041224),
    iceCore: new THREE.Color(0x14b8d4),
    sunColor: new THREE.Color(0xffd7ba),
    sunIntensity: 2.35,
    sunDir: new THREE.Vector3(-0.35, 0.16, -0.92).normalize(),
    hemiSky: new THREE.Color(0x7ca6d9),
    hemiGround: new THREE.Color(0x0d2138),
    hemiIntensity: 1.15,
    auroraAmt: 0.45,
    auroraPrimary: new THREE.Color(0x2dd4bf),
    auroraSecondary: new THREE.Color(0x818cf8),
    swellAmp: 0.55,
    exposure: 1.04,
  },
  borealis: {
    name: 'Emerald Borealis',
    skyZenith: new THREE.Color(0x030917),
    skyHorizon: new THREE.Color(0x0f2d42),
    skyGlow: new THREE.Color(0x10b981),
    fogColor: new THREE.Color(0x091c2e),
    fogDensity: 0.0058,
    waterDeep: new THREE.Color(0x020b17),
    iceCore: new THREE.Color(0x06b6d4),
    sunColor: new THREE.Color(0x9be7ff),
    sunIntensity: 1.65,
    sunDir: new THREE.Vector3(0.28, 0.26, -0.92).normalize(),
    hemiSky: new THREE.Color(0x38bdf8),
    hemiGround: new THREE.Color(0x081626),
    hemiIntensity: 1.0,
    auroraAmt: 1.0,
    auroraPrimary: new THREE.Color(0x10f59c),
    auroraSecondary: new THREE.Color(0xa855f7),
    swellAmp: 0.62,
    exposure: 1.1,
  },
  midnightsun: {
    name: 'Midnight Sun Gold',
    skyZenith: new THREE.Color(0x1b345c),
    skyHorizon: new THREE.Color(0xd98a5f),
    skyGlow: new THREE.Color(0xffe082),
    fogColor: new THREE.Color(0x52556b),
    fogDensity: 0.0054,
    waterDeep: new THREE.Color(0x0a1e33),
    iceCore: new THREE.Color(0x22d3ee),
    sunColor: new THREE.Color(0xffbe73),
    sunIntensity: 2.95,
    sunDir: new THREE.Vector3(0.05, 0.11, -0.99).normalize(),
    hemiSky: new THREE.Color(0xfde68a),
    hemiGround: new THREE.Color(0x1e2c42),
    hemiIntensity: 1.25,
    auroraAmt: 0.0,
    auroraPrimary: new THREE.Color(0x34d399),
    auroraSecondary: new THREE.Color(0x60a5fa),
    swellAmp: 0.48,
    exposure: 1.0,
  },
  glacial: {
    name: 'Deep Glacial Blue',
    skyZenith: new THREE.Color(0x071e3d),
    skyHorizon: new THREE.Color(0x26628f),
    skyGlow: new THREE.Color(0x7dd3fc),
    fogColor: new THREE.Color(0x143857),
    fogDensity: 0.0068,
    waterDeep: new THREE.Color(0x03182e),
    iceCore: new THREE.Color(0x00d4ff),
    sunColor: new THREE.Color(0xe0f2fe),
    sunIntensity: 2.25,
    sunDir: new THREE.Vector3(-0.42, 0.28, -0.86).normalize(),
    hemiSky: new THREE.Color(0x7dd3fc),
    hemiGround: new THREE.Color(0x0b2540),
    hemiIntensity: 1.2,
    auroraAmt: 0.25,
    auroraPrimary: new THREE.Color(0x38bdf8),
    auroraSecondary: new THREE.Color(0x2dd4bf),
    swellAmp: 0.68,
    exposure: 1.03,
  },
};

function buildGlacialIcebergGeometry(noise, cfg) {
  const geo = new THREE.CylinderGeometry(cfg.rTop, cfg.rBot, cfg.height, 34, 22, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const hNorm = (y + cfg.height * 0.5) / cfg.height; // 0 = keel, 1 = summit
    const ang = Math.atan2(z, x);

    const ridge = noise.ridged2D(
      Math.cos(ang) * 1.4 + cfg.seed,
      hNorm * 2.2 + Math.sin(ang) * 1.4 - cfg.seed,
      4
    );
    const facet = Math.floor(ridge * 6.0) / 6.0;
    const radialScale = 0.72 + ridge * 0.42 + facet * 0.16;

    x *= radialScale * cfg.stretchX;
    z *= radialScale * cfg.stretchZ;

    if (cfg.tabular) {
      // Crisp wind-sheared tabular plateau with crevasse striations
      if (hNorm > 0.78) {
        y = (0.78 + (hNorm - 0.78) * 0.22) * cfg.height - cfg.height * 0.5;
        y += noise.fbm2D(x * 0.35 + cfg.seed, z * 0.35, 3) * 0.28;
      }
    } else {
      // Twin-spired cathedral pinnacle iceberg
      const spireA = Math.exp(-Math.pow((x - cfg.rTop * 0.35) / (cfg.rTop * 0.75), 2.0));
      const spireB = Math.exp(-Math.pow((x + cfg.rTop * 0.45) / (cfg.rTop * 0.65), 2.0)) * 0.72;
      if (hNorm > 0.45) {
        y += (spireA + spireB) * ridge * cfg.spireBoost * (hNorm - 0.45);
      }
    }

    // Wave-carved waterline notch near y = -cfg.height * 0.15
    const notchMask = Math.exp(-Math.pow((hNorm - 0.32) * 7.5, 2.0));
    x *= 1.0 - notchMask * 0.14;
    z *= 1.0 - notchMask * 0.14;

    pos.setXYZ(i, x, y, z);
  }
  const faceted = geo.toNonIndexed();
  faceted.computeVertexNormals();
  return faceted;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 48;
  camera.near = 0.3;
  camera.far = 420;
  camera.position.set(0.0, 4.6, 26.5);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 2.8, -8.0);
  controls.minDistance = 9.0;
  controls.maxDistance = 64.0;
  controls.maxPolarAngle = Math.PI * 0.488;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.38,
    radius: 0.46,
    threshold: 0.74,
  });

  let targetPreset = PRESETS.twilight;
  const live = {
    skyZenith: targetPreset.skyZenith.clone(),
    skyHorizon: targetPreset.skyHorizon.clone(),
    skyGlow: targetPreset.skyGlow.clone(),
    fogColor: targetPreset.fogColor.clone(),
    fogDensity: targetPreset.fogDensity,
    waterDeep: targetPreset.waterDeep.clone(),
    iceCore: targetPreset.iceCore.clone(),
    sunColor: targetPreset.sunColor.clone(),
    sunIntensity: targetPreset.sunIntensity,
    sunDir: targetPreset.sunDir.clone(),
    hemiSky: targetPreset.hemiSky.clone(),
    hemiGround: targetPreset.hemiGround.clone(),
    hemiIntensity: targetPreset.hemiIntensity,
    auroraAmt: targetPreset.auroraAmt,
    auroraPrimary: targetPreset.auroraPrimary.clone(),
    auroraSecondary: targetPreset.auroraSecondary.clone(),
    swellAmp: targetPreset.swellAmp,
    exposure: targetPreset.exposure,
    surge: 0.0,
  };

  scene.background = live.fogColor.clone();
  scene.fog = new THREE.FogExp2(live.fogColor.getHex(), live.fogDensity);
  renderer.toneMappingExposure = live.exposure;

  // --- Polar Sky Dome ---
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: live.skyZenith.clone() },
    uHorizon: { value: live.skyHorizon.clone() },
    uGlow: { value: live.skyGlow.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uStars: { value: 0.65 },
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

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

        float sunCos = max(0.0, dot(d, normalize(uSunDir)));
        col += uGlow * pow(sunCos, 6.0) * 0.62;
        col += uGlow * smoothstep(0.9965, 0.999, sunCos) * 1.1;

        if (uStars > 0.05 && h > 0.12) {
          vec2 sg = floor(d.xz / (d.y + 0.18) * 105.0);
          float r = hash21(sg);
          if (r > 0.993) {
            float tw = 0.6 + 0.4 * sin(uTime * 2.6 + r * 70.0);
            col += vec3(0.88, 0.95, 1.0) * tw * uStars * smoothstep(0.12, 0.36, h);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 40, 26), skyMat));

  // --- Sweeping Multi-Curtain Polar Aurora Borealis ---
  const auroraUniforms = {
    uTime: { value: 0 },
    uAmt: { value: live.auroraAmt },
    uPrimary: { value: live.auroraPrimary.clone() },
    uSecondary: { value: live.auroraSecondary.clone() },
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
      uniform float uPointerX;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += (p.x * p.x) * 0.004;
        p.z += sin(p.x * 0.065 + uTime * 0.48 + uPointerX * 1.4) * 5.0 + cos(p.x * 0.12 - uTime * 0.32) * 2.6;
        p.y += sin(p.x * 0.05 + uTime * 0.25) * 1.6;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAmt;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec2 vUv;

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
        if (uAmt <= 0.01) discard;
        float rays = vnoise(vec2(vUv.x * 36.0 + uTime * 0.22, vUv.y * 2.2 - uTime * 0.12));
        rays += 0.5 * vnoise(vec2(vUv.x * 74.0 - uTime * 0.35, vUv.y * 3.6));
        rays = pow(clamp(rays / 1.4, 0.0, 1.0), 1.5);

        float vFade = smoothstep(0.02, 0.28, vUv.y) * (1.0 - smoothstep(0.48, 0.98, vUv.y));
        float hFade = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
        vec3 col = mix(uPrimary, uSecondary, smoothstep(0.2, 0.78, vUv.y));
        gl_FragColor = vec4(col * 1.15, rays * vFade * hFade * uAmt * 0.72);
      }
    `,
  });

  for (let i = 0; i < 3; i++) {
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(165, 28, 100, 12), auroraMat);
    cur.position.set(-8 + i * 10, 26.0 + i * 4.5, -62 - i * 14);
    cur.rotation.y = (i - 1) * 0.12;
    cur.rotation.x = 0.12;
    scene.add(cur);
  }

  // --- Lights ---
  const sunLight = new THREE.DirectionalLight(live.sunColor.getHex(), live.sunIntensity);
  sunLight.position.copy(live.sunDir).multiplyScalar(70);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    live.hemiSky.getHex(),
    live.hemiGround.getHex(),
    live.hemiIntensity
  );
  scene.add(hemiLight);

  // --- Sculpted Cathedral & Tabular Icebergs with Subsurface Cyan-Blue Shader ---
  const iceUniforms = {
    uSunDir: { value: live.sunDir.clone() },
    uSunColor: { value: live.sunColor.clone() },
    uHemiSky: { value: live.hemiSky.clone() },
    uIceCore: { value: live.iceCore.clone() },
    uFogColor: { value: live.fogColor.clone() },
    uFogDensity: { value: live.fogDensity },
  };

  const iceMat = new THREE.ShaderMaterial({
    uniforms: iceUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHemiSky;
      uniform vec3 uIceCore;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vLocalY;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float ndl = max(0.0, dot(N, L));
        float wrap = max(0.0, (dot(N, L) + 0.45) / 1.45);
        // Glacial subsurface scattering in thin ridges, overhangs & waterline keel
        float backScatter = pow(max(0.0, dot(-V, L + N * 0.45)), 2.5);
        float waterlineBlue = 1.0 - smoothstep(-0.3, 2.8, vWorldPos.y);
        float snowCap = smoothstep(0.55, 0.88, N.y) * smoothstep(1.2, 3.6, vWorldPos.y);

        vec3 snowWhite = vec3(0.93, 0.97, 1.0);
        vec3 glacialFace = mix(vec3(0.58, 0.80, 0.94), snowWhite, snowCap);
        glacialFace = mix(glacialFace, uIceCore * 0.92, waterlineBlue * 0.62);

        vec3 lit = glacialFace * (uHemiSky * 0.42 + uSunColor * (ndl * 0.62 + wrap * 0.22));
        lit += uIceCore * (backScatter * 0.55 + waterlineBlue * 0.22);

        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 48.0) * 0.42;
        lit += uSunColor * spec;

        float dist = length(vWorldPos - cameraPosition);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        lit = mix(lit, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(lit, 1.0);
      }
    `,
  });

  const bergSpecs = [
    { x: -3.2, z: -6.5, rTop: 3.2, rBot: 4.8, height: 11.5, stretchX: 1.25, stretchZ: 0.95, spireBoost: 5.8, tabular: false, seed: 1.4 },
    { x: 9.2, z: -13.5, rTop: 5.6, rBot: 6.4, height: 8.6, stretchX: 1.45, stretchZ: 0.88, spireBoost: 0.0, tabular: true, seed: 4.7 },
    { x: -15.5, z: -18.0, rTop: 4.4, rBot: 5.2, height: 9.4, stretchX: 1.3, stretchZ: 1.0, spireBoost: 4.2, tabular: false, seed: 8.2 },
    { x: 2.5, z: -28.0, rTop: 6.8, rBot: 7.8, height: 12.2, stretchX: 1.55, stretchZ: 0.85, spireBoost: 0.0, tabular: true, seed: 11.9 },
    { x: 18.5, z: -26.0, rTop: 3.8, rBot: 5.1, height: 10.8, stretchX: 1.1, stretchZ: 1.15, spireBoost: 5.2, tabular: false, seed: 15.3 },
  ];

  const icebergs = [];
  for (let i = 0; i < bergSpecs.length; i++) {
    const spec = bergSpecs[i];
    const bGeo = buildGlacialIcebergGeometry(noise, spec);
    const mesh = new THREE.Mesh(bGeo, iceMat);
    const baseY = spec.tabular ? 1.4 : 1.8;
    mesh.position.set(spec.x, baseY, spec.z);
    mesh.rotation.y = i * 1.15;
    scene.add(mesh);
    icebergs.push({ mesh, x: spec.x, z: spec.z, baseY, radius: spec.rBot, phase: i * 1.8 });
  }

  // --- Shared Arctic Ocean Swell Function (Used in JS for Floes & GLSL for Water) ---
  function arcticWaveY(x, z, t, amp) {
    return (
      (Math.sin(x * 0.16 + z * 0.12 + t * 1.15) * 0.45 +
        Math.cos(x * 0.09 - z * 0.19 + t * 0.85) * 0.35) *
      amp
    );
  }

  // --- Scattered Drifting Pancake-Ice Floes (InstancedMesh) ---
  const floeCount = 190;
  const floeGeo = new THREE.CylinderGeometry(0.65, 0.72, 0.18, 9);
  const fp = floeGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const vx = fp.getX(i);
    const vz = fp.getZ(i);
    const ang = Math.atan2(vz, vx);
    const warp = 1.0 + Math.sin(ang * 3.0) * 0.16 + Math.cos(ang * 5.0) * 0.08;
    fp.setX(i, vx * warp);
    fp.setZ(i, vz * warp);
  }
  floeGeo.computeVertexNormals();

  const floeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.55,
    metalness: 0.05,
  });
  const floes = new THREE.InstancedMesh(floeGeo, floeMat, floeCount);
  const floeData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < floeCount; i++) {
    let fx = (Math.random() - 0.5) * 58.0;
    let fz = -34.0 + Math.random() * 54.0;
    // Keep clear of hero iceberg cores
    for (const b of icebergs) {
      const dx = fx - b.x;
      const dz = fz - b.z;
      const d = Math.hypot(dx, dz);
      if (d < b.radius + 1.4) {
        fx += ((dx || 1.0) / Math.max(0.2, d)) * (b.radius + 1.8 - d);
        fz += ((dz || 1.0) / Math.max(0.2, d)) * (b.radius + 1.8 - d);
      }
    }
    const sc = 0.42 + Math.random() * 1.15;
    floeData.push({ x: fx, z: fz, scale: sc, rot: Math.random() * Math.PI * 2.0 });
    dummy.position.set(fx, 0.02, fz);
    dummy.scale.set(sc, 1.0, sc * (0.82 + (i % 3) * 0.12));
    dummy.rotation.set(0, floeData[i].rot, 0);
    dummy.updateMatrix();
    floes.setMatrixAt(i, dummy.matrix);
  }
  floes.instanceMatrix.needsUpdate = true;
  scene.add(floes);

  // --- Dark Reflective Arctic Swell GLSL Ocean ---
  const MAX_RIPPLES = 6;
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99.0, 0));
  let rippleIdx = 0;

  function addGlacialRipple(x, z, strength, now) {
    ripples[rippleIdx].set(x, z, now, strength);
    rippleIdx = (rippleIdx + 1) % MAX_RIPPLES;
  }

  const waterUniforms = {
    uTime: { value: 0 },
    uSwellAmp: { value: live.swellAmp },
    uWaterDeep: { value: live.waterDeep.clone() },
    uIceCore: { value: live.iceCore.clone() },
    uSkyZenith: { value: live.skyZenith.clone() },
    uSkyHorizon: { value: live.skyHorizon.clone() },
    uSunDir: { value: live.sunDir.clone() },
    uSunColor: { value: live.sunColor.clone() },
    uAuroraCol: { value: live.auroraPrimary.clone() },
    uAuroraAmt: { value: live.auroraAmt },
    uRipples: { value: ripples },
  };

  const waterGeo = new THREE.PlaneGeometry(230, 210, 150, 150);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(0, 0, -28);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwellAmp;
      uniform vec4 uRipples[6];
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 p = wp.xz;

        float h = (sin(p.x * 0.16 + p.y * 0.12 + uTime * 1.15) * 0.45
                 + cos(p.x * 0.09 - p.y * 0.19 + uTime * 0.85) * 0.35) * uSwellAmp;
        float gx = (cos(p.x * 0.16 + p.y * 0.12 + uTime * 1.15) * 0.45 * 0.16
                 - sin(p.x * 0.09 - p.y * 0.19 + uTime * 0.85) * 0.35 * 0.09) * uSwellAmp;
        float gz = (cos(p.x * 0.16 + p.y * 0.12 + uTime * 1.15) * 0.45 * 0.12
                 + sin(p.x * 0.09 - p.y * 0.19 + uTime * 0.85) * 0.35 * 0.19) * uSwellAmp;

        for (int i = 0; i < 6; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 5.5 && rp.w > 0.01) {
            vec2 diff = p - rp.xy;
            float d = length(diff) + 0.01;
            float rad = age * 4.8;
            float env = exp(-abs(d - rad) * 0.7) * exp(-age * 0.55) * rp.w;
            h += sin((d - rad) * 3.2) * env * 0.32;
            float dw = cos((d - rad) * 3.2) * 3.2 * env * 0.32;
            gx += (diff.x / d) * dw;
            gz += (diff.y / d) * dw;
          }
        }

        wp.y += h;
        vWorldPos = wp.xyz;
        vNormal = normalize(vec3(-gx, 1.0, -gz));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uIceCore;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAuroraCol;
      uniform float uAuroraAmt;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        vec2 p = vWorldPos.xz;
        float rippleX = sin(p.x * 2.4 + uTime * 1.3) * 0.03 + cos(p.y * 3.1 - uTime * 1.1) * 0.025;
        float rippleZ = cos(p.y * 2.7 + uTime * 1.0) * 0.03 + sin((p.x - p.y) * 2.2 + uTime * 0.9) * 0.025;
        vec3 N = normalize(vNormal + vec3(rippleX, 0.0, rippleZ));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.8);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(abs(R.y), 0.0, 1.0));

        // Shimmering aurora reflection across dark Arctic water
        float aurWave = 0.5 + 0.5 * sin(p.x * 0.14 + uTime * 0.6 + N.x * 8.0);
        skyRefl += uAuroraCol * uAuroraAmt * aurWave * 0.32;

        // Underwater turquoise keel glow around foreground & midground icebergs
        float keelGlow = exp(-length(p - vec2(-3.2, -6.5)) * 0.19)
                       + exp(-length(p - vec2(9.2, -13.5)) * 0.15)
                       + exp(-length(p - vec2(-15.5, -18.0)) * 0.16);
        vec3 trough = mix(uWaterDeep, uIceCore * 0.48, clamp(keelGlow, 0.0, 0.85));

        vec3 col = mix(trough, skyRefl, clamp(0.2 + fresnel * 0.78, 0.0, 0.95));

        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(0.0, dot(N, H)), 95.0) * 1.15;
        col += uSunColor * spec;

        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, uSkyHorizon * 0.78, smoothstep(38.0, 145.0, dist) * 0.88);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  scene.add(waterMesh);

  // --- Crisp Blowing Diamond-Dust Ice Mist + Interactive Sparkle Plumes ---
  const mistCount = 1600;
  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = (Math.random() - 0.5) * 65.0;
    mistPos[i * 3 + 1] = 0.2 + Math.random() * 16.0;
    mistPos[i * 3 + 2] = -32.0 + Math.random() * 56.0;
  }
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({
    color: 0xe0f2fe,
    size: 0.12,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  scene.add(new THREE.Points(mistGeo, mistMat));

  // Interactive ice-sparkle plume buffer
  const sparkMax = 180;
  const sparkParticles = [];
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(sparkMax * 3);
  for (let i = 0; i < sparkMax; i++) sparkPos[i * 3 + 1] = -9999.0;
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    color: 0x7dd3fc,
    size: 0.24,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  scene.add(new THREE.Points(sparkGeo, sparkMat));

  function spawnIcePlume(pt) {
    for (let i = 0; i < 42; i++) {
      if (sparkParticles.length >= sparkMax) sparkParticles.shift();
      const ang = Math.random() * Math.PI * 2.0;
      const spd = 1.2 + Math.random() * 3.6;
      sparkParticles.push({
        x: pt.x,
        y: Math.max(0.2, pt.y),
        z: pt.z,
        vx: Math.cos(ang) * spd,
        vy: 2.5 + Math.random() * 4.2,
        vz: Math.sin(ang) * spd,
        life: 1.0,
      });
    }
  }

  let elapsedRef = 0;

  ctx.onClick(({ raycaster }) => {
    const targets = [waterMesh, ...icebergs.map((b) => b.mesh)];
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      addGlacialRipple(pt.x, pt.z, 1.45, elapsedRef);
      spawnIcePlume(pt);
      ctx.toast('Glacial Wave Ripple & Ice-Sparkle Plume!');
    }
  });

  function applyPreset(k) {
    targetPreset = PRESETS[k];
    ctx.toast(`Arctic Light: ${targetPreset.name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') applyPreset('twilight');
    else if (key === '2') applyPreset('borealis');
    else if (key === '3') applyPreset('midnightsun');
    else if (key === '4') applyPreset('glacial');
    else if (key === ' ' || key === 'Space') {
      live.surge = 1.8;
      addGlacialRipple(-3.2, -6.5, 1.6, elapsedRef);
      spawnIcePlume(new THREE.Vector3(-3.2, 1.2, -5.2));
      ctx.toast('Aurora & Glacial Swell Surge!');
    }
  });

  // --- Parked Camera & Animation Loop ---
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
    live.iceCore.lerp(targetPreset.iceCore, blend);
    live.sunColor.lerp(targetPreset.sunColor, blend);
    live.sunIntensity += (targetPreset.sunIntensity - live.sunIntensity) * blend;
    live.sunDir.lerp(targetPreset.sunDir, blend).normalize();
    live.hemiSky.lerp(targetPreset.hemiSky, blend);
    live.hemiGround.lerp(targetPreset.hemiGround, blend);
    live.hemiIntensity += (targetPreset.hemiIntensity - live.hemiIntensity) * blend;
    live.auroraAmt += (targetPreset.auroraAmt - live.auroraAmt) * blend;
    live.auroraPrimary.lerp(targetPreset.auroraPrimary, blend);
    live.auroraSecondary.lerp(targetPreset.auroraSecondary, blend);
    live.swellAmp += (targetPreset.swellAmp - live.swellAmp) * blend;
    live.exposure += (targetPreset.exposure - live.exposure) * blend;
    live.surge = Math.max(0.0, live.surge - dt * 0.65);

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

    const effAurora = Math.min(1.2, live.auroraAmt + live.surge * 0.48);
    const effSwell = live.swellAmp + live.surge * 0.35;
    bloom.strength = 0.34 + effAurora * 0.14;

    skyUniforms.uTime.value = elapsed;
    skyUniforms.uZenith.value.copy(live.skyZenith);
    skyUniforms.uHorizon.value.copy(live.skyHorizon);
    skyUniforms.uGlow.value.copy(live.skyGlow);
    skyUniforms.uSunDir.value.copy(live.sunDir);
    skyUniforms.uStars.value = THREE.MathUtils.clamp(effAurora * 0.85 + 0.15, 0.0, 1.0);

    auroraUniforms.uTime.value = elapsed;
    auroraUniforms.uAmt.value = effAurora;
    auroraUniforms.uPrimary.value.copy(live.auroraPrimary);
    auroraUniforms.uSecondary.value.copy(live.auroraSecondary);
    auroraUniforms.uPointerX.value = pointer.smoothX;

    iceUniforms.uSunDir.value.copy(live.sunDir);
    iceUniforms.uSunColor.value.copy(live.sunColor);
    iceUniforms.uHemiSky.value.copy(live.hemiSky);
    iceUniforms.uIceCore.value.copy(live.iceCore);
    iceUniforms.uFogColor.value.copy(live.fogColor);
    iceUniforms.uFogDensity.value = live.fogDensity;

    waterUniforms.uTime.value = elapsed;
    waterUniforms.uSwellAmp.value = effSwell;
    waterUniforms.uWaterDeep.value.copy(live.waterDeep);
    waterUniforms.uIceCore.value.copy(live.iceCore);
    waterUniforms.uSkyZenith.value.copy(live.skyZenith);
    waterUniforms.uSkyHorizon.value.copy(live.skyHorizon);
    waterUniforms.uSunDir.value.copy(live.sunDir);
    waterUniforms.uSunColor.value.copy(live.sunColor);
    waterUniforms.uAuroraCol.value.copy(live.auroraPrimary);
    waterUniforms.uAuroraAmt.value = effAurora;

    // Gentle buoyant bobbing & pitch/roll of hero icebergs
    for (let i = 0; i < icebergs.length; i++) {
      const b = icebergs[i];
      b.mesh.position.y = b.baseY + Math.sin(elapsed * 0.72 + b.phase) * (0.14 * effSwell);
      b.mesh.rotation.z = Math.sin(elapsed * 0.54 + b.phase) * 0.018 * effSwell;
      b.mesh.rotation.x = Math.cos(elapsed * 0.48 + b.phase) * 0.015 * effSwell;
    }

    // Bobbing pancake-ice floes locked to the Arctic swell
    for (let i = 0; i < floeCount; i++) {
      const fd = floeData[i];
      fd.x += dt * 0.14;
      if (fd.x > 30.0) fd.x = -30.0;
      const wy = arcticWaveY(fd.x, fd.z, elapsed, effSwell) + 0.03;
      dummy.position.set(fd.x, wy, fd.z);
      dummy.rotation.set(
        Math.sin(elapsed + i) * 0.06 * effSwell,
        fd.rot,
        Math.cos(elapsed * 0.9 + i) * 0.06 * effSwell
      );
      dummy.scale.set(fd.scale, 1.0, fd.scale * 0.9);
      dummy.updateMatrix();
      floes.setMatrixAt(i, dummy.matrix);
    }
    floes.instanceMatrix.needsUpdate = true;

    // Blowing diamond-dust ice crystals
    const mp = mistGeo.attributes.position.array;
    const windX = 1.65 + pointer.smoothX * 2.2;
    for (let i = 0; i < mistCount; i++) {
      const idx = i * 3;
      mp[idx] += windX * dt;
      mp[idx + 1] += Math.sin(elapsed * 1.4 + i) * 0.25 * dt;
      if (mp[idx] > 32.5) mp[idx] = -32.5;
    }
    mistGeo.attributes.position.needsUpdate = true;

    // Update interactive ice-sparkle bursts
    for (let i = sparkParticles.length - 1; i >= 0; i--) {
      const s = sparkParticles[i];
      s.life -= dt * 0.95;
      if (s.life <= 0) {
        sparkParticles.splice(i, 1);
        continue;
      }
      s.vy -= 6.8 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
    }
    for (let i = 0; i < sparkMax; i++) {
      const idx = i * 3;
      if (i < sparkParticles.length) {
        sparkPos[idx] = sparkParticles[i].x;
        sparkPos[idx + 1] = sparkParticles[i].y;
        sparkPos[idx + 2] = sparkParticles[i].z;
      } else {
        sparkPos[idx + 1] = -9999.0;
      }
    }
    sparkGeo.attributes.position.needsUpdate = true;
  });
}
