import * as THREE from 'three';

export const meta = {
  title: 'Strange Attractor Flow',
  category: 'Particles & Simulation',
  author: 'Wallrus Core',
  description:
    'Live 3D strange attractor differential-equation simulation with 36 glowing bioluminescent ribbon trajectories and 4,000 phase-space particles morphing smoothly across Lorenz, Thomas, Aizawa, and Halvorsen systems.',
  controls: [
    { key: '1', label: 'Lorenz Butterfly' },
    { key: '2', label: 'Thomas Lattice' },
    { key: '3', label: 'Aizawa Torus' },
    { key: '4', label: 'Halvorsen Trefoil' },
    { key: 'Space', label: 'Chaotic Burst' },
  ],
};

const PRESETS = [
  {
    name: 'Lorenz Butterfly',
    slowCol: new THREE.Color('#0284c7'),
    midCol: new THREE.Color('#22d3ee'),
    fastCol: new THREE.Color('#fb923c'),
    bgTint: new THREE.Color('#050d1a'),
  },
  {
    name: 'Thomas Lattice',
    slowCol: new THREE.Color('#0f766e'),
    midCol: new THREE.Color('#10b981'),
    fastCol: new THREE.Color('#bef264'),
    bgTint: new THREE.Color('#041412'),
  },
  {
    name: 'Aizawa Torus',
    slowCol: new THREE.Color('#4c1d95'),
    midCol: new THREE.Color('#d946ef'),
    fastCol: new THREE.Color('#fde047'),
    bgTint: new THREE.Color('#10061e'),
  },
  {
    name: 'Halvorsen Trefoil',
    slowCol: new THREE.Color('#1d4ed8'),
    midCol: new THREE.Color('#f43f5e'),
    fastCol: new THREE.Color('#fef08a'),
    bgTint: new THREE.Color('#130714'),
  },
];

