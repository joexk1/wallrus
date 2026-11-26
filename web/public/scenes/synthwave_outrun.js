import * as THREE from 'three';

export const meta = {
  title: 'Synthwave Outrun Horizon',
  category: 'Cyber & Sci-Fi',
  author: 'Wallrus Core',
  description:
    'Iconic 80s retro-futuristic Outrun valley with an endlessly scrolling neon perspective grid, ridged low-poly wireframe mountains, and a scanline sunset disc.',
  controls: [
    { key: '1', label: 'Miami Sunset' },
    { key: '2', label: 'Laser Cyan' },
    { key: '3', label: 'Ultraviolet Midnight' },
    { key: '4', label: 'Golden Arcade' },
    { key: 'Space', label: 'Turbo Overdrive' },
  ],
};

const PRESETS = {
  '1': {
    name: 'Miami Sunset',
    skyTop: new THREE.Color(0x07031a),
    skyMid: new THREE.Color(0x2a0b4d),
    skyHorizon: new THREE.Color(0xff2a85),
    sunTop: new THREE.Color(0xfff066),
    sunBot: new THREE.Color(0xff147a),
    gridColor: new THREE.Color(0xff2aa1),
    crestColor: new THREE.Color(0x00f0ff),
    valleyFill: new THREE.Color(0x090418),
    laserColor: new THREE.Color(0x00f5ff),
    speed: 14.0,
    exposure: 1.06,
  },
  '2': {
    name: 'Laser Cyan',
    skyTop: new THREE.Color(0x020818),
    skyMid: new THREE.Color(0x0c244f),
    skyHorizon: new THREE.Color(0x06b6d4),
    sunTop: new THREE.Color(0xa5f3fc),
    sunBot: new THREE.Color(0x8b5cf6),
    gridColor: new THREE.Color(0x00f0ff),
    crestColor: new THREE.Color(0xf43f8e),
    valleyFill: new THREE.Color(0x040b1d),
    laserColor: new THREE.Color(0xe879f9),
    speed: 15.5,
    exposure: 1.05,
  },
  '3': {
    name: 'Ultraviolet Midnight',
    skyTop: new THREE.Color(0x03010d),
    skyMid: new THREE.Color(0x1a083d),
    skyHorizon: new THREE.Color(0x9333ea),
    sunTop: new THREE.Color(0xf472b6),
    sunBot: new THREE.Color(0x6d28d9),
    gridColor: new THREE.Color(0xa855f7),
    crestColor: new THREE.Color(0x38bdf8),
    valleyFill: new THREE.Color(0x060212),
    laserColor: new THREE.Color(0xf472b6),
    speed: 12.5,
    exposure: 1.1,
  },
  '4': {
    name: 'Golden Arcade',
    skyTop: new THREE.Color(0x0d0404),
    skyMid: new THREE.Color(0x3d1014),
    skyHorizon: new THREE.Color(0xff7b1c),
    sunTop: new THREE.Color(0xfff799),
    sunBot: new THREE.Color(0xff3b1f),
    gridColor: new THREE.Color(0xff9e1b),
    crestColor: new THREE.Color(0xff295c),
    valleyFill: new THREE.Color(0x120508),
    laserColor: new THREE.Color(0xfacc15),
    speed: 15.0,
    exposure: 1.04,
  },
};

