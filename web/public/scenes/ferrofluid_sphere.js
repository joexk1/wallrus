import * as THREE from 'three';

export const meta = {
  title: 'Magnetic Ferrofluid Sculpture',
  category: 'Particles & Simulation',
  author: 'Wallrus Core',
  description:
    'Levitating liquid-chrome magnetic ferrofluid sphere with analytical normal-perturbed harmonic spikes that sharpen toward your cursor, framed by orbiting micro-droplets.',
  controls: [
    { key: '1', label: 'Obsidian Chrome' },
    { key: '2', label: 'Iridescent Oil-Slick' },
    { key: '3', label: 'Liquid Gold' },
    { key: '4', label: 'Cobalt Plasma' },
    { key: 'Space', label: 'Magnetic Spike Surge' },
  ],
};

const PRESETS = {
  '1': {
    name: 'Obsidian Chrome',
    bgTop: new THREE.Color(0x0b101b),
    bgBot: new THREE.Color(0x03050a),
    baseTint: new THREE.Color(0x090d14),
    specColor: new THREE.Color(0xeef6ff),
    rimColor: new THREE.Color(0x7dd3fc),
    creviceGlow: new THREE.Color(0x000000),
    iridescence: 0.08,
    f0: 0.38,
    spikeAmp: 0.95,
    spikeFreq: 4.8,
    exposure: 1.08,
  },
  '2': {
    name: 'Iridescent Oil-Slick',
    bgTop: new THREE.Color(0x10091e),
    bgBot: new THREE.Color(0x04020a),
    baseTint: new THREE.Color(0x0b0714),
    specColor: new THREE.Color(0xffffff),
    rimColor: new THREE.Color(0xf472b6),
    creviceGlow: new THREE.Color(0x0f172a),
    iridescence: 0.95,
    f0: 0.44,
    spikeAmp: 1.05,
    spikeFreq: 5.2,
    exposure: 1.1,
  },
  '3': {
    name: 'Liquid Gold',
    bgTop: new THREE.Color(0x171006),
    bgBot: new THREE.Color(0x060402),
    baseTint: new THREE.Color(0x2b1704),
    specColor: new THREE.Color(0xffd66b),
    rimColor: new THREE.Color(0xff9d2e),
    creviceGlow: new THREE.Color(0x1a0b02),
    iridescence: 0.14,
    f0: 0.82,
    spikeAmp: 0.92,
    spikeFreq: 4.5,
    exposure: 1.04,
  },
  '4': {
    name: 'Cobalt Plasma',
    bgTop: new THREE.Color(0x051226),
    bgBot: new THREE.Color(0x02050d),
    baseTint: new THREE.Color(0x061a38),
    specColor: new THREE.Color(0x93c5fd),
    rimColor: new THREE.Color(0x00f0ff),
    creviceGlow: new THREE.Color(0x0ea5e9),
    iridescence: 0.32,
    f0: 0.52,
    spikeAmp: 1.12,
    spikeFreq: 5.6,
    exposure: 1.08,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls } = ctx;

  camera.fov = 45;
  camera.near = 0.2;
  camera.far = 140;
  camera.position.set(0.0, 0.5, 11.2);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 0.0, 0.0);
  controls.minDistance = 5.6;
  controls.maxDistance = 24.0;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.42,
    radius: 0.45,
    threshold: 0.72,
  });

  let targetPreset = PRESETS['1'];
  const state = {
    bgTop: targetPreset.bgTop.clone(),
    bgBot: targetPreset.bgBot.clone(),
    baseTint: targetPreset.baseTint.clone(),
    specColor: targetPreset.specColor.clone(),
    rimColor: targetPreset.rimColor.clone(),
    creviceGlow: targetPreset.creviceGlow.clone(),
    iridescence: targetPreset.iridescence,
    f0: targetPreset.f0,
    spikeAmp: targetPreset.spikeAmp,
    spikeFreq: targetPreset.spikeFreq,
    exposure: targetPreset.exposure,
    surge: 0.0,
    pulseAmp: 0.0,
    pulsePhase: 0.0,
    pulseDir: new THREE.Vector3(0, 0, 1),
    magnetDir: new THREE.Vector3(0.2, 0.25, 0.95).normalize(),
  };

  renderer.toneMappingExposure = state.exposure;
  scene.background = state.bgBot.clone();

  // --- Studio Dark-Matter Cyclorama Dome ---
  const bgUniforms = {
    uTop: { value: state.bgTop.clone() },
    uBot: { value: state.bgBot.clone() },
    uRim: { value: state.rimColor.clone() },
    uSurge: { value: 0.0 },
  };
  const bgMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: bgUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uBot;
      uniform vec3 uRim;
      uniform float uSurge;
      varying vec3 vDir;

      void main() {
        float t = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBot, uTop, smoothstep(0.15, 0.88, t));
        float radialGlow = exp(-length(vDir.xy - vec2(0.0, 0.06)) * 2.6);
        col += uRim * radialGlow * (0.09 + uSurge * 0.08);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(65, 40, 28), bgMat));

  // --- Magnetic Induction Containment Ring Below Sphere ---
  const ringUniforms = {
    uColor: { value: state.rimColor.clone() },
    uTime: { value: 0.0 },
    uSurge: { value: 0.0 },
  };
  const ringGeo = new THREE.RingGeometry(3.4, 5.2, 96);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: ringUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uSurge;
      varying vec2 vPos;

      void main() {
        float r = length(vPos);
        float a = atan(vPos.y, vPos.x);
        float innerTrack = exp(-pow((r - 3.65) * 14.0, 2.0));
        float outerTrack = exp(-pow((r - 4.85) * 18.0, 2.0));
        float ticks = step(0.65, sin(a * 36.0 + uTime * 1.8)) * exp(-pow((r - 4.25) * 9.0, 2.0));
        float alpha = (innerTrack * 0.55 + outerTrack * 0.35 + ticks * 0.32) * (0.55 + uSurge * 0.45);
        gl_FragColor = vec4(uColor * (1.1 + uSurge * 0.5), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const baseRing = new THREE.Mesh(ringGeo, ringMat);
  baseRing.position.y = -4.55;
  scene.add(baseRing);

  // --- Core High-Subdivision Ferrofluid Sphere (IcosahedronGeometry(3.2, 64)) ---
  const ferroGeo = new THREE.IcosahedronGeometry(3.2, 64);
  const ferroUniforms = {
    uTime: { value: 0.0 },
    uMagnetDir: { value: state.magnetDir.clone() },
    uSpikeAmp: { value: state.spikeAmp },
    uSpikeFreq: { value: state.spikeFreq },
    uSurge: { value: 0.0 },
    uPulseAmp: { value: 0.0 },
    uPulsePhase: { value: 0.0 },
    uPulseDir: { value: state.pulseDir.clone() },
    uBaseTint: { value: state.baseTint.clone() },
    uSpecColor: { value: state.specColor.clone() },
    uRimColor: { value: state.rimColor.clone() },
    uCreviceGlow: { value: state.creviceGlow.clone() },
    uIridescence: { value: state.iridescence },
    uF0: { value: state.f0 },
  };

  const ferroMat = new THREE.ShaderMaterial({
    uniforms: ferroUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uMagnetDir;
      uniform float uSpikeAmp;
      uniform float uSpikeFreq;
      uniform float uSurge;
      uniform float uPulseAmp;
      uniform float uPulsePhase;
      uniform vec3 uPulseDir;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vSpikeHeight;

      // Smooth 3D Simplex Noise + Multi-Harmonic Ferrofluid Spike Field
      vec4 permute(vec4 x) {
        return mod(((x * 34.0) + 1.0) * x, 289.0);
      }
      vec4 taylorInvSqrt(vec4 r) {
        return 1.79284291400159 - 0.85373472095314 * r;
      }
      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod(i, 289.0);
        vec4 p = permute(permute(permute(
          i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 1.0 / 7.0;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
      }

      float ferroField(vec3 dir) {
        vec3 mag = normalize(uMagnetDir + vec3(0.0, 0.0001, 0.0));
        float align = clamp(dot(dir, mag) * 0.5 + 0.5, 0.0, 1.0);
        float focus = pow(align, 1.85);

        float freq = uSpikeFreq + focus * 2.4 + uSurge * 1.8;
        vec3 q = dir * freq + vec3(uTime * 0.24, -uTime * 0.19, uTime * 0.15);

        // Rosensweig instability cellular-harmonic cones
        float n1 = snoise(q * 0.62);
        float gyroid = sin(q.x * 1.7) * cos(q.y * 1.7) + sin(q.y * 1.7) * cos(q.z * 1.7) + sin(q.z * 1.7) * cos(q.x * 1.7);
        float raw = clamp((n1 * 0.55 + gyroid * 0.34) * 0.5 + 0.5, 0.0, 1.0);

        // Conical magnetic sharpening toward cursor pole
        float sharpness = mix(2.2, 4.2, focus) + uSurge * 1.1;
        float cones = pow(raw, sharpness);

        float breath = 0.08 * sin(dir.y * 3.0 - uTime * 1.4);
        float amp = uSpikeAmp * (0.36 + focus * 1.18 + uSurge * 0.85);

        // Click standing-wave harmonic ripple from clicked pole
        float angDist = acos(clamp(dot(dir, normalize(uPulseDir + vec3(0.0, 0.0001, 0.0))), -0.9999, 0.9999));
        float standing = cos(angDist * 14.0 - uPulsePhase) * exp(-angDist * 0.75) * uPulseAmp;

        return cones * amp + breath + standing * 0.48;
      }

      vec3 evalSurface(vec3 dir, out float hOut) {
        float h = ferroField(dir);
        hOut = h;
        return dir * (3.2 + h);
      }

      void main() {
        vec3 dir = normalize(position);

        // Orthonormal tangent frame on unit sphere for analytical normal perturbation
        vec3 upRef = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangent = normalize(cross(upRef, dir));
        vec3 bitangent = cross(dir, tangent);

        float eps = 0.014;
        float h0;
        float hx;
        float hy;
        vec3 p0 = evalSurface(dir, h0);
        vec3 px = evalSurface(normalize(dir + tangent * eps), hx);
        vec3 py = evalSurface(normalize(dir + bitangent * eps), hy);

        vec3 localNormal = normalize(cross(px - p0, py - p0));
        if (dot(localNormal, dir) < 0.0) {
          localNormal = -localNormal;
        }

        vSpikeHeight = clamp(h0 / 1.8, 0.0, 1.4);
        vec4 wp = modelMatrix * vec4(p0, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseTint;
      uniform vec3 uSpecColor;
      uniform vec3 uRimColor;
      uniform vec3 uCreviceGlow;
      uniform float uIridescence;
      uniform float uF0;
      uniform float uSurge;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vSpikeHeight;

      // Procedural high-contrast studio softbox environment for liquid metal
      vec3 sampleStudioEnv(vec3 r) {
        float y = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 studioDark = mix(vec3(0.015, 0.02, 0.035), vec3(0.07, 0.1, 0.16), smoothstep(0.25, 0.85, y));

        // Key overhead curved studio softbox strip
        float box1 = smoothstep(0.55, 0.82, dot(r, normalize(vec3(-0.45, 0.72, 0.52))));
        float box1Core = smoothstep(0.86, 0.96, dot(r, normalize(vec3(-0.45, 0.72, 0.52))));

        // Rim softbox strip on upper-right back
        float box2 = smoothstep(0.62, 0.88, dot(r, normalize(vec3(0.72, 0.42, -0.45))));

        // Crisp equatorial horizon band that sculpts liquid-chrome curvature
        float eqBand = exp(-pow((r.y + 0.06) * 8.5, 2.0)) * 0.55;

        // Subtle lower bounce strip
        float floorRefl = smoothstep(0.68, 0.92, dot(r, normalize(vec3(0.15, -0.82, 0.55)))) * 0.35;

        vec3 env = studioDark;
        env += uSpecColor * (box1 * 0.95 + box1Core * 1.45 + eqBand * 0.65);
        env += uRimColor * (box2 * 1.25 + floorRefl * 0.8);
        return env;
      }

      vec3 thinFilmSpectrum(float cosTheta, float shift) {
        vec3 phase = vec3(0.0, 0.33, 0.67) + cosTheta * 2.1 + shift;
        return 0.5 + 0.5 * cos(6.28318 * phase);
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(n, v), 0.0, 1.0);
        vec3 r = reflect(-v, n);

        // Schlick Fresnel + thin-film interference
        float fresnel = uF0 + (1.0 - uF0) * pow(1.0 - ndotv, 4.2);
        vec3 envCol = sampleStudioEnv(r);

        vec3 irid = thinFilmSpectrum(ndotv, vSpikeHeight * 0.45 + uTime * 0.04);
        vec3 metalRefl = envCol * mix(vec3(1.0), irid * 1.45, uIridescence);

        // Crevice ambient occlusion vs glowing plasma valleys
        float ao = smoothstep(-0.08, 0.55, vSpikeHeight);
        vec3 valleyGlow = uCreviceGlow * (1.0 - ao) * (0.85 + uSurge * 0.9);

        // Razor-sharp key specular highlight on spike tips
        vec3 keyDir = normalize(vec3(-0.48, 0.74, 0.46));
        vec3 halfVec = normalize(keyDir + v);
        float specSharp = pow(max(dot(n, halfVec), 0.0), 96.0);

        float outerRim = pow(1.0 - ndotv, 3.4);
        vec3 col = uBaseTint * (0.3 + 0.7 * ao)
                 + metalRefl * fresnel * (0.52 + 0.58 * ao)
                 + uSpecColor * specSharp * 1.45
                 + uRimColor * outerRim * (0.48 + uSurge * 0.35)
                 + valleyGlow;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const ferroMesh = new THREE.Mesh(ferroGeo, ferroMat);
  scene.add(ferroMesh);

  // --- Orbiting Magnetic Micro-Droplets (InstancedMesh) ---
  const dropCount = 136;
  const dropGeo = new THREE.IcosahedronGeometry(0.11, 2);
  const dropInst = new THREE.InstancedMesh(dropGeo, ferroMat, dropCount);
  dropInst.frustumCulled = false;
  scene.add(dropInst);

  const droplets = [];
  for (let i = 0; i < dropCount; i++) {
    const theta = (i / dropCount) * Math.PI * 2.0 * 7.0;
    const tilt = ((i % 11) / 10.0 - 0.5) * 2.2;
    const radius = 4.35 + (i % 7) * 0.38;
    const speed = (0.35 + (i % 5) * 0.12) * (i % 2 === 0 ? 1.0 : -1.0);
    const size = 0.55 + ((i * 0.37) % 0.95);
    droplets.push({ theta, tilt, radius, speed, size, scatter: 0.0 });
  }

  function applyPreset(key) {
    if (PRESETS[key]) {
      targetPreset = PRESETS[key];
      ctx.toast(`Alloy: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      applyPreset(key);
    } else if (key === ' ' || key === 'Space') {
      state.surge = 1.45;
      state.pulseAmp = 1.1;
      state.pulsePhase = 0.0;
      state.pulseDir.copy(state.magnetDir);
      for (let i = 0; i < dropCount; i++) droplets[i].scatter = 0.85;
      ctx.toast('Magnetic Spike Surge!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObject(ferroMesh, false);
    if (hits.length > 0) {
      state.pulseDir.copy(hits[0].point).normalize();
      state.pulseAmp = 1.65;
      state.pulsePhase = 0.0;
      state.surge = Math.max(state.surge, 0.85);
      for (let i = 0; i < dropCount; i++) droplets[i].scatter = 1.1;
      ctx.toast('Harmonic Standing-Wave Pulse!');
    } else {
      state.pulseDir.copy(raycaster.ray.direction).negate().normalize();
      state.pulseAmp = 1.25;
      state.pulsePhase = 0.0;
      state.surge = Math.max(state.surge, 0.65);
      ctx.toast('Magnetic Flux Resonance!');
    }
  });

  const dummy = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const tmpTargetMag = new THREE.Vector3();
  const tmpVelDir = new THREE.Vector3();
  const parkedPos = camera.position.clone();
  const parkedTarget = controls.target.clone();
  const desiredCam = new THREE.Vector3();
  let wasInteractive = false;

  ctx.onTick(({ dt, elapsed, pointer, interactive }) => {
    if (wasInteractive && !interactive) {
      parkedPos.copy(camera.position);
      parkedTarget.copy(controls.target);
    }
    wasInteractive = interactive;

    const blend = 1.0 - Math.exp(-dt * 3.0);
    state.bgTop.lerp(targetPreset.bgTop, blend);
    state.bgBot.lerp(targetPreset.bgBot, blend);
    state.baseTint.lerp(targetPreset.baseTint, blend);
    state.specColor.lerp(targetPreset.specColor, blend);
    state.rimColor.lerp(targetPreset.rimColor, blend);
    state.creviceGlow.lerp(targetPreset.creviceGlow, blend);
    state.iridescence += (targetPreset.iridescence - state.iridescence) * blend;
    state.f0 += (targetPreset.f0 - state.f0) * blend;
    state.spikeAmp += (targetPreset.spikeAmp - state.spikeAmp) * blend;
    state.spikeFreq += (targetPreset.spikeFreq - state.spikeFreq) * blend;
    state.exposure += (targetPreset.exposure - state.exposure) * blend;

    state.surge = Math.max(0.0, state.surge - dt * 0.78);
    state.pulseAmp = Math.max(0.0, state.pulseAmp - dt * 0.92);
    state.pulsePhase += dt * 15.0;

    // Magnetic pole tracks cursor smoothly in 3D + subtle orbital drift
    tmpTargetMag
      .set(
        pointer.smoothX * 1.35 + Math.sin(elapsed * 0.42) * 0.32,
        pointer.smoothY * 1.15 + Math.cos(elapsed * 0.35) * 0.28,
        0.92
      )
      .normalize();
    state.magnetDir.lerp(tmpTargetMag, 1.0 - Math.exp(-dt * 5.5)).normalize();

    renderer.toneMappingExposure = state.exposure;
    scene.background.copy(state.bgBot);
    bloom.strength = 0.4 + state.surge * 0.16 + state.pulseAmp * 0.1;

    bgUniforms.uTop.value.copy(state.bgTop);
    bgUniforms.uBot.value.copy(state.bgBot);
    bgUniforms.uRim.value.copy(state.rimColor);
    bgUniforms.uSurge.value = state.surge;

    ringUniforms.uColor.value.copy(state.rimColor);
    ringUniforms.uTime.value = elapsed;
    ringUniforms.uSurge.value = state.surge;

    ferroUniforms.uTime.value = elapsed;
    ferroUniforms.uMagnetDir.value.copy(state.magnetDir);
    ferroUniforms.uSpikeAmp.value = state.spikeAmp;
    ferroUniforms.uSpikeFreq.value = state.spikeFreq;
    ferroUniforms.uSurge.value = state.surge;
    ferroUniforms.uPulseAmp.value = state.pulseAmp;
    ferroUniforms.uPulsePhase.value = state.pulsePhase;
    ferroUniforms.uPulseDir.value.copy(state.pulseDir);
    ferroUniforms.uBaseTint.value.copy(state.baseTint);
    ferroUniforms.uSpecColor.value.copy(state.specColor);
    ferroUniforms.uRimColor.value.copy(state.rimColor);
    ferroUniforms.uCreviceGlow.value.copy(state.creviceGlow);
    ferroUniforms.uIridescence.value = state.iridescence;
    ferroUniforms.uF0.value = state.f0;

    // Gentle levitation of the sculpture
    ferroMesh.position.y = Math.sin(elapsed * 0.85) * 0.18;
    ferroMesh.rotation.y = elapsed * 0.08;

    // Update orbiting liquid-metal micro-droplets
    for (let i = 0; i < dropCount; i++) {
      const d = droplets[i];
      d.scatter = Math.max(0.0, d.scatter - dt * 1.4);
      d.theta += d.speed * (1.0 + state.surge * 1.4) * dt;

      const r = d.radius + d.scatter * 1.4 + Math.sin(elapsed * 1.7 + i) * 0.22;
      const cx = Math.cos(d.theta) * r;
      const cz = Math.sin(d.theta) * r;
      const cy = Math.sin(d.theta * 1.5 + d.tilt) * (1.4 + Math.abs(d.tilt) * 0.6);

      // Pull slightly toward cursor magnetic vector
      dummy.position.set(
        cx + state.magnetDir.x * 0.65,
        cy + state.magnetDir.y * 0.65 + ferroMesh.position.y,
        cz * 0.88
      );
      tmpVelDir.set(-Math.sin(d.theta), Math.cos(d.theta * 1.5 + d.tilt) * 0.4, Math.cos(d.theta)).normalize();
      dummy.quaternion.setFromUnitVectors(upAxis, tmpVelDir);
      dummy.scale.set(d.size * 0.72, d.size * (1.45 + state.surge * 0.65), d.size * 0.72);
      dummy.updateMatrix();
      dropInst.setMatrixAt(i, dummy.matrix);
    }
    dropInst.instanceMatrix.needsUpdate = true;

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