// Normalized world-space evaluation of all 4 differential equations (display radius ~12)
function sampleBlendedField(wx, wy, wz, weights, burst, ripplePos, rippleAmp, outVel) {
  let vx = 0.0;
  let vy = 0.0;
  let wzVel = 0.0;

  // 0: Lorenz (sigma = 10, rho = 28, beta = 8/3), world y = vertical z-axis of Lorenz
  const w0 = weights[0];
  if (w0 > 0.0005) {
    const s = 0.48;
    const x = wx / s;
    const z = wy / s + 25.5;
    const y = wz / s;
    const dx = 10.0 * (y - x);
    const dy = x * (28.0 - z) - y;
    const dz = x * y - 2.6666667 * z;
    const rate = 0.78 * s;
    vx += w0 * dx * rate;
    vy += w0 * dz * rate;
    wzVel += w0 * dy * rate;
  }

  // 1: Thomas cyclically symmetric attractor (b = 0.1998)
  const w1 = weights[1];
  if (w1 > 0.0005) {
    const s = 3.15;
    const x = wx / s;
    const y = wy / s;
    const z = wz / s;
    const b = 0.1998;
    const dx = Math.sin(y) - b * x;
    const dy = Math.sin(z) - b * y;
    const dz = Math.sin(x) - b * z;
    const rate = 4.2 * s;
    vx += w1 * dx * rate;
    vy += w1 * dy * rate;
    wzVel += w1 * dz * rate;
  }

  // 2: Aizawa torus-sphere vortex (a=0.95, b=0.7, c=0.6, d=3.5, e=0.25, f=0.1)
  const w2 = weights[2];
  if (w2 > 0.0005) {
    const s = 7.4;
    const x = Math.max(-2.2, Math.min(2.2, wx / s));
    const z = Math.max(-1.6, Math.min(2.6, wy / s + 0.72));
    const y = Math.max(-2.2, Math.min(2.2, wz / s));
    const dx = (z - 0.7) * x - 3.5 * y;
    const dy = 3.5 * x + (z - 0.7) * y;
    const dz = 0.6 + 0.95 * z - (z * z * z) / 3.0 - (x * x + y * y) * (1.0 + 0.25 * z) + 0.1 * z * x * x * x;
    const rate = 1.75 * s;
    vx += w2 * dx * rate;
    vy += w2 * dz * rate;
    wzVel += w2 * dy * rate;
  }

  // 3: Halvorsen 3-fold trefoil attractor (a = 1.4), basin-stabilized for smooth cross-morphs
  const w3 = weights[3];
  if (w3 > 0.0005) {
    const s = 1.32;
    const x = wx / s - 2.4;
    const y = wy / s - 2.4;
    const z = wz / s - 2.4;
    const cx = Math.max(-11.5, Math.min(4.8, x));
    const cy = Math.max(-11.5, Math.min(4.8, y));
    const cz = Math.max(-11.5, Math.min(4.8, z));
    const a = 1.4;
    let dx = -a * x - 4.0 * y - 4.0 * z - cy * cy;
    let dy = -a * y - 4.0 * z - 4.0 * x - cz * cz;
    let dz = -a * z - 4.0 * x - 4.0 * y - cx * cx;

    // Gentle basin restoring pull outside canonical trefoil envelope
    const rx = x + 2.4;
    const ry = y + 2.4;
    const rz = z + 2.4;
    const rDist = Math.sqrt(rx * rx + ry * ry + rz * rz);
    if (rDist > 8.5) {
      const pull = (rDist - 8.5) * 2.2;
      dx -= (rx / rDist) * pull;
      dy -= (ry / rDist) * pull;
      dz -= (rz / rDist) * pull;
    }

    const rate = 0.68 * s;
    vx += w3 * dx * rate;
    vy += w3 * dy * rate;
    wzVel += w3 * dz * rate;
  }

  // Spacebar chaotic phase-space swirl injection
  if (burst > 0.001) {
    vx += (-wz * 1.4 + Math.sin(wy * 0.9) * 8.0) * burst;
    vy += (Math.cos(wx * 0.8) * 7.5 - wy * 0.35) * burst;
    wzVel += (wx * 1.4 + Math.sin(wz * 0.9) * 8.0) * burst;
  }

  // Click localized curl-vortex ripple perturbation
  if (rippleAmp > 0.001) {
    const rx = wx - ripplePos.x;
    const ry = wy - ripplePos.y;
    const rz = wz - ripplePos.z;
    const d2 = rx * rx + ry * ry + rz * rz;
    const falloff = Math.exp(-d2 * 0.055) * rippleAmp * 26.0;
    vx += (-rz * 0.7 + rx * 0.35) * falloff;
    vy += (Math.sin(d2 * 0.5) * 0.8 + ry * 0.35) * falloff;
    wzVel += (rx * 0.7 + rz * 0.35) * falloff;
  }

  // Soft outer phase-space boundary containment
  const r2 = wx * wx + wy * wy + wz * wz;
  if (r2 > 324.0) {
    const r = Math.sqrt(r2);
    const pull = (r - 18.0) * 3.5;
    vx -= (wx / r) * pull;
    vy -= (wy / r) * pull;
    wzVel -= (wz / r) * pull;
  }

  outVel[0] = vx;
  outVel[1] = vy;
  outVel[2] = wzVel;
}

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.06;
  camera.position.set(0.0, 4.5, 29.5);
  controls.target.set(0.0, 0.0, 0.0);
  controls.minDistance = 10.0;
  controls.maxDistance = 58.0;

  const bloom = ctx.enableBloom({
    strength: 0.48,
    radius: 0.46,
    threshold: 0.69,
  });

  const shared = {
    uTime: { value: 0.0 },
    uSlowCol: { value: PRESETS[0].slowCol.clone() },
    uMidCol: { value: PRESETS[0].midCol.clone() },
    uFastCol: { value: PRESETS[0].fastCol.clone() },
    uBgTint: { value: PRESETS[0].bgTint.clone() },
    uRipplePos: { value: new THREE.Vector3() },
    uRippleAmp: { value: 0.0 },
    uBurst: { value: 0.0 },
  };

  // --- 1. Deep Phase-Space Observatory Sky & Reference Rings ---
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(120.0, 36, 24),
      new THREE.ShaderMaterial({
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
          uniform vec3 uBgTint;
          uniform vec3 uSlowCol;

          void main() {
            float horizon = exp(-abs(vDir.y) * 3.5);
            vec3 col = uBgTint + uSlowCol * horizon * 0.07;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    )
  );

  // Delicate mathematical phase-space reference rings
  const cageGroup = new THREE.Group();
  scene.add(cageGroup);
  const cageMat = new THREE.MeshBasicMaterial({
    color: '#1e3a5f',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let c = 0; c < 2; c++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(14.8 + c * 2.4, 14.86 + c * 2.4, 128), cageMat);
    if (c === 0) ring.rotation.x = Math.PI * 0.5;
    else ring.rotation.y = Math.PI * 0.5;
    cageGroup.add(ring);
  }

  // --- 2. 36 Multi-Strand Bioluminescent Ribbon Trajectories ---
  const STRAND_COUNT = 36;
  const SEGMENTS = 110; // vertices along each strand
  const TOTAL_VERTS = STRAND_COUNT * SEGMENTS * 2;
  const TOTAL_INDICES = STRAND_COUNT * (SEGMENTS - 1) * 6;

  // Ring-buffer history per strand: [STRAND_COUNT][SEGMENTS][x, y, z, speed]
  const strandTrails = [];
  const weights = [1.0, 0.0, 0.0, 0.0];
  const vTmpA = [0.0, 0.0, 0.0];
  const vTmpB = [0.0, 0.0, 0.0];
  const zeroRipple = new THREE.Vector3();

  function stepRK2(px, py, pz, h, burst, rPos, rAmp, outState) {
    sampleBlendedField(px, py, pz, weights, burst, rPos, rAmp, vTmpA);
    const mx = px + vTmpA[0] * h * 0.5;
    const my = py + vTmpA[1] * h * 0.5;
    const mz = pz + vTmpA[2] * h * 0.5;
    sampleBlendedField(mx, my, mz, weights, burst, rPos, rAmp, vTmpB);

    let nx = px + vTmpB[0] * h;
    let ny = py + vTmpB[1] * h;
    let nz = pz + vTmpB[2] * h;
    const spd = Math.sqrt(vTmpB[0] * vTmpB[0] + vTmpB[1] * vTmpB[1] + vTmpB[2] * vTmpB[2]);

    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
      nx = (Math.random() - 0.5) * 4.0;
      ny = (Math.random() - 0.5) * 4.0;
      nz = (Math.random() - 0.5) * 4.0;
    }
    outState[0] = nx;
    outState[1] = ny;
    outState[2] = nz;
    outState[3] = spd;
  }

  const stepOut = [0.0, 0.0, 0.0, 0.0];
  for (let s = 0; s < STRAND_COUNT; s++) {
    const ang = (s / STRAND_COUNT) * Math.PI * 2.0;
    let px = Math.cos(ang) * (2.5 + (s % 4) * 1.1) + noise.noise2D(s * 0.7, 1.3);
    let py = (Math.sin(ang * 2.0) - 0.2) * 3.2;
    let pz = Math.sin(ang) * (2.5 + (s % 4) * 1.1);

    // Pre-warm onto Lorenz attractor manifold so initial frame is already sculptural!
    for (let w = 0; w < 90; w++) {
      stepRK2(px, py, pz, 0.016, 0.0, zeroRipple, 0.0, stepOut);
      px = stepOut[0];
      py = stepOut[1];
      pz = stepOut[2];
    }

    const hist = new Float32Array(SEGMENTS * 4);
    for (let k = 0; k < SEGMENTS; k++) {
      stepRK2(px, py, pz, 0.014, 0.0, zeroRipple, 0.0, stepOut);
      px = stepOut[0];
      py = stepOut[1];
      pz = stepOut[2];
      hist[k * 4 + 0] = px;
      hist[k * 4 + 1] = py;
      hist[k * 4 + 2] = pz;
      hist[k * 4 + 3] = stepOut[3];
    }
    strandTrails.push({ hist, headIdx: SEGMENTS - 1 });
  }

  const ribbonGeo = new THREE.BufferGeometry();
  const ribbonPos = new Float32Array(TOTAL_VERTS * 3);
  const ribbonInfo = new Float32Array(TOTAL_VERTS * 3); // progress (0=tail..1=head), side (-1/+1), normalizedSpeed
  const indices = new Uint16Array(TOTAL_INDICES);

  let idxPtr = 0;
  for (let s = 0; s < STRAND_COUNT; s++) {
    const baseVert = s * SEGMENTS * 2;
    for (let k = 0; k < SEGMENTS - 1; k++) {
      const v0 = baseVert + k * 2;
      const v1 = v0 + 1;
      const v2 = v0 + 2;
      const v3 = v0 + 3;
      indices[idxPtr++] = v0;
      indices[idxPtr++] = v1;
      indices[idxPtr++] = v2;
      indices[idxPtr++] = v1;
      indices[idxPtr++] = v3;
      indices[idxPtr++] = v2;
    }
  }

  const posAttr = new THREE.BufferAttribute(ribbonPos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const infoAttr = new THREE.BufferAttribute(ribbonInfo, 3);
  infoAttr.setUsage(THREE.DynamicDrawUsage);

  ribbonGeo.setAttribute('position', posAttr);
  ribbonGeo.setAttribute('aRibbon', infoAttr);
  ribbonGeo.setIndex(new THREE.BufferAttribute(indices, 1));

  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 aRibbon;
      varying vec3 vRibbon;
      varying vec3 vWorldPos;
      void main() {
        vRibbon = aRibbon;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vRibbon;
      varying vec3 vWorldPos;

      uniform float uTime;
      uniform vec3 uSlowCol;
      uniform vec3 uMidCol;
      uniform vec3 uFastCol;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;

      void main() {
        float progress = vRibbon.x;
        float side = vRibbon.y;
        float speedNorm = clamp(vRibbon.z, 0.0, 1.0);

        // Smooth cylindrical tube profile across ribbon width
        float crossFade = exp(-side * side * 3.2);
        float trailFade = pow(progress, 1.45);
        float headFlare = smoothstep(0.92, 1.0, progress) * 0.85;

        vec3 col = mix(uSlowCol, uMidCol, smoothstep(0.08, 0.52, speedNorm));
        col = mix(col, uFastCol, smoothstep(0.52, 0.96, speedNorm));

        // Click perturbation bioluminescent glow
        float ripDist = length(vWorldPos - uRipplePos);
        float ripGlow = exp(-ripDist * 0.22) * uRippleAmp;
        col = mix(col, vec3(1.0, 0.98, 0.92), clamp(headFlare * 0.55 + ripGlow * 0.65, 0.0, 1.0));

        float pulse = 0.82 + 0.18 * sin(progress * 18.0 - uTime * 4.5);
        float alpha = crossFade * trailFade * pulse * (0.62 + headFlare + ripGlow * 0.85);
        gl_FragColor = vec4(col * alpha * 1.18, clamp(alpha, 0.0, 0.95));
      }
    `,
  });

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  scene.add(ribbonMesh);

  // --- 3. 4,000 Flowing Phase-Space Bioluminescent Particles ---
  const PARTICLE_COUNT = 4000;
  const partGeo = new THREE.BufferGeometry();
  const partPos = new Float32Array(PARTICLE_COUNT * 3);
  const partMeta = new Float32Array(PARTICLE_COUNT * 3); // normalizedSpeed, size, phase

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Seed particles along pre-warmed strand states with slight phase-space jitter
    const strand = strandTrails[i % STRAND_COUNT].hist;
    const seg = Math.floor(Math.random() * SEGMENTS) * 4;
    partPos[i * 3 + 0] = strand[seg + 0] + (Math.random() - 0.5) * 1.1;
    partPos[i * 3 + 1] = strand[seg + 1] + (Math.random() - 0.5) * 1.1;
    partPos[i * 3 + 2] = strand[seg + 2] + (Math.random() - 0.5) * 1.1;

    partMeta[i * 3 + 0] = Math.min(1.0, strand[seg + 3] / 22.0);
    partMeta[i * 3 + 1] = 0.75 + Math.random() * 1.65;
    partMeta[i * 3 + 2] = Math.random() * Math.PI * 2.0;
  }

  const partPosAttr = new THREE.BufferAttribute(partPos, 3);
  partPosAttr.setUsage(THREE.DynamicDrawUsage);
  const partMetaAttr = new THREE.BufferAttribute(partMeta, 3);
  partMetaAttr.setUsage(THREE.DynamicDrawUsage);

  partGeo.setAttribute('position', partPosAttr);
  partGeo.setAttribute('aMeta', partMetaAttr);

  const partMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 aMeta;
      uniform float uTime;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      varying float vSpeed;
      varying float vGlow;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float rip = exp(-length(wp.xyz - uRipplePos) * 0.2) * uRippleAmp;
        vSpeed = aMeta.x;
        vGlow = 0.65 + 0.35 * sin(uTime * 2.6 + aMeta.z) + rip * 1.2;

        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((aMeta.y * (22.0 + rip * 14.0)) / max(-mv.z, 1.0), 1.0, 9.5);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vSpeed;
      varying float vGlow;
      uniform vec3 uSlowCol;
      uniform vec3 uMidCol;
      uniform vec3 uFastCol;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 15.0);
        vec3 col = mix(uSlowCol, uMidCol, smoothstep(0.08, 0.52, vSpeed));
        col = mix(col, uFastCol, smoothstep(0.52, 0.96, vSpeed));

        gl_FragColor = vec4(col * core * vGlow, core * clamp(vGlow * 0.72, 0.0, 1.0));
      }
    `,
  });

  const particles = new THREE.Points(partGeo, partMat);
  particles.frustumCulled = false;
  scene.add(particles);

  // --- Controls, Click Perturbation & Simulation Loop ---
  let activeAttractor = 0;
  let burstEnergy = 0.0;
  let rippleAmp = 0.0;
  const clickPlane = new THREE.Plane();
  const camDir = new THREE.Vector3();
  const hitTarget = new THREE.Vector3();

  ctx.onKey((key) => {
    if (key === '1') {
      activeAttractor = 0;
      ctx.toast(`Attractor: ${PRESETS[0].name}`);
    } else if (key === '2') {
      activeAttractor = 1;
      ctx.toast(`Attractor: ${PRESETS[1].name}`);
    } else if (key === '3') {
      activeAttractor = 2;
      ctx.toast(`Attractor: ${PRESETS[2].name}`);
    } else if (key === '4') {
      activeAttractor = 3;
      ctx.toast(`Attractor: ${PRESETS[3].name}`);
    } else if (key === ' ' || key === 'Space') {
      burstEnergy = 1.0;
      ctx.toast('Chaotic Phase-Space Burst!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    camera.getWorldDirection(camDir);
    clickPlane.setFromNormalAndCoplanarPoint(camDir, controls.target);
    if (raycaster.ray.intersectPlane(clickPlane, hitTarget)) {
      hitTarget.clampLength(0.0, 14.5);
      shared.uRipplePos.value.copy(hitTarget);
      rippleAmp = 1.0;
      ctx.toast('Trajectory Vortex Perturbation!');
    }
  });

  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    const safeDt = Math.min(dt, 0.045);

    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.

    // Morph ODE vector-field weights & bioluminescent colors smoothly
    const wBlend = 1.0 - Math.exp(-safeDt * 2.4);
    for (let k = 0; k < 4; k++) {
      const goal = k === activeAttractor ? 1.0 : 0.0;
      weights[k] += (goal - weights[k]) * wBlend;
    }

    const p = PRESETS[activeAttractor];
    shared.uSlowCol.value.lerp(p.slowCol, wBlend);
    shared.uMidCol.value.lerp(p.midCol, wBlend);
    shared.uFastCol.value.lerp(p.fastCol, wBlend);
    shared.uBgTint.value.lerp(p.bgTint, wBlend);

    burstEnergy = Math.max(0.0, burstEnergy - safeDt * 1.15);
    rippleAmp = Math.max(0.0, rippleAmp - safeDt * 0.95);
    shared.uBurst.value = burstEnergy;
    shared.uRippleAmp.value = rippleAmp;

    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const rPos = shared.uRipplePos.value;

    // Advance 36 multi-strand trajectories (2 RK2 substeps for crisp smoothness)
    const subH = safeDt * 0.5;
    for (let s = 0; s < STRAND_COUNT; s++) {
      const st = strandTrails[s];
      const hist = st.hist;
      let hx = hist[st.headIdx * 4 + 0];
      let hy = hist[st.headIdx * 4 + 1];
      let hz = hist[st.headIdx * 4 + 2];

      stepRK2(hx, hy, hz, subH, burstEnergy, rPos, rippleAmp, stepOut);
      stepRK2(stepOut[0], stepOut[1], stepOut[2], subH, burstEnergy, rPos, rippleAmp, stepOut);

      st.headIdx = (st.headIdx + 1) % SEGMENTS;
      const writeBase = st.headIdx * 4;
      hist[writeBase + 0] = stepOut[0];
      hist[writeBase + 1] = stepOut[1];
      hist[writeBase + 2] = stepOut[2];
      hist[writeBase + 3] = stepOut[3];

      // Rebuild camera-facing tapered ribbon vertices from oldest tail (k=0) to newest head (k=SEGMENTS-1)
      const vertBase = s * SEGMENTS * 2;
      for (let k = 0; k < SEGMENTS; k++) {
        const curIdx = ((st.headIdx + 1 + k) % SEGMENTS) * 4;
        const prevIdx = ((st.headIdx + 1 + Math.max(0, k - 1)) % SEGMENTS) * 4;
        const nextIdx = ((st.headIdx + 1 + Math.min(SEGMENTS - 1, k + 1)) % SEGMENTS) * 4;

        const px = hist[curIdx + 0];
        const py = hist[curIdx + 1];
        const pz = hist[curIdx + 2];
        const spd = hist[curIdx + 3];

        let tx = hist[nextIdx + 0] - hist[prevIdx + 0];
        let ty = hist[nextIdx + 1] - hist[prevIdx + 1];
        let tz = hist[nextIdx + 2] - hist[prevIdx + 2];

        const vxCam = camX - px;
        const vyCam = camY - py;
        const vzCam = camZ - pz;

        // Cross(tangent, viewDir) for billboarded tube normal
        let nx = ty * vzCam - tz * vyCam;
        let ny = tz * vxCam - tx * vzCam;
        let nz = tx * vyCam - ty * vxCam;
        const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const progress = k / (SEGMENTS - 1);
        const halfWidth = (0.025 + 0.135 * progress) * (1.0 + burstEnergy * 0.35);
        const speedNorm = Math.min(1.0, spd / 24.0);

        const v0 = (vertBase + k * 2) * 3;
        const v1 = v0 + 3;

        ribbonPos[v0 + 0] = px - nx * halfWidth;
        ribbonPos[v0 + 1] = py - ny * halfWidth;
        ribbonPos[v0 + 2] = pz - nz * halfWidth;

        ribbonPos[v1 + 0] = px + nx * halfWidth;
        ribbonPos[v1 + 1] = py + ny * halfWidth;
        ribbonPos[v1 + 2] = pz + nz * halfWidth;

        ribbonInfo[v0 + 0] = progress;
        ribbonInfo[v0 + 1] = -1.0;
        ribbonInfo[v0 + 2] = speedNorm;

        ribbonInfo[v1 + 0] = progress;
        ribbonInfo[v1 + 1] = 1.0;
        ribbonInfo[v1 + 2] = speedNorm;
      }
    }
    posAttr.needsUpdate = true;
    infoAttr.needsUpdate = true;

    // Advance all 4,000 phase-space particles via RK2
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const b3 = i * 3;
      const px = partPos[b3 + 0];
      const py = partPos[b3 + 1];
      const pz = partPos[b3 + 2];

      stepRK2(px, py, pz, safeDt, burstEnergy, rPos, rippleAmp, stepOut);

      // Slow stochastic recycling keeps full attractor volume evenly populated
      if ((i + Math.floor(elapsed * 60.0)) % 997 === 0) {
        const st = strandTrails[i % STRAND_COUNT];
        const hIdx = st.headIdx * 4;
        partPos[b3 + 0] = st.hist[hIdx + 0] + (Math.random() - 0.5) * 0.65;
        partPos[b3 + 1] = st.hist[hIdx + 1] + (Math.random() - 0.5) * 0.65;
        partPos[b3 + 2] = st.hist[hIdx + 2] + (Math.random() - 0.5) * 0.65;
      } else {
        partPos[b3 + 0] = stepOut[0];
        partPos[b3 + 1] = stepOut[1];
        partPos[b3 + 2] = stepOut[2];
      }
      partMeta[b3 + 0] = Math.min(1.0, stepOut[3] / 24.0);
    }
    partPosAttr.needsUpdate = true;
    partMetaAttr.needsUpdate = true;

    // Gentle ambient rotation of mathematical reference rings & attractor group
    cageGroup.rotation.y = elapsed * 0.04;
    ribbonMesh.rotation.y = Math.sin(elapsed * 0.07) * 0.22;
    particles.rotation.y = ribbonMesh.rotation.y;

    bloom.strength = 0.48 + burstEnergy * 0.2 + rippleAmp * 0.14;
    shared.uTime.value = elapsed;
  });
}
