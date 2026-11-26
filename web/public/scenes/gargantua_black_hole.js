import * as THREE from 'three';

export const meta = {
  title: 'Gargantua Black Hole',
  category: 'Space & Shaders',
  author: 'Wallrus Core',
  description:
    'Relativistic raymarched Schwarzschild-Kerr black hole with Einstein-lensed accretion disk arcs, Doppler beaming, warped background starfield, and foreground orbital dust.',
  controls: [
    { key: '1', label: 'Interstellar Gold' },
    { key: '2', label: 'Quasar Blue-Jet' },
    { key: '3', label: 'Crimson Hawking' },
    { key: '4', label: 'Violet Kerr Spin' },
    { key: 'Space', label: 'Relativistic Flare' },
  ],
};

const PRESETS = [
  {
    name: 'Interstellar Gold',
    coreHot: new THREE.Color('#fff5dc'),
    approach: new THREE.Color('#9ad8ff'),
    midDisk: new THREE.Color('#ff9d3b'),
    recede: new THREE.Color('#8f2508'),
    jetColor: new THREE.Color('#6db8ff'),
    nebulaTint: new THREE.Color('#1a1228'),
    jetStrength: 0.08,
    spinSign: 1.0,
    diskDensity: 1.0,
    exposure: 1.06,
  },
  {
    name: 'Quasar Blue-Jet',
    coreHot: new THREE.Color('#f2fcff'),
    approach: new THREE.Color('#5ef2ff'),
    midDisk: new THREE.Color('#2d7dff'),
    recede: new THREE.Color('#4c1d95'),
    jetColor: new THREE.Color('#70efff'),
    nebulaTint: new THREE.Color('#091b32'),
    jetStrength: 0.95,
    spinSign: 1.15,
    diskDensity: 1.12,
    exposure: 1.10,
  },
  {
    name: 'Crimson Hawking',
    coreHot: new THREE.Color('#ffe6d5'),
    approach: new THREE.Color('#ffb36b'),
    midDisk: new THREE.Color('#dc2626'),
    recede: new THREE.Color('#45060a'),
    jetColor: new THREE.Color('#ff5436'),
    nebulaTint: new THREE.Color('#21090e'),
    jetStrength: 0.22,
    spinSign: 0.92,
    diskDensity: 0.95,
    exposure: 1.04,
  },
  {
    name: 'Violet Kerr Spin',
    coreHot: new THREE.Color('#fdf0ff'),
    approach: new THREE.Color('#7cf7ff'),
    midDisk: new THREE.Color('#c026d3'),
    recede: new THREE.Color('#31105e'),
    jetColor: new THREE.Color('#d946ef'),
    nebulaTint: new THREE.Color('#190b2e'),
    jetStrength: 0.52,
    spinSign: -1.28,
    diskDensity: 1.08,
    exposure: 1.08,
  },
];

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.06;
  camera.position.set(0.0, 2.05, 14.2);
  controls.target.set(0.0, 0.0, 0.0);
  controls.minDistance = 6.5;
  controls.maxDistance = 28.0;

  const bloom = ctx.enableBloom({
    strength: 0.48,
    radius: 0.46,
    threshold: 0.72,
  });

  // --- Relativistic Raymarched Black Hole Sky Sphere ---
  const skyGeo = new THREE.SphereGeometry(95.0, 64, 48);
  const bhUniforms = {
    uTime: { value: 0.0 },
    uCoreHot: { value: PRESETS[0].coreHot.clone() },
    uApproach: { value: PRESETS[0].approach.clone() },
    uMidDisk: { value: PRESETS[0].midDisk.clone() },
    uRecede: { value: PRESETS[0].recede.clone() },
    uJetColor: { value: PRESETS[0].jetColor.clone() },
    uNebulaTint: { value: PRESETS[0].nebulaTint.clone() },
    uJetStrength: { value: PRESETS[0].jetStrength },
    uSpinSign: { value: PRESETS[0].spinSign },
    uDiskDensity: { value: PRESETS[0].diskDensity },
    uFlare: { value: 0.0 },
    uShockRadius: { value: -10.0 },
    uShockAmp: { value: 0.0 },
    uShockAngle: { value: 0.0 },
  };

  const bhMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: bhUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      varying vec3 vWorldPos;

      uniform float uTime;
      uniform vec3 uCoreHot;
      uniform vec3 uApproach;
      uniform vec3 uMidDisk;
      uniform vec3 uRecede;
      uniform vec3 uJetColor;
      uniform vec3 uNebulaTint;
      uniform float uJetStrength;
      uniform float uSpinSign;
      uniform float uDiskDensity;
      uniform float uFlare;
      uniform float uShockRadius;
      uniform float uShockAmp;
      uniform float uShockAngle;

      float hash13(vec3 p3) {
        p3 = fract(p3 * 0.1031);
        p3 += dot(p3, p3.zyx + 31.32);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);

        float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);

        float nxy0 = mix(nx00, nx10, f.y);
        float nxy1 = mix(nx01, nx11, f.y);
        return mix(nxy0, nxy1, f.z);
      }

      float fbm3(vec3 p) {
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          sum += amp * noise3(p);
          p = p * 2.04 + vec3(7.1, 13.7, 5.3);
          amp *= 0.5;
        }
        return sum;
      }

      vec3 backgroundSky(vec3 dir) {
        // Warped starfield sampled on gravitationally deflected exit ray
        vec3 cellA = floor(dir * 190.0);
        vec3 localA = fract(dir * 190.0) - 0.5;
        float rndA = hash13(cellA);
        float starA = 0.0;
        if (rndA > 0.968) {
          vec3 jitter = vec3(
            hash13(cellA + 11.3),
            hash13(cellA + 27.9),
            hash13(cellA + 43.1)
          ) - 0.5;
          float d = length(localA - jitter * 0.45);
          starA = smoothstep(0.18, 0.0, d) * (0.4 + 0.8 * fract(rndA * 91.7));
        }

        vec3 cellB = floor(dir * 82.0 + 19.4);
        vec3 localB = fract(dir * 82.0 + 19.4) - 0.5;
        float rndB = hash13(cellB);
        float starB = 0.0;
        if (rndB > 0.986) {
          float d2 = length(localB);
          starB = smoothstep(0.22, 0.0, d2) * 1.15;
        }

        vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.85, 0.68), fract(rndA * 37.0));
        float galacticBand = exp(-abs(dir.y * 2.6 + dir.x * 0.55) * 3.2);
        float neb = fbm3(dir * 3.4 + vec3(0.0, 0.0, uTime * 0.012));
        float dust = smoothstep(0.38, 0.72, fbm3(dir * 6.5 + 4.2));

        vec3 sky = uNebulaTint * (0.32 + 0.95 * galacticBand * neb);
        sky *= (1.0 - 0.48 * dust * galacticBand);
        sky += starTint * (starA + starB);
        return sky;
      }

      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorldPos - cameraPosition);

        // Rotate world into tilted black hole frame (subtle cinematic roll)
        float tiltZ = 0.11;
        float cz = cos(tiltZ);
        float sz = sin(tiltZ);
        mat3 toDisk = mat3(
          cz,  sz, 0.0,
         -sz,  cz, 0.0,
          0.0, 0.0, 1.0
        );

        vec3 pos = toDisk * ro;
        vec3 vel = normalize(toDisk * rd);

        const float rs = 1.55;
        const float innerR = 2.38;
        const float outerR = 9.4;

        vec3 angMom = cross(pos, vel);
        float h2 = dot(angMom, angMom);

        vec3 accumColor = vec3(0.0);
        float transmittance = 1.0;
        bool swallowed = false;
        float minR = 999.0;

        for (int i = 0; i < 64; i++) {
          float r2 = dot(pos, pos);
          float r = sqrt(r2);
          minR = min(minR, r);

          if (r < rs) {
            swallowed = true;
            break;
          }
          if (r > 30.0 && i > 14) {
            break;
          }

          // Adaptive step size: fine near photon sphere, larger far away
          float dtStep = clamp((r - rs * 0.82) * 0.14, 0.045, 0.95);

          // Relativistic null geodesic bending: d2x/dlambda2 = -1.5 * rs * h^2 * x / r^5
          vec3 accel = -1.5 * rs * h2 * pos / pow(max(r2, 0.01), 2.5);
          vec3 nextVel = normalize(vel + accel * dtStep);
          vec3 nextPos = pos + 0.5 * (vel + nextVel) * dtStep;

          // Accretion disk equatorial crossing (captures direct disk + upper/lower Einstein rings!)
          if (pos.y * nextPos.y <= 0.0 && transmittance > 0.015) {
            float denom = abs(pos.y - nextPos.y);
            float frac = denom > 0.00001 ? clamp(abs(pos.y) / denom, 0.0, 1.0) : 0.5;
            vec3 hit = mix(pos, nextPos, frac);
            float diskR = length(hit.xz);

            if (diskR > innerR && diskR < outerR) {
              float radialNorm = (diskR - innerR) / (outerR - innerR);
              float innerFade = smoothstep(innerR, innerR + 0.42, diskR);
              float outerFade = 1.0 - smoothstep(outerR - 2.6, outerR, diskR);

              float angle = atan(hit.z, hit.x);
              float kepler = 2.75 / pow(max(diskR, 1.0), 1.18);
              float spiralPhase = angle * 2.0 - uSpinSign * (uTime * kepler - log(diskR) * 5.2);

              vec3 texCoord = vec3(
                cos(spiralPhase) * 1.8 + diskR * 1.35,
                sin(spiralPhase) * 1.8 + diskR * 1.35,
                diskR * 2.4 - uTime * 0.28
              );
              float turb = fbm3(texCoord);
              float rings = 0.55 + 0.45 * sin(diskR * 9.5 + turb * 5.2 - uTime * 1.6 * sign(uSpinSign));
              float wisps = smoothstep(0.24, 0.82, turb * 0.72 + rings * 0.38);

              // Relativistic Doppler beaming
              vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x)) * sign(uSpinSign);
              float orbSpeed = clamp(sqrt(0.78 * rs / max(diskR, rs)), 0.0, 0.72);
              float cosView = dot(tangent, -normalize(vel));
              float doppler = clamp(1.0 / max(1.0 - orbSpeed * cosView * 1.08, 0.32), 0.38, 2.25);

              // Temperature & relativistic color shift
              float hotInner = exp(-radialNorm * 3.1);
              vec3 diskCol = mix(uRecede, uMidDisk, clamp((doppler - 0.45) * 1.15, 0.0, 1.0));
              diskCol = mix(diskCol, uApproach, smoothstep(1.12, 1.95, doppler));
              diskCol = mix(diskCol, uCoreHot, hotInner * 0.68 + uFlare * 0.25);

              // Click gravitational lensing shockwave across the disk
              float angDiff = cos(angle - uShockAngle);
              float shockWave = exp(-pow((diskR - uShockRadius) * 1.65, 2.0)) * uShockAmp * (0.65 + 0.35 * angDiff);

              float intensity = wisps * innerFade * outerFade * uDiskDensity;
              intensity *= pow(max(doppler, 0.1), 2.15) * (1.0 + uFlare * 0.65 + shockWave * 1.8);

              vec3 shockTint = mix(diskCol, uCoreHot, 0.65);
              vec3 sampleCol = diskCol * intensity * 1.28 + shockTint * shockWave * innerFade * outerFade * 1.35;
              float alpha = clamp(intensity * 0.62 + shockWave * 0.35, 0.0, 0.92);

              accumColor += transmittance * sampleCol;
              transmittance *= (1.0 - alpha);
            }
          }

          // Relativistic polar jet emission along +/- Y spin axis
          float jetPower = uJetStrength + uFlare * 0.55;
          if (jetPower > 0.02) {
            float absY = abs(pos.y);
            if (absY > 1.3 && absY < 18.0) {
              float jetRadius = 0.26 + absY * 0.135;
              float cylDist = length(pos.xz);
              if (cylDist < jetRadius * 2.1) {
                float coreMask = exp(-pow(cylDist / jetRadius, 2.0) * 1.85);
                float helix = 0.55 + 0.45 * sin(absY * 2.8 - uTime * 6.5 + atan(pos.z, pos.x) * 2.0);
                float heightFade = smoothstep(1.3, 2.8, absY) * exp(-absY * 0.13);
                float jetSample = coreMask * helix * heightFade * jetPower * dtStep * 0.24;
                accumColor += transmittance * mix(uJetColor, uCoreHot, coreMask * 0.55) * jetSample;
              }
            }
          }

          pos = nextPos;
          vel = nextVel;
        }

        // Razor-sharp relativistic photon ring hugging critical impact boundary
        float photonRing = exp(-abs(minR - rs * 1.48) * 11.5) * (0.75 + 0.45 * uFlare);
        accumColor += transmittance * mix(uMidDisk, uCoreHot, 0.72) * photonRing * 0.82;

        if (!swallowed) {
          // Inverse tilt back to world sky orientation with bent ray
          mat3 fromDisk = mat3(
            cz, -sz, 0.0,
            sz,  cz, 0.0,
            0.0, 0.0, 1.0
          );
          vec3 exitDir = normalize(fromDisk * vel);
          accumColor += transmittance * backgroundSky(exitDir);
        }

        // Subtle vignette preserving crisp desktop contrast
        gl_FragColor = vec4(accumColor, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, bhMat);
  scene.add(skyMesh);

  // --- 3D Foreground Relativistic Accretion Dust & Sparks ---
  const DUST_COUNT = 2200;
  const dustGeo = new THREE.BufferGeometry();
  const dustOrbit = new Float32Array(DUST_COUNT * 4); // radius, angle0, yOffset, size
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustSeed = new Float32Array(DUST_COUNT);

  for (let i = 0; i < DUST_COUNT; i++) {
    const t = Math.random();
    const radius = 3.2 + Math.pow(t, 1.55) * 15.5;
    const angle = Math.random() * Math.PI * 2.0;
    const thickness = (0.08 + radialSpread(radius, noise, i)) * (Math.random() - 0.5);
    dustOrbit[i * 4 + 0] = radius;
    dustOrbit[i * 4 + 1] = angle;
    dustOrbit[i * 4 + 2] = thickness;
    dustOrbit[i * 4 + 3] = 0.7 + Math.random() * 1.7;
    dustSeed[i] = Math.random();

    dustPos[i * 3 + 0] = Math.cos(angle) * radius;
    dustPos[i * 3 + 1] = thickness;
    dustPos[i * 3 + 2] = Math.sin(angle) * radius;
  }

  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aOrbit', new THREE.BufferAttribute(dustOrbit, 4));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: bhUniforms.uTime,
      uSpinSign: bhUniforms.uSpinSign,
      uApproach: bhUniforms.uApproach,
      uMidDisk: bhUniforms.uMidDisk,
      uRecede: bhUniforms.uRecede,
      uFlare: bhUniforms.uFlare,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aOrbit;
      attribute float aSeed;

      uniform float uTime;
      uniform float uSpinSign;
      uniform float uFlare;

      varying float vDoppler;
      varying float vAlpha;
      varying float vSeed;

      void main() {
        float r = aOrbit.x;
        float omega = 2.4 / pow(max(r, 1.0), 1.22);
        float ang = aOrbit.y + uTime * omega * uSpinSign;

        vec3 localP = vec3(
          cos(ang) * r,
          aOrbit.z + sin(ang * 3.0 + uTime * 0.7) * 0.06,
          sin(ang) * r
        );

        // Match black hole 0.11 rad Z-roll
        float cz = cos(-0.11);
        float sz = sin(-0.11);
        vec3 tilted = vec3(
          cz * localP.x - sz * localP.y,
          sz * localP.x + cz * localP.y,
          localP.z
        );

        vec4 wp = modelMatrix * vec4(tilted, 1.0);
        vec3 toCam = normalize(cameraPosition - wp.xyz);
        vec3 tangent = normalize(vec3(-sin(ang), 0.0, cos(ang))) * sign(uSpinSign);

        // Occlude foreground particles directly behind Schwarzschild shadow cone
        float camDist = length(cameraPosition);
        vec3 camToPart = wp.xyz - cameraPosition;
        float proj = dot(camToPart, normalize(-cameraPosition));
        float perp = length(camToPart - normalize(-cameraPosition) * proj);
        float shadowMask = proj > camDist ? smoothstep(1.65, 2.75, perp) : 1.0;

        vDoppler = clamp(0.5 + 0.5 * dot(tangent, toCam), 0.0, 1.0);
        vAlpha = shadowMask * smoothstep(18.5, 5.0, r) * (0.35 + 0.45 * aSeed);
        vSeed = aSeed;

        vec4 mvPos = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((aOrbit.w * (22.0 + uFlare * 8.0)) / max(-mvPos.z, 1.0), 1.0, 9.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      varying float vDoppler;
      varying float vAlpha;
      varying float vSeed;

      uniform vec3 uApproach;
      uniform vec3 uMidDisk;
      uniform vec3 uRecede;
      uniform float uFlare;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float glow = exp(-d * d * 14.0);
        vec3 col = mix(uRecede, uMidDisk, smoothstep(0.15, 0.58, vDoppler));
        col = mix(col, uApproach, smoothstep(0.58, 0.95, vDoppler));
        col *= (0.85 + 0.5 * vSeed + uFlare * 0.45);

        gl_FragColor = vec4(col * glow, glow * vAlpha);
      }
    `,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // Invisible tilted equatorial plane for raycasted click shockwaves
  const diskPlane = new THREE.Plane(
    new THREE.Vector3(Math.sin(0.11), Math.cos(0.11), 0.0).normalize(),
    0.0
  );
  const clickHit = new THREE.Vector3();

  // --- Preset & Flare State ---
  let activePreset = 0;
  let flareEnergy = 0.0;
  let shockActive = false;
  let shockProgress = 0.0;
  let spinAccumulator = 0.0;

  function applyPreset(index) {
    activePreset = index;
    ctx.toast(`Preset: ${PRESETS[index].name}`);
  }

  ctx.onKey((key) => {
    if (key === '1') applyPreset(0);
    else if (key === '2') applyPreset(1);
    else if (key === '3') applyPreset(2);
    else if (key === '4') applyPreset(3);
    else if (key === ' ' || key === 'Space') {
      flareEnergy = 1.0;
      shockActive = true;
      shockProgress = 0.0;
      bhUniforms.uShockAngle.value = Math.random() * Math.PI * 2.0;
      ctx.toast('Relativistic Accretion Flare!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hit = raycaster.ray.intersectPlane(diskPlane, clickHit);
    shockActive = true;
    shockProgress = 0.0;
    if (hit && clickHit.length() < 16.0) {
      bhUniforms.uShockAngle.value = Math.atan2(clickHit.z, clickHit.x);
    } else {
      bhUniforms.uShockAngle.value = Math.atan2(raycaster.ray.direction.z, raycaster.ray.direction.x);
    }
    flareEnergy = Math.max(flareEnergy, 0.65);
    ctx.toast('Gravitational Lensing Shockwave');
  });

  // --- Parked Camera Persistence & Cursor Parallax ---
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

    // Smoothly blend uniforms toward active preset
    const target = PRESETS[activePreset];
    const blend = 1.0 - Math.exp(-safeDt * 3.2);
    bhUniforms.uCoreHot.value.lerp(target.coreHot, blend);
    bhUniforms.uApproach.value.lerp(target.approach, blend);
    bhUniforms.uMidDisk.value.lerp(target.midDisk, blend);
    bhUniforms.uRecede.value.lerp(target.recede, blend);
    bhUniforms.uJetColor.value.lerp(target.jetColor, blend);
    bhUniforms.uNebulaTint.value.lerp(target.nebulaTint, blend);
    bhUniforms.uJetStrength.value += (target.jetStrength - bhUniforms.uJetStrength.value) * blend;
    bhUniforms.uSpinSign.value += (target.spinSign - bhUniforms.uSpinSign.value) * blend;
    bhUniforms.uDiskDensity.value += (target.diskDensity - bhUniforms.uDiskDensity.value) * blend;

    renderer.toneMappingExposure += (target.exposure + flareEnergy * 0.08 - renderer.toneMappingExposure) * blend;
    bloom.strength = 0.46 + flareEnergy * 0.22;

    // Decay flare & advance shockwave
    flareEnergy = Math.max(0.0, flareEnergy - safeDt * 0.65);
    bhUniforms.uFlare.value = flareEnergy;

    if (shockActive) {
      shockProgress += safeDt * 5.2;
      bhUniforms.uShockRadius.value = 2.2 + shockProgress;
      bhUniforms.uShockAmp.value = Math.max(0.0, 1.0 - shockProgress / 8.5);
      if (shockProgress > 8.8) {
        shockActive = false;
        bhUniforms.uShockAmp.value = 0.0;
      }
    }

    spinAccumulator += safeDt * (1.0 + flareEnergy * 0.55);
    bhUniforms.uTime.value = spinAccumulator;
  });
}

function radialSpread(radius, noise, idx) {
  const n = noise.fbm2D(radius * 0.35, idx * 0.17, 3, 2.0, 0.5);
  return (0.25 + radius * 0.055) * (0.7 + 0.6 * Math.abs(n));
}