export function setup(ctx) {
  const { scene, camera, renderer, controls, noise } = ctx;

  camera.fov = 55;
  camera.near = 0.3;
  camera.far = 320;
  camera.position.set(0.0, 4.1, 25.5);
  camera.updateProjectionMatrix();

  controls.target.set(0.0, 5.2, -45.0);
  controls.minDistance = 6.0;
  controls.maxDistance = 65.0;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.update();

  const bloom = ctx.enableBloom({
    strength: 0.48,
    radius: 0.46,
    threshold: 0.7,
  });

  let targetPreset = PRESETS['1'];
  const state = {
    skyTop: targetPreset.skyTop.clone(),
    skyMid: targetPreset.skyMid.clone(),
    skyHorizon: targetPreset.skyHorizon.clone(),
    sunTop: targetPreset.sunTop.clone(),
    sunBot: targetPreset.sunBot.clone(),
    gridColor: targetPreset.gridColor.clone(),
    crestColor: targetPreset.crestColor.clone(),
    valleyFill: targetPreset.valleyFill.clone(),
    laserColor: targetPreset.laserColor.clone(),
    speed: targetPreset.speed,
    exposure: targetPreset.exposure,
    scrollDist: 0.0,
    turbo: 0.0,
    pulseOrigin: new THREE.Vector3(0, 0, 0),
    pulseRadius: 999.0,
    pulsePower: 0.0,
  };

  renderer.toneMappingExposure = state.exposure;
  scene.background = state.skyTop.clone();

  // --- Chrome-Gradient Starry Sky Dome ---
  const skyUniforms = {
    uTop: { value: state.skyTop.clone() },
    uMid: { value: state.skyMid.clone() },
    uHorizon: { value: state.skyHorizon.clone() },
    uTime: { value: 0.0 },
    uTurbo: { value: 0.0 },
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
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform float uTime;
      uniform float uTurbo;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uTop, smoothstep(0.18, 0.72, h));

        // Subtle chrome horizon glow band
        float horizonBand = exp(-abs(vDir.y - 0.01) * 18.0);
        col += uHorizon * horizonBand * (0.45 + uTurbo * 0.35);

        // Twinkling synth starfield in upper sky
        if (h > 0.06) {
          vec3 g = floor(vDir * 260.0);
          float r = hash31(g);
          if (r > 0.993) {
            float tw = 0.55 + 0.45 * sin(uTime * (2.2 + r * 5.0) + r * 95.0);
            col += vec3(0.95, 0.9, 1.0) * tw * smoothstep(0.06, 0.32, h) * 1.25;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(250, 48, 32), skyMat));

  // --- Segmented Horizontal-Scanline Synthwave Sun Disc + Halo ---
  const sunUniforms = {
    uSunTop: { value: state.sunTop.clone() },
    uSunBot: { value: state.sunBot.clone() },
    uTime: { value: 0.0 },
    uTurbo: { value: 0.0 },
  };
  const sunMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: sunUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunTop;
      uniform vec3 uSunBot;
      uniform float uTime;
      uniform float uTurbo;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float dist = length(p);

        // Soft outer atmospheric bloom halo
        float halo = exp(-max(dist - 0.52, 0.0) * 3.8) * 0.42;

        // Crisp sun disc radius 0.58 in quad space
        float disc = 1.0 - smoothstep(0.572, 0.585, dist);
        float yNorm = clamp((p.y + 0.58) / 1.16, 0.0, 1.0);

        // Iconic 80s horizontal scanline cutouts below sun equator
        float sliceMask = 1.0;
        if (yNorm < 0.56) {
          float phase = fract(yNorm * 13.5 - uTime * (0.28 + uTurbo * 0.55));
          float cutWidth = mix(0.52, 0.06, yNorm / 0.56);
          sliceMask = smoothstep(cutWidth - 0.03, cutWidth + 0.03, phase);
        }

        vec3 grad = mix(uSunBot, uSunTop, pow(yNorm, 0.82));
        vec3 col = grad * (disc * sliceMask * (1.32 + uTurbo * 0.28) + halo);
        float alpha = clamp(disc * sliceMask + halo * 0.85, 0.0, 1.0);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const sunQuad = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), sunMat);
  sunQuad.position.set(0.0, 16.5, -138.0);
  scene.add(sunQuad);

  // --- Low-Poly Ridged-Noise Valley & Endless Neon Perspective Grid ---
  // We sculpt two seamless tiling chunks or vertex-displaced grid; even better:
  // Build a non-indexed PlaneGeometry with barycentric coordinates where static envelope +
  // scrolling ridged/grid coordinates give crisp low-poly mountain facets AND endless motion!
  const gridW = 148.0;
  const gridD = 186.0;
  const segX = 74;
  const segZ = 92;
  const basePlane = new THREE.PlaneGeometry(gridW, gridD, segX, segZ);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.translate(0.0, 0.0, -58.0);

  // Sculpt ridged2D mountain flanks around the flat central highway corridor (|x| < 10.0)
  const posAttr = basePlane.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const absX = Math.abs(x);
    if (absX > 9.5) {
      const flankT = Math.min(1.0, (absX - 9.5) / 36.0);
      const envelope = Math.pow(flankT, 1.25) * 24.5;
      const r1 = noise.ridged2D(x * 0.065 + 3.1, z * 0.055, 4, 2.1, 0.52);
      const r2 = noise.ridged2D(x * 0.14 - 1.7, z * 0.12 + 4.4, 3, 2.0, 0.5);
      const h = envelope * (0.28 + r1 * 0.85) + r2 * flankT * 3.2;
      posAttr.setY(i, h);
    } else {
      posAttr.setY(i, 0.0);
    }
  }

  const valleyGeo = basePlane.toNonIndexed();
  valleyGeo.computeVertexNormals();

  const vCount = valleyGeo.attributes.position.count;
  const baryAttr = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i += 3) {
    baryAttr[i * 3 + 0] = 1.0;
    baryAttr[(i + 1) * 3 + 4] = 1.0;
    baryAttr[(i + 2) * 3 + 8] = 1.0;
  }
  valleyGeo.setAttribute('aBary', new THREE.BufferAttribute(baryAttr, 3));

  const valleyUniforms = {
    uScroll: { value: 0.0 },
    uTime: { value: 0.0 },
    uGridColor: { value: state.gridColor.clone() },
    uCrestColor: { value: state.crestColor.clone() },
    uValleyFill: { value: state.valleyFill.clone() },
    uSkyHorizon: { value: state.skyHorizon.clone() },
    uSunBot: { value: state.sunBot.clone() },
    uTurbo: { value: 0.0 },
    uPulseOrigin: { value: state.pulseOrigin.clone() },
    uPulseRadius: { value: 999.0 },
    uPulsePower: { value: 0.0 },
  };

  const valleyMat = new THREE.ShaderMaterial({
    uniforms: valleyUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aBary;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vBary;

      void main() {
        vBary = aBary;
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uScroll;
      uniform float uTime;
      uniform vec3 uGridColor;
      uniform vec3 uCrestColor;
      uniform vec3 uValleyFill;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunBot;
      uniform float uTurbo;
      uniform vec3 uPulseOrigin;
      uniform float uPulseRadius;
      uniform float uPulsePower;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vBary;

      void main() {
        float absX = abs(vWorldPos.x);
        float isMountain = smoothstep(9.3, 10.4, absX);
        float scrollZ = vWorldPos.z + uScroll;

        // Highway & valley scrolling neon grid lines
        float gx = abs(fract(vWorldPos.x * 0.5 - 0.5) - 0.5);
        float gz = abs(fract(scrollZ * 0.25 - 0.5) - 0.5);
        float distCam = length(cameraPosition - vWorldPos);
        float lineSpread = 0.018 + distCam * 0.00055;

        float gridX = 1.0 - smoothstep(0.006, lineSpread, gx);
        float gridZ = 1.0 - smoothstep(0.006, lineSpread, gz);
        float roadGrid = max(gridX * step(2.2, absX), gridZ);

        // Twin glowing center highway stripes & neon shoulder rails
        float centerStripe = smoothstep(0.14, 0.04, abs(absX - 0.28));
        float dashSide = smoothstep(0.12, 0.03, abs(absX - 4.6)) * step(0.42, fract(scrollZ * 0.125));
        float shoulderRail = smoothstep(0.28, 0.05, abs(absX - 9.4));

        // Sun reflection strip down the center obsidian highway
        float sunRefl = exp(-pow(vWorldPos.x * 0.22, 2.0)) * (0.28 + 0.14 * sin(scrollZ * 0.6 - uTime * 3.0));
        vec3 roadCol = uValleyFill + uSunBot * sunRefl * (1.0 - isMountain);
        roadCol += uGridColor * roadGrid * (0.85 + uTurbo * 0.55) * (1.0 - isMountain * 0.75);
        roadCol += mix(uCrestColor, vec3(1.0), 0.35) * (centerStripe * 1.15 + shoulderRail * 1.25 + dashSide * 0.75) * (1.0 - isMountain);

        // Low-poly mountain facet shading + glowing wireframe & crest edges
        vec3 lightDir = normalize(vec3(0.0, 0.45, -1.0));
        float facetLit = max(dot(normalize(vNormal), lightDir), 0.0);
        vec3 mtnBase = mix(uValleyFill * 0.85, uSkyHorizon * 0.32, facetLit * 0.75 + clamp(vWorldPos.y / 28.0, 0.0, 1.0) * 0.45);

        float minBary = min(min(vBary.x, vBary.y), vBary.z);
        float wireWidth = 0.022 + distCam * 0.00035;
        float wire = 1.0 - smoothstep(0.004, wireWidth, minBary);
        float altGlow = smoothstep(0.5, 16.0, vWorldPos.y);
        vec3 wireCol = mix(uGridColor, uCrestColor, clamp(altGlow * 1.15, 0.0, 1.0));
        vec3 mtnCol = mtnBase + wireCol * wire * (0.55 + altGlow * 0.95 + uTurbo * 0.45);

        vec3 col = mix(roadCol, mtnCol, isMountain);

        // Click shockwave pulse racing across grid and surging up mountain wireframes
        float dPulse = length(vWorldPos.xz - uPulseOrigin.xz);
        float pRing = exp(-pow((dPulse - uPulseRadius) * 0.28, 2.0)) * uPulsePower;
        col += mix(uCrestColor, vec3(1.0), 0.45) * pRing * (0.75 + wire * 1.4 + roadGrid * 1.1);

        // Atmospheric horizon synth-glow blend
        float fogF = smoothstep(55.0, 152.0, distCam);
        col = mix(col, uSkyHorizon * 0.52, fogF);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const valleyMesh = new THREE.Mesh(valleyGeo, valleyMat);
  scene.add(valleyMesh);

  // --- Silhouetted Retro Palm Trees & Neon Laser Pylons Along Causeway (InstancedMesh) ---
  const palmCount = 36;
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.26, 4.6, 7);
  trunkGeo.translate(0, 2.3, 0);
  // Slight tropical curve
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    tPos.setX(i, tPos.getX(i) + Math.pow(y / 4.6, 2.0) * 0.55);
  }
  trunkGeo.computeVertexNormals();

  const frondCrownGeo = new THREE.ConeGeometry(2.15, 0.95, 7);
  frondCrownGeo.translate(0.55, 4.65, 0);

  const palmMat = new THREE.ShaderMaterial({
    uniforms: {
      uRim: { value: state.skyHorizon.clone() },
      uDark: { value: new THREE.Color(0x05020d) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        #ifdef USE_INSTANCING
          mat4 inst = instanceMatrix;
        #else
          mat4 inst = mat4(1.0);
        #endif
        vec4 wp = modelMatrix * inst * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * mat3(inst) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRim;
      uniform vec3 uDark;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 2.4);
        vec3 col = mix(uDark, uRim * 1.15, rim * 0.72);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const trunksInst = new THREE.InstancedMesh(trunkGeo, palmMat, palmCount);
  const frondsInst = new THREE.InstancedMesh(frondCrownGeo, palmMat, palmCount);
  trunksInst.frustumCulled = false;
  frondsInst.frustumCulled = false;
  scene.add(trunksInst, frondsInst);

  // --- Horizon Sweeping Retro Laser Beams ---
  const laserCount = 6;
  const laserMeshes = [];
  const laserGeo = new THREE.CylinderGeometry(0.05, 0.16, 175.0, 6, 1, true);
  laserGeo.rotateX(Math.PI / 2);
  laserGeo.translate(0, 0, 87.5);
  const laserMat = new THREE.MeshBasicMaterial({
    color: state.laserColor.getHex(),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < laserCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const beam = new THREE.Mesh(laserGeo, laserMat);
    beam.position.set(side * (16.0 + Math.floor(i / 2) * 10.0), 2.5, -135.0);
    scene.add(beam);
    laserMeshes.push({ mesh: beam, side, idx: i });
  }

  function applyPreset(key) {
    if (PRESETS[key]) {
      targetPreset = PRESETS[key];
      ctx.toast(`Channel: ${targetPreset.name}`);
    }
  }

  ctx.onKey((key) => {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      applyPreset(key);
    } else if (key === ' ' || key === 'Space') {
      state.turbo = 1.6;
      state.pulseOrigin.set(0.0, 0.0, 12.0);
      state.pulseRadius = 1.0;
      state.pulsePower = 1.5;
      ctx.toast('TURBO OVERDRIVE ENGAGED!');
    }
  });

  ctx.onClick(({ raycaster }) => {
    const hits = raycaster.intersectObject(valleyMesh, false);
    if (hits.length > 0) {
      state.pulseOrigin.copy(hits[0].point);
      state.pulseRadius = 0.8;
      state.pulsePower = 1.75;
      state.turbo = Math.max(state.turbo, 0.75);
      ctx.toast('Synth Grid Shockwave!');
    } else {
      state.pulseOrigin.set(0.0, 0.0, -35.0);
      state.pulseRadius = 1.0;
      state.pulsePower = 1.5;
      state.turbo = Math.max(state.turbo, 0.9);
      ctx.toast('Horizon Laser Pulse!');
    }
  });

  const dummy = new THREE.Object3D();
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

    const blend = 1.0 - Math.exp(-dt * 2.8);
    state.skyTop.lerp(targetPreset.skyTop, blend);
    state.skyMid.lerp(targetPreset.skyMid, blend);
    state.skyHorizon.lerp(targetPreset.skyHorizon, blend);
    state.sunTop.lerp(targetPreset.sunTop, blend);
    state.sunBot.lerp(targetPreset.sunBot, blend);
    state.gridColor.lerp(targetPreset.gridColor, blend);
    state.crestColor.lerp(targetPreset.crestColor, blend);
    state.valleyFill.lerp(targetPreset.valleyFill, blend);
    state.laserColor.lerp(targetPreset.laserColor, blend);
    state.speed += (targetPreset.speed - state.speed) * blend;
    state.exposure += (targetPreset.exposure - state.exposure) * blend;

    state.turbo = Math.max(0.0, state.turbo - dt * 0.72);
    const activeSpeed = state.speed * (1.0 + state.turbo * 1.65);
    state.scrollDist += activeSpeed * dt;

    if (state.pulsePower > 0.005) {
      state.pulseRadius += dt * 58.0;
      state.pulsePower = Math.max(0.0, state.pulsePower - dt * 0.85);
    }

    renderer.toneMappingExposure = state.exposure;
    scene.background.copy(state.skyTop);
    bloom.strength = 0.46 + state.turbo * 0.18 + state.pulsePower * 0.1;

    skyUniforms.uTop.value.copy(state.skyTop);
    skyUniforms.uMid.value.copy(state.skyMid);
    skyUniforms.uHorizon.value.copy(state.skyHorizon);
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uTurbo.value = state.turbo;

    sunUniforms.uSunTop.value.copy(state.sunTop);
    sunUniforms.uSunBot.value.copy(state.sunBot);
    sunUniforms.uTime.value = elapsed;
    sunUniforms.uTurbo.value = state.turbo;

    valleyUniforms.uScroll.value = state.scrollDist;
    valleyUniforms.uTime.value = elapsed;
    valleyUniforms.uGridColor.value.copy(state.gridColor);
    valleyUniforms.uCrestColor.value.copy(state.crestColor);
    valleyUniforms.uValleyFill.value.copy(state.valleyFill);
    valleyUniforms.uSkyHorizon.value.copy(state.skyHorizon);
    valleyUniforms.uSunBot.value.copy(state.sunBot);
    valleyUniforms.uTurbo.value = state.turbo;
    valleyUniforms.uPulseOrigin.value.copy(state.pulseOrigin);
    valleyUniforms.uPulseRadius.value = state.pulseRadius;
    valleyUniforms.uPulsePower.value = state.pulsePower;

    palmMat.uniforms.uRim.value.copy(state.skyHorizon);

    // Scroll silhouette palms seamlessly down the highway shoulders
    const spanZ = 162.0;
    const spacing = spanZ / (palmCount / 2);
    for (let i = 0; i < palmCount; i++) {
      const pairIdx = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1.0 : 1.0;
      const z = ((pairIdx * spacing + state.scrollDist) % spanZ) - 130.0;
      const scale = 0.88 + (pairIdx % 3) * 0.14;

      dummy.position.set(side * 9.85, 0.0, z);
      dummy.rotation.set(0.0, side > 0 ? Math.PI : 0.0, 0.0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunksInst.setMatrixAt(i, dummy.matrix);
      frondsInst.setMatrixAt(i, dummy.matrix);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    frondsInst.instanceMatrix.needsUpdate = true;

    // Animate sweeping horizon lasers
    laserMat.color.copy(state.laserColor);
    laserMat.opacity = 0.18 + state.turbo * 0.24;
    for (let i = 0; i < laserMeshes.length; i++) {
      const l = laserMeshes[i];
      const sweep = Math.sin(elapsed * (0.75 + state.turbo * 1.4) + l.idx * 1.15);
      l.mesh.rotation.y = l.side * (-0.16 + sweep * 0.12);
      l.mesh.rotation.x = -0.18 - Math.abs(sweep) * 0.14;
    }

    // Camera 3D depth parallax, OrbitControls & WASD are unified by the Wallrus runtime.
  });
}
