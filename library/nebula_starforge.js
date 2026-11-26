import * as THREE from 'three';

export const meta = {
  title: 'Nebula Starforge',
  category: 'Space & Shaders',
  author: 'Wallrus Core',
  description:
    'Multi-layered volumetric GLSL cosmic nebula with dark dust absorption pillars, a blazing newborn pulsar with twin polar jets, and 3,500 star cluster points.',
  controls: [
    { key: '1', label: 'Pillars of Creation' },
    { key: '2', label: 'Cygnus Supernova' },
    { key: '3', label: 'Emerald Ion Cloud' },
    { key: '4', label: 'Deep Infrared' },
    { key: 'Space', label: 'Pulsar Surge' },
  ],
};

const PRESETS = [
  {
    name: 'Pillars of Creation',
    gasPrimary: new THREE.Color('#d9822b'),
    gasSecondary: new THREE.Color('#23a8c4'),
    rimGold: new THREE.Color('#ffdf9a'),
    dustDark: new THREE.Color('#130b14'),
    pulsarCore: new THREE.Color('#dff6ff'),
    jetColor: new THREE.Color('#66d9ff'),
    skyTint: new THREE.Color('#091322'),
    dustOpacity: 0.78,
  },
  {
    name: 'Cygnus Supernova',
    gasPrimary: new THREE.Color('#e11d48'),
    gasSecondary: new THREE.Color('#2563eb'),
    rimGold: new THREE.Color('#ffb4a2'),
    dustDark: new THREE.Color('#170612'),
    pulsarCore: new THREE.Color('#f5f3ff'),
    jetColor: new THREE.Color('#818cf8'),
    skyTint: new THREE.Color('#120821'),
    dustOpacity: 0.72,
  },
  {
    name: 'Emerald Ion Cloud',
    gasPrimary: new THREE.Color('#10b981'),
    gasSecondary: new THREE.Color('#0891b2'),
    rimGold: new THREE.Color('#fde68a'),
    dustDark: new THREE.Color('#061512'),
    pulsarCore: new THREE.Color('#ecfdf5'),
    jetColor: new THREE.Color('#34d399'),
    skyTint: new THREE.Color('#05181b'),
    dustOpacity: 0.76,
  },
  {
    name: 'Deep Infrared',
    gasPrimary: new THREE.Color('#c2410c'),
    gasSecondary: new THREE.Color('#7c2d12'),
    rimGold: new THREE.Color('#7dd3fc'),
    dustDark: new THREE.Color('#140806'),
    pulsarCore: new THREE.Color('#fef3c7'),
    jetColor: new THREE.Color('#fb923c'),
    skyTint: new THREE.Color('#160908'),
    dustOpacity: 0.56,
  },
];

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  renderer.toneMappingExposure = 1.05;
  camera.position.set(0.0, 1.8, 23.5);
  controls.target.set(0.0, 0.2, 0.0);
  controls.minDistance = 8.0;
  controls.maxDistance = 42.0;

  const bloom = ctx.enableBloom({
    strength: 0.46,
    radius: 0.48,
    threshold: 0.71,
  });

  // Shared uniforms across sky dome, volumetric shells, pulsar, and jets
  const sharedUniforms = {
    uTime: { value: 0.0 },
    uGasPrimary: { value: PRESETS[0].gasPrimary.clone() },
    uGasSecondary: { value: PRESETS[0].gasSecondary.clone() },
    uRimGold: { value: PRESETS[0].rimGold.clone() },
    uDustDark: { value: PRESETS[0].dustDark.clone() },
    uPulsarCore: { value: PRESETS[0].pulsarCore.clone() },
    uJetColor: { value: PRESETS[0].jetColor.clone() },
    uSkyTint: { value: PRESETS[0].skyTint.clone() },
    uDustOpacity: { value: PRESETS[0].dustOpacity },
    uSurge: { value: 0.0 },
    uIgnitePos: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uIgnitePower: { value: 0.0 },
  };

  // --- 1. Deep Nebula Sky Dome ---
  const skyDomeGeo = new THREE.SphereGeometry(115.0, 48, 32);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: sharedUniforms,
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
      uniform float uTime;
      uniform vec3 uGasPrimary;
      uniform vec3 uGasSecondary;
      uniform vec3 uDustDark;
      uniform vec3 uSkyTint;
      uniform float uSurge;

      float hash3(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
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
          p = p * 2.03 + vec3(5.2, 9.1, 3.7);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 warp = vec3(
          fbm(d * 2.2 + vec3(0.0, uTime * 0.012, 0.0)),
          fbm(d * 2.2 + vec3(4.1, 1.7, uTime * 0.01)),
          fbm(d * 2.2 + vec3(8.3, -2.4, 0.0))
        );
        float curtain = fbm(d * 3.1 + warp * 1.45);
        float oxygenMask = smoothstep(0.36, 0.78, fbm(d * 2.6 - warp * 0.9));
        float darkLane = smoothstep(0.44, 0.76, fbm(d * 5.2 + warp * 1.1 + 9.0));

        vec3 col = uSkyTint * 0.65;
        col += uGasSecondary * oxygenMask * 0.34;
        col += uGasPrimary * smoothstep(0.42, 0.86, curtain) * 0.38;
        col = mix(col, uDustDark * 0.45, darkLane * 0.68);
        col *= (1.0 + uSurge * 0.18);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyDomeGeo, skyDomeMat));

  // --- 2. Multi-Layered Volumetric GLSL Nebula Cloud Shells ---
  const nebulaFragment = /* glsl */ `
    precision highp float;

    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec2 vUv;
    varying float vLayerSeed;

    uniform float uTime;
    uniform vec3 uGasPrimary;
    uniform vec3 uGasSecondary;
    uniform vec3 uRimGold;
    uniform vec3 uDustDark;
    uniform vec3 uPulsarCore;
    uniform float uDustOpacity;
    uniform float uSurge;
    uniform vec3 uIgnitePos;
    uniform float uIgnitePower;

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
      float sum = 0.0;
      float amp = 0.52;
      for (int i = 0; i < 5; i++) {
        sum += amp * vnoise(p);
        p = p * 2.06 + vec3(11.3, 4.7, 8.9);
        amp *= 0.49;
      }
      return sum;
    }

    float ridged(vec3 p) {
      float sum = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
        sum += amp * n * n;
        p = p * 2.12 + vec3(3.1, 7.4, 12.6);
        amp *= 0.5;
      }
      return sum;
    }

    void main() {
      // Soft radial UV mask so shell boundaries never show hard edges
      vec2 centered = vUv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      if (r2 > 1.0) discard;
      float edgeFade = pow(max(1.0 - r2, 0.0), 1.65);

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float facing = pow(abs(dot(normalize(vWorldNormal), viewDir)), 0.65);

      vec3 p = vWorldPos * 0.135 + vec3(vLayerSeed * 4.7, -uTime * 0.018, vLayerSeed * 2.3);
      vec3 flow = vec3(
        fbm(p + vec3(0.0, uTime * 0.02, 0.0)),
        fbm(p + vec3(5.4, 2.1, -uTime * 0.015)),
        fbm(p + vec3(2.8, 9.3, 1.4))
      );

      float gasDensity = fbm(p * 1.45 + flow * 1.35);
      float ionRidge = ridged(p * 1.85 - flow * 0.85);
      float dustLane = smoothstep(0.49, 0.79, fbm(p * 2.15 + flow * 1.1 + vec3(0.0, 4.5, 0.0)));

      // Illumination from central newborn pulsar + any clicked stellar ignition
      float coreDist = length(vWorldPos);
      float coreLight = 1.0 / (1.0 + coreDist * coreDist * 0.022);
      float surgeWave = exp(-pow((coreDist - fract(uTime * 0.18) * 24.0) * 0.45, 2.0)) * uSurge;

      float igniteDist = length(vWorldPos - uIgnitePos);
      float igniteLight = uIgnitePower * 2.6 / (1.0 + igniteDist * igniteDist * 0.09);

      // Backlit ionization rim along dense molecular pillars
      float pillarRim = smoothstep(0.35, 0.72, ionRidge) * (1.0 - dustLane * 0.45);
      vec3 emission = mix(uGasSecondary, uGasPrimary, smoothstep(0.32, 0.74, gasDensity));
      emission = mix(emission, uRimGold, pillarRim * 0.68);
      emission += uPulsarCore * (coreLight * (0.85 + uSurge * 0.9) + surgeWave * 0.75 + igniteLight);

      // Dark dust absorption lanes carve dramatic silhouettes
      vec3 finalCol = mix(emission * (0.62 + coreLight * 1.35), uDustDark, dustLane * uDustOpacity);
      // Golden backlit edge on dust pillars facing the core
      finalCol += uRimGold * dustLane * ionRidge * (coreLight * 1.6 + igniteLight * 1.2);

      float cloudMask = smoothstep(0.26, 0.76, gasDensity * 0.78 + ionRidge * 0.42);
      float alpha = cloudMask * edgeFade * (0.25 + 0.75 * facing) * 0.62;
      if (alpha < 0.008) discard;

      gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.78));
    }
  `;

  const nebulaGroup = new THREE.Group();
  scene.add(nebulaGroup);

  const SHELL_COUNT = 20;
  for (let i = 0; i < SHELL_COUNT; i++) {
    const t = i / SHELL_COUNT;
    const angle = t * Math.PI * 2.0 * 1.6180339;
    const radius = 5.2 + (i % 5) * 3.1 + Math.abs(noise.noise2D(i * 1.3, 0.7)) * 2.4;
    const height = (noise.noise2D(i * 2.1, 4.3) - 0.1) * 7.5;

    // Sculpted curved cloud patch so shells wrap organically in 3D
    const width = 13.0 + (i % 4) * 4.2;
    const geo = new THREE.PlaneGeometry(width, width * 1.15, 16, 16);
    const posAttr = geo.attributes.position;
    const seedAttr = new Float32Array(posAttr.count);

    for (let v = 0; v < posAttr.count; v++) {
      const vx = posAttr.getX(v);
      const vy = posAttr.getY(v);
      const bend = -0.028 * (vx * vx + vy * vy) + noise.fbm2D(vx * 0.14 + i * 3.1, vy * 0.14, 3, 2.0, 0.5) * 1.6;
      posAttr.setZ(v, bend);
      seedAttr[v] = i * 0.37 + 0.15;
    }
    geo.computeVertexNormals();
    geo.setAttribute('aLayerSeed', new THREE.BufferAttribute(seedAttr, 1));

    const shellMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: sharedUniforms,
      vertexShader: /* glsl */ `
        attribute float aLayerSeed;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;
        varying float vLayerSeed;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vUv = uv;
          vLayerSeed = aLayerSeed;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: nebulaFragment,
    });

    const mesh = new THREE.Mesh(geo, shellMat);
    mesh.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    mesh.lookAt(0.0, height * 0.25, 0.0);
    mesh.rotateZ(noise.noise2D(i * 0.9, 8.2) * Math.PI);
    nebulaGroup.add(mesh);
  }

  // --- 3. Blazing Newborn Pulsar Core & Twin Relativistic Polar Jets ---
  const pulsarGroup = new THREE.Group();
  pulsarGroup.rotation.z = 0.34;
  pulsarGroup.rotation.x = -0.18;
  scene.add(pulsarGroup);

  const coreGeo = new THREE.SphereGeometry(0.92, 36, 24);
  const coreMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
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
      uniform vec3 uPulsarCore;
      uniform vec3 uJetColor;
      uniform float uTime;
      uniform float uSurge;

      void main() {
        float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float core = pow(ndv, 1.25);
        float pulse = 0.92 + 0.08 * sin(uTime * 14.0) + uSurge * 0.55;
        vec3 col = mix(uJetColor, uPulsarCore, core) * (1.45 * pulse);
        gl_FragColor = vec4(col, core);
      }
    `,
  });
  pulsarGroup.add(new THREE.Mesh(coreGeo, coreMat));

  // Outer Pulsar Corona Halo
  const haloGeo = new THREE.SphereGeometry(3.4, 32, 24);
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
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
      uniform vec3 uPulsarCore;
      uniform vec3 uJetColor;
      uniform float uSurge;

      void main() {
        float rim = clamp(dot(-normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float glow = pow(rim, 3.2) * (0.72 + uSurge * 0.65);
        vec3 col = mix(uJetColor, uPulsarCore, rim * 0.6);
        gl_FragColor = vec4(col * glow, glow);
      }
    `,
  });
  pulsarGroup.add(new THREE.Mesh(haloGeo, haloMat));

  // Twin Relativistic Polar Jets (+Y and -Y cones)
  const jetGeo = new THREE.CylinderGeometry(2.15, 0.14, 18.5, 32, 24, true);
  jetGeo.translate(0.0, 9.4, 0.0);

  const jetMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vJetUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vJetUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vJetUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform vec3 uJetColor;
      uniform vec3 uPulsarCore;
      uniform float uSurge;

      void main() {
        float along = vJetUv.y;
        float angle = vJetUv.x * 6.2831853;
        float facing = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);

        float knots = 0.55 + 0.45 * sin(along * 26.0 - uTime * 7.5 + sin(angle * 2.0) * 1.4);
        float helix = 0.6 + 0.4 * cos(angle * 3.0 - along * 14.0 + uTime * 4.8);
        float taper = smoothstep(0.0, 0.12, along) * pow(max(1.0 - along, 0.0), 1.55);

        float intensity = facing * knots * helix * taper * (0.72 + uSurge * 1.15);
        vec3 col = mix(uJetColor, uPulsarCore, (1.0 - along) * 0.65);
        gl_FragColor = vec4(col * intensity, intensity * 0.85);
      }
    `,
  });

  const northJet = new THREE.Mesh(jetGeo, jetMat);
  const southJet = new THREE.Mesh(jetGeo, jetMat);
  southJet.rotation.z = Math.PI;
  pulsarGroup.add(northJet, southJet);

  // --- 4. 3,500 Multi-Colored 3D Star Cluster Points ---
  const STAR_COUNT = 3500;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starMeta = new Float32Array(STAR_COUNT * 3); // size, tempMix, twinklePhase

  for (let i = 0; i < STAR_COUNT; i++) {
    // Concentrated young OB star cluster near core + extended halo
    const isCluster = i < 1600;
    const u = Math.random();
    const radius = isCluster
      ? 1.6 + Math.pow(u, 1.7) * 18.0
      : 14.0 + Math.pow(u, 0.85) * 65.0;
    const theta = Math.random() * Math.PI * 2.0;
    const phi = Math.acos(2.0 * Math.random() - 1.0);

    starPos[i * 3 + 0] = radius * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = radius * Math.cos(phi) * (isCluster ? 0.78 : 1.0);
    starPos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    starMeta[i * 3 + 0] = isCluster ? 0.85 + Math.random() * 2.1 : 0.65 + Math.random() * 1.4;
    starMeta[i * 3 + 1] = Math.random();
    starMeta[i * 3 + 2] = Math.random() * Math.PI * 2.0;
  }

  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aStarMeta', new THREE.BufferAttribute(starMeta, 3));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aStarMeta;
      uniform float uTime;
      uniform vec3 uIgnitePos;
      uniform float uIgnitePower;
      varying float vTemp;
      varying float vTwinkle;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float igDist = length(wp.xyz - uIgnitePos);
        float igBoost = uIgnitePower * exp(-igDist * 0.16);

        vTemp = aStarMeta.y;
        vTwinkle = 0.72 + 0.28 * sin(uTime * (1.8 + aStarMeta.y * 2.5) + aStarMeta.z) + igBoost;

        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((aStarMeta.x * (24.0 + igBoost * 16.0)) / max(-mv.z, 1.0), 1.0, 11.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vTemp;
      varying float vTwinkle;
      uniform vec3 uPulsarCore;
      uniform vec3 uRimGold;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 18.0);
        float crossSpike = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 6.0) + exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 6.0);
        float shape = clamp(core + crossSpike * 0.22, 0.0, 1.0);

        vec3 blueStar = vec3(0.68, 0.86, 1.0);
        vec3 warmStar = mix(uRimGold, vec3(1.0, 0.68, 0.48), 0.45);
        vec3 col = mix(blueStar, uPulsarCore, smoothstep(0.0, 0.5, vTemp));
        col = mix(col, warmStar, smoothstep(0.55, 1.0, vTemp));

        gl_FragColor = vec4(col * shape * vTwinkle, shape * clamp(vTwinkle, 0.0, 1.0));
      }
    `,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // Expanding Stellar Ignition Shock Shell (visible on click)
  const igniteShellGeo = new THREE.SphereGeometry(1.0, 32, 24);
  const igniteShellMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: sharedUniforms.uRimGold,
      uCore: sharedUniforms.uPulsarCore,
      uAlpha: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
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
      uniform vec3 uColor;
      uniform vec3 uCore;
      uniform float uAlpha;

      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float shell = pow(clamp(rim, 0.0, 1.0), 2.4);
        vec3 col = mix(uCore, uColor, shell);
        gl_FragColor = vec4(col * shell * uAlpha * 1.5, shell * uAlpha);
      }
    `,
  });
  const igniteMesh = new THREE.Mesh(igniteShellGeo, igniteShellMat);
  igniteMesh.visible = false;
  scene.add(igniteMesh);

  // --- Controls, Presets & Interactions ---
  let activePreset = 0;
  let surgeEnergy = 0.0;
  let igniteLife = 0.0;
  const clickPlane = new THREE.Plane();
  const camNormal = new THREE.Vector3();
  const hitPoint = new THREE.Vector3();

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
      surgeEnergy = 1.0;
      ctx.toast('Pulsar Relativistic Surge!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    camera.getWorldDirection(camNormal);
    clickPlane.setFromNormalAndCoplanarPoint(camNormal, controls.target);
    if (raycaster.ray.intersectPlane(clickPlane, hitPoint)) {
      hitPoint.clampLength(0.0, 14.0);
      sharedUniforms.uIgnitePos.value.copy(hitPoint);
      igniteMesh.position.copy(hitPoint);
      igniteMesh.scale.setScalar(0.35);
      igniteMesh.visible = true;
      igniteLife = 1.0;
      ctx.toast('Localized Stellar Ignition Burst!');
    }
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

    // Smooth preset crossfading
    const p = PRESETS[activePreset];
    const blend = 1.0 - Math.exp(-safeDt * 2.8);
    sharedUniforms.uGasPrimary.value.lerp(p.gasPrimary, blend);
    sharedUniforms.uGasSecondary.value.lerp(p.gasSecondary, blend);
    sharedUniforms.uRimGold.value.lerp(p.rimGold, blend);
    sharedUniforms.uDustDark.value.lerp(p.dustDark, blend);
    sharedUniforms.uPulsarCore.value.lerp(p.pulsarCore, blend);
    sharedUniforms.uJetColor.value.lerp(p.jetColor, blend);
    sharedUniforms.uSkyTint.value.lerp(p.skyTint, blend);
    sharedUniforms.uDustOpacity.value += (p.dustOpacity - sharedUniforms.uDustOpacity.value) * blend;

    // Pulsar precession & surge
    surgeEnergy = Math.max(0.0, surgeEnergy - safeDt * 0.55);
    sharedUniforms.uSurge.value = surgeEnergy;
    pulsarGroup.rotation.y += safeDt * (0.85 + surgeEnergy * 3.4);
    nebulaGroup.rotation.y += safeDt * 0.018;

    // Stellar ignition animation
    if (igniteLife > 0.0) {
      igniteLife = Math.max(0.0, igniteLife - safeDt * 0.68);
      sharedUniforms.uIgnitePower.value = igniteLife * igniteLife;
      const radius = 0.4 + (1.0 - igniteLife) * 6.2;
      igniteMesh.scale.setScalar(radius);
      igniteShellMat.uniforms.uAlpha.value = igniteLife;
      if (igniteLife <= 0.001) igniteMesh.visible = false;
    }

    bloom.strength = 0.46 + surgeEnergy * 0.2 + igniteLife * 0.14;
    sharedUniforms.uTime.value = elapsed;
  });
}
